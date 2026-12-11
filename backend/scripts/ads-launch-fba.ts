/**
 * Playbook automatizado de lanzamiento FBA (spec advertising §18).
 * Evalúa SKUs FBA con stock vendible, Buy Box y margen >= 3 EUR, y:
 *  - Crea/reutiliza `PF | <CC> | AUTO | Lanzamiento FBA` (3 EUR/d, LEGACY_FOR_SALES, negativa marca)
 *  - Añade anuncios y targets propios en `PF | <CC> | SD | Defensa Propia` (si existe)
 * Simulacro por defecto; `--apply` o `ADS_APPLY=1` aplica y registra Change Log (+14d).
 *
 * Uso: npm run ads:launch-fba -- --skus=SKU1FBA,SKU2FBA [--country=ES] [--apply]
 */
import path from "node:path";
import { AdsApiClient } from "../src/ads/adsClient";
import { env } from "../src/config/env";
import { spApiContextSources } from "../src/modules/advertising/adContext.sync";
import { VAT_BY_COUNTRY } from "../src/modules/advertising/adMargins";
import { createFileAdsReportStore } from "../src/modules/advertising/adsReports.store";
import { addDays, appendEntry, type ChangeLogEntry, changelogKey, REVIEW_AFTER_DAYS } from "../src/modules/advertising/changelog";
import { evaluateFbaLaunchCandidates, type FbaLaunchCandidateInput, medianLaunchBid, SD_DEFENSE_BID } from "../src/modules/advertising/fbaLaunch";
import { unitProfitBeforeAds } from "../src/modules/advertising/profitability";
import { PricingService } from "../src/modules/pricing/pricing.service";
import { SpApiClient } from "../src/spapi/client";
import { getInventorySummaries } from "../src/spapi/endpoints/fbaInventory";

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((a) => a.startsWith(prefix))?.slice(prefix.length) ?? fallback;
}

const SKUS = arg("skus").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
const COUNTRY = arg("country", "ES").trim().toUpperCase();
const APPLY = process.argv.includes("--apply") || process.env.ADS_APPLY === "1";

const MT = {
  camp: "application/vnd.spCampaign.v3+json",
  ag: "application/vnd.spAdGroup.v3+json",
  ad: "application/vnd.spProductAd.v3+json",
  tg: "application/vnd.spTargetingClause.v3+json",
  cneg: "application/vnd.spCampaignNegativeKeyword.v3+json",
};

async function main(): Promise<void> {
  if (!SKUS.length) throw new Error("Uso: npm run ads:launch-fba -- --skus=SKU1FBA,SKU2FBA [--country=ES] [--apply]");

  const ads = new AdsApiClient(env.adsApi);
  const profile = (await ads.getProfiles()).find((p) => p.countryCode === COUNTRY);
  if (!profile) throw new Error(`Sin perfil Ads para ${COUNTRY}`);
  const pid = String(profile.profileId);
  const mpId = profile.accountInfo.marketplaceStringId;

  const sp = new SpApiClient({ credentials: env.spApi });
  const pricing = new PricingService(sp, mpId, env.sellerId);
  const sources = spApiContextSources(sp, mpId, env.sellerId);

  const asinBySku = new Map<string, string>();
  const stockBySku = new Map<string, number>();
  for (let i = 0; i < SKUS.length; i += 50) {
    const res = await getInventorySummaries(sp, { marketplaceIds: [mpId], sellerSkus: SKUS.slice(i, i + 50) });
    for (const s of res.payload?.inventorySummaries ?? []) {
      if (s.asin) asinBySku.set(s.sellerSku.toUpperCase(), s.asin);
      stockBySku.set(s.sellerSku.toUpperCase(), s.inventoryDetails?.fulfillableQuantity ?? 0);
    }
  }

  const inputs: FbaLaunchCandidateInput[] = [];
  for (const sku of SKUS) {
    let asin = asinBySku.get(sku) ?? null;
    let price: number | null = null;
    let feesTotal: number | null = null;
    let landedCost: number | null = null;
    try {
      const m = await pricing.getUnitMargin(sku, { fulfilled: "amazon" });
      asin = asin ?? m.asin;
      price = m.price;
      feesTotal = m.fees.total;
      landedCost = m.landedCost;
    } catch {
      // Missing listing/fees handled cleanly as incomplete margin
    }
    const vatRate = VAT_BY_COUNTRY[COUNTRY] ?? 21;
    const unitProfit = unitProfitBeforeAds({ sku, price, feesTotal, landedCost, vatRate });
    const breakEvenAcos = unitProfit !== null && price && price > 0 ? (Math.max(0, unitProfit) / price) * 100 : null;
    const hasBuyBox = asin ? await sources.buyBox(asin).catch(() => null) : null;
    inputs.push({ sku, asin, fulfillable: stockBySku.get(sku) ?? 0, hasBuyBox, price, unitProfit, breakEvenAcos });
  }

  const { eligible, excluded } = evaluateFbaLaunchCandidates(inputs);
  console.log(`Playbook FBA ${COUNTRY} (${APPLY ? "APLICAR" : "SIMULACRO"}): ${eligible.length} elegibles, ${excluded.length} excluidos`);
  for (const x of excluded) console.log(`  [EXCLUIDO] ${x.sku}: ${x.reason}`);
  for (const e of eligible) console.log(`  [ELEGIBLE] ${e.sku} (${e.asin}) | FBA=${e.fulfillable} | ${e.price}€ | margen=${e.unitProfit}€ | puja=${e.launchBid}€`);
  if (!eligible.length || !APPLY) return;

  const w = ads.writer(pid);
  const store = createFileAdsReportStore(path.resolve(process.cwd(), "data/ads-reports"));
  const spName = `PF | ${COUNTRY} | AUTO | Lanzamiento FBA`;
  const existing = (await ads.listSponsoredProductsCampaigns(pid)).find((c) => c.name === spName);
  let spCid = existing?.campaignId;
  if (!spCid) {
    const cRes = await w.post<any>("/sp/campaigns", MT.camp, {
      campaigns: [{ name: spName, targetingType: "AUTO", state: "ENABLED", budget: { budget: 3, budgetType: "DAILY" }, dynamicBidding: { strategy: "LEGACY_FOR_SALES" }, startDate: new Date().toISOString().slice(0, 10) }],
    });
    spCid = String(cRes?.campaigns?.success?.[0]?.campaignId ?? "");
    if (!spCid) throw new Error(`Error creando ${spName}: ${JSON.stringify(cRes)}`);
    await w.post<any>("/sp/campaignNegativeKeywords", MT.cneg, {
      campaignNegativeKeywords: [{ campaignId: spCid, keywordText: "rocking gifts", matchType: "NEGATIVE_PHRASE", state: "ENABLED" }],
    }).catch(() => undefined);
  }

  const agName = `Lanzamiento ${new Date().toISOString().slice(0, 10)}`;
  const agList = await w.post<any>("/sp/adGroups/list", MT.ag, { campaignIdFilter: { include: [spCid] }, maxResults: 50 });
  let agId = (agList.adGroups ?? []).find((g: any) => g.name === agName)?.adGroupId as string | undefined;
  const medBid = medianLaunchBid(eligible);
  if (!agId) {
    const agRes = await w.post<any>("/sp/adGroups", MT.ag, {
      adGroups: [{ campaignId: spCid, name: agName, defaultBid: medBid, state: "ENABLED" }],
    });
    agId = String(agRes?.adGroups?.success?.[0]?.adGroupId ?? "");
    if (!agId) throw new Error(`Error creando adGroup ${agName}: ${JSON.stringify(agRes)}`);
    const tgs = await w.post<any>("/sp/targets/list", MT.tg, { adGroupIdFilter: { include: [agId] }, maxResults: 20 });
    const tgUpdates: Array<{ targetId: string; bid?: number; state?: string }> = [];
    for (const t of tgs.targetingClauses ?? []) {
      const expr = t.expression?.[0]?.type;
      if (expr === "QUERY_HIGH_REL_MATCHES") tgUpdates.push({ targetId: t.targetId, bid: medBid, state: "ENABLED" });
      else if (expr === "QUERY_BROAD_REL_MATCHES") tgUpdates.push({ targetId: t.targetId, bid: Math.max(0.05, Math.round(medBid * 0.6 * 100) / 100), state: "ENABLED" });
      else if (expr === "ASIN_ACCESSORY_RELATED") tgUpdates.push({ targetId: t.targetId, state: "PAUSED" });
    }
    if (tgUpdates.length) await w.put("/sp/targets", MT.tg, { targetingClauses: tgUpdates });
  }

  const adRes = await w.post<any>("/sp/productAds", MT.ad, {
    productAds: eligible.map((e) => ({ campaignId: spCid, adGroupId: agId, sku: e.sku, state: "ENABLED" })),
  });
  console.log(`SP ${spName}: ${adRes?.productAds?.success?.length ?? 0}/${eligible.length} anuncios añadidos (puja mediana ${medBid} €)`);

  // Also add to PF | <CC> | SD | Defensa Propia if present
  const sdName = `PF | ${COUNTRY} | SD | Defensa Propia`;
  const sdCamp = (await ads.request<any[]>("/sd/campaigns", { rateLimitKey: "ads.list", method: "GET", profileId: pid }).catch(() => [])).find((c) => c.name === sdName);
  if (sdCamp) {
    const sdAg = (await ads.request<any[]>(`/sd/adGroups?campaignIdFilter=${sdCamp.campaignId}`, { rateLimitKey: "ads.list", method: "GET", profileId: pid }))[0];
    if (sdAg) {
      await ads.request<any[]>("/sd/productAds", { rateLimitKey: "ads.write", method: "POST", profileId: pid, body: eligible.map((e) => ({ campaignId: sdCamp.campaignId, adGroupId: sdAg.adGroupId, sku: e.sku, state: "enabled" })) }).catch(() => undefined);
      await ads.request<any[]>("/sd/targets", { rateLimitKey: "ads.write", method: "POST", profileId: pid, body: eligible.map((e) => ({ adGroupId: sdAg.adGroupId, state: "enabled", bid: SD_DEFENSE_BID, expressionType: "manual", expression: [{ type: "asinSameAs", value: e.asin }] })) }).catch(() => undefined);
      console.log(`SD ${sdName}: añadidos ${eligible.length} SKUs/ASINs a defensa`);
    }
  }

  let log = (await store.readSnapshot<ChangeLogEntry[]>(changelogKey(pid))) ?? [];
  const now = new Date().toISOString();
  log = appendEntry(log, {
    entityId: spCid, date: now, profileId: pid, country: COUNTRY, entityType: "CAMPAIGN",
    text: `${spName} (${eligible.map((e) => e.sku).join(", ")})`,
    action: "applied", oldValue: null, newValue: `ENABLED (${eligible.length} SKUs, puja ${medBid} EUR)`,
    baselineMetric: `Lanzamiento FBA`, reviewDate: addDays(now, REVIEW_AFTER_DAYS),
    reason: "Playbook lanzamiento FBA Fase 3 (SP Auto + SD Defensa Propia)",
  });
  await store.writeSnapshot(changelogKey(pid), log);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});

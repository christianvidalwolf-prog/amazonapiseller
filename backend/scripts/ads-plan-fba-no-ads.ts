/**
 * Plan de campañas para los ASIN con stock FBA que hoy no están en ninguna campaña
 * activa (auditoría `audit:fba-no-ads`). Es el motor de `campaignPlan.ts` (§10 de la
 * spec) alimentado en modo offline: el token local de Amazon Ads devuelve 401, así
 * que el estado de campañas y los informes salen de Supabase `snapshots`.
 *
 * Read-only: no escribe en Amazon ni en Supabase. Deja el plan en
 * `backend/data/ads-plan-fba-sin-ads-<CC>-<fecha>.md` y `.json`.
 *
 *   COUNTRY=ES ADS_PLAN_BUDGET=8 npm run ads:plan:fba-no-ads
 *   COUNTRY=DE ADS_PLAN_BUDGET=5 npm run ads:plan:fba-no-ads
 */
import fs from "node:fs/promises";
import path from "node:path";
import type { AdvertisedProductReportRow, SearchTermReportRow } from "../src/ads/reportTypes";
import { env } from "../src/config/env";
import type { AdsProfile } from "../src/ads/types";
import { buildSkuContext, type ContextFlag } from "../src/modules/advertising/adContext";
import { isFbaSku, spApiContextSources } from "../src/modules/advertising/adContext.sync";
import { VAT_BY_COUNTRY } from "../src/modules/advertising/adMargins";
import { salesChannelFor } from "../src/modules/advertising/advertising.metrics";
import { createFileAdsReportStore, createSupabaseAdsReportStore, type AdsReportStore } from "../src/modules/advertising/adsReports.store";
import { autoTargetingMultipliers, convertingTermSeeds } from "../src/modules/advertising/campaignPlan.inputs";
import { buildCampaignPlan, type PlanCandidate, type PlanInput } from "../src/modules/advertising/campaignPlan";
import { renderCampaignPlan } from "../src/modules/advertising/campaignPlan.render";
import { unitProfitBeforeAds } from "../src/modules/advertising/profitability";
import { PricingService } from "../src/modules/pricing/pricing.service";
import { SalesService } from "../src/modules/sales/sales.service";
import { SpApiClient } from "../src/spapi/client";
import { getCatalogItem } from "../src/spapi/endpoints/catalogItems";
import { getInventorySummaries } from "../src/spapi/endpoints/fbaInventory";

const MARKETPLACES: Record<string, { id: string; profileId: string }> = {
  ES: { id: "A1RKKUPIHCS9HS", profileId: "762549976728574" },
  DE: { id: "A1PA6795UKMFR9", profileId: "621908700055600" },
  FR: { id: "A13V1IB3VIYZZH", profileId: "1704713640776262" },
  IT: { id: "APJ6JRA9NG5V4", profileId: "3545924684988336" },
};
const COUNTRY = (process.env.COUNTRY ?? "ES").toUpperCase();
const MKT = MARKETPLACES[COUNTRY];
if (!MKT) throw new Error(`País no soportado: ${COUNTRY}`);
const PREFIX = process.env.ADS_PLAN_PREFIX ?? "PF";
const BRANDS = (process.env.ADS_BRANDS ?? "Rocking Gifts")
  .split(",")
  .map((b) => b.trim())
  .filter(Boolean);
const USE_TERMS = process.env.ADS_PLAN_TERMS !== "0";
/** Label of the AUTO campaigns of this plan ("Aprendizaje" keeps it apart from the PF AUTO already live). */
const AUTO_LABEL = process.env.ADS_PLAN_AUTO_LABEL ?? "";
const BUDGET = Number(process.env.ADS_PLAN_BUDGET ?? 8);
const MAX_PAGES = 200;
const isoDaysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

async function inventory(sp: SpApiClient): Promise<Map<string, { asin: string; fulfillable: number }>> {
  const out = new Map<string, { asin: string; fulfillable: number }>();
  let nextToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const res = await getInventorySummaries(sp, { marketplaceIds: [MKT.id], nextToken });
    for (const s of res.payload?.inventorySummaries ?? []) {
      const q = s.inventoryDetails?.fulfillableQuantity ?? 0;
      if (q > 0 && isFbaSku(s.sellerSku)) out.set(s.sellerSku, { asin: s.asin, fulfillable: q });
    }
    nextToken = res.pagination?.nextToken;
    if (!nextToken) return out;
  }
  throw new Error(`Inventario: más de ${MAX_PAGES} páginas`);
}

async function families(sp: SpApiClient, asins: string[]): Promise<Map<string, { family: string; brand: string | null }>> {
  const out = new Map<string, { family: string; brand: string | null }>();
  for (const asin of asins) {
    try {
      const item = await getCatalogItem(sp, { asin, marketplaceIds: [env.marketplaceIds[0]] });
      const summary = item.summaries?.[0];
      out.set(asin, {
        family: item.salesRanks?.[0]?.displayGroupRanks?.[0]?.title ?? summary?.browseClassification?.displayName ?? "Varios",
        brand: summary?.brand ?? null,
      });
    } catch {
      out.set(asin, { family: "Varios", brand: null });
    }
  }
  return out;
}

async function main(): Promise<void> {
  const auditFile = path.resolve(process.cwd(), `data/audit-fba-no-ads/${COUNTRY}.json`);
  const audit = JSON.parse(await fs.readFile(auditFile, "utf8")) as { missing: Array<{ asin: string; skus: string[] }> };
  const orphans = new Map<string, Set<string>>();
  for (const m of audit.missing) orphans.set(m.asin.toUpperCase(), new Set(m.skus));
  const orphanSkus = new Set([...orphans.values()].flatMap((s) => [...s]));
  console.log(`Huérfanos ${COUNTRY}: ${orphans.size} ASIN / ${orphanSkus.size} SKU`);

  const store: AdsReportStore =
    env.supabase.url && env.supabase.serviceRoleKey
      ? createSupabaseAdsReportStore(env.supabase.url, env.supabase.serviceRoleKey)
      : createFileAdsReportStore(path.resolve(process.cwd(), "data/ads-reports"));
  const sp = new SpApiClient({ credentials: env.spApi });
  const pricing = new PricingService(sp, MKT.id, env.sellerId);
  const sources = spApiContextSources(sp, MKT.id, env.sellerId);

  const [allStock, products, terms, campaigns] = await Promise.all([
    inventory(sp),
    store.load<AdvertisedProductReportRow>(MKT.profileId, "advertisedProducts"),
    store.load<SearchTermReportRow>(MKT.profileId, "searchTerms"),
    store.readSnapshot<{ rows: Array<{ campaignId: string; campaignName: string; campaignStatus: string }> }>(`ads:report:campaigns:${MKT.profileId}`),
  ]);
  if (!products || !terms) throw new Error("Faltan informes de Ads en el store");

  const stock = new Map([...allStock].filter(([sku]) => orphanSkus.has(sku)));
  console.log(`SKU FBA con stock que son huérfanos: ${stock.size}`);

  const rows = products.rows;
  const history = new Map<string, { clicks: number; sameSkuSales: number; sameSkuUnits: number; spend: number }>();
  for (const r of rows) {
    const sku = String(r.advertisedSku ?? "");
    const h = history.get(sku) ?? { clicks: 0, sameSkuSales: 0, sameSkuUnits: 0, spend: 0 };
    history.set(sku, {
      clicks: h.clicks + num(r.clicks),
      sameSkuSales: h.sameSkuSales + num(r.attributedSalesSameSku7d),
      sameSkuUnits: h.sameSkuUnits + num(r.unitsSoldSameSku7d),
      spend: h.spend + num(r.cost),
    });
  }
  const clicks = rows.reduce((a, r) => a + num(r.clicks), 0);
  const accountCvr = clicks > 0 ? rows.reduce((a, r) => a + num(r.purchases7d), 0) / clicks : 0.02;

  const sales = new SalesService(sp, env.marketplaceIds);
  const now = new Date().toISOString();
  const [u30, u90] = await Promise.all([sales.getSkuUnitsByChannel(isoDaysAgo(30), now), sales.getSkuUnitsByChannel(isoDaysAgo(90), now)]);
  const channel = salesChannelFor(COUNTRY) ?? "";

  const catalog = await families(sp, [...new Set([...stock.values()].map((s) => s.asin))]);

  const candidates: PlanCandidate[] = [];
  const margins = [];
  let done = 0;
  for (const [sku, { asin, fulfillable }] of stock) {
    let price: number | null = null;
    let feesTotal: number | null = null;
    let landedCost: number | null = null;
    try {
      const m = await pricing.getUnitMargin(sku, { fulfilled: "amazon" });
      price = m.price;
      feesTotal = m.fees.total;
      landedCost = m.landedCost;
    } catch {
      /* sin oferta en este marketplace: queda excluido por precio */
    }
    const buyBox = price === null ? null : await sources.buyBox(asin).catch(() => null);
    const ctx = buildSkuContext({
      sku,
      asin,
      fulfillable,
      units30: u30[channel]?.[sku]?.units ?? 0,
      units90: u90[channel]?.[sku]?.units ?? 0,
      returned90: u90[channel]?.[sku]?.returnedUnits ?? 0,
      buyBox,
    });
    const margin = { sku, price, feesTotal, landedCost, vatRate: VAT_BY_COUNTRY[COUNTRY] ?? null };
    margins.push(margin);
    const raw = unitProfitBeforeAds(margin);
    const unitProfit = raw === null ? null : Math.round(raw * (1 - (ctx.returnRate ?? 0)) * 100) / 100;
    candidates.push({
      sku,
      asin,
      family: catalog.get(asin)?.family ?? "Varios",
      brand: catalog.get(asin)?.brand ?? null,
      price,
      unitProfit,
      breakEvenAcos: unitProfit !== null && price ? Math.round((Math.max(0, unitProfit) / price) * 10_000) / 100 : null,
      alpha: ctx.alpha,
      flags: ctx.flags as ContextFlag[],
      clicks: history.get(sku)?.clicks ?? 0,
      sameSkuSales: history.get(sku)?.sameSkuSales ?? 0,
      sameSkuUnits: history.get(sku)?.sameSkuUnits ?? 0,
      spend: history.get(sku)?.spend ?? 0,
      fulfillment: "FBA",
    });
    done += 1;
    if (done % 20 === 0) console.log(`  ${done}/${stock.size} SKU evaluados`);
  }

  const enabled = (campaigns?.rows ?? []).filter((c) => c.campaignStatus === "ENABLED" && !c.campaignName.startsWith(`${PREFIX} |`));
  const input: PlanInput = {
    country: COUNTRY,
    prefix: PREFIX,
    dailyBudget: Number.isFinite(BUDGET) && BUDGET > 0 ? BUDGET : 8,
    accountCvr,
    candidates,
    terms: USE_TERMS ? convertingTermSeeds(terms.rows, rows, margins) : [],
    autoMultipliers: USE_TERMS ? autoTargetingMultipliers(terms.rows) : {},
    brandNames: BRANDS,
    oldEnabledCampaigns: enabled.map((c) => ({ campaignId: c.campaignId, name: c.campaignName })),
  };
  const plan = buildCampaignPlan(input);
  if (AUTO_LABEL) {
    for (const c of plan.campaigns) {
      const parts = c.name.split(" | ");
      if (c.targetingType === "AUTO" && parts.length === 4) c.name = `${parts[0]} | ${parts[1]} | AUTO | ${AUTO_LABEL}`;
    }
  }
  // La spec comparte nombre de AUTO entre familias desbordadas; Amazon exige nombres únicos.
  const seen = new Map<string, number>();
  for (const c of plan.campaigns) {
    const n = seen.get(c.name) ?? 0;
    seen.set(c.name, n + 1);
    if (n > 0) c.name = `${c.name} ${n + 1}`;
  }
  const md = renderCampaignPlan(plan);
  const date = new Date().toISOString().slice(0, 10);
  const base = path.resolve(process.cwd(), `data/ads-plan-fba-sin-ads-${COUNTRY}-${date}`);
  await fs.writeFile(`${base}.json`, JSON.stringify({ ...plan, profileId: MKT.profileId, generatedAt: new Date().toISOString(), reportWindow: { start: products.startDate, end: products.endDate } }, null, 2));
  await fs.writeFile(`${base}.md`, `# Plan Ads · ASIN con stock FBA sin campaña activa · ${COUNTRY}\n\n_Read-only: nada creado en Amazon. Informe de Ads ${products.startDate} → ${products.endDate}, generado ${products.generatedAt}._\n\n${md}\n`);
  console.log(`\n${md}`);
  console.log(`\nPlan en ${base}.md`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

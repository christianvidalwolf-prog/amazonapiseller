/**
 * Escalado ES hacia el tope de 42 €/día, solo con ACoS < 20% (spec advertising §3: puja máx +20% por iteración).
 *   npx tsx scripts/scale-es-winners.ts          # simulacro
 *   DRY=0 npx tsx scripts/scale-es-winners.ts    # aplica y escribe en el Change Log
 *
 * Basado en la ventana 2026-09-24 → 2026-10-23 (informes del 26-10):
 *  - BINGO (B0FX2ZVG3F): ACoS ads 11,8% con 118 clics → presupuesto + pujas (+20%).
 *  - Ad groups < 20% en campañas mixtas: Hogar/cocina 349696781486654 (9,8%), Varios 467308464675166 (10,4%),
 *    ASIN 187199524957098 (5,4%) → pujas de SUS cláusulas +20%. El resto de ad groups no se toca.
 *  - Presupuestos de campañas con ACoS > 25% o sin ventas → recorte (financia el escalado).
 *  - SP-40973-* (8 €/día dormidas sobre FBA agotado) → PAUSA (al reponer FBA, campañas nuevas por el flujo estándar).
 */
import fs from "node:fs";
import path from "node:path";
import { AdsApiClient } from "../src/ads/adsClient";
import { env } from "../src/config/env";
import { createFileAdsReportStore } from "../src/modules/advertising/adsReports.store";
import { addDays, appendEntry, changelogKey, REVIEW_AFTER_DAYS, type ChangeLogEntry } from "../src/modules/advertising/changelog";

const DRY = process.env.DRY !== "0";
const PROFILE = "762549976728574";
const COUNTRY = "ES";
const MAX_BID = 1.5;
const isEnabled = (s: string | undefined) => (s ?? "").toUpperCase() === "ENABLED";
const up20 = (b: number) => Math.min(MAX_BID, Math.round(b * 1.2 * 100) / 100);

const MT = {
  campaign: "application/vnd.spCampaign.v3+json",
  keyword: "application/vnd.spKeyword.v3+json",
  target: "application/vnd.spTargetingClause.v3+json",
} as const;

interface Log { action: string; entity: string; detail: string }
const log: Log[] = [];

async function main(): Promise<void> {
  const ads = new AdsApiClient(env.adsApi);
  const w = ads.writer(PROFILE);
  const store = createFileAdsReportStore(path.resolve(process.cwd(), "data/ads-reports"));

  const camps = await ads.listSponsoredProductsCampaigns(PROFILE);
  const byName = new Map(camps.map((c) => [c.name, c]));
  const need = (name: string) => {
    const c = byName.get(name);
    if (!c) throw new Error(`No existe la campaña ${name}`);
    return c;
  };

  // ── 1. Presupuestos (BINGO sube, campañas ardientes recortan; total activo = 42 €/día) ──
  const budgets: Array<[string, number]> = [
    ["PF | ES | BINGO | MANUAL | EXACTA", 15],
    ["PF | ES | BINGO | AUTO", 9.5],
    ["PF | ES | BINGO | MANUAL | ASIN", 3],
    ["PF | ES | AUTO | Hogar y cocina", 4],
    ["PF | ES | AUTO | Varios", 2.5],
    ["PF | ES | MANUAL | EXACTA", 1],
    ["PF | ES | AUTO | Salud y cuidado personal", 1],
  ];
  const budgetMap = new Map(budgets);
  const budgetUpdates = budgets.map(([name, budget]) => ({ campaignId: need(name).campaignId, budget: { budgetType: "DAILY", budget } }));
  const toPause = camps.filter((c) => c.name.startsWith("SP-40973") && isEnabled(c.state)).map((c) => ({ campaignId: c.campaignId, state: "PAUSED", name: c.name }));
  const totalAfter = camps
    .filter((c) => isEnabled(c.state) && !c.name.startsWith("SP-40973"))
    .map((c) => budgetMap.get(c.name) ?? Number((c as { dailyBudget?: number }).dailyBudget ?? 0))
    .reduce((a, b) => a + b, 0);
  if (Math.abs(totalAfter - 42) > 0.01) throw new Error(`El total tras cambios sería ${totalAfter} €/día, esperado 42`);

  console.log(`${DRY ? "SIMULACRO" : "APLICANDO"} — presupuesto total activo tras cambios: ${totalAfter.toFixed(2)} €/día`);
  for (const [name, b] of budgets) console.log(`  presupuesto ${name} → ${b} €/día`);
  for (const p of toPause) console.log(`  PAUSAR campaña ${p.campaignId} (${p.name})`);

  // ── 2. Pujas de keywords BINGO EXACTA: +20% ──
  const kwList = await w.post<{ keywords?: Array<{ keywordId: string; keywordText: string; bid: number; state: string }> }>(
    "/sp/keywords/list", MT.keyword,
    { campaignIdFilter: { include: [need("PF | ES | BINGO | MANUAL | EXACTA").campaignId] }, maxResults: 100 }
  );
  const kwUpdates = (kwList.keywords ?? []).filter((k) => isEnabled(k.state) && k.bid < MAX_BID)
    .map((k) => ({ keywordId: k.keywordId, keywordText: k.keywordText, bid: up20(k.bid) }));
  for (const k of kwUpdates) console.log(`  puja keyword "${k.keywordText}" → ${k.bid} €`);

  // ── 3. Targets +20% SOLO de los ad groups con ACoS < 20% demostrado (30d) ──
  const winnerAdGroups: Array<{ campaign: string; adGroupId: string; scope: "auto" | "product" }> = [
    { campaign: "PF | ES | BINGO | AUTO", adGroupId: "", scope: "auto" }, // resuelto por campaña (único grupo)
    { campaign: "PF | ES | BINGO | MANUAL | ASIN", adGroupId: "", scope: "product" },
    { campaign: "PF | ES | AUTO | Hogar y cocina", adGroupId: "349696781486654", scope: "auto" },
    { campaign: "PF | ES | AUTO | Varios", adGroupId: "467308464675166", scope: "auto" },
    { campaign: "PF | ES | MANUAL | ASIN", adGroupId: "187199524957098", scope: "product" },
  ];
  const targetUpdates: Array<{ targetId: string; bid: number; label: string }> = [];
  for (const { campaign, adGroupId, scope } of winnerAdGroups) {
    const campaignId = need(campaign).campaignId;
    const filter: Record<string, unknown> = { campaignIdFilter: { include: [campaignId] } };
    if (adGroupId) filter.adGroupIdFilter = { include: [adGroupId] };
    const res = await w.post<{ targetingClauses?: Array<{ targetId: string; bid: number; state: string; expressionType?: string; expression?: Array<{ type: string; value?: string }> }> }>(
      "/sp/targets/list", MT.target, { ...filter, maxResults: 100 }
    );
    for (const t of res.targetingClauses ?? []) {
      if (!isEnabled(t.state) || !t.bid) continue;
      const exprType = t.expression?.[0]?.type ?? t.expressionType ?? "";
      const isProduct = exprType === "ASIN_SAME_AS";
      const isAuto = ["QUERY_HIGH_REL_MATCHES", "QUERY_BROAD_REL_MATCHES", "ASIN_SUBSTITUTE_RELATED"].includes(exprType);
      const qualifies = scope === "product" ? isProduct : isAuto;
      if (!qualifies) continue;
      const nb = up20(t.bid);
      if (nb === t.bid) continue;
      targetUpdates.push({ targetId: t.targetId, bid: nb, label: `${campaign}${adGroupId ? ` › ${adGroupId}` : ""} · ${exprType}${t.expression?.[0]?.value ? ` (${t.expression[0].value})` : ""} ${t.bid} → ${nb} €` });
    }
  }
  for (const t of targetUpdates) console.log(`  puja target ${t.label}`);

  if (DRY) {
    console.log(`\nSimulacro: ${budgetUpdates.length} presupuestos, ${toPause.length} pausas, ${kwUpdates.length} pujas de keyword, ${targetUpdates.length} pujas de target. Nada enviado.`);
    return;
  }

  // ── 4. Aplicar ──
  if (budgetUpdates.length) await w.put("/sp/campaigns", MT.campaign, { campaigns: budgetUpdates });
  log.push({ action: "presupuestos", entity: "ES campañas", detail: budgetUpdates.map((b) => `${b.campaignId}→${b.budget.budget}`).join(", ") });
  if (toPause.length) await w.put("/sp/campaigns", MT.campaign, { campaigns: toPause.map(({ campaignId, state }) => ({ campaignId, state })) });
  log.push({ action: "pausa", entity: "SP-40973-*", detail: `${toPause.length} campañas (dormidas sobre FBA agotado)` });
  if (kwUpdates.length) await w.put("/sp/keywords", MT.keyword, { keywords: kwUpdates.map(({ keywordId, bid }) => ({ keywordId, bid })) });
  if (targetUpdates.length) await w.put("/sp/targets", MT.target, { targetingClauses: targetUpdates.map(({ targetId, bid }) => ({ targetId, bid })) });
  console.log(`OK: ${budgetUpdates.length} presupuestos, ${toPause.length} pausas, ${kwUpdates.length} keywords, ${targetUpdates.length} targets`);

  // ── 5. Change Log ──
  const now = new Date().toISOString();
  const entries: ChangeLogEntry[] = [
    {
      entityId: `scale|${now}`,
      date: now, profileId: PROFILE, country: COUNTRY, entityType: "CAMPAIGN_BUDGET_BID",
      text: "Escalado a tope 42 €/día: BINGO (ACoS 11,8%) 14→27,5 €/día y pujas +20%; recortes en campañas >25% o sin ventas; SP-40973 en pausa (FBA agotado)",
      action: "applied",
      oldValue: "tope 42 €/día (8 € inactivos), gasto real ~18 €/día",
      newValue: "tope 42 €/día alcanzable; pujas ganadoras +20% (techo 1,50 €)",
      baselineMetric: "30d: BINGO 22,91 € / 194,42 € (ACoS 11,8%); adGroups ganadores 9,8% / 10,4% / 5,4%; Hogar 31,9%; EXACTA 7,78 € sin venta",
      reviewDate: addDays(now, REVIEW_AFTER_DAYS),
      reason: `Límite espec. +20% por puja respetado; ${kwUpdates.length} keywords y ${targetUpdates.length} targets escalados solo en ad groups con ACoS<20%`,
    },
  ];
  const existing = (await store.readSnapshot<ChangeLogEntry[]>(changelogKey(PROFILE))) ?? [];
  await store.writeSnapshot(changelogKey(PROFILE), appendEntry(existing, ...entries));
  fs.writeFileSync(path.resolve(process.cwd(), `data/scale-es-winners-${now.slice(0, 10)}.json`), JSON.stringify({ budgets, toPause, kwUpdates, targetUpdates }, null, 1));
  console.log("Change Log actualizado");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});

/**
 * Daily step of the winners accelerator (spec advertising §19) inside `ads:daily`: top-of-search
 * adjustments, budgets and expansion to other countries. Rules live in accelerator.ts; the bid
 * boost is applied by the regulator. State: `ads:accelerator:<profileId>`.
 */
import type { AdvertisedProductReportRow, CampaignReportRow, PlacementReportRow } from "../../src/ads/reportTypes";
import { BUDGET_GROWTH_CAP, expansionCandidates, expansionLimit, type Performance, planBudgets, planPlacements, type StarProduct, TOP_COOLDOWN_DAYS } from "../../src/modules/advertising/accelerator";
import { addDays, type ChangeLogEntry } from "../../src/modules/advertising/changelog";
import { addCoverageAds, listAll, MT, type StructureAction, type StructureContext } from "./ads-structure";

const TOP = "PLACEMENT_TOP";
const COOLDOWN_DAYS = 7;
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const stateKey = (profileId: string) => `ads:accelerator:${profileId}`;
const euro = (n: number) => `${n.toFixed(2)} €/día`;

interface AcceleratorState {
  /** Total daily budget of the country when the accelerator first ran: base of its growth cap. */
  budgetBase?: number;
  /** Top-of-search adjustment each campaign had before its first raise. */
  topBase?: Record<string, number>;
}

export interface LiveCampaign {
  campaignId: string;
  name: string;
  state: string;
  startDate?: string;
  budget?: { budget?: number };
  dynamicBidding?: { strategy?: string; placementBidding?: Array<{ placement: string; percentage: number }> };
}

export const topPctOf = (c: LiveCampaign | undefined): number => num(c?.dynamicBidding?.placementBidding?.find((p) => p.placement === TOP)?.percentage);

export const listLiveCampaigns = (ctx: Pick<StructureContext, "w">, ids: string[]): Promise<LiveCampaign[]> =>
  listAll<LiveCampaign>(ctx.w, "/sp/campaigns/list", MT.campaign, "campaigns", { campaignIdFilter: { include: ids }, stateFilter: { include: ["ENABLED"] } });

function sumBy<T extends { cost?: unknown; sales7d?: unknown; purchases7d?: unknown; clicks?: unknown }>(rows: T[], keyOf: (r: T) => string): Map<string, Performance> {
  const out = new Map<string, Performance>();
  for (const r of rows) {
    const p = out.get(keyOf(r)) ?? { spend: 0, sales: 0, orders: 0, clicks: 0 };
    out.set(keyOf(r), { spend: p.spend + num(r.cost), sales: p.sales + num(r.sales7d), orders: p.orders + num(r.purchases7d), clicks: p.clicks + num(r.clicks) });
  }
  return out;
}

export interface AcceleratorContext extends StructureContext {
  cc: string;
  prefix: string;
  live: LiveCampaign[];
  countryAcos: number | null;
  changelog: ChangeLogEntry[];
  /** Every country's profile, to find the star products of the others. */
  profiles: Array<{ profileId: string; country: string }>;
  stockOf: (skus: Array<{ sku: string; fba: boolean }>) => Promise<(sku: string, fba: boolean) => number | null>;
  isFba: (sku: string) => boolean;
  buyBox: (asin: string) => Promise<boolean | null>;
}

/** Updates campaigns and returns the ids Amazon accepted, with the error text of the others. */
async function putCampaigns(ctx: StructureContext, campaigns: Array<Record<string, unknown> & { campaignId: string }>): Promise<Map<string, string | null>> {
  const accepted = new Map<string, string | null>(campaigns.map((c) => [c.campaignId, null]));
  if (!ctx.apply || !campaigns.length) return accepted;
  const res = await ctx.w.put<{ campaigns?: { error?: Array<{ index: number; errors?: unknown }> } }>("/sp/campaigns", MT.campaign, { campaigns });
  for (const e of res?.campaigns?.error ?? []) accepted.set(campaigns[e.index]?.campaignId ?? "", JSON.stringify(e.errors ?? "error").slice(0, 200));
  return accepted;
}

const changedSince = (log: ChangeLogEntry[], entityId: string, days: number) => {
  const from = addDays(new Date().toISOString(), -days);
  return log.some((e) => e.entityId === entityId && e.action === "applied" && e.date > from);
};

async function acceleratePlacements(ctx: AcceleratorContext, state: AcceleratorState): Promise<{ actions: StructureAction[]; topBase: Record<string, number>; topPct: Map<string, number> }> {
  const topBase = { ...(state.topBase ?? {}) };
  const rows = (await ctx.store.load<PlacementReportRow>(ctx.profileId, "placements"))?.rows ?? [];
  const top = sumBy(rows.filter((r) => String(r.placementClassification ?? "").startsWith("Top of Search")), (r) => String(r.campaignId));
  const plan = planPlacements(
    ctx.live.filter((c) => top.has(String(c.campaignId))).map((c) => ({
      campaignId: String(c.campaignId),
      name: c.name,
      topPct: topPctOf(c),
      top: top.get(String(c.campaignId)) as Performance,
      recentlyChanged: changedSince(ctx.changelog, `top:${c.campaignId}`, TOP_COOLDOWN_DAYS),
      basePct: topBase[String(c.campaignId)],
    })),
    ctx.countryAcos
  );
  const byId = new Map(ctx.live.map((c) => [String(c.campaignId), c]));
  const results = await putCampaigns(ctx, plan.map((p) => {
    const bidding = byId.get(p.campaignId)?.dynamicBidding;
    const others = (bidding?.placementBidding ?? []).filter((x) => x.placement !== TOP);
    return { campaignId: p.campaignId, dynamicBidding: { strategy: bidding?.strategy ?? "LEGACY_FOR_SALES", placementBidding: [...others, { placement: TOP, percentage: p.newPct }] } };
  }));
  const actions = plan.map((p): StructureAction => {
    const what = `Parte superior de búsqueda en ${p.name}: ${p.oldPct} % → ${p.newPct} %`;
    const error = results.get(p.campaignId);
    if (error) return { type: "Acelerador", what, why: `Amazon lo rechazó: ${error}` };
    if (topBase[p.campaignId] === undefined) topBase[p.campaignId] = p.oldPct;
    ctx.record(`top:${p.campaignId}`, "CAMPAIGN_PLACEMENT", p.name, `${p.oldPct} %`, `${p.newPct} %`, `Acelerador: ${p.reason}`, p.reason);
    return { type: "Acelerador", what, why: p.reason };
  });
  return { actions, topBase, topPct: new Map(plan.filter((p) => !results.get(p.campaignId)).map((p) => [p.campaignId, p.newPct])) };
}

async function accelerateBudgets(ctx: AcceleratorContext, budgetBase: number): Promise<StructureAction[]> {
  const report = await ctx.store.load<CampaignReportRow>(ctx.profileId, "campaigns");
  if (!report) return [];
  const perf = sumBy(report.rows, (r) => String(r.campaignId));
  const end = Date.parse(report.endDate);
  const daysOf = (start?: string) => Math.max(1, Math.round((end - Math.max(Date.parse(report.startDate), Date.parse(start ?? "") || 0)) / 86_400_000) + 1);
  const envCap = Number(process.env[`ADS_ACCELERATOR_BUDGET_${ctx.cc}`]);
  const cap = envCap > 0 ? envCap : budgetBase * BUDGET_GROWTH_CAP;
  const plan = planBudgets(
    ctx.live.map((c) => ({
      campaignId: String(c.campaignId),
      name: c.name,
      budget: num(c.budget?.budget),
      days: daysOf(c.startDate),
      ...(perf.get(String(c.campaignId)) ?? { spend: 0, sales: 0, orders: 0, clicks: 0 }),
      recentlyChanged: changedSince(ctx.changelog, `budget:${c.campaignId}`, COOLDOWN_DAYS),
    })),
    cap,
    ctx.countryAcos
  );
  const results = await putCampaigns(ctx, plan.map((p) => ({ campaignId: p.campaignId, budget: { budgetType: "DAILY", budget: p.newBudget } })));
  return plan.map((p): StructureAction => {
    const what = `Presupuesto de ${p.name}: ${euro(p.oldBudget)} → ${euro(p.newBudget)}`;
    const error = results.get(p.campaignId);
    if (error) return { type: "Acelerador", what, why: `Amazon lo rechazó: ${error}` };
    ctx.record(`budget:${p.campaignId}`, "CAMPAIGN_BUDGET", p.name, euro(p.oldBudget), euro(p.newBudget), `Acelerador: ${p.reason}`, p.reason);
    return { type: "Acelerador", what, why: p.reason };
  });
}

async function starProducts(ctx: AcceleratorContext): Promise<StarProduct[]> {
  const perCountry = await Promise.all(
    ctx.profiles.filter((p) => p.country !== ctx.cc).map(async ({ profileId, country }) => {
      const rows = (await ctx.store.load<AdvertisedProductReportRow>(profileId, "advertisedProducts"))?.rows ?? [];
      const asins = new Map(rows.map((r) => [String(r.advertisedSku ?? ""), String(r.advertisedAsin ?? "")]));
      return [...sumBy(rows, (r) => String(r.advertisedSku ?? ""))].map(([sku, p]) => ({ sku, asin: asins.get(sku) ?? "", country, ...p }));
    })
  );
  return perCountry.flat();
}

async function expandStars(ctx: AcceleratorContext): Promise<StructureAction[]> {
  const advertised = { skus: new Set(ctx.productAds.map((a) => a.sku)), asins: new Set(ctx.productAds.flatMap((a) => (a.asin ? [a.asin] : []))) };
  const candidates = expansionCandidates(await starProducts(ctx), ctx.cc, advertised);
  if (!candidates.length) return [];
  const stockOf = await ctx.stockOf(candidates.map((c) => ({ sku: c.sku, fba: ctx.isFba(c.sku) })));
  const limit = expansionLimit(ctx.countryAcos);
  const picks: Array<{ sku: string; asin: string; reason: string; baseline: string }> = [];
  for (const c of candidates) {
    if (picks.length >= limit) break;
    if ((stockOf(c.sku, ctx.isFba(c.sku)) ?? 0) <= 0) continue;
    // Holding the Buy Box also proves that the offer is live in this country.
    if ((await ctx.buyBox(c.asin).catch(() => null)) !== true) continue;
    const acos = ((c.spend / c.sales) * 100).toFixed(1);
    picks.push({ sku: c.sku, asin: c.asin, reason: `Acelerador: ganador en ${c.country} (ACoS ${acos} %, ${c.orders} pedidos), con stock y Buy Box aquí y sin anuncio`, baseline: `${c.country}: ${c.sales.toFixed(0)} € con ACoS ${acos} %` });
  }
  return addCoverageAds(ctx, picks);
}

/** Runs the three campaign-level levers. One failing lever does not stop the others. */
export async function runAccelerator(ctx: AcceleratorContext): Promise<{ actions: StructureAction[]; topPct: Map<string, number>; errors: string[] }> {
  const state = (await ctx.store.readSnapshot<AcceleratorState>(stateKey(ctx.profileId))) ?? {};
  const budgetBase = state.budgetBase ?? ctx.live.reduce((a, c) => a + num(c.budget?.budget), 0);
  const errors: string[] = [];
  const attempt = async <T>(label: string, run: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await run();
    } catch (err) {
      errors.push(`Acelerador (${label}): ${err instanceof Error ? err.message : String(err)}`);
      return fallback;
    }
  };
  const placements = await attempt("parte superior", () => acceleratePlacements(ctx, state), { actions: [], topBase: state.topBase ?? {}, topPct: new Map<string, number>() });
  if (ctx.apply) await ctx.store.writeSnapshot(stateKey(ctx.profileId), { budgetBase, topBase: placements.topBase });
  const budgets = await attempt("presupuesto", () => accelerateBudgets(ctx, budgetBase), []);
  const expansion = await attempt("otros países", () => expandStars(ctx), []);
  return { actions: [...placements.actions, ...budgets, ...expansion], topPct: placements.topPct, errors };
}

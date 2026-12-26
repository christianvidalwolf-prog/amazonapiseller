/**
 * Winners accelerator (spec advertising §19): every day, whatever works exceptionally well
 * (ACoS < 10 % over 30 days) gets more traffic through four levers:
 *  1. Bid: +25 % every 3 days (`boostFor`, applied inside the regulator).
 *  2. Top of search: +15 points every 7 days in campaigns whose top placement is a star.
 *  3. Budget: +30 % every 7 days in star campaigns that already use ≥ 70 % of theirs.
 *  4. Other countries: a star product gets an ad where it has none yet.
 * The brake is what a click is worth, not a fixed bid: revenue per click × target ACoS, with the
 * revenue discounted when there are few orders. Reports lag ~3 days, so that ceiling (known today)
 * is what keeps repeated raises safe. Pure: facts in, decisions out.
 */

export const STAR_ACOS = 10;
export const STAR_MIN_ORDERS = 2;
export const BOOST_STEP = 0.25;
export const BOOST_COOLDOWN_DAYS = 3;
const BOOST_MAX_BID = 1.5;
/** Country ACoS limits: above the first boosts are halved, above the second there are none. */
const COUNTRY_LIMIT_ACOS = 25;
const COUNTRY_BRAKE_ACOS = 35;

export const TOP_MIN_ORDERS = 5;
export const TOP_STEP = 15;
export const TOP_MAX = 100;
export const TOP_COOLDOWN_DAYS = 7;

export const BUDGET_MIN_ORDERS = 3;
export const BUDGET_MIN_USE = 0.7;
export const BUDGET_STEP = 0.3;
/** The accelerator never takes a country's total daily budget above this multiple of its first-run total. */
export const BUDGET_GROWTH_CAP = 1.5;

export const EXPAND_MIN_ORDERS = 3;
export const EXPAND_PER_DAY = 3;

const DEFAULT_TARGET_ACOS = 22;
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface Performance {
  spend: number;
  sales: number;
  orders: number;
  clicks: number;
}

export const acosOf = (p: Pick<Performance, "spend" | "sales">): number | null => (p.sales > 0 ? (p.spend / p.sales) * 100 : null);

export function isStar(p: Performance, minOrders = STAR_MIN_ORDERS): boolean {
  const acos = acosOf(p);
  return acos !== null && acos < STAR_ACOS && p.orders >= minOrders;
}

/** Highest CPC that still meets the target ACoS; n orders count as n/(n+1) of their revenue. */
export function sustainableCpc(p: Performance, targetAcos = DEFAULT_TARGET_ACOS): number {
  if (p.clicks <= 0 || p.orders <= 0) return 0;
  return ((p.sales * (p.orders / (p.orders + 1))) / p.clicks) * (targetAcos / 100);
}

export interface BoostEntity extends Performance {
  bid: number;
  targetAcos?: number;
  /** Top-of-search adjustment of its campaign (%): the real CPC can reach bid × (1 + topPct / 100). */
  topPct?: number;
}

export const bidCeiling = (e: BoostEntity): number =>
  Math.floor(Math.min(BOOST_MAX_BID, sustainableCpc(e, e.targetAcos) / (1 + (e.topPct ?? 0) / 100)) * 100) / 100;

/** New bid of a star, or null when it is not a star, is at its ceiling or the country brake is on. */
export function boostFor(e: BoostEntity, countryAcos: number | null): { bid: number; why: string } | null {
  if (!isStar(e) || (countryAcos !== null && countryAcos > COUNTRY_BRAKE_ACOS)) return null;
  const step = countryAcos !== null && countryAcos > COUNTRY_LIMIT_ACOS ? BOOST_STEP / 2 : BOOST_STEP;
  const ceiling = bidCeiling(e);
  const bid = round2(Math.min(ceiling, e.bid * (1 + step)));
  if (bid <= e.bid) return null;
  return { bid, why: `acelerador: ACoS ${round2(acosOf(e) ?? 0)} % con ${e.orders} pedidos → +${Math.round((bid / e.bid - 1) * 100)} % (techo rentable ${ceiling.toFixed(2)} €)` };
}

export interface PlacementCampaign {
  campaignId: string;
  name: string;
  topPct: number;
  /** Performance at top of search only. */
  top: Performance;
  recentlyChanged: boolean;
  /** Adjustment before the accelerator first raised it; undefined if it never did. */
  basePct?: number;
}

export interface PlacementChange {
  campaignId: string;
  name: string;
  oldPct: number;
  newPct: number;
  reason: string;
}

/** Raises the top-of-search adjustment of stars, and takes back its own raises when they stop paying. */
export function planPlacements(campaigns: PlacementCampaign[], countryAcos: number | null, targetAcos = DEFAULT_TARGET_ACOS): PlacementChange[] {
  const braked = countryAcos !== null && countryAcos > COUNTRY_BRAKE_ACOS;
  return campaigns.flatMap((c): PlacementChange[] => {
    if (c.recentlyChanged) return [];
    const acos = acosOf(c.top);
    if (c.basePct !== undefined && c.topPct > c.basePct && c.top.clicks > 0 && (acos === null || acos > targetAcos)) {
      const newPct = Math.max(c.basePct, c.topPct - TOP_STEP);
      return [{ campaignId: c.campaignId, name: c.name, oldPct: c.topPct, newPct, reason: `la parte superior ya no rinde (${acos === null ? "sin ventas" : `ACoS ${round2(acos)} %`}): se deshace la subida` }];
    }
    if (braked || !isStar(c.top, TOP_MIN_ORDERS)) return [];
    const cpc = c.top.spend / Math.max(1, c.top.clicks);
    if (cpc <= 0) return [];
    // The CPC at the top grows with (1 + pct): stop where it would pass the sustainable one.
    const affordable = Math.floor((sustainableCpc(c.top, targetAcos) / cpc) * (100 + c.topPct) - 100);
    const newPct = Math.min(TOP_MAX, affordable, c.topPct + TOP_STEP);
    if (newPct <= c.topPct) return [];
    return [{ campaignId: c.campaignId, name: c.name, oldPct: c.topPct, newPct, reason: `parte superior de búsqueda con ACoS ${round2(acos ?? 0)} % y ${c.top.orders} pedidos` }];
  });
}

export interface BudgetCampaign extends Performance {
  campaignId: string;
  name: string;
  budget: number;
  days: number;
  recentlyChanged: boolean;
}

export interface BudgetRaise {
  campaignId: string;
  name: string;
  oldBudget: number;
  newBudget: number;
  reason: string;
}

/** Star campaigns close to their budget get +30 %, best sellers first, while the country total stays under `cap`. */
export function planBudgets(campaigns: BudgetCampaign[], cap: number, countryAcos: number | null): BudgetRaise[] {
  if (countryAcos !== null && countryAcos > COUNTRY_LIMIT_ACOS) return [];
  const use = (c: BudgetCampaign) => (c.budget > 0 ? c.spend / Math.max(1, c.days) / c.budget : 0);
  const eligible = campaigns.filter((c) => !c.recentlyChanged && isStar(c, BUDGET_MIN_ORDERS) && use(c) >= BUDGET_MIN_USE).sort((a, b) => b.sales - a.sales);
  const start = { room: Math.max(0, cap - campaigns.reduce((a, c) => a + c.budget, 0)), raises: [] as BudgetRaise[] };
  return eligible.reduce((acc, c) => {
    const extra = Math.floor(Math.min(acc.room, c.budget * BUDGET_STEP) * 100) / 100;
    if (extra < 0.1) return acc;
    const raise = { campaignId: c.campaignId, name: c.name, oldBudget: c.budget, newBudget: round2(c.budget + extra), reason: `ACoS ${round2(acosOf(c) ?? 0)} % con ${c.orders} pedidos y usa ${Math.round(use(c) * 100)} % del presupuesto` };
    return { room: acc.room - extra, raises: [...acc.raises, raise] };
  }, start).raises;
}

export interface StarProduct extends Performance {
  sku: string;
  asin: string;
  country: string;
}

/** Star products of other countries with no ad (in any state) here, best sellers first, one per ASIN. */
export function expansionCandidates(stars: StarProduct[], country: string, advertised: { skus: Set<string>; asins: Set<string> }): StarProduct[] {
  const best = new Map<string, StarProduct>();
  for (const s of stars) {
    if (s.country === country || !s.asin || !isStar(s, EXPAND_MIN_ORDERS)) continue;
    if (advertised.skus.has(s.sku) || advertised.asins.has(s.asin)) continue;
    const prev = best.get(s.asin);
    if (!prev || s.sales > prev.sales) best.set(s.asin, s);
  }
  return [...best.values()].sort((a, b) => b.sales - a.sales);
}

export const expansionLimit = (countryAcos: number | null): number => (countryAcos !== null && countryAcos > COUNTRY_BRAKE_ACOS ? 1 : EXPAND_PER_DAY);

export interface StarRow {
  label: string;
  orders: number;
  sales: number;
  acos: number;
  bid: number;
  status: string;
}

/** The report's daily list of stars, with what happens to each bid today. */
export function starRows(entities: Array<BoostEntity & { id: string; label: string }>, newBids: Map<string, number>, cooling: Set<string>, countryAcos: number | null): StarRow[] {
  const status = (e: BoostEntity & { id: string }) => {
    const bid = newBids.get(e.id);
    if (bid !== undefined) return `puja a ${bid.toFixed(2)} €`;
    if (bidCeiling(e) <= e.bid) return "en su techo rentable";
    if (countryAcos !== null && countryAcos > COUNTRY_BRAKE_ACOS) return "sin subidas: freno del país";
    if (cooling.has(e.id)) return `puja cambiada hace menos de ${BOOST_COOLDOWN_DAYS} días, midiendo`;
    return "sin cambios";
  };
  return entities
    .filter((e) => isStar(e))
    .sort((a, b) => b.sales - a.sales)
    .map((e) => ({ label: e.label, orders: e.orders, sales: e.sales, acos: round2(acosOf(e) ?? 0), bid: e.bid, status: status(e) }));
}

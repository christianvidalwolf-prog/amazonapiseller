export type SalesMetric = "net" | "gross";

export interface SalesTotalsLike {
  totalRevenue: number;
  returnedRevenue?: number;
  netRevenue?: number;
  totalUnits: number;
  returnedUnits?: number;
  netUnits?: number;
  prevYearTotalRevenue?: number;
  prevYearReturnedRevenue?: number;
  prevYearNetRevenue?: number;
  prevYearTotalUnits?: number;
  prevYearReturnedUnits?: number;
  prevYearNetUnits?: number;
}

export interface SalesTotals {
  revenue: number;
  prevRevenue: number;
  revenuePct: number | null;
  units: number;
  prevUnits: number;
  unitsPct: number | null;
}

export function calcPctChange(curr: number, prev: number): number | null {
  return prev > 0 ? ((curr - prev) / prev) * 100 : null;
}

/** Revenue and units of a channel, and their change vs last year, all measured the same way (net or gross). */
export function salesTotals(s: SalesTotalsLike, metric: SalesMetric): SalesTotals {
  const net = metric === "net";
  const prevGross = s.prevYearTotalRevenue ?? 0;
  const prevGrossUnits = s.prevYearTotalUnits ?? 0;
  const revenue = net ? s.netRevenue ?? s.totalRevenue - (s.returnedRevenue ?? 0) : s.totalRevenue;
  const prevRevenue = net ? s.prevYearNetRevenue ?? prevGross - (s.prevYearReturnedRevenue ?? 0) : prevGross;
  const units = net ? s.netUnits ?? s.totalUnits - (s.returnedUnits ?? 0) : s.totalUnits;
  const prevUnits = net ? s.prevYearNetUnits ?? prevGrossUnits - (s.prevYearReturnedUnits ?? 0) : prevGrossUnits;
  return {
    revenue,
    prevRevenue,
    revenuePct: calcPctChange(revenue, prevRevenue),
    units,
    prevUnits,
    unitsPct: calcPctChange(units, prevUnits),
  };
}

/**
 * True when last year's Amazon returns were never loaded: Amazon sold last year and has returns this year,
 * but shows none for last year, whose net is then overstated for Amazon and for the global total.
 */
export function lacksPrevYearReturns(amazon: SalesTotalsLike | undefined, channel: string): boolean {
  const includesAmazon = channel === "ALL" || channel === "AMAZON_ALL" || channel.startsWith("Amazon.");
  if (!includesAmazon || !amazon) return false;
  return (amazon.prevYearTotalRevenue ?? 0) > 0 && (amazon.returnedRevenue ?? 0) > 0 && !amazon.prevYearReturnedRevenue;
}

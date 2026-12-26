export interface DailySalesLike {
  date: string;
  revenue: number;
  returnedRevenue?: number;
  netRevenue?: number;
  units: number;
  returnedUnits?: number;
  netUnits?: number;
  returnRatePct?: number | null;
  prevYearDate: string;
  prevYearRevenue: number;
  prevYearReturnedRevenue?: number;
  prevYearNetRevenue?: number;
  prevYearUnits: number;
  prevYearReturnedUnits?: number;
  prevYearNetUnits?: number;
  revenueDiff: number;
  revenueGrowthPct: number | null;
  unitsDiff: number;
  unitsGrowthPct: number | null;
}

export interface WeeklySalesLike {
  weekStart: string;
  weekEnd: string;
  revenue: number;
  returnedRevenue?: number;
  netRevenue?: number;
  units: number;
  returnedUnits?: number;
  netUnits?: number;
  orders: number;
  returnsCount?: number;
  prevYearRevenue: number;
  prevYearReturnedRevenue?: number;
  prevYearNetRevenue?: number;
  prevYearUnits: number;
  prevYearReturnedUnits?: number;
  prevYearNetUnits?: number;
  revenueGrowthPct: number | null;
}

export interface SalesSummarySliceable {
  totalRevenue: number;
  returnedRevenue?: number;
  netRevenue?: number;
  productRevenue?: number;
  shippingRevenue?: number;
  productTax?: number;
  shippingTax?: number;
  promotions?: number;
  customerReimbursements?: number;
  totalUnits: number;
  returnedUnits?: number;
  netUnits?: number;
  returnRateUnits?: number | null;
  returnRateRevenue?: number | null;
  uniqueOrders: number;
  orderLines: number;
  returnsCount?: number;
  prevYearTotalRevenue?: number;
  prevYearReturnedRevenue?: number;
  prevYearNetRevenue?: number;
  prevYearTotalUnits?: number;
  prevYearReturnedUnits?: number;
  prevYearNetUnits?: number;
  revenueGrowthYoY?: number | null;
  unitsGrowthYoY?: number | null;
  hasPreviousYearData?: boolean;
  byChannel: Array<{ channel: string; revenue: number; returnedRevenue?: number; netRevenue?: number }>;
  byFulfillment: Array<{ channel: string; units: number }>;
  byDay: DailySalesLike[];
  byWeek: WeeklySalesLike[];
  topProducts: Array<{
    sku: string;
    name: string;
    units: number;
    returnedUnits?: number;
    netUnits?: number;
    revenue: number;
    returnedRevenue?: number;
    netRevenue?: number;
    returnRatePct?: number | null;
  }>;
  returnsByReason?: Array<{
    reason: string;
    label: string;
    count: number;
    units: number;
    revenue: number;
  }>;
}

export interface SalesReportSliceable<T extends SalesSummarySliceable = SalesSummarySliceable> {
  availableChannels: string[];
  summaries: Record<string, T>;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r1 = (n: number) => Math.round(n * 10) / 10;

function mondayOfWeekUtc(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDaysUtc(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function rebuildWeeks(days: DailySalesLike[]): WeeklySalesLike[] {
  const map = new Map<
    string,
    {
      revenue: number;
      returnedRevenue: number;
      units: number;
      returnedUnits: number;
      prevYearRevenue: number;
      prevYearReturnedRevenue: number;
      prevYearUnits: number;
      prevYearReturnedUnits: number;
    }
  >();

  for (const d of days) {
    const ws = mondayOfWeekUtc(d.date);
    const cur = map.get(ws) ?? {
      revenue: 0,
      returnedRevenue: 0,
      units: 0,
      returnedUnits: 0,
      prevYearRevenue: 0,
      prevYearReturnedRevenue: 0,
      prevYearUnits: 0,
      prevYearReturnedUnits: 0,
    };
    cur.revenue += d.revenue;
    cur.returnedRevenue += d.returnedRevenue ?? 0;
    cur.units += d.units;
    cur.returnedUnits += d.returnedUnits ?? 0;
    cur.prevYearRevenue += d.prevYearRevenue ?? 0;
    cur.prevYearReturnedRevenue += d.prevYearReturnedRevenue ?? 0;
    cur.prevYearUnits += d.prevYearUnits ?? 0;
    cur.prevYearReturnedUnits += d.prevYearReturnedUnits ?? 0;
    map.set(ws, cur);
  }

  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, agg]) => {
      const netRevenue = r2(agg.revenue - agg.returnedRevenue);
      const prevYearNetRevenue = r2(agg.prevYearRevenue - agg.prevYearReturnedRevenue);
      return {
        weekStart,
        weekEnd: addDaysUtc(weekStart, 6),
        revenue: r2(agg.revenue),
        returnedRevenue: r2(agg.returnedRevenue),
        netRevenue,
        units: agg.units,
        returnedUnits: agg.returnedUnits,
        netUnits: agg.units - agg.returnedUnits,
        orders: 0,
        prevYearRevenue: r2(agg.prevYearRevenue),
        prevYearReturnedRevenue: r2(agg.prevYearReturnedRevenue),
        prevYearNetRevenue,
        prevYearUnits: agg.prevYearUnits,
        prevYearReturnedUnits: agg.prevYearReturnedUnits,
        prevYearNetUnits: agg.prevYearUnits - agg.prevYearReturnedUnits,
        revenueGrowthPct:
          prevYearNetRevenue > 0 ? r1(((netRevenue - prevYearNetRevenue) / prevYearNetRevenue) * 100) : null,
      };
    });
}

function sliceSummary<T extends SalesSummarySliceable>(
  summary: T,
  matchesDate: (date: string) => boolean
): T {
  const days = summary.byDay.filter((d) => matchesDate(d.date));

  let totalRevenue = 0;
  let returnedRevenue = 0;
  let totalUnits = 0;
  let returnedUnits = 0;
  let prevYearTotalRevenue = 0;
  let prevYearReturnedRevenue = 0;
  let prevYearTotalUnits = 0;
  let prevYearReturnedUnits = 0;

  for (const d of days) {
    totalRevenue += d.revenue;
    returnedRevenue += d.returnedRevenue ?? 0;
    totalUnits += d.units;
    returnedUnits += d.returnedUnits ?? 0;
    prevYearTotalRevenue += d.prevYearRevenue ?? 0;
    prevYearReturnedRevenue += d.prevYearReturnedRevenue ?? 0;
    prevYearTotalUnits += d.prevYearUnits ?? 0;
    prevYearReturnedUnits += d.prevYearReturnedUnits ?? 0;
  }

  const netRevenue = r2(totalRevenue - returnedRevenue);
  const netUnits = totalUnits - returnedUnits;
  const prevYearNetRevenue = r2(prevYearTotalRevenue - prevYearReturnedRevenue);
  const prevYearNetUnits = prevYearTotalUnits - prevYearReturnedUnits;

  return {
    ...summary,
    totalRevenue: r2(totalRevenue),
    returnedRevenue: r2(returnedRevenue),
    netRevenue,
    totalUnits,
    returnedUnits,
    netUnits,
    returnRateUnits: totalUnits > 0 ? r1((returnedUnits / totalUnits) * 100) : 0,
    returnRateRevenue: totalRevenue > 0 ? r1((returnedRevenue / totalRevenue) * 100) : 0,
    uniqueOrders: 0,
    orderLines: 0,
    prevYearTotalRevenue: r2(prevYearTotalRevenue),
    prevYearReturnedRevenue: r2(prevYearReturnedRevenue),
    prevYearNetRevenue,
    prevYearTotalUnits,
    prevYearReturnedUnits,
    prevYearNetUnits,
    revenueGrowthYoY:
      prevYearNetRevenue > 0 ? r1(((netRevenue - prevYearNetRevenue) / prevYearNetRevenue) * 100) : null,
    unitsGrowthYoY:
      prevYearNetUnits > 0 ? r1(((netUnits - prevYearNetUnits) / prevYearNetUnits) * 100) : null,
    hasPreviousYearData: prevYearTotalRevenue > 0 || prevYearTotalUnits > 0,
    byDay: days,
    byWeek: rebuildWeeks(days),
    topProducts: [],
    returnsByReason: [],
    byFulfillment: [],
  };
}

/**
 * Slices a full-year SalesReport into any custom date range or set of months,
 * recomputing every channel and country summary and its year-over-year figures client-side.
 */
export function sliceSalesReportByDates<T extends SalesSummarySliceable>(
  report: SalesReportSliceable<T>,
  matchesDate: (date: string) => boolean
): SalesReportSliceable<T> {
  const slicedSummaries: Record<string, T> = {};
  for (const [key, summary] of Object.entries(report.summaries)) {
    slicedSummaries[key] = sliceSummary(summary, matchesDate);
  }

  // Rebuild byChannel for each summary from the freshly sliced per-channel totals
  for (const [key, summary] of Object.entries(slicedSummaries)) {
    const channelKeys =
      key === "ALL"
        ? report.availableChannels
        : key === "AMAZON_ALL"
        ? report.availableChannels.filter((c) => c.startsWith("Amazon") || c === "Non-Amazon")
        : [key];

    summary.byChannel = channelKeys
      .filter((ch) => Boolean(slicedSummaries[ch]))
      .map((ch) => ({
        channel: ch,
        revenue: slicedSummaries[ch].totalRevenue,
        returnedRevenue: slicedSummaries[ch].returnedRevenue,
        netRevenue: slicedSummaries[ch].netRevenue,
      }))
      .filter((row) => row.revenue > 0 || (row.returnedRevenue ?? 0) > 0)
      .sort((a, b) => (b.netRevenue ?? b.revenue) - (a.netRevenue ?? a.revenue));
  }

  return {
    availableChannels: report.availableChannels,
    summaries: slicedSummaries,
  };
}

const SHORT_MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export function formatSelectedMonthsLabel(months: string[]): string {
  if (months.length === 0) return "Sin meses seleccionados";
  const sorted = [...months].sort();
  const year = sorted[0].slice(0, 4);
  if (sorted.length === 12) return `Todo el año ${year}`;
  const labels = sorted.map((ym) => {
    const [, m] = ym.split("-").map(Number);
    return SHORT_MONTHS[(m ?? 1) - 1] ?? ym;
  });
  return `${labels.join(", ")} ${year}`;
}

/** Monthly order payloads cover every day/week without duplicating orders per country. */
export function salesDetailTargets(now = new Date()): Array<[string, string]> {
  const year = now.getUTCFullYear();
  const targets: Array<[string, string]> = [];
  // Include December for the first ISO week of the year.
  for (let month = -1; month <= now.getUTCMonth(); month++) {
    const start = new Date(Date.UTC(year, month, 1));
    const end = new Date(Date.UTC(year, month + 1, 0));
    const firstDay = start.toISOString().slice(0, 10);
    const lastDay = end.toISOString().slice(0, 10);
    targets.push([
      `sales:details:${firstDay.slice(0, 7)}`,
      `/api/sales/details?start=${firstDay}&end=${lastDay}&channel=ALL`,
    ]);
  }
  return targets;
}

/** The first year with a complete previous one to compare with. */
const FIRST_COMPARABLE_YEAR = 2026;

const summaryPath = (start: Date, end: Date) =>
  `/api/sales/summary?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`;
const endOfMonth = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));

/**
 * Sales tables: this year and the one before (sales:year-2027), months since last December
 * (sales:month-2026-12), this month and the last 30 days. Last year keeps being refreshed because its
 * final days, late changes and returns arrive in January; older periods stay as last published.
 */
export function salesSummaryTargets(now = new Date()): Array<[string, string]> {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const years = [year, year - 1].filter((y) => y >= FIRST_COMPARABLE_YEAR);
  const months = Array.from({ length: month + 2 }, (_, i) => new Date(Date.UTC(year, i - 1, 1)));
  const last30Days = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
  return [
    ...years.map((y): [string, string] => [
      `sales:year-${y}`,
      summaryPath(new Date(Date.UTC(y, 0, 1)), y === year ? now : endOfMonth(y, 11)),
    ]),
    ["sales:this_month", summaryPath(new Date(Date.UTC(year, month, 1)), now)],
    ["sales:last_30d", summaryPath(last30Days, now)],
    ...months
      .filter((start) => start.getUTCFullYear() >= FIRST_COMPARABLE_YEAR)
      .map((start): [string, string] => [
        `sales:month-${start.toISOString().slice(0, 7)}`,
        summaryPath(start, endOfMonth(start.getUTCFullYear(), start.getUTCMonth())),
      ]),
  ];
}

/** Record of the forecasts published each day, to compare them with how the month really ended. */
import { shiftMonth } from "./salesForecast.dates";
import type { SalesForecastReport, SalesMetric } from "./salesForecast.service";

export const SALES_FORECAST_KEY = "sales:forecast";
const HISTORY_KEY = "sales:forecast:history";

const KEPT_MONTHS = 24;
/** The mid-month forecast is the one worth judging: late enough to be informed, early enough to be useful. */
const REFERENCE_DAY = 15;

/** Last complete day → channel → forecast of that month's total. */
export type ForecastHistory = Record<string, Record<string, Record<SalesMetric, number | null>>>;

export interface ForecastCheck {
  /** Last complete day when the forecast was made. */
  date: string;
  forecast: number;
  real: number;
}

export type ForecastReportWithChecks = SalesForecastReport & {
  /** How the forecast of the month before turned out, per channel and metric. */
  previousMonth: Record<string, Record<SalesMetric, ForecastCheck | null>>;
};

export function addToHistory(history: ForecastHistory, report: SalesForecastReport): ForecastHistory {
  // Made on the eve of the month there is no day of the month yet to file it under.
  if (!report.lastCompleteDay.startsWith(report.month)) return history;
  const entry = Object.fromEntries(
    Object.entries(report.channels)
      .filter(([, c]) => c.net.forecast !== null || c.gross.forecast !== null)
      .map(([ch, c]) => [ch, { net: c.net.forecast, gross: c.gross.forecast }])
  );
  const oldest = shiftMonth(report.month, -KEPT_MONTHS);
  const kept = Object.entries(history).filter(([date]) => date.slice(0, 7) >= oldest);
  return { ...Object.fromEntries(kept), [report.lastCompleteDay]: entry };
}

export function withChecks(report: SalesForecastReport, history: ForecastHistory): ForecastReportWithChecks {
  const previous = shiftMonth(report.month, -1);
  const distance = (date: string) => Math.abs(Number(date.slice(8)) - REFERENCE_DAY);
  const dates = Object.keys(history)
    .filter((d) => d.startsWith(previous))
    .sort((a, b) => distance(a) - distance(b));
  const check = (channel: string, metric: SalesMetric): ForecastCheck | null => {
    const date = dates.find((d) => typeof history[d][channel]?.[metric] === "number");
    if (!date) return null;
    return { date, forecast: history[date][channel][metric] as number, real: report.channels[channel][metric].previousMonthTotal };
  };
  return {
    ...report,
    previousMonth: Object.fromEntries(
      Object.keys(report.channels).map((ch) => [ch, { net: check(ch, "net"), gross: check(ch, "gross") }])
    ),
  };
}

/** Saves today's forecast in the history and publishes it with the check of last month's. */
export async function publishSalesForecast(
  report: SalesForecastReport,
  read: (key: string) => Promise<unknown>,
  write: (key: string, data: unknown) => Promise<void>
): Promise<void> {
  // If the history cannot be read this throws: writing without it would erase the past forecasts.
  const history = ((await read(HISTORY_KEY)) ?? {}) as ForecastHistory;
  await write(HISTORY_KEY, addToHistory(history, report));
  await write(SALES_FORECAST_KEY, withChecks(report, history));
}

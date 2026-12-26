import { salesYears } from "../../lib/salesFiles";
import type { SalesService } from "./sales.service";
import { buildMonthForecast, type DailyAmounts, type MonthForecast } from "./salesForecast";
import { addDays } from "./salesForecast.dates";

export type SalesMetric = "net" | "gross";
/** Daily sales of one channel, net and gross. */
export type ChannelDaily = Record<SalesMetric, DailyAmounts>;

export interface SalesForecastReport {
  /** "YYYY-MM" being forecast. */
  month: string;
  /** Today is never counted: its sales are still coming in. */
  lastCompleteDay: string;
  generatedAt: string;
  /** Keyed like SalesReport.summaries: "ALL", "AMAZON_ALL", "Amazon.es"... */
  channels: Record<string, Record<SalesMetric, MonthForecast>>;
}

const maxDate = (daily: DailyAmounts): string => Object.keys(daily).reduce((max, d) => (d > max ? d : max), "");
const minDate = (daily: DailyAmounts): string => Object.keys(daily).reduce((min, d) => (d < min ? d : min), "9999");

/** Joins the yearly files of a channel into one series; years do not overlap. */
export function mergeYears(years: Array<Record<string, ChannelDaily>>): Record<string, ChannelDaily> {
  const channels = [...new Set(years.flatMap((y) => Object.keys(y)))];
  return Object.fromEntries(
    channels.map((ch) => [
      ch,
      {
        net: Object.assign({}, ...years.map((y) => y[ch]?.net ?? {})) as DailyAmounts,
        gross: Object.assign({}, ...years.map((y) => y[ch]?.gross ?? {})) as DailyAmounts,
      },
    ])
  );
}

export function buildForecastReport(daily: Record<string, ChannelDaily>, now: Date): SalesForecastReport {
  const today = now.toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const global = daily.ALL?.gross ?? {};
  // Amazon sells every day, so its last sale tells how fresh the files are. The other channels are
  // loaded apart and could be up to date while Amazon is not, which would sink the forecast.
  const lastSale = maxDate(daily.AMAZON_ALL?.gross ?? global);
  if (!lastSale) throw new Error("No hay ventas con las que calcular la previsión");
  // The newest day in the files is only partly loaded, also when the last sync is not from today.
  const lastCompleteDay = addDays(lastSale < today ? lastSale : today, -1);
  if (lastCompleteDay < addDays(`${month}-01`, -1)) {
    throw new Error(`Las ventas solo llegan hasta ${lastSale}: no hay datos de ${month}`);
  }
  const historyStart = minDate(global);
  const forecast = (amounts: DailyAmounts) => buildMonthForecast({ daily: amounts, month, lastCompleteDay, historyStart });
  return {
    month,
    lastCompleteDay,
    generatedAt: now.toISOString(),
    channels: Object.fromEntries(
      Object.entries(daily).map(([ch, series]) => [ch, { net: forecast(series.net), gross: forecast(series.gross) }])
    ),
  };
}

export class SalesForecastService {
  constructor(private readonly salesService: Pick<SalesService, "getDailyByChannel">) {}

  async getForecast(now = new Date()): Promise<SalesForecastReport> {
    // Every year: checking a past month needs the sales of the year before it.
    const years = await Promise.all(salesYears(now).map((year) => this.salesService.getDailyByChannel(year)));
    return buildForecastReport(mergeYears(years), now);
  }
}

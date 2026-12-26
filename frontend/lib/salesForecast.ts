/** Shape of the `sales:forecast` snapshot (backend/src/modules/sales/salesForecast*.ts, spec sales §2.4). */
import type { SalesMetric } from "@/lib/salesMetrics";

export interface ForecastPoint {
  date: string;
  sold: number | null;
  forecast: number | null;
  lastYear: number;
}

export interface MonthForecast {
  status: "ok" | "insufficient";
  sold: number;
  lastYearTotal: number;
  forecast: number | null;
  low: number | null;
  high: number | null;
  avgErrorPct: number | null;
  testedMonths: number;
  points: ForecastPoint[];
}

export interface ForecastCheck {
  date: string;
  forecast: number;
  real: number;
}

export interface SalesForecastReport {
  month: string;
  lastCompleteDay: string;
  channels: Record<string, Record<SalesMetric, MonthForecast>>;
  previousMonth?: Record<string, Record<SalesMetric, ForecastCheck | null>>;
}

export type ForecastChartRow = ForecastPoint & { day: number; range: [number, number] | null };

/** Adds the band between low and high, which opens from today's sales to the month-end range. */
export function forecastChartRows({ points, sold, forecast, low, high }: MonthForecast): ForecastChartRow[] {
  return points.map((point) => {
    const row = { ...point, day: Number(point.date.slice(8)) };
    if (point.forecast === null || forecast === null || low === null || high === null) return { ...row, range: null };
    const progress = forecast > sold ? (point.forecast - sold) / (forecast - sold) : 1;
    return { ...row, range: [sold + (low - sold) * progress, sold + (high - sold) * progress] };
  });
}

/** "2026-12" → "diciembre"; "2026-12-25" → "25 de diciembre". */
export function forecastDateLabel(date: string): string {
  const month = new Date(`${date.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("es-ES", { month: "long", timeZone: "UTC" });
  return date.length > 7 ? `${Number(date.slice(8))} de ${month}` : month;
}

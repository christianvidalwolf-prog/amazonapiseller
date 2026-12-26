/**
 * Forecast of the running month's sales (spec sales §2.4). Pure functions: no files, no network.
 *
 * What is already sold plus, for each remaining day, the average of that weekday over the last
 * four weeks, corrected by last year's season (is the rest of the month usually stronger or weaker
 * than the four weeks before it?) only when that season is clearly different.
 */
import { addDays, dateRange, monthDates, shiftMonth, weekdayOf } from "./salesForecast.dates";

/** Amount per "YYYY-MM-DD"; days without sales are absent. */
export type DailyAmounts = Readonly<Record<string, number>>;

/** Same weekday one year earlier. */
const YEAR_LAG_DAYS = 364;
const RECENT_DAYS = 28;
/** Half of the 7-day window that smooths last year's daily noise. */
const SMOOTH_HALF_WINDOW = 3;
/** Season changes below e^0.15 (~16 %) are ignored; from e^0.40 on they apply in full. */
const SEASON_MIN = 0.15;
const SEASON_RAMP = 0.25;
const MIN_SEASON_RATIO = 0.05;

const MAX_BACKTEST_MONTHS = 12;
const MIN_BACKTEST_MONTHS = 3;
const RANGE_PERCENTILE = 0.8;
/** A channel needs sales on this many of the last 90 days... */
const ACTIVITY_WINDOW_DAYS = 90;
const MIN_ACTIVE_DAYS = 45;
/** ...and past errors below this, or the number would mean nothing. */
const MAX_RANGE_PCT = 0.5;
const MAX_AVG_ERROR = 0.25;

export interface ForecastPoint {
  date: string;
  /** Accumulated from day 1. `sold` stops at the last complete day, where `forecast` starts. */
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
  /** Average error of the same calculation on past months at this same day, in %. */
  avgErrorPct: number | null;
  testedMonths: number;
  /** Real total of the month before, to check the forecasts saved back then. */
  previousMonthTotal: number;
  points: ForecastPoint[];
}

const sum = (values: number[]): number => values.reduce((acc, v) => acc + v, 0);
const mean = (values: number[]): number => (values.length ? sum(values) / values.length : 0);
const round2 = (value: number): number => Number(value.toFixed(2));
const amountOn = (daily: DailyAmounts, date: string): number => daily[date] ?? 0;
const totalOf = (daily: DailyAmounts, dates: string[]): number => sum(dates.map((d) => amountOn(daily, d)));

/** Last year's sales around the same weekday, as a 7-day average. */
function smoothedLastYear(daily: DailyAmounts, date: string): number {
  const start = addDays(date, -YEAR_LAG_DAYS - SMOOTH_HALF_WINDOW);
  return Math.max(0, mean(dateRange(start, 2 * SMOOTH_HALF_WINDOW + 1).map((d) => amountOn(daily, d))));
}

/** 0 = ignore last year's season, 1 = apply it in full. */
export function seasonWeight(ratio: number): number {
  const change = Math.abs(Math.log(Math.max(ratio, MIN_SEASON_RATIO)));
  return Math.min(1, Math.max(0, (change - SEASON_MIN) / SEASON_RAMP));
}

/** Expected sales of each of `remaining`, knowing the sales up to `lastDay` only. */
export function forecastDays(daily: DailyAmounts, lastDay: string, remaining: string[]): number[] {
  const recent = dateRange(addDays(lastDay, 1 - RECENT_DAYS), RECENT_DAYS);
  const byWeekday = Array.from({ length: 7 }, (_, wd) =>
    Math.max(0, mean(recent.filter((d) => weekdayOf(d) === wd).map((d) => amountOn(daily, d))))
  );
  const lastYearRecent = mean(recent.map((d) => amountOn(daily, addDays(d, -YEAR_LAG_DAYS))));
  const season = remaining.map((d) => smoothedLastYear(daily, d));
  // Without sales last year (new channel) there is no season to apply.
  const usable = lastYearRecent > 0 && sum(season) > 0;
  const weight = usable ? seasonWeight(mean(season) / lastYearRecent) : 0;
  return remaining.map((d, i) => byWeekday[weekdayOf(d)] * (weight > 0 ? (season[i] / lastYearRecent) ** weight : 1));
}

/** Month total expected when only its first `knownDays` days are known. */
export function forecastTotal(daily: DailyAmounts, month: string, knownDays: number): number {
  const dates = monthDates(month);
  const lastDay = addDays(dates[0], knownDays - 1);
  return totalOf(daily, dates.slice(0, knownDays)) + sum(forecastDays(daily, lastDay, dates.slice(knownDays)));
}

/** Past months whose calculation has a full year of history behind it, newest first. */
function backtestMonths(historyStart: string, month: string): string[] {
  const reach = YEAR_LAG_DAYS + RECENT_DAYS + SMOOTH_HALF_WINDOW;
  return Array.from({ length: MAX_BACKTEST_MONTHS }, (_, i) => shiftMonth(month, -(i + 1))).filter(
    (m) => addDays(`${m}-01`, -reach) >= historyStart
  );
}

/** |real / forecast − 1| of every past month at `knownDays`. */
function pastErrors(daily: DailyAmounts, months: string[], knownDays: number): number[] {
  return months.flatMap((m) => {
    const dates = monthDates(m);
    const predicted = forecastTotal(daily, m, Math.min(knownDays, dates.length));
    return predicted > 0 ? [Math.abs(totalOf(daily, dates) / predicted - 1)] : [];
  });
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * p;
  const low = Math.floor(pos);
  const next = sorted[Math.min(low + 1, sorted.length - 1)];
  return sorted[low] + (next - sorted[low]) * (pos - low);
}

/**
 * Half-width of the range: 8 of every 10 past months ended inside it. Taking the widest value from
 * this day on makes the range shrink (never grow) as the month goes by.
 */
function rangePct(daily: DailyAmounts, months: string[], knownDays: number, monthLength: number): number {
  const widths = Array.from({ length: monthLength - knownDays }, (_, i) =>
    percentile(pastErrors(daily, months, knownDays + i), RANGE_PERCENTILE)
  );
  return Math.max(0, ...widths.filter(Number.isFinite));
}

function isActive(daily: DailyAmounts, lastDay: string): boolean {
  const window = dateRange(addDays(lastDay, 1 - ACTIVITY_WINDOW_DAYS), ACTIVITY_WINDOW_DAYS);
  return window.filter((d) => amountOn(daily, d) > 0).length >= MIN_ACTIVE_DAYS;
}

function buildPoints(daily: DailyAmounts, dates: string[], knownDays: number, expected: number[] | null): ForecastPoint[] {
  const lastYearMonth = shiftMonth(dates[0].slice(0, 7), -12);
  const lastYearDates = dates.map((d) => `${lastYearMonth}${d.slice(7)}`);
  const sold = totalOf(daily, dates.slice(0, knownDays));
  return dates.map((date, i) => ({
    date,
    sold: i < knownDays ? round2(totalOf(daily, dates.slice(0, i + 1))) : null,
    forecast: expected && i >= knownDays - 1 ? round2(sold + sum(expected.slice(0, i + 1 - knownDays))) : null,
    lastYear: round2(totalOf(daily, lastYearDates.slice(0, i + 1))),
  }));
}

export interface MonthForecastInput {
  daily: DailyAmounts;
  /** "YYYY-MM" being forecast. */
  month: string;
  /** Last day with complete sales; may be the eve of the month. */
  lastCompleteDay: string;
  /** First day covered by the sales files. */
  historyStart: string;
}

export function buildMonthForecast({ daily, month, lastCompleteDay, historyStart }: MonthForecastInput): MonthForecast {
  const dates = monthDates(month);
  const knownDays = dates.filter((d) => d <= lastCompleteDay).length;
  const months = backtestMonths(historyStart, month);
  const errors = pastErrors(daily, months, knownDays);
  const width = rangePct(daily, months, knownDays, dates.length);
  const reliable = errors.length >= MIN_BACKTEST_MONTHS && width <= MAX_RANGE_PCT && mean(errors) <= MAX_AVG_ERROR;
  const ok = isActive(daily, lastCompleteDay) && reliable;

  const expected = ok ? forecastDays(daily, addDays(dates[0], knownDays - 1), dates.slice(knownDays)) : null;
  const points = buildPoints(daily, dates, knownDays, expected);
  const sold = round2(totalOf(daily, dates.slice(0, knownDays)));
  const forecast = expected ? round2(sold + sum(expected)) : null;
  return {
    status: ok ? "ok" : "insufficient",
    sold,
    lastYearTotal: points[points.length - 1].lastYear,
    forecast,
    low: forecast === null ? null : round2(Math.max(sold, forecast * (1 - width))),
    high: forecast === null ? null : round2(forecast * (1 + width)),
    avgErrorPct: ok ? Number((mean(errors) * 100).toFixed(1)) : null,
    testedMonths: errors.length,
    previousMonthTotal: round2(totalOf(daily, monthDates(shiftMonth(month, -1)))),
    points,
  };
}

/** Years, months and "vs last year" labels of the sales panel. Nothing here is tied to a given year. */

/** First year with a complete previous one to compare with (backend/scripts/lib/sales-detail-targets.ts). */
export const FIRST_PANEL_YEAR = 2026;
export const YEAR_PERIOD = /^\d{4}$/;

const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

export const currentYear = (now = new Date()): number => now.getUTCFullYear();

/** Years that can be shown, most recent first. */
export function panelYears(now = new Date()): number[] {
  return Array.from({ length: currentYear(now) - FIRST_PANEL_YEAR + 1 }, (_, i) => currentYear(now) - i);
}

export const yearMonths = (year: number, from = 1, to = 12): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => `${year}-${String(from + i).padStart(2, "0")}`);

/** Every month up to today, most recent first, e.g. { value: "2026-09", label: "Septiembre 2026" }. */
export function monthOptions(now = new Date()): Array<{ value: string; label: string }> {
  const today = now.toISOString().slice(0, 7);
  return panelYears(now).flatMap((year) =>
    yearMonths(year)
      .filter((value) => value <= today)
      .reverse()
      .map((value) => ({ value, label: `${MONTH_NAMES[Number(value.slice(5)) - 1]} ${year}` }))
  );
}

/** The same months in another year. */
export const moveToYear = (months: string[], year: number): string[] => months.map((month) => `${year}${month.slice(4)}`);

export interface YearLabels {
  /** "2027", or "actual" when the period spans two years. */
  current: string;
  /** "2026" or "año anterior". */
  previous: string;
  /** To end a sentence: "en 2026" or "el año anterior". */
  inPrevious: string;
}

/** Names of the shown period and the one it is compared with, from its first and last date. */
export function yearLabels(start: string, end: string): YearLabels {
  const year = Number(end.slice(0, 4));
  if (Number(start.slice(0, 4)) !== year) {
    return { current: "actual", previous: "año anterior", inPrevious: "el año anterior" };
  }
  return { current: String(year), previous: String(year - 1), inPrevious: `en ${year - 1}` };
}

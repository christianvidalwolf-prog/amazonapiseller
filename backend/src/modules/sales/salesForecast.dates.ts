/** Date helpers on "YYYY-MM-DD" strings, always in UTC like the sales files. */
const DAY_MS = 24 * 3600 * 1000;

export const toIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date: string, days: number): string => toIso(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS);
export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

/** `count` consecutive dates starting at `start`. */
export const dateRange = (start: string, count: number): string[] =>
  Array.from({ length: Math.max(0, count) }, (_, i) => addDays(start, i));

/** Days of a "YYYY-MM" month. */
export function monthDates(month: string): string[] {
  const [year, m] = month.split("-").map(Number);
  return dateRange(`${month}-01`, new Date(Date.UTC(year, m, 0)).getUTCDate());
}

export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

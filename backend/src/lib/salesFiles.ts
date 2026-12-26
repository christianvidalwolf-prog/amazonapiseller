/**
 * Sales and returns exports at the repo root, one file per calendar year (UTC) and source, written by
 * sync_recent_data.py, get_sales*.py and sync_external_sales.py (see sales_files.py).
 */
import fs from "node:fs";
import path from "node:path";

export const FIRST_SALES_YEAR = 2025;
const SOURCES = ["", "prestashop_", "cdiscount_", "temu_"];
const DAY_MS = 24 * 3600 * 1000;

/** Every year with data, from 2025 to the current one. */
export function salesYears(now = new Date()): number[] {
  return Array.from({ length: now.getUTCFullYear() - FIRST_SALES_YEAR + 1 }, (_, i) => FIRST_SALES_YEAR + i);
}

/** Years a range of ISO dates touches; none before the first one with data. */
export function yearsInRange(start: string, end: string): number[] {
  const first = Math.max(Number(start.slice(0, 4)), FIRST_SALES_YEAR);
  const last = Number(end.slice(0, 4));
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);
}

/** Amazon first, then the shop and the other marketplaces in the same format. */
export const salesFileNames = (year: number): string[] => SOURCES.map((source) => `ventas_${source}${year}.csv`);
export const returnsFileNames = (year: number): string[] => SOURCES.map((source) => `devoluciones_${source}${year}.csv`);

/** Path of a root file, whether the process runs from backend/ or from the root; null if missing. */
export function findRootFile(filename: string): string | null {
  const candidates = [path.resolve(process.cwd(), "..", filename), path.resolve(process.cwd(), filename)];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

const withoutBom = (header: string): string => header.replace(/^\uFEFF/, "");

/** Joins exports with the columns of the first one, keeping the lines bought from `since` on. */
export function joinSalesLines(texts: string[], since: string): string[] {
  const files = texts.map((text) => text.split(/\r?\n/).filter((line) => line.trim())).filter((lines) => lines.length > 0);
  if (!files.length) return [];
  const header = withoutBom(files[0][0]);
  const columns = header.split(";");
  const lines = files.flatMap(([rawHeader, ...rows]) => {
    const own = withoutBom(rawHeader).split(";");
    const dateAt = own.indexOf("purchase-date");
    const recent = rows.filter((line) => (line.split(";")[dateAt] ?? "") >= since);
    if (own.join(";") === header) return recent;
    const order = columns.map((column) => own.indexOf(column));
    return recent.map((line) => {
      const cells = line.split(";");
      return order.map((at) => cells[at] ?? "").join(";");
    });
  });
  return [header, ...lines];
}

/** Header and lines of Amazon's sales of the last 365 days, so January does not start from an empty list. */
export function readRecentSalesLines(now = new Date()): string[] {
  const since = new Date(now.getTime() - 365 * DAY_MS).toISOString().slice(0, 10);
  const files = yearsInRange(since, now.toISOString()).flatMap((year) => findRootFile(salesFileNames(year)[0]) ?? []);
  return joinSalesLines(files.reverse().map((file) => fs.readFileSync(file, "utf-8")), since);
}

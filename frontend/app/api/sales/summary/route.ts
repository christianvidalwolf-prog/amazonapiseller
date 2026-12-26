import type { NextRequest } from "next/server";
import { snapshotResponse } from "@/lib/snapshots";

export const dynamic = "force-dynamic";

const PERIODS = new Set(["this_month", "last_30d"]);
const MONTH_PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const YEAR_PERIOD = /^\d{4}$/;

export function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("period") ?? "";
  if (MONTH_PERIOD.test(raw)) return snapshotResponse(`sales:month-${raw}`);
  if (PERIODS.has(raw)) return snapshotResponse(`sales:${raw}`);
  const year = YEAR_PERIOD.test(raw) ? raw : String(new Date().getUTCFullYear());
  // "sales:year" is how 2026 was published before each year had its own snapshot.
  return snapshotResponse(`sales:year-${year}`, year === "2026" ? "sales:year" : undefined);
}

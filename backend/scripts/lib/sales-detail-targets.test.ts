import assert from "node:assert/strict";
import test from "node:test";
import { salesDetailTargets, salesSummaryTargets } from "./sales-detail-targets";

test("publication covers previous December through the current month", () => {
  const targets = salesDetailTargets(new Date("2026-09-23T12:00:00Z"));
  assert.equal(targets.length, 10);
  assert.deepEqual(targets[0], ["sales:details:2025-12", "/api/sales/details?start=2025-12-01&end=2025-12-31&channel=ALL"]);
  assert.deepEqual(targets.at(-1), ["sales:details:2026-09", "/api/sales/details?start=2026-09-01&end=2026-09-30&channel=ALL"]);
});

test("monthly boundaries include leap day", () => {
  const targets = salesDetailTargets(new Date("2024-03-01T00:00:00Z"));
  assert.deepEqual(targets.find(([key]) => key === "sales:details:2024-02"), ["sales:details:2024-02", "/api/sales/details?start=2024-02-01&end=2024-02-29&channel=ALL"]);
});

test("January keeps refreshing last year and December", () => {
  const targets = new Map(salesSummaryTargets(new Date("2027-01-05T08:00:00.000Z")));
  assert.deepEqual([...targets.keys()], ["sales:year-2027", "sales:year-2026", "sales:this_month", "sales:last_30d", "sales:month-2026-12", "sales:month-2027-01"]);
  assert.match(decodeURIComponent(targets.get("sales:year-2026") ?? ""), /start=2026-01-01T00:00:00.000Z&end=2026-12-31T23:59:59.999Z$/);
  assert.match(decodeURIComponent(targets.get("sales:last_30d") ?? ""), /start=2026-12-06T/);
});

test("2025 has no year before it, so it is not published", () => {
  const keys = salesSummaryTargets(new Date("2026-02-10T00:00:00Z")).map(([key]) => key);
  assert.deepEqual(keys, ["sales:year-2026", "sales:this_month", "sales:last_30d", "sales:month-2026-01", "sales:month-2026-02"]);
});

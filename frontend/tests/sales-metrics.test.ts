import assert from "node:assert/strict";
import test from "node:test";
import { formatEur, formatEurFull, formatPctSigned } from "../lib/salesFormat";
import { lacksPrevYearReturns, salesTotals } from "../lib/salesMetrics";

const summary = {
  totalRevenue: 1200, returnedRevenue: 200, totalUnits: 12, returnedUnits: 2,
  prevYearTotalRevenue: 1000, prevYearReturnedRevenue: 0, prevYearTotalUnits: 10, prevYearReturnedUnits: 0,
};
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

test("amount and growth use the same metric", () => {
  const gross = salesTotals(summary, "gross");
  const net = salesTotals(summary, "net");
  assert.deepEqual([gross.revenue, gross.prevRevenue, gross.revenuePct, gross.units], [1200, 1000, 20, 12]);
  assert.deepEqual([net.revenue, net.prevRevenue, net.revenuePct, net.units], [1000, 1000, 0, 10]);
});

test("no growth without previous-year sales", () => {
  assert.equal(salesTotals({ totalRevenue: 81, totalUnits: 5 }, "net").revenuePct, null);
});

test("missing 2025 Amazon returns affect only views that include Amazon", () => {
  for (const channel of ["ALL", "AMAZON_ALL", "Amazon.es"]) assert.equal(lacksPrevYearReturns(summary, channel), true);
  assert.equal(lacksPrevYearReturns(summary, "PrestaShop"), false);
  assert.equal(lacksPrevYearReturns({ ...summary, prevYearReturnedRevenue: 50 }, "ALL"), false);
  assert.equal(lacksPrevYearReturns(undefined, "ALL"), false);
});

test("four-digit figures keep the thousands dot", () => {
  assert.equal(plain(formatEurFull(4637.13)), "4.637,13 €");
  assert.equal(plain(formatEur(8728)), "8.728 €");
  assert.equal(plain(formatPctSigned(1193.9)), "+1.193,9 %");
});

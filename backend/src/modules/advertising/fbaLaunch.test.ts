import { describe, expect, it } from "vitest";
import { evaluateFbaLaunchCandidates, medianLaunchBid } from "./fbaLaunch";

describe("fbaLaunch", () => {
  it("keeps eligible stocked FBA SKUs with Buy Box and >= 3 EUR profit and clamps launch bid", () => {
    const res = evaluateFbaLaunchCandidates(
      [
        { sku: "SKU_OK", asin: "B0TEST0001", fulfillable: 5, hasBuyBox: true, price: 25, unitProfit: 10, breakEvenAcos: 40 },
        { sku: "SKU_HIGH", asin: "B0TEST0002", fulfillable: 4, hasBuyBox: null, price: 200, unitProfit: 90, breakEvenAcos: 45 },
        { sku: "SKU_NO_STOCK", asin: "B0TEST0003", fulfillable: 0, hasBuyBox: true, price: 20, unitProfit: 8, breakEvenAcos: 40 },
        { sku: "SKU_NO_BB", asin: "B0TEST0004", fulfillable: 3, hasBuyBox: false, price: 20, unitProfit: 8, breakEvenAcos: 40 },
        { sku: "SKU_LOW_PROFIT", asin: "B0TEST0005", fulfillable: 3, hasBuyBox: true, price: 10, unitProfit: 2.5, breakEvenAcos: 25 },
      ],
      0.03
    );
    expect(res.eligible.map((e) => e.sku)).toEqual(["SKU_OK", "SKU_HIGH"]);
    expect(res.eligible[0].launchBid).toBe(0.2); // 25 * 0.03 * 0.40 * 0.65 = 0.195 -> 0.20
    expect(res.eligible[1].launchBid).toBe(0.25); // capped at MAX_LAUNCH_CPC
    expect(medianLaunchBid(res.eligible)).toBe(0.23);
    expect(res.excluded).toEqual([
      { sku: "SKU_NO_STOCK", reason: "Sin stock vendible FBA" },
      { sku: "SKU_NO_BB", reason: "Sin Buy Box propia" },
      { sku: "SKU_LOW_PROFIT", reason: "Beneficio unitario 2.50 € < 3 €" },
    ]);
  });
});

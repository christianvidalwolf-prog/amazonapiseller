import { describe, expect, it } from "vitest";
import { effectiveBid, regulate } from "./regulator";

describe("effectiveBid", () => {
  it("prefers the own bid and falls back to the ad group default", () => {
    expect(effectiveBid(0.25, 0.18)).toBe(0.25);
    expect(effectiveBid(undefined, 0.18)).toBe(0.18);
    expect(effectiveBid(null, undefined)).toBe(0);
  });
  it("lets the regulator cut a losing clause that inherits its bid", () => {
    const clause = { id: "t", kind: "target" as const, label: "amplia", bid: effectiveBid(undefined, 0.18), spend: 8, sales: 0, orders: 0, clicks: 51 };
    expect(regulate([clause]).changes[0]?.newBid ?? 0.18).toBeLessThan(0.18);
  });
});

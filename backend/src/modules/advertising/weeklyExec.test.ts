import { describe, expect, it } from "vitest";
import { renderWeeklyExec } from "./weeklyExec";

describe("weeklyExec", () => {
  it("renders country KPIs, placements, profitability, SQP and maturing items in Markdown", () => {
    const md = renderWeeklyExec({
      generatedAt: "2026-12-11T09:00:00Z",
      countries: [
        { country: "ES", window: "2026-11-08→2026-12-07", spend: 100, sales: 400, acos: 25, cpc: 0.2, cvr: 4, orders: 20 },
        { country: "DE", window: "2026-11-08→2026-12-07", spend: 20, sales: 120, acos: 16.7, cpc: 0.12, cvr: 2.5, orders: 4 },
      ],
      placements: [{ country: "ES", placement: "Top of Search", spend: 50, sales: 250, acos: 20, cvr: 6, clicks: 150 }],
      winners: [{ country: "ES", sku: "3041311DCIFBA", profitAfterAds: 85.4, spend: 40 }],
      leaks: [{ country: "ES", sku: "83577SGFBA", profitAfterAds: -12.5, spend: 12.5 }],
      sqp: [{ country: "ES", scale: 10, listing: 4, opportunity: 3, cut: 1, topScaleTerms: ["buzon reyes"] }],
      maturing: [{ country: "DE", text: "PF | DE | SD | Defensa Propia", newValue: "ENABLED", reviewDate: "2026-12-25" }],
    });
    expect(md).toContain("Total EU:");
    expect(md).toContain("3041311DCIFBA");
    expect(md).toContain("83577SGFBA");
    expect(md).toContain("buzon reyes");
    expect(md).toContain("PF | DE | SD | Defensa Propia");
  });
});

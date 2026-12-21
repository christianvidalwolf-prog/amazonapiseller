import { describe, expect, it } from "vitest";
import { buildCountryAudit } from "./audit";

describe("buildCountryAudit", () => {
  it("renders the 5 sections and Change Log rows with a review date 14 days ahead", () => {
    const { markdown, changes } = buildCountryAudit(
      {
        country: "ES",
        summary: {
          dataStatus: "ok",
          isConnected: true,
          totalCampaigns: 2,
          activeCampaigns: 2,
          metrics: { spend: 10, attributedSales: 40, totalStoreSales: 400, clicks: 50, impressions: 1000, orders: 3, cpc: 0.2, ctr: 5, acos: 25, roas: 4, tacos: 2.5 },
          period: { start: "2026-09-16", end: "2026-10-15" },
        },
        campaigns: [{ campaignId: "c", name: "Muerta", campaignType: "sponsoredProducts", state: "enabled", dailyBudget: 5, metrics: { impressions: 0, clicks: 0, cost: 0, sales: 0, orders: 0, cpc: 0, ctr: 0, acos: 0, roas: 0 } }],
        profitability: {
          dataStatus: "ok",
          contextAvailable: true,
          alerts: [{ sku: "A", asin: "B0", flags: ["SIN_BUY_BOX"], spend: 6, woc: null }],
          skus: [
            { sku: "A", asin: "B0", spend: 6, clicks: 30, impressions: 900, adSales: 0, adOrders: 0, sameSkuUnits: 0, sameSkuSales: 0, acos: null, price: 12.1, unitProfitBeforeAds: 5, breakEvenAcos: 41.32, profitAfterAds: -6, verdict: "leak", returnRate: null, alpha: 0, flags: ["SIN_BUY_BOX"], woc: null, buyBox: false, targetAcos: 26.86, cpc: 0.2, maxCpc: null, suggestedCpc: 0, bidAction: "pausar", bidReason: "Sin Buy Box o sin stock: no anunciar" },
          ],
        },
        keywords: { dataStatus: "ok", harvest: [] },
      },
      "2026-10-18"
    );
    for (const h of ["### 1.", "### 2.", "### 3.", "### 4.", "### 5."]) expect(markdown).toContain(h);
    expect(markdown).toContain("Muerta");
    expect(markdown).toContain("SIN_BUY_BOX");
    expect(changes).toEqual([expect.objectContaining({ sku: "A", action: "Pausar anuncio" })]);
    expect(markdown).toContain("2026-11-01");
  });

  it("renders SQP × Ads cuts in section 3, opportunities in section 4, and matching Change Log rows", () => {
    const { markdown, changes } = buildCountryAudit(
      {
        country: "ES",
        summary: {
          dataStatus: "ok",
          isConnected: true,
          totalCampaigns: 1,
          activeCampaigns: 1,
          metrics: { spend: 10, attributedSales: 40, totalStoreSales: 400, clicks: 50, impressions: 1000, orders: 3, cpc: 0.2, ctr: 5, acos: 25, roas: 4, tacos: 2.5 },
          period: { start: "2026-11-19", end: "2026-12-18" },
        },
        campaigns: [],
        profitability: { dataStatus: "ok", contextAvailable: true, alerts: [], skus: [] },
        keywords: { dataStatus: "ok", harvest: [] },
        sqpInsights: {
          cuts: [
            { kind: "cut", asin: "B0CUT", term: "termino fuga", action: "Negativa exacta", why: "12 clics SQP, 0 compras, 4 € gasto", impact: 4 },
          ],
          recommendations: [
            { kind: "scale", to: "exact", asin: "B0WIN", term: "termino ganador", action: "Añadir a EXACTA", why: "3 compras SQP, cuota compra > clic", impact: 120 },
            { kind: "opportunity", asin: "B0OPP", term: "termino grande", action: "Aumentar visibilidad", why: "volumen 500, <5% impr.", impact: 90 },
            { kind: "listing", asin: "B0LST", term: "termino ficha", action: "Mejorar imagen", why: "CTR bajo", impact: 50 },
          ],
        },
      },
      "2026-12-21"
    );

    expect(markdown).toContain("#### Fugas confirmadas por SQP (Brand Analytics)");
    expect(markdown).toContain("termino fuga");
    expect(markdown).toContain("#### Oportunidades SQP × Ads (Brand Analytics)");
    expect(markdown).toContain("termino ganador");
    expect(markdown).toContain("termino grande");
    expect(markdown).not.toContain("termino ficha");
    expect(changes).toEqual([
      { sku: "B0CUT", entity: "SQP × Ads", action: "Negativa confirmada SQP", oldValue: "—", newValue: "termino fuga", baseline: "12 clics SQP, 0 compras, 4 € gasto" },
      { sku: "B0WIN", entity: "SQP × Ads", action: "Escalar SQP a Exacta", oldValue: "SQP", newValue: "termino ganador", baseline: "3 compras SQP, cuota compra > clic" },
    ]);
  });
});

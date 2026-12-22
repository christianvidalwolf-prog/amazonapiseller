import { describe, expect, it } from "vitest";
import { bidCeiling, boostFor, expansionCandidates, planBudgets, planPlacements, starRows, sustainableCpc } from "./accelerator";
import { regulate } from "./regulator";

const star = { bid: 0.19, spend: 37.1, sales: 652, orders: 19, clicks: 251 };

describe("bid boost", () => {
  it("raises a star 25 %, half above the 25 % country limit, nothing under the brake", () => {
    expect(boostFor(star, 13)?.bid).toBe(0.24);
    expect(boostFor(star, 28)?.bid).toBe(0.21);
    expect(boostFor(star, 40)).toBeNull();
  });
  it("needs ACoS < 10 % and 2 orders", () => {
    expect(boostFor({ ...star, spend: 70 }, 13)).toBeNull();
    expect(boostFor({ ...star, orders: 1 }, 13)).toBeNull();
  });
  it("never passes the sustainable CPC, counting the top-of-search adjustment", () => {
    expect(bidCeiling({ ...star, topPct: 30 })).toBeLessThan(bidCeiling(star));
    expect(bidCeiling(star)).toBeLessThanOrEqual(sustainableCpc(star));
    expect(boostFor({ ...star, bid: 0.52 }, 13)?.bid).toBe(bidCeiling(star));
    expect(boostFor({ ...star, bid: 0.9 }, 13)).toBeNull();
  });
  it("is applied by the regulator, whose pacing does not push a star past its ceiling", () => {
    const e = { id: "k", kind: "keyword" as const, label: "x", ...star };
    expect(regulate([e], new Set(), 0.3, 13).changes[0]).toMatchObject({ newBid: 0.24 });
    expect(regulate([{ ...e, bid: 0.9 }], new Set(), 0.3, 13).changes).toEqual([]);
  });
});

describe("top of search", () => {
  const c = { campaignId: "1", name: "FRASE", topPct: 30, top: { spend: 43, sales: 645, orders: 19, clicks: 236 }, recentlyChanged: false };
  it("adds 15 points to a star, once every cooldown", () => {
    expect(planPlacements([c], 13)[0]).toMatchObject({ oldPct: 30, newPct: 45 });
    expect(planPlacements([{ ...c, recentlyChanged: true }], 13)).toEqual([]);
    expect(planPlacements([c], 40)).toEqual([]);
  });
  it("only takes back its own raises when they stop paying", () => {
    const bad = { ...c, topPct: 45, top: { ...c.top, sales: 100 } };
    expect(planPlacements([bad], 13)).toEqual([]);
    expect(planPlacements([{ ...bad, basePct: 35 }], 13)[0]).toMatchObject({ newPct: 35 });
  });
});

describe("budget", () => {
  const c = { campaignId: "1", name: "A", budget: 4, days: 30, spend: 100, sales: 1500, orders: 20, clicks: 500, recentlyChanged: false };
  it("raises 30 % within the country cap", () => {
    expect(planBudgets([c], 6, 13)[0]?.newBudget).toBe(5.2);
    expect(planBudgets([c], 4.5, 13)[0]?.newBudget).toBe(4.5);
    expect(planBudgets([c], 4, 13)).toEqual([]);
    expect(planBudgets([c], 6, 26)).toEqual([]);
    expect(planBudgets([{ ...c, spend: 40 }], 6, 13)).toEqual([]);
  });
});

describe("expansion and report", () => {
  const p = { sku: "42772MD", asin: "B1", country: "FR", spend: 64, sales: 946, orders: 27, clicks: 400 };
  it("offers stars of other countries that have no ad here", () => {
    const none = { skus: new Set<string>(), asins: new Set<string>() };
    expect(expansionCandidates([p, { ...p, country: "ES", sales: 900 }], "IT", none)).toEqual([p]);
    expect(expansionCandidates([p], "FR", none)).toEqual([]);
    expect(expansionCandidates([p], "IT", { ...none, asins: new Set(["B1"]) })).toEqual([]);
  });
  it("lists stars with what happens today", () => {
    const e = { id: "k", label: "x", ...star };
    expect(starRows([e], new Map([["k", 0.24]]), new Set(), 13)[0]?.status).toBe("puja a 0.24 €");
    expect(starRows([e], new Map(), new Set(["k"]), 13)[0]?.status).toContain("midiendo");
  });
});

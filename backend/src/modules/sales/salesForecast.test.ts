import { describe, expect, it, vi } from "vitest";
import { dailyByChannel } from "./salesDaily";
import { buildMonthForecast, type DailyAmounts, forecastTotal, seasonWeight } from "./salesForecast";
import { addDays, dateRange, monthDates, shiftMonth, weekdayOf } from "./salesForecast.dates";
import { publishSalesForecast } from "./salesForecast.history";
import { buildForecastReport } from "./salesForecast.service";

const START = "2025-01-01";
const series = (amount: (date: string) => number, end = "2026-12-31"): DailyAmounts =>
  Object.fromEntries(
    dateRange(START, 800).filter((d) => d <= end).map((d) => [d, amount(d)])
  );
const forecastOf = (daily: DailyAmounts, lastCompleteDay: string, month = "2026-12") =>
  buildMonthForecast({ daily, month, lastCompleteDay, historyStart: START });

describe("dates", () => {
  it("handles month lengths and year changes", () => {
    expect(monthDates("2028-02")).toHaveLength(29);
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("month forecast", () => {
  it("is exact with constant sales", () => {
    const f = forecastOf(series(() => 100, "2026-12-10"), "2026-12-10");
    expect(f).toMatchObject({ status: "ok", sold: 1000, forecast: 3100, low: 3100, high: 3100, avgErrorPct: 0 });
  });

  it("follows the weekday pattern", () => {
    const amount = (d: string) => (weekdayOf(d) === 0 ? 700 : 100);
    const real = monthDates("2026-12").reduce((acc, d) => acc + amount(d), 0);
    expect(forecastTotal(series(amount, "2026-12-09"), "2026-12", 9)).toBeCloseTo(real);
  });

  it("applies last year's season at this year's level when it is clear", () => {
    // Sales drop to a third from the 25th, as last year, with this year selling double.
    const amount = (d: string) => (d.slice(5) >= "12-25" ? 100 : 300) * (d >= "2026" ? 2 : 1);
    const total = forecastTotal(series(amount, "2026-12-24"), "2026-12", 24);
    const withoutSeason = 24 * 600 + 7 * 600;
    expect(total).toBeGreaterThan(24 * 600 + 7 * 200);
    expect(total).toBeLessThan(withoutSeason * 0.96);
  });

  it("ignores small season changes and takes the big ones in full, both ways", () => {
    expect(seasonWeight(1.1)).toBe(0);
    expect(seasonWeight(2)).toBe(1);
    expect(seasonWeight(0.5)).toBe(1);
    expect(seasonWeight(0)).toBe(1);
  });

  it("never lets the range grow as the month goes by, nor go below what is sold", () => {
    const noisy = series((d) => 100 + 15 * Math.sin(Date.parse(d) / 9e8));
    const known = Object.fromEntries(Object.entries(noisy).filter(([d]) => d <= "2026-12-31"));
    const widths = Array.from({ length: 30 }, (_, i) => {
      const f = forecastOf(known, `2026-12-${String(i + 1).padStart(2, "0")}`);
      expect(f.low!).toBeGreaterThanOrEqual(f.sold);
      return f.high! / f.forecast! - 1;
    });
    // 1e-5: the published amounts are rounded to cents.
    for (const [i, w] of widths.slice(1).entries()) expect(w).toBeLessThanOrEqual(widths[i] + 1e-5);
  });

  it("works on the 1st, with nothing sold yet, and on the last day", () => {
    const daily = series(() => 100);
    expect(forecastOf(daily, "2026-11-30")).toMatchObject({ status: "ok", sold: 0, forecast: 3100 });
    const end = forecastOf(daily, "2026-12-31");
    expect(end).toMatchObject({ sold: 3100, forecast: 3100, low: 3100, high: 3100 });
  });

  it("gives no number to channels with few sales or without history", () => {
    const sparse = series((d) => (d.endsWith("-05") ? 50 : 0), "2026-12-10");
    expect(forecastOf(sparse, "2026-12-10")).toMatchObject({ status: "insufficient", forecast: null, low: null, avgErrorPct: null });
    const recent = Object.fromEntries(dateRange("2026-11-20", 21).map((d) => [d, 100]));
    expect(forecastOf(recent, "2026-12-10").status).toBe("insufficient");
  });

  it("joins the sold line and the forecast line on the last complete day", () => {
    const { points } = forecastOf(series(() => 100, "2026-12-10"), "2026-12-10");
    expect(points).toHaveLength(31);
    expect(points[9]).toMatchObject({ sold: 1000, forecast: 1000, lastYear: 1000 });
    expect(points[10]).toMatchObject({ sold: null, forecast: 1100 });
    expect(points[30].forecast).toBe(3100);
  });
});

describe("report", () => {
  const channel = (end: string) => ({ net: series(() => 90, end), gross: series(() => 100, end) });

  it("leaves today out", () => {
    const r = buildForecastReport({ ALL: channel("2026-12-26") }, new Date("2026-12-26T10:00:00Z"));
    expect(r).toMatchObject({ month: "2026-12", lastCompleteDay: "2026-12-25" });
    expect(r.channels.ALL.gross.sold).toBe(2500);
  });

  it("leaves the last loaded day out when the data is old, and refuses data from another month", () => {
    const now = new Date("2026-12-26T10:00:00Z");
    expect(buildForecastReport({ ALL: channel("2026-12-20") }, now).lastCompleteDay).toBe("2026-12-19");
    expect(() => buildForecastReport({ ALL: channel("2026-11-20") }, now)).toThrow(/2026-11-20/);
  });

  it("trusts the date of the Amazon sales, not that of a channel loaded apart", () => {
    const now = new Date("2026-12-26T10:00:00Z");
    const daily = { ALL: channel("2026-12-26"), AMAZON_ALL: channel("2026-10-13"), PrestaShop: channel("2026-12-26") };
    expect(() => buildForecastReport(daily, now)).toThrow(/2026-10-13/);
  });

  it("saves each day and checks last month's mid-month forecast", async () => {
    const store: Record<string, any> = {};
    const read = async (key: string) => store[key] ?? null;
    const write = async (key: string, data: unknown) => {
      store[key] = data;
    };
    for (const now of ["2026-11-06", "2026-11-17", "2026-11-28", "2026-12-04"]) {
      await publishSalesForecast(buildForecastReport({ ALL: channel(now) }, new Date(`${now}T09:00:00Z`)), read, write);
    }
    expect(Object.keys(store["sales:forecast:history"])).toEqual(["2026-11-05", "2026-11-16", "2026-11-27", "2026-12-03"]);
    expect(store["sales:forecast"].previousMonth.ALL.gross).toEqual({ date: "2026-11-16", forecast: 3000, real: 3000 });
  });

  it("does not write anything when the history cannot be read", async () => {
    const write = vi.fn();
    const report = buildForecastReport({ ALL: channel("2026-12-26") }, new Date("2026-12-26T10:00:00Z"));
    await expect(publishSalesForecast(report, async () => Promise.reject(new Error("503")), write)).rejects.toThrow("503");
    expect(write).not.toHaveBeenCalled();
  });
});

describe("daily sales", () => {
  it("adds shipping, skips cancelled orders and subtracts returns on their date and channel", () => {
    const sale = { "purchase-date": "2026-12-01T10:00:00Z", "order-status": "Shipped", "sales-channel": "Amazon.es", "item-price": "10", "shipping-price": "4" };
    const out = dailyByChannel(
      [sale, { ...sale, "order-status": "Cancelled" }, { ...sale, "sales-channel": "Temu" }],
      [{ "order-id": "1", sku: "A", quantity: "2", "return-date": "2026-12-03" }],
      new Map([["1|A", { unitPrice: 5, channel: "Amazon.es" }]])
    );
    expect(out.ALL.gross).toEqual({ "2026-12-01": 28, "2026-12-03": 0 });
    expect(out.AMAZON_ALL.net).toEqual({ "2026-12-01": 14, "2026-12-03": -10 });
    expect(out.Temu.net).toEqual({ "2026-12-01": 14 });
  });
});

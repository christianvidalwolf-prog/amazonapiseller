import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { joinSalesLines, salesYears, yearsInRange } from "../../lib/salesFiles";
import type { SpApiClient } from "../../spapi/client";
import { SalesService } from "./sales.service";
import { SalesForecastService } from "./salesForecast.service";

const HEADER = "amazon-order-id;purchase-date;order-status;sales-channel;sku;quantity;item-price;shipping-price";
const sale = (id: string, date: string, price: number, channel = "Amazon.es") =>
  `${id};${date}T10:00:00+00:00;Shipped;${channel};SKU1;1;${price};0`;
const daily = (year: number, price: number, until = "12-31") => {
  const lines: string[] = [];
  for (let t = Date.UTC(year, 0, 1); t <= Date.parse(`${year}-${until}T00:00:00Z`); t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    lines.push(sale(`O-${date}`, date, price));
  }
  return lines;
};

describe("sales across years", () => {
  let root: string;
  const amazon = { request: vi.fn(() => Promise.reject(new Error("no debe llamar a Amazon"))) };
  const service = new SalesService(amazon as unknown as SpApiClient, ["ES"]);
  const write = (name: string, lines: string[]) => fs.writeFileSync(path.join(root, name), `\uFEFF${[HEADER, ...lines].join("\n")}\n`);

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "ventas-"));
    fs.mkdirSync(path.join(root, "backend"));
    vi.spyOn(process, "cwd").mockReturnValue(path.join(root, "backend"));
    vi.useFakeTimers({ now: new Date("2027-01-10T09:00:00Z"), toFake: ["Date"] });
    write("ventas_2025.csv", daily(2025, 50));
    write("ventas_2026.csv", daily(2026, 100));
    write("ventas_2027.csv", daily(2027, 200, "01-10"));
    fs.writeFileSync(
      path.join(root, "devoluciones_2027.csv"),
      "return-date\torder-id\tsku\tquantity\n2027-01-05T00:00:00Z\tO-2026-12-20\tSKU1\t1\n"
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("compares 2027 with 2026 and values the return of a 2026 order", async () => {
    const { summaries } = await service.getSalesReport("2027-01-01T00:00:00.000Z", "2027-01-10T23:59:59.999Z");
    expect(summaries.ALL).toMatchObject({ totalRevenue: 2000, returnedRevenue: 100, netRevenue: 1900, prevYearTotalRevenue: 1000 });
    expect(summaries["Amazon.es"].returnedRevenue).toBe(100);
  });

  it("keeps 2026 against 2025", async () => {
    const { summaries } = await service.getSalesReport("2026-01-01T00:00:00.000Z", "2026-12-31T23:59:59.999Z");
    expect(summaries.ALL).toMatchObject({ totalRevenue: 36500, prevYearTotalRevenue: 18250 });
  });

  it("joins both files when the period spans the new year", async () => {
    const { summaries } = await service.getSalesReport("2026-12-12T00:00:00.000Z", "2027-01-10T23:59:59.999Z");
    expect(summaries.ALL).toMatchObject({ totalRevenue: 20 * 100 + 10 * 200, prevYearTotalRevenue: 20 * 50 + 10 * 100 });
    const week = await service.getPeriodDetails("2026-12-28", "2027-01-03");
    expect(week.orders).toHaveLength(7);
  });

  it("returns an empty year, without asking Amazon, while 2027 has no sales yet", async () => {
    fs.rmSync(path.join(root, "ventas_2027.csv"));
    fs.rmSync(path.join(root, "devoluciones_2027.csv"));
    const { summaries } = await service.getSalesReport("2027-01-01T00:00:00.000Z", "2027-01-01T06:00:00.000Z");
    expect(summaries.ALL).toMatchObject({ totalRevenue: 0, byDay: [] });
    expect(amazon.request).not.toHaveBeenCalled();
  });

  it("forecasts January 2027", async () => {
    const report = await new SalesForecastService(service).getForecast();
    expect(report).toMatchObject({ month: "2027-01", lastCompleteDay: "2027-01-09" });
    expect(report.channels.ALL.gross).toMatchObject({ status: "ok", sold: 1800, lastYearTotal: 3100 });
  });
});

describe("yearly files", () => {
  it("covers every year from 2025", () => {
    expect(salesYears(new Date("2028-02-01T00:00:00Z"))).toEqual([2025, 2026, 2027, 2028]);
    expect(yearsInRange("2024-12-12", "2026-01-10")).toEqual([2025, 2026]);
    expect(yearsInRange("2024-01-01", "2024-12-31")).toEqual([]);
  });

  it("joins exports with their columns in another order and drops old lines", () => {
    const lines = joinSalesLines(
      ["\uFEFFasin;purchase-date;sku\nA2;2027-01-02;S2\n", "sku;asin;purchase-date\nS1;A1;2026-06-01\nS0;A0;2025-06-01\n"],
      "2026-01-05"
    );
    expect(lines).toEqual(["asin;purchase-date;sku", "A2;2027-01-02;S2", "A1;2026-06-01;S1"]);
  });
});

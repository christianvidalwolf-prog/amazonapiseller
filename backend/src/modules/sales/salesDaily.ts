/** Daily net/gross sales per channel, with the same definitions as the sales summary (spec sales §2). */
interface OrderInfo {
  unitPrice: number;
  channel: string;
}
interface DailySeries {
  net: Record<string, number>;
  gross: Record<string, number>;
}
interface Movement {
  channel: string;
  date: string;
  gross: number;
  net: number;
}

const ALL = "ALL";
const AMAZON_ALL = "AMAZON_ALL";
const UNKNOWN = "Desconocido";

const money = (value: string | undefined): number => Number.parseFloat((value ?? "0").replace(",", ".")) || 0;
const isAmazon = (channel: string): boolean => channel.startsWith("Amazon") || channel.startsWith("Non-Amazon");

function saleOf(row: Record<string, string>): Movement[] {
  const date = (row["purchase-date"] ?? "").slice(0, 10);
  if (!date || (row["order-status"] ?? "").toLowerCase() === "cancelled") return [];
  const amount = money(row["item-price"]) + money(row["shipping-price"]);
  return [{ channel: row["sales-channel"] || UNKNOWN, date, gross: amount, net: amount }];
}

function returnOf(row: Record<string, string>, orders: ReadonlyMap<string, OrderInfo>): Movement[] {
  const date = (row["return-date"] ?? "").slice(0, 10);
  if (!date) return [];
  const orderId = row["order-id"] ?? "";
  const order = orders.get(`${orderId}|${row["sku"] ?? ""}`) ?? orders.get(orderId);
  const quantity = Number.parseInt(row["quantity"] ?? "1", 10) || 1;
  return [{ channel: order?.channel || UNKNOWN, date, gross: 0, net: -(order?.unitPrice ?? 0) * quantity }];
}

export function dailyByChannel(
  rows: Record<string, string>[],
  returns: Record<string, string>[],
  orders: ReadonlyMap<string, OrderInfo>
): Record<string, DailySeries> {
  const out: Record<string, DailySeries> = {};
  const movements = [...rows.flatMap(saleOf), ...returns.flatMap((r) => returnOf(r, orders))];
  for (const { channel, date, gross, net } of movements) {
    for (const key of isAmazon(channel) ? [channel, ALL, AMAZON_ALL] : [channel, ALL]) {
      out[key] ??= { net: {}, gross: {} };
      out[key].gross[date] = (out[key].gross[date] ?? 0) + gross;
      out[key].net[date] = (out[key].net[date] ?? 0) + net;
    }
  }
  return out;
}

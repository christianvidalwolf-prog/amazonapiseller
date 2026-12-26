import type { Inventory, Stock } from "./fbaLive";
import type { PeriodOrderDetail } from "../components/sales/PeriodSalesDetail";
import { readSnapshot, writeSnapshot } from "./snapshots";
import { fetchStock, stockKey } from "./fbaLive";

const madrid = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" });
const day = 86400000;
const dateNumber = (d: Date) => Date.parse(madrid.format(d)) / day;
type Sales = { sales_7: number; sales_30: number; sales_60: number };
const zero = { sales_7: 0, sales_30: 0, sales_60: 0 };
export function aggregate(orders: PeriodOrderDetail[], today: number) {
  const result = new Map<string, Sales>();
  for (const o of orders) {
    if (
      o.orderStatus !== "Shipped" ||
      o.fulfillmentChannel !== "FBA" ||
      !o.salesChannel.startsWith("Amazon.")
    )
      continue;
    const age = today - dateNumber(new Date(o.purchaseDate));
    if (age < 1 || age > 60) continue;
    for (const i of o.items) {
      if (!i.sku || !Number.isSafeInteger(i.quantity) || i.quantity < 0)
        throw Error("Venta inválida");
      const s = result.get(i.sku) ?? { ...zero };
      if (age <= 7) s.sales_7 += i.quantity;
      if (age <= 30) s.sales_30 += i.quantity;
      s.sales_60 += i.quantity;
      result.set(i.sku, s);
    }
  }
  return result;
}
async function sales() {
  const today = dateNumber(new Date());
  const months = new Set<string>();
  for (let i = 0; i <= 61; i++)
    months.add(new Date((today - i) * day).toISOString().slice(0, 7));
  const rows = await Promise.all(
    [...months].map(async (month) => {
      const row = await readSnapshot("sales:details:" + month);
      const orders = (row?.data as { orders: PeriodOrderDetail[] })?.orders;
      if (
        !row ||
        !Array.isArray(orders) ||
        Date.now() - Date.parse(row.updated_at) > 30 * 3600000
      )
        throw Error("Histórico incompleto");
      return orders;
    }),
  );
  return aggregate(rows.flat(), today);
}
export type Base = Sales & {
  sku: string;
  asin: string;
  title: string;
  provider: string;
  sales_365: number;
  supp_stock: number;
  review: boolean;
  blocked: boolean;
  is_back_in_stock: boolean;
  is_slow_moving: boolean;
};
export function combine(
  products: Base[],
  inv: Inventory | null,
  history: Map<string, Sales> | null,
) {
  const stocks = new Map<string, Stock | null>();
  for (const item of inv?.items ?? []) {
    const key = item.sku + "|" + item.asin;
    stocks.set(key, stocks.has(key) ? null : item);
  }
  const useSales = !!history && products.some((p) => history.has(p.sku));
  const rows = products.map((p) => {
    const stock = stocks.get(p.sku + "|" + p.asin);
    const { sales_7, sales_30, sales_60 } = useSales
      ? (history.get(p.sku) ?? zero)
      : p;
    const rate =
      (sales_7 * 0.5) / 7 + (sales_30 * 0.3) / 30 + (sales_60 * 0.2) / 60;
    const total = stock
      ? stock.stock_amz + stock.sent_to_fba + stock.receiving
      : 0;
    const need = Math.ceil(rate * 30 - 1e-9) - total;
    return {
      ...p,
      sales_7,
      sales_30,
      sales_60,
      stock_amz: stock?.stock_amz ?? null,
      sent_to_fba: stock?.sent_to_fba ?? null,
      receiving: stock?.receiving ?? null,
      working: stock?.working ?? null,
      reserved: stock?.reserved ?? null,
      days_left: stock && rate ? Math.floor(total / rate + 1e-9) : null,
      final_rec:
        !stock || p.blocked || p.review
          ? 0
          : Math.min(p.supp_stock, Math.max(0, need)),
    };
  });
  return { products: rows, useSales };
}
let pending: Promise<Inventory> | undefined;
async function refresh() {
  const inv = await fetchStock();
  await writeSnapshot(stockKey, inv).catch(() =>
    console.warn("No se pudo guardar la copia FBA"),
  );
  return inv;
}
export async function report(force = false) {
  const [base, backup, history] = await Promise.all([
    readSnapshot("replenishment:v1"),
    readSnapshot(stockKey).catch(() => null),
    sales().catch(() => null),
  ]);
  const data = base?.data as { asOf: string; products: Base[] };
  if (!data?.products?.length) throw Error("Sin catálogo");
  let inventory = (backup?.data as Inventory) ?? null;
  let source = "Copia SP-API";
  if (force || !inventory || Date.now() - Date.parse(inventory.at) >= 900000) {
    try {
      pending ??= refresh().finally(() => {
        pending = undefined;
      });
      inventory = await pending;
      source = "Amazon SP-API";
    } catch (error) {
      console.warn(
        "FBA refresh",
        (error as { statusCode?: number }).statusCode ?? (error as Error).name,
      );
      source = inventory
        ? "Respaldo · Amazon no respondió"
        : "Sin inventario Amazon";
    }
  }
  return {
    ...combine(data.products, inventory, history),
    source,
    at: inventory?.at ?? null,
    asOf: data.asOf,
  };
}

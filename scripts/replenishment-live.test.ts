import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregate, combine, type Base } from "../frontend/lib/replenishment";
const product: Base = {
  sku: "A",
  asin: "X",
  title: "A",
  provider: "S",
  review: false,
  blocked: false,
  is_back_in_stock: false,
  is_slow_moving: false,
  sales_7: 21,
  sales_30: 60,
  sales_60: 90,
  sales_365: 100,
  supp_stock: 150,
};
const inv = {
  at: "2026-12-12",
  items: [
    {
      sku: "A",
      asin: "X",
      stock_amz: 10,
      sent_to_fba: 3,
      receiving: 2,
      working: 100,
      reserved: 100,
    },
  ],
};
test("30 días, sin reservas ni preparación y limitado por proveedor", () => {
  const rows = combine(
    [
      product,
      { ...product, supp_stock: 3 },
      { ...product, blocked: true },
      { ...product, review: true },
    ],
    inv,
    null,
  ).products;
  assert.deepEqual(
    rows.map((p) => p.final_rec),
    [57, 3, 0, 0],
  );
  assert.equal(rows[0].days_left, 6);
});
test("Una ausencia o duplicado de Amazon no equivale a una rotura", () => {
  for (const stock of [null, { ...inv, items: [...inv.items, ...inv.items] }]) {
    const [r] = combine([product], stock, null).products;
    assert.equal(r.stock_amz, null);
    assert.equal(r.final_rec, 0);
  }
});
test("Días completos Madrid y solo pedidos enviados FBA de Amazon", () => {
  const o = {
    purchaseDate: "2026-12-10T23:30:00Z",
    orderStatus: "Shipped",
    fulfillmentChannel: "FBA",
    salesChannel: "Amazon.es",
    items: [{ sku: "A", quantity: 2 }],
  };
  const orders = [
    o,
    { ...o, orderStatus: "Pending" },
    { ...o, fulfillmentChannel: "FBM" },
    { ...o, salesChannel: "Cdiscount" },
    { ...o, purchaseDate: "2026-12-11T23:00:00Z" },
    { ...o, purchaseDate: "2026-12-04T10:00:00Z" },
  ];
  assert.deepEqual(
    aggregate(
      orders as Parameters<typeof aggregate>[0],
      Date.parse("2026-12-12") / 86400000,
    ).get("A"),
    { sales_7: 2, sales_30: 4, sales_60: 4 },
  );
});

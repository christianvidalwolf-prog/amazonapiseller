/**
 * Normaliza el precio B2B: iguala el precio de negocio al precio de venta (sin descuento),
 * manteniendo el plan de cantidad a partir de 4 unidades.
 *
 *   npx tsx scripts/ops/fix-b2b.ts            (simulación, lee /tmp/b2b_*.json)
 *   APPLY=1 npx tsx scripts/ops/fix-b2b.ts
 */
import { readFileSync } from "node:fs";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const CCS = (process.env.CCS ?? "DE,FR,IT").split(",");
const client = new SpApiClient({ credentials: env.spApi });

for (const cc of CCS) {
  const mp = EU_MARKETPLACES[cc];
  let rows: any[] = [];
  try { rows = JSON.parse(readFileSync(`/tmp/b2b_${cc}.json`, "utf8")); } catch { continue; }
  console.log(`\n===== ${cc} · ${rows.length} SKUs`);
  for (const r of rows) {
    try {
      const { getListingsItem } = await import("../../src/spapi/endpoints/listingsItems");
      const cur: any = await getListingsItem(client, { sellerId: env.sellerId, sku: r.sku, marketplaceIds: [mp.id], includedData: ["summaries", "attributes"] });
      const po: any[] = JSON.parse(JSON.stringify(cur.attributes?.purchasable_offer ?? []));
      const all = po.find((o) => String(o.audience).toUpperCase() === "ALL");
      const b2b = po.find((o) => String(o.audience).toUpperCase() === "B2B");
      if (!all || !b2b) { console.log(`  ${r.sku}: sin ALL o B2B → omitido`); continue; }
      const allPrice = all.our_price?.[0]?.schedule?.[0]?.value_with_tax;
      const before = b2b.our_price?.[0]?.schedule?.[0]?.value_with_tax;
      b2b.our_price = [{ schedule: [{ value_with_tax: allPrice }] }];
      const levels = b2b.quantity_discount_plan?.[0]?.schedule?.[0]?.levels ?? [];
      const bad = levels.filter((l: any) => Number(l.lower_bound) < 4);
      if (bad.length) console.log(`  AVISO ${r.sku}: tramos <4 → ${JSON.stringify(bad)}`);

      const pt = (cur.summaries ?? [])[0]?.productType;
      const payload = { productType: pt, patches: [{ op: "replace" as const, path: "/attributes/purchasable_offer", value: po }] };
      const pv = await patchListingsItem(client, { sellerId: env.sellerId, sku: r.sku, marketplaceIds: [mp.id], mode: "VALIDATION_PREVIEW" }, payload);
      const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
      console.log(`  ${r.sku}: B2B ${before} → ${allPrice} · preview ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 60)}` : ""}`);
      if (APPLY && pv.status !== "INVALID") {
        await patchListingsItem(client, { sellerId: env.sellerId, sku: r.sku, marketplaceIds: [mp.id] }, payload);
      }
    } catch (e: any) {
      console.log(`  ${r.sku}: ERROR ${String(e?.message).slice(0, 70)}`);
    }
    await new Promise((res) => setTimeout(res, 700));
  }
}

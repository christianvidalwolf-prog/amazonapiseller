/** READ-ONLY. Estado de una familia (parentage/color) por SKU en varios marketplaces. */
import { readFileSync } from "node:fs";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const SKUS = (process.env.SKUS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const CCS = (process.env.CCS ?? "ES,DE,FR,IT").split(",").map((s) => s.trim()).filter(Boolean);
if (!SKUS.length) throw new Error("Falta SKUS=a,b,c");

const client = new SpApiClient({ credentials: env.spApi });
const one = (v: any) => (Array.isArray(v) ? v[0]?.value ?? v[0]?.name : undefined) ?? "—";

for (const cc of CCS) {
  const mp = EU_MARKETPLACES[cc];
  if (!mp) continue;
  console.log(`\n===== ${cc}`);
  for (const sku of SKUS) {
    try {
      const r: any = await getListingsItem(client, {
        sellerId: env.sellerId, sku, marketplaceIds: [mp.id], includedData: ["summaries", "attributes"],
      });
      const a = r.attributes ?? {};
      const s = (r.summaries ?? [])[0] ?? {};
      const parent = Array.isArray(a.child_parent_sku_relationship) ? a.child_parent_sku_relationship[0]?.parent_sku : undefined;
      console.log(
        `${sku.padEnd(20)} ${String(s.productType ?? "—").padEnd(16)} ` +
        `parentage=${one(a.parentage_level)} parent=${parent ?? "—"} color=${one(a.color)} size=${one(a.size)}`
      );
    } catch (e: any) {
      console.log(`${sku.padEnd(20)} ERROR ${String(e?.message ?? e).slice(0, 60)}`);
    }
  }
}

/** READ-ONLY. Vuelca título, bullets, descripción y dimensiones de un SKU en ES/DE/FR/IT como JSON. SKU=... npx tsx scripts/ops/dump-content-json.ts */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const SKU = process.env.SKU ?? "";
if (!SKU) throw new Error("Falta SKU");
const KEYS = ["item_name", "bullet_point", "product_description", "item_dimensions", "item_depth_width_height", "item_length_width_height", "item_package_dimensions", "size", "generic_keyword"];
const client = new SpApiClient({ credentials: env.spApi });
const out: Record<string, unknown> = {};
for (const cc of ["ES", "DE", "FR", "IT"]) {
  const mp = EU_MARKETPLACES[cc];
  const r: any = await getListingsItem(client, { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mp.id], includedData: ["attributes", "summaries"] });
  const a = r.attributes ?? {};
  out[cc] = { productType: r.summaries?.[0]?.productType, asin: r.summaries?.[0]?.asin, ...Object.fromEntries(KEYS.filter((k) => a[k]).map((k) => [k, a[k]])) };
}
console.log(JSON.stringify(out, null, 1));

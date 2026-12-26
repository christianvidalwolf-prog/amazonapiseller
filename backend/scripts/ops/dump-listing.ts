/**
 * READ-ONLY. Vuelca el listing de un SKU (ES por defecto) para auditar
 * product_type, parentage, variación y atributos clave. No escribe nada.
 *
 *   SKU=1673SGI npx tsx scripts/ops/dump-listing.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const SKU = process.env.SKU ?? "";
const CC = process.env.MP ?? "ES";
if (!SKU) throw new Error("Falta SKU");

const mp = EU_MARKETPLACES[CC];
if (!mp) throw new Error(`Marketplace desconocido: ${CC}`);

const client = new SpApiClient({ credentials: env.spApi });
const res = await getListingsItem(client, {
  sellerId: env.sellerId,
  sku: SKU,
  marketplaceIds: [mp.id],
  includedData: ["summaries", "attributes", "issues"],
  issueLocale: "es_ES",
});

const summaries = (res.summaries as any[]) ?? [];
const attrs = (res.attributes as Record<string, unknown>) ?? {};
const issues = (res.issues as any[]) ?? [];

const s = summaries[0] ?? {};
console.log(`SKU ${SKU} · ${CC}`);
console.log(`productType: ${s.productType ?? "(sin dato)"}`);
console.log(`asin: ${s.asin ?? "—"}  status: ${(s.status ?? []).join(",")}`);
console.log(`item_name: ${s.itemName ?? "—"}`);
console.log(`browseNode: ${s.browseClassification?.displayName ?? "—"}`);
console.log(`\nATRIBUTOS (${Object.keys(attrs).length}):`);
console.log(Object.keys(attrs).sort().join(", "));

const pick = [
  "parentage_level",
  "child_parent_sku_relationship",
  "variation_theme",
  "color",
  "size",
  "item_type_keyword",
  "unit_count",
  "number_of_items",
  "material",
  "brand",
  "product_description",
  "bullet_point",
  "item_name",
  "power_plug_type",
  "purchasable_offer",
  "style",
  "size",
  "list_price",
  "parentage_level",
];
console.log("\nCLAVE:");
for (const k of pick) {
  if (attrs[k] !== undefined) console.log(`  ${k} = ${JSON.stringify(attrs[k]).slice(0, 300)}`);
}

if (issues.length) {
  console.log(`\nISSUES (${issues.length}):`);
  for (const i of issues) {
    console.log(`  [${i.severity}] ${i.code}: ${String(i.message).slice(0, 160)}`);
  }
} else {
  console.log("\nISSUES: ninguno");
}

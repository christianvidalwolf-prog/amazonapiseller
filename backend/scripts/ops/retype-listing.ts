/**
 * Reenvía (PUT) un listing existente con un productType válido, conservando sus atributos.
 * Sirve para listings cuyo tipo de producto quedó inválido (error 4000003) y no se pueden
 * ni variar ni republicar por PATCH.
 *
 * Uso (desde backend/):  SKU=xxx CC=DE PT=DOORSTOP npx tsx scripts/ops/retype-listing.ts
 *                        APPLY=1 ... → envía
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const SKU = process.env.SKU ?? "";
const CC = (process.env.CC ?? "DE").toUpperCase();
const PT = process.env.PT ?? "DOORSTOP";
if (!SKU) throw new Error("Falta SKU");
const mp = EU_MARKETPLACES[CC];
const client = new SpApiClient({ credentials: env.spApi });

/** Atributos de variación: se quitan para republicar el listing como suelto. */
const EXTRA_DROP = (process.env.DROP ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const DROP = new Set([...EXTRA_DROP,
  "parentage_level",
  "child_parent_sku_relationship",
  "variation_theme",
  "title_differentiation",
  "swatch_product_image_locator",
]);

const listing: any = await getListingsItem(client, {
  sellerId: env.sellerId,
  sku: SKU,
  marketplaceIds: [mp.id],
  includedData: ["summaries", "attributes"],
});

const attrs: Record<string, unknown> = {};
for (const [k, v] of Object.entries(listing.attributes ?? {})) {
  if (!DROP.has(k)) attrs[k] = v;
}

if (process.env.SET_ASIN) {
  attrs.merchant_suggested_asin = [{ value: process.env.SET_ASIN, marketplace_id: mp.id }];
}

const payload = { productType: PT, requirements: "LISTING" as const, attributes: attrs };
const params = { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mp.id] };

const preview = await previewListingsItem(client, params, payload);
const errs = (preview.issues ?? []).filter((i: any) => i.severity === "ERROR");
console.log(`${CC} ${SKU} → ${PT}: preview ${preview.status} · errores ${errs.length} · atributos ${Object.keys(attrs).length}`);
for (const i of errs.slice(0, 8)) console.log(`   ${i.code}: ${String(i.message).slice(0, 170)}`);

if (APPLY && preview.status !== "INVALID") {
  const res = await putListingsItem(client, params, payload);
  console.log(`APLICADO ${res.status} asin=${(res as any).asin ?? ""}`);
  for (const i of (res.issues ?? []).filter((x: any) => x.severity === "ERROR").slice(0, 6)) {
    console.log(`   ${i.code}: ${String(i.message).slice(0, 170)}`);
  }
}

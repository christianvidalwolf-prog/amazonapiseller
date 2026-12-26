/**
 * Crea (o valida) un padre de variación en ES/DE/FR/IT a partir de los atributos de un hijo ya existente.
 * Quita lo que es de cada hijo (GTIN, oferta, precio, stock, imágenes, dimensiones, color/talla, relación)
 * y deja: marca, textos, país de origen, DG, etc., con nombre localizado y parentage=parent.
 *
 * Uso (simulación por defecto):
 *   SKU_PADRE=PARENT-B418-PLATOCRISTALGRAB PLANTILLA=247193CLM npx tsx scripts/ops/create-parent.ts
 *   ... APPLY=1  → envía el PUT real
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = process.env.SKU_PADRE ?? "";
const TEMPLATE = process.env.PLANTILLA ?? "";
const THEME = "SIZE";
const PRODUCT_TYPE = "DISHWARE_PLATE";
const NAMES: Record<string, { lang: string; name: string }> = {
  ES: { lang: "es_ES", name: "ROCKING GIFTS Plato de Cristal Grabado - Varios Tamaños" },
  DE: { lang: "de_DE", name: "ROCKING GIFTS Gravierter Kristallteller - Verschiedene Größen" },
  FR: { lang: "fr_FR", name: "ROCKING GIFTS Assiette en Cristal Gravé - Plusieurs Tailles" },
  IT: { lang: "it_IT", name: "ROCKING GIFTS Piatto in Cristallo Inciso - Varie Misure" },
};
/** Obligatorios que el padre necesita en cada país si la plantilla no los trae (valores de ES, textos traducidos). */
const FILL: Record<string, Record<string, string>> = {
  ES: {},
  DE: { brand: "ROCKING GIFTS", country_of_origin: "ES", batteries_required: "false", supplier_declared_dg_hz_regulation: "not_applicable",
    bullet_point: "Gravierter Kristallteller in verschiedenen Größen, spülmaschinenfest",
    product_description: "ROCKING GIFTS Gravierter Kristallteller, Glasgeschirr zum Servieren, spülmaschinenfest" },
  FR: { brand: "ROCKING GIFTS", country_of_origin: "ES", batteries_required: "false", supplier_declared_dg_hz_regulation: "not_applicable",
    bullet_point: "Assiette en cristal gravé en plusieurs tailles, passe au lave-vaisselle",
    product_description: "ROCKING GIFTS Assiette en cristal gravé, vaisselle en verre à servir, passe au lave-vaisselle" },
  IT: { brand: "ROCKING GIFTS", country_of_origin: "ES", batteries_required: "false", supplier_declared_dg_hz_regulation: "not_applicable",
    bullet_point: "Piatto in cristallo inciso in varie misure, lavabile in lavastoviglie",
    product_description: "ROCKING GIFTS Piatto in cristallo inciso, stoviglie in vetro da portata, lavabile in lavastoviglie" },
};
/** Atributos que son del hijo (no del padre): se quitan al copiar la plantilla. */
const DROP = new Set([
  "externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price",
  "color", "size", "model_number", "part_number", "item_depth_width_height", "item_weight", "item_dimensions",
  "item_package_dimensions", "number_of_items", "merchant_shipping_group", "child_parent_sku_relationship",
  "parentage_level", "variation_theme", "title_differentiation", "item_name", "main_product_image_locator",
  "swatch_product_image_locator", ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`),
]);

if (!PARENT || !TEMPLATE) throw new Error("Falta SKU_PADRE o PLANTILLA");
const client = new SpApiClient({ credentials: env.spApi });

for (const [cc, info] of Object.entries(EU_MARKETPLACES)) {
  if (!NAMES[cc]) continue;
  const mp = info.id;
  let tpl: any;
  try {
    tpl = await getListingsItem(client, { sellerId: env.sellerId, sku: TEMPLATE, marketplaceIds: [mp], includedData: ["attributes"] });
  } catch (e) {
    console.log(`${cc}: sin plantilla ${TEMPLATE} (${String(e).slice(0, 100)}) → omitido`);
    continue;
  }
  const attrs: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = v;
  const fill = FILL[cc];
  for (const [k, v] of Object.entries(fill)) {
    if (!attrs[k]) attrs[k] = (typeof v === "string" && (k === "bullet_point" || k === "product_description"))
      ? [{ value: v, language_tag: NAMES[cc].lang, marketplace_id: mp }]
      : [{ value: v, marketplace_id: mp, ...(k === "brand" ? { language_tag: NAMES[cc].lang } : {}) }];
  }
  attrs.item_name = [{ value: NAMES[cc].name, language_tag: NAMES[cc].lang, marketplace_id: mp }];
  attrs.parentage_level = [{ value: "parent", marketplace_id: mp }];
  attrs.variation_theme = [{ name: THEME, marketplace_id: mp }];
  const payload = { productType: PRODUCT_TYPE, requirements: "LISTING" as const, attributes: attrs };
  const params = { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp] };
  const preview = await putListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, payload);
  const errs = (preview.issues ?? []).filter((i: any) => i.severity === "ERROR");
  console.log(`${cc}: preview ${preview.status} · errores ${errs.length}`);
  for (const i of errs.slice(0, 6)) console.log(`   ${i.code}: ${String(i.message).slice(0, 160)}`);
  if (APPLY && preview.status !== "INVALID") {
    const r = await putListingsItem(client, params, payload);
    console.log(`${cc}: APLICADO ${r.status} asin=${r.asin ?? ""}`);
  } else if (APPLY) console.log(`${cc}: no aplicado (INVALID)`);
}

/**
 * Crea (valida) el padre de variación de los termómetros de pared decorativos.
 * Simulación por defecto; APPLY=1 para enviar el PUT real.
 *
 *   TEMPLATE_SKU=1673SGI npx tsx scripts/ops/create-parent-termometros.ts
 *   APPLY=1 TEMPLATE_SKU=1673SGI npx tsx scripts/ops/create-parent-termometros.ts
 *
 * productType real: SCULPTURE (verificado con dump-listing.ts)
 * Tema: COLOR/NUMBER_OF_ITEMS — permite diseño + unidades en el mismo selector,
 * así entran el unitario y los packs sin mentir en la variación.
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = process.env.SKU_PADRE ?? "TERMOPARED-PARENT";
const TEMPLATE = process.env.TEMPLATE_SKU ?? "1673SGI";
const PRODUCT_TYPE = process.env.PT ?? "SCULPTURE";
const THEME = process.env.THEME ?? "COLOR";

const NAMES: Record<string, { lang: string; name: string; bullets: string[]; desc: string }> = {
  ES: {
    lang: "es_ES",
    name: process.env.PARENT_NAME ?? "ROCKING GIFTS Termómetro de Pared Decorativo",
    bullets: [
      "Elige tu diseño y tu formato: termómetros decorativos de pared en versión individual o en packs de 2 y 3 unidades.",
      "Doble escala Celsius y Fahrenheit con lectura clara y tubo capilar visible.",
      "Fabricados en metal o hierro colado con acabado decorativo para interior y exterior protegido.",
      "Incluyen orificio superior para colgar con un clavo o gancho en cualquier pared.",
    ],
    desc:
      "Colección de termómetros de pared decorativos de ROCKING GIFTS. Selecciona el diseño que mejor encaje con tu espacio y el formato que necesites: una unidad para un detalle puntual, o packs de 2 y 3 modelos para repartir por distintas estancias o para regalar. Todos miden la temperatura ambiente con doble escala en grados Celsius y Fahrenheit.",
  },
};

/** Atributos que pertenecen al hijo, no al padre. */
const DROP = new Set([
  "externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price",
  "color", "size", "number_of_items", "model_number", "part_number",
  "item_depth_width_height", "item_weight", "item_dimensions", "item_package_dimensions",
  "merchant_shipping_group", "child_parent_sku_relationship", "parentage_level", "variation_theme",
  "title_differentiation", "item_name", "main_product_image_locator", "swatch_product_image_locator",
  ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`),
]);

if (!TEMPLATE) throw new Error("Falta TEMPLATE_SKU");
const client = new SpApiClient({ credentials: env.spApi });

for (const [cc, info] of Object.entries(EU_MARKETPLACES)) {
  const N = NAMES[cc];
  if (!N) continue;
  const mp = info.id;
  let tpl: any;
  try {
    tpl = await getListingsItem(client, {
      sellerId: env.sellerId, sku: TEMPLATE, marketplaceIds: [mp], includedData: ["attributes"],
    });
  } catch (e) {
    console.log(`${cc}: sin plantilla ${TEMPLATE} (${String(e).slice(0, 90)}) → omitido`);
    continue;
  }

  const attrs: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = v;

  const tag = { language_tag: N.lang, marketplace_id: mp };
  attrs.item_name = [{ value: N.name, ...tag }];
  attrs.bullet_point = N.bullets.map((b) => ({ value: b, ...tag }));
  attrs.product_description = [{ value: N.desc, ...tag }];
  attrs.parentage_level = [{ value: "parent", marketplace_id: mp }];
  attrs.variation_theme = [{ name: THEME, marketplace_id: mp }];

  const payload = { productType: PRODUCT_TYPE, requirements: "LISTING" as const, attributes: attrs };
  const params = { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp] };

  console.log(`\n=== ${cc} · ${PARENT} · theme=${THEME}`);
  console.log(`atributos enviados: ${Object.keys(attrs).length}`);
  const preview = await putListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, payload);
  const issues = (preview.issues ?? []) as any[];
  const errs = issues.filter((i) => i.severity === "ERROR");
  const warns = issues.filter((i) => i.severity === "WARNING");
  console.log(`preview: ${preview.status} · errores ${errs.length} · avisos ${warns.length}`);
  for (const i of [...errs, ...warns].slice(0, 10)) {
    console.log(`   [${i.severity}] ${i.code} ${(i.attributeNames ?? []).join(",")}: ${String(i.message).slice(0, 150)}`);
  }

  if (APPLY && preview.status !== "INVALID") {
    const r = await putListingsItem(client, params, payload);
    console.log(`${cc}: APLICADO ${r.status}`);
  }
}

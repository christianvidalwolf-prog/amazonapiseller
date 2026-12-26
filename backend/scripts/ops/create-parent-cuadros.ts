/**
 * Crea el padre de variantes de los cuadros/lienzos SGI (productType SCULPTURE, tema COLOR).
 * Copia los atributos comunes de la plantilla 37762SGI y quita los del hijo.
 * Uso: npx tsx scripts/ops/create-parent-cuadros.ts  ·  APPLY=1 ... para enviar.
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = process.env.SKU_PADRE ?? "CUADROS-LIENZO-SGI";
const TEMPLATE = process.env.PLANTILLA ?? "37762SGI";
const THEME = "COLOR";
const PRODUCT_TYPE = "SCULPTURE";

const NAMES: Record<string, { lang: string; name: string; bullet: string; desc: string }> = {
  ES: { lang: "es_ES", name: "ROCKING GIFTS Cuadros de Lienzo - Varios Diseños y Tamaños", bullet: "Cuadros decorativos de lienzo impreso en varios diseños y tamaños para decorar paredes del hogar.", desc: "Colección de cuadros decorativos de lienzo impreso. Varios diseños y tamaños para salón, dormitorio, oficina o cualquier pared del hogar." },
  DE: { lang: "de_DE", name: "ROCKING GIFTS Leinwandbilder - Verschiedene Designs und Größen", bullet: "Dekorative Leinwandbilder in verschiedenen Designs und Größen für die Wandgestaltung im Haus.", desc: "Kollektion dekorativer Leinwandbilder. Verschiedene Designs und Größen für Wohnzimmer, Schlafzimmer, Büro oder jede Wand im Haus." },
  FR: { lang: "fr_FR", name: "ROCKING GIFTS Tableaux sur Toile - Plusieurs Designs et Tailles", bullet: "Tableaux décoratifs sur toile imprimée, disponibles en plusieurs designs et tailles pour décorer les murs de la maison.", desc: "Collection de tableaux décoratifs sur toile imprimée. Plusieurs designs et tailles pour le salon, la chambre, le bureau ou tout mur de la maison." },
  IT: { lang: "it_IT", name: "ROCKING GIFTS Quadri su Tela - Vari Design e Dimensioni", bullet: "Quadri decorativi su tela stampata, disponibili in vari design e dimensioni per decorare le pareti di casa.", desc: "Collezione di quadri decorativi su tela stampata. Vari design e dimensioni per soggiorno, camera da letto, ufficio o qualsiasi parete di casa." },
};

const DROP = new Set([
  "externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price",
  "color", "size", "model_number", "part_number", "item_depth_width_height", "item_weight", "item_dimensions",
  "item_package_dimensions", "number_of_items", "merchant_shipping_group", "child_parent_sku_relationship",
  "parentage_level", "variation_theme", "title_differentiation", "item_name", "main_product_image_locator",
  "swatch_product_image_locator", ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`),
]);

const client = new SpApiClient({ credentials: env.spApi });
const COUNTRIES = (process.env.COUNTRIES ?? "ES").split(",").map((c) => c.trim().toUpperCase());
for (const [cc, info] of Object.entries(EU_MARKETPLACES)) {
  const names = NAMES[cc];
  if (!names || !COUNTRIES.includes(cc)) continue;
  const mp = info.id;
  let tpl: any;
  try {
    tpl = await getListingsItem(client, { sellerId: env.sellerId, sku: TEMPLATE, marketplaceIds: [mp], includedData: ["attributes"] });
  } catch {
    console.log(`${cc}: sin plantilla ${TEMPLATE} → omitido`);
    continue;
  }
  const attrs: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = v;
  attrs.item_name = [{ value: names.name, language_tag: names.lang, marketplace_id: mp }];
  if (!attrs.brand) attrs.brand = [{ value: "ROCKING GIFTS", language_tag: names.lang, marketplace_id: mp }];
  if (!attrs.country_of_origin) attrs.country_of_origin = [{ value: "ES", marketplace_id: mp }];
  if (!attrs.supplier_declared_dg_hz_regulation) attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mp }];
  if (!attrs.batteries_required) attrs.batteries_required = [{ value: false, marketplace_id: mp }];
  attrs.bullet_point = [{ value: names.bullet, language_tag: names.lang, marketplace_id: mp }];
  attrs.product_description = [{ value: names.desc, language_tag: names.lang, marketplace_id: mp }];
  attrs.parentage_level = [{ value: "parent", marketplace_id: mp }];
  attrs.variation_theme = [{ name: THEME, marketplace_id: mp }];

  const payload = { productType: PRODUCT_TYPE, requirements: "LISTING" as const, attributes: attrs };
  const params = { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp] };
  const preview = await putListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, payload);
  const errs = (preview.issues ?? []).filter((i: any) => i.severity === "ERROR");
  console.log(`${cc}: preview ${preview.status} · errores ${errs.length}`);
  for (const i of errs.slice(0, 6)) console.log(`   ${i.code}: ${String(i.message).slice(0, 170)}`);
  if (APPLY && preview.status !== "INVALID") {
    const r = await putListingsItem(client, params, payload);
    console.log(`${cc}: APLICADO ${r.status} asin=${r.asin ?? ""}`);
  } else if (APPLY) console.log(`${cc}: no aplicado (INVALID)`);
}
process.exit(0);

/**
 * Crea (o valida) un padre de variación nuevo a partir de los atributos de un hijo existente.
 * Quita lo que es del hijo (GTIN, oferta, precio, stock, imágenes, dimensiones, color/talla, relación)
 * y deja marca, textos, país de origen, etc., con `parentage_level=parent` y el `variation_theme` pedido.
 *
 * Sirve para cambiar el eje de una familia: Amazon ignora los PATCH de `variation_theme` sobre una
 * familia viva, así que hay que crear un padre nuevo con el tema correcto y mover los hijos.
 *
 * Uso (simulación por defecto):
 *   SKU_PADRE=PARENT-X PLANTILLA=123SGI THEME=COLOR NOMBRE_ES="..." npx tsx scripts/variantes/create-parent.ts
 *   ... APPLY=1 → envía el PUT real
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = process.env.SKU_PADRE ?? "";
const TEMPLATE = process.env.PLANTILLA ?? "";
const THEME = (process.env.THEME ?? "COLOR").toUpperCase();
const COUNTRIES = (process.env.COUNTRIES ?? "ES,DE,FR,IT").split(",").map((c) => c.trim().toUpperCase());
const TITLE_ES = process.env.NOMBRE_ES ?? "ROCKING GIFTS Producto Decorativo - Varios Modelos";
const NAME: Record<string, { lang: string; name: string }> = {
  ES: { lang: "es_ES", name: TITLE_ES },
  DE: { lang: "de_DE", name: process.env.NOMBRE_DE ?? TITLE_ES },
  FR: { lang: "fr_FR", name: process.env.NOMBRE_FR ?? TITLE_ES },
  IT: { lang: "it_IT", name: process.env.NOMBRE_IT ?? TITLE_ES },
};

/** Contenido del padre por país: DESC_xx y BULLETS_xx (separados por "|"). Sin ellos, texto neutro. */
const bulletsFrom = (raw: string | undefined, fallback: string[]): string[] => {
  const parts = (raw ?? "").split("|").map((x) => x.trim()).filter(Boolean);
  return parts.length ? parts : fallback;
};
const NEUTRAL: Record<string, { bullets: string[]; desc: string }> = {
  ES: {
    bullets: ["Varios modelos y diseños disponibles en la misma ficha.", "Acabado decorativo de calidad, listo para regalar.", "Ideal para decorar cualquier estancia del hogar."],
    desc: "Colección de productos decorativos de ROCKING GIFTS. Elige el modelo y el formato que mejor encaje con tu decoración.",
  },
  DE: {
    bullets: ["Verschiedene Modelle und Designs in einem Angebot.", "Hochwertige dekorative Verarbeitung, ideal als Geschenk.", "Perfekt für jede Wohnumgebung."],
    desc: "Kollektion dekorativer Produkte von ROCKING GIFTS. Wähle das Modell und Format, das zu deiner Einrichtung passt.",
  },
  FR: {
    bullets: ["Plusieurs modèles et designs disponibles sur la même fiche.", "Finition décorative de qualité, idéale à offrir.", "Parfait pour décorer toutes les pièces de la maison."],
    desc: "Collection de produits décoratifs ROCKING GIFTS. Choisissez le modèle et le format adaptés à votre décoration.",
  },
  IT: {
    bullets: ["Vari modelli e design disponibili nella stessa scheda.", "Finitura decorativa di qualità, ideale come regalo.", "Perfetto per arredare ogni stanza della casa."],
    desc: "Collezione di prodotti decorativi ROCKING GIFTS. Scegli il modello e il formato adatti alla tua decorazione.",
  },
};
const CONTENT: Record<string, { bullets: string[]; description: string }> = Object.fromEntries(
  Object.entries(NEUTRAL).map(([cc, n]) => [
    cc,
    {
      bullets: bulletsFrom(process.env[`BULLETS_${cc}`], n.bullets),
      description: process.env[`DESC_${cc}`] ?? n.desc,
    },
  ])
);

const DROP = new Set([
  "externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price",
  "color", "size", "model_number", "part_number", "item_depth_width_height", "item_weight", "item_dimensions",
  "item_package_dimensions", "number_of_items", "merchant_shipping_group", "child_parent_sku_relationship",
  "parentage_level", "variation_theme", "title_differentiation", "item_name", "main_product_image_locator", "merchant_suggested_asin",
  "swatch_product_image_locator", ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`),
]);

if (!PARENT || !TEMPLATE) throw new Error("Falta SKU_PADRE o PLANTILLA");
const client = new SpApiClient({ credentials: env.spApi });

for (const [cc, info] of Object.entries(EU_MARKETPLACES)) {
  if (!NAME[cc] || !COUNTRIES.includes(cc)) continue;
  const mp = info.id;
  let tpl: any;
  try {
    tpl = await getListingsItem(client, { sellerId: env.sellerId, sku: TEMPLATE, marketplaceIds: [mp], includedData: ["attributes"] });
  } catch (e) {
    console.log(`${cc}: sin plantilla ${TEMPLATE} (${String(e).slice(0, 100)}) → omitido`);
    continue;
  }
  const productType = process.env.PT ?? (tpl.summaries ?? [])[0]?.productType ?? "SCULPTURE";
  const attrs: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = v;
  const lang = NAME[cc].lang;
  // Obligatorios que la plantilla puede no traer en algún marketplace.
  const FILL: Record<string, Record<string, string>> = {
    brand: { ES: "ROCKING GIFTS", DE: "ROCKING GIFTS", FR: "ROCKING GIFTS", IT: "ROCKING GIFTS" },
    country_of_origin: { ES: "ES", DE: "ES", FR: "ES", IT: "ES" },
    batteries_required: { ES: "false", DE: "false", FR: "false", IT: "false" },
    supplier_declared_dg_hz_regulation: { ES: "not_applicable", DE: "not_applicable", FR: "not_applicable", IT: "not_applicable" },
  };
  for (const [k, byCc] of Object.entries(FILL)) {
    // `brand` se reescribe siempre: la plantilla puede traerlo con el idioma de otro marketplace (100720).
    if (attrs[k] && k !== "brand") continue;
    const v = byCc[cc];
    attrs[k] = k === "brand"
      ? [{ value: v, language_tag: lang, marketplace_id: mp }]
      : [{ value: v, marketplace_id: mp }];
  }
  attrs.item_name = [{ value: NAME[cc].name, language_tag: lang, marketplace_id: mp }];
  attrs.bullet_point = CONTENT[cc].bullets.map((b) => ({ value: b, language_tag: lang, marketplace_id: mp }));
  attrs.product_description = [{ value: CONTENT[cc].description, language_tag: lang, marketplace_id: mp }];
  attrs.parentage_level = [{ value: "parent", marketplace_id: mp }];
  attrs.variation_theme = [{ name: THEME, marketplace_id: mp }];
  const payload = { productType, requirements: "LISTING" as const, attributes: attrs };
  const params = { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp] };
  const preview = await previewListingsItem(client, params, payload);
  const errs = (preview.issues ?? []).filter((i: any) => i.severity === "ERROR");
  console.log(`${cc}: preview ${preview.status} · errores ${errs.length}`);
  for (const i of errs.slice(0, 6)) console.log(`   ${i.code}: ${String(i.message).slice(0, 160)}`);
  if (APPLY && preview.status !== "INVALID") {
    const r = await putListingsItem(client, params, payload);
    console.log(`${cc}: APLICADO ${r.status} asin=${r.asin ?? ""}`);
  }
}

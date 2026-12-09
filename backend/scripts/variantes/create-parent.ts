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
import { getListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = process.env.SKU_PADRE ?? "";
const TEMPLATE = process.env.PLANTILLA ?? "";
const THEME = (process.env.THEME ?? "COLOR").toUpperCase();
const COUNTRIES = (process.env.COUNTRIES ?? "ES,DE,FR,IT").split(",").map((c) => c.trim().toUpperCase());
const TITLE_ES = process.env.NOMBRE_ES ?? "ROCKING GIFTS Figura Decorativa Perro Acostado Resina - Varios Modelos";
const NAME: Record<string, { lang: string; name: string }> = {
  ES: { lang: "es_ES", name: TITLE_ES },
  DE: { lang: "de_DE", name: process.env.NOMBRE_DE ?? "ROCKING GIFTS Dekofigur liegender Hund aus Kunstharz - Verschiedene Modelle" },
  FR: { lang: "fr_FR", name: process.env.NOMBRE_FR ?? "ROCKING GIFTS Figurine décorative de Chien couché en résine - Plusieurs Modèles" },
  IT: { lang: "it_IT", name: process.env.NOMBRE_IT ?? "ROCKING GIFTS Statuetta decorativa a forma di cane sdraiato in resina - Vari Modelli" },
};
/** Textos traducidos de respaldo para el padre (Amazon exige contenido en cada marketplace). */
const CONTENT: Record<string, { bullets: string[]; description: string }> = {
  ES: {
    bullets: [
      "Figura decorativa de perro acostado fabricada en resina, disponible en varios modelos y tamaños.",
      "Acabado realista pintado a mano que reproduce el pelaje y la expresión relajada del animal.",
      "Perfecta para decorar estanterías, mesas, recibidores y dormitorios.",
    ],
    description: "Colección de figuras decorativas de perros acostados fabricadas en resina. Cada modelo está modelado y pintado a mano, con detalles realistas en el pelaje y la postura. Elige el modelo y el tamaño que mejor encaje con tu decoración.",
  },
  DE: {
    bullets: [
      "Dekorative Hundefigur aus Kunstharz, erhältlich in verschiedenen Modellen und Größen.",
      "Realistische, handbemalte Oberfläche mit Fellstruktur und entspanntem Ausdruck.",
      "Ideal für Regale, Tische, Flure und Schlafzimmer.",
    ],
    description: "Kollektion dekorativer liegender Hundefiguren aus Kunstharz. Jedes Modell ist von Hand modelliert und bemalt, mit realistischen Details in Fell und Haltung. Wähle das Modell und die Größe, die zu deiner Einrichtung passt.",
  },
  FR: {
    bullets: [
      "Figurine décorative de chien couché en résine, disponible en plusieurs modèles et tailles.",
      "Finition réaliste peinte à la main qui reproduit le pelage et l'expression détendue.",
      "Idéale pour décorer étagères, tables, entrées et chambres.",
    ],
    description: "Collection de figurines décoratives de chiens couchés en résine. Chaque modèle est sculpté et peint à la main, avec des détails réalistes dans le pelage et la posture. Choisissez le modèle et la taille adaptés à votre décoration.",
  },
  IT: {
    bullets: [
      "Statuetta decorativa a forma di cane sdraiato in resina, disponibile in vari modelli e misure.",
      "Finitura realistica dipinta a mano che riproduce il pelo e l'espressione rilassata.",
      "Ideale per decorare mensole, tavoli, ingressi e camere da letto.",
    ],
    description: "Collezione di statuette decorative di cani sdraiati in resina. Ogni modello è scolpito e dipinto a mano, con dettagli realistici nel pelo e nella posa. Scegli il modello e la misura adatti alla tua decorazione.",
  },
};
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
  if (!NAME[cc] || !COUNTRIES.includes(cc)) continue;
  const mp = info.id;
  let tpl: any;
  try {
    tpl = await getListingsItem(client, { sellerId: env.sellerId, sku: TEMPLATE, marketplaceIds: [mp], includedData: ["attributes"] });
  } catch (e) {
    console.log(`${cc}: sin plantilla ${TEMPLATE} (${String(e).slice(0, 100)}) → omitido`);
    continue;
  }
  const productType = (tpl.summaries ?? [])[0]?.productType ?? "SCULPTURE";
  const attrs: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = v;
  const lang = NAME[cc].lang;
  attrs.item_name = [{ value: NAME[cc].name, language_tag: lang, marketplace_id: mp }];
  attrs.bullet_point = CONTENT[cc].bullets.map((b) => ({ value: b, language_tag: lang, marketplace_id: mp }));
  attrs.product_description = [{ value: CONTENT[cc].description, language_tag: lang, marketplace_id: mp }];
  attrs.parentage_level = [{ value: "parent", marketplace_id: mp }];
  attrs.variation_theme = [{ name: THEME, marketplace_id: mp }];
  const payload = { productType, requirements: "LISTING" as const, attributes: attrs };
  const params = { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp] };
  const preview = await putListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, payload);
  const errs = (preview.issues ?? []).filter((i: any) => i.severity === "ERROR");
  console.log(`${cc}: preview ${preview.status} · errores ${errs.length}`);
  for (const i of errs.slice(0, 6)) console.log(`   ${i.code}: ${String(i.message).slice(0, 160)}`);
  if (APPLY && preview.status !== "INVALID") {
    const r = await putListingsItem(client, params, payload);
    console.log(`${cc}: APLICADO ${r.status} asin=${r.asin ?? ""}`);
  }
}

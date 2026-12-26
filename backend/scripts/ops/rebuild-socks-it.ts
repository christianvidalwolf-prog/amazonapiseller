/**
 * Reconstruye el listing IT 3067551DCI (B0HRSDNS2D, Calzini Bella Bear) como SOCKS
 * para poder colgarse del padre 'calcetines'. Toma la estructura del hermano
 * correcto 3067188CLM y conserva oferta, precio, stock e imágenes del original.
 *
 *   npx tsx scripts/ops/rebuild-socks-it.ts            (simulación)
 *   APPLY=1 npx tsx scripts/ops/rebuild-socks-it.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const TARGET = "3067551DCI";
const TEMPLATE = "3067188CLM";
const PARENT = "calcetines";
const PRODUCT_TYPE = "SOCKS";
const mp = EU_MARKETPLACES.IT;
const client = new SpApiClient({ credentials: env.spApi });

const NAME = "ROCKING GIFTS Calzini Bella Bear, misure 35-42 x 2, beige";
const BULLETS = [
  "Confezione da 2 paia di calzini con adorabile stampa di orsetti per un look tenero e originale ogni giorno.",
  "Due disegni combinabili nelle tonalità beige e marrone rendono facile creare diversi set per ogni occasione.",
  "Taglie 35-42 adattabili al piede femminile con tessuto che offre comfort per tutto il giorno.",
  "Design a gambale alto con polsino elastico che sostiene la calza senza stringere o scivolare.",
  "Include 2 paia del modello Bella Bear, ideali per l'uso quotidiano o come regalo.",
];
const DESC =
  "Questo set include 2 paia di calzini Bella Bear con stampa di orsetti. Le calze presentano un design a gambo alto nei toni del beige, bianco e marrone, con polsini e punte a contrasto. Sono adatte alle taglie dalla 35 alla 42 e sono comode da indossare tutti i giorni, per il tempo libero o come regalo.";

const get = async (sku: string) =>
  (await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id], includedData: ["attributes"] })) as any;

const tpl = await get(TEMPLATE);
const cur = await get(TARGET);

/** Del hermano no heredamos nada que sea de su identidad, su oferta ni sus fotos. */
const DROP = new Set([
  "externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price",
  "main_product_image_locator", "swatch_product_image_locator",
  ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`),
  "item_name", "color", "child_parent_sku_relationship", "parentage_level", "variation_theme",
  "product_site_launch_date", "gpsr_manufacturer_reference", "gpsr_safety_attestation",
]);

const attrs: Record<string, unknown> = {};
for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = v;

/** Del listing actual conservamos oferta, stock, imágenes e identidad de catálogo. */
const KEEP = ["purchasable_offer", "fulfillment_availability", "main_product_image_locator",
  "swatch_product_image_locator", "merchant_suggested_asin", "list_price"];
for (const k of KEEP) if (cur.attributes?.[k] !== undefined) attrs[k] = cur.attributes[k];
for (const [k, v] of Object.entries(cur.attributes ?? {})) {
  if (k.startsWith("other_product_image_locator_")) attrs[k] = v;
}

// list_price es obligatorio en SOCKS y el listing actual no lo tiene: lo derivamos del precio de venta.
if (attrs.list_price === undefined) {
  const po: any = (cur.attributes as any)?.purchasable_offer?.[0];
  const v = po?.our_price?.[0]?.schedule?.[0]?.value_with_tax ?? po?.discounted_price?.[0]?.schedule?.[0]?.value_with_tax;
  if (v !== undefined) {
    attrs.list_price = [{ value_with_tax: v, currency: "EUR", marketplace_id: mp.id }];
    console.log(`list_price derivado del precio de venta: ${v} EUR`);
  }
}

const tag = { language_tag: "it_IT", marketplace_id: mp.id };
attrs.item_name = [{ value: NAME, ...tag }];
attrs.bullet_point = BULLETS.map((b) => ({ value: b, ...tag }));
attrs.product_description = [{ value: DESC, ...tag }];
attrs.color = [{ value: "Bella Bear Beige", ...tag }];
attrs.parentage_level = [{ value: "child", marketplace_id: mp.id }];
attrs.child_parent_sku_relationship = [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }];

const payload = { productType: PRODUCT_TYPE, requirements: "LISTING" as const, attributes: attrs };
const params = { sellerId: env.sellerId, sku: TARGET, marketplaceIds: [mp.id] };

console.log(`atributos a enviar: ${Object.keys(attrs).length}`);
console.log(Object.keys(attrs).sort().join(", "));

const pv = await previewListingsItem(client, params, payload);
const issues = (pv.issues ?? []) as any[];
console.log(`\npreview: ${pv.status} · errores ${issues.filter((i) => i.severity === "ERROR").length}`);
for (const i of issues.slice(0, 12)) console.log(`  [${i.severity}] ${i.code} ${(i.attributeNames ?? []).join(",")}: ${String(i.message).slice(0, 140)}`);

if (APPLY && pv.status !== "INVALID") {
  const r = await putListingsItem(client, params, payload);
  console.log(`APLICADO ${r.status}`);
}

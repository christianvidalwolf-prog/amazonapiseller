// Caso 2026-12-12 · agente FR: fichas completas en Amazon.fr para ASIN sin página FR
// (90220 item_name que la oferta sola no resuelve en FR). SOLO escribe en FR.
// Copia el título/descripción/bullets de la ficha ES y los traduce con scripts/lib/translate (Google GTX),
// sin textos nuevos. Atributos de producto (medidas, peso, modelo, país de origen, imágenes) se copian de ES.
// Uso (desde backend/): npx tsx scripts/ops/fix-full-listing-fr.ts (solo VALIDATION_PREVIEW)
//                       APPLY=1 npx tsx scripts/ops/fix-full-listing-fr.ts
//                       ONLY=30626TDFBA npx tsx ... (subset)
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";
import { copyAttributesFor, targetPriceForSku } from "../lib/fba-replication";
import { getCatalogItem } from "../../src/spapi/endpoints/catalogItems";
import { loadCache, saveCache, translate, type TranslationCache } from "../lib/translate";

const APPLY = process.env.APPLY === "1";
const ONLY = process.env.ONLY?.split(",");
const client = new SpApiClient({ credentials: env.spApi });
const mid = EU_MARKETPLACES.FR.id;
const esMid = EU_MARKETPLACES.ES.id;

// ASIN sin página en FR. 30626TDFBA es BUYABLE en ES (prioridad alta).
const SKUS = ["30626TDFBA", "32060BLTDFBA", "32060WHTDFBA", "13439VCFBA", "1700VCFBA"];

// Atributos de producto que se copian tal cual de la ficha ES (medidas reales del producto).
const COPY = [
  "item_package_dimensions", "item_package_weight", "item_length_width_height", "model_number", "part_number",
  "number_of_items", "is_fragile", "country_of_origin", "is_expiration_dated_product",
  "supplier_declared_dg_hz_regulation", "batteries_required", "contains_liquid_contents", "is_heat_sensitive",
];

const clean = (text: string) =>
  text
    .replace(/^Gemini ha dicho\s*/i, "")
    .replace(/^Aquí tienes una descripción optimizada[^.]*\.\s*(Descripción del Producto\s*)?/i, "")
    .trim();

const clampTitle = (t: string) => (t.length <= 200 ? t : t.slice(0, 200).replace(/\s+\S*$/, ""));

const get = async (sku: string) =>
  getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [esMid], includedData: ["attributes", "summaries"] }) as any;

const cache: TranslationCache = await loadCache();
try {
  for (const sku of SKUS) {
    if (ONLY && !ONLY.includes(sku)) continue;
    const es = await get(sku);
    const s = es.summaries?.[0];
    const asin: string = s?.asin;
    const productType: string = s?.productType;
    const esPrice = es.attributes?.purchasable_offer?.find((o: any) => (o.audience ?? "ALL") === "ALL")
      ?.our_price?.[0]?.schedule?.[0]?.value_with_tax
      ?? es.attributes?.list_price?.[0]?.value_with_tax;
    if (!asin || !productType || esPrice == null) { console.log("FICHA", sku, "sin datos en ES: se omite"); continue; }
    const price = targetPriceForSku(esPrice, sku, "FR");
    const tr = async (text: string | undefined) => {
      const c = clean(text ?? "");
      if (!c) return "";
      const out = await translate(c, cache, "fr");
      if (out == null) throw new Error(`no se pudo traducir: ${c.slice(0, 60)}`);
      return out;
    };
    // 13439VCFBA/1700VCFBA no tienen item_name en la ficha ES (vive en la ficha de catálogo).
    let esTitle: string | undefined = es.attributes?.item_name?.[0]?.value;
    let esBrand: string | undefined = es.attributes?.brand?.[0]?.value;
    if (!esTitle || !esBrand) {
      const cat = await getCatalogItem(client, { asin, marketplaceIds: [esMid], includedData: ["summaries"] });
      esTitle = esTitle ?? cat.summaries?.[0]?.itemName;
      esBrand = esBrand ?? cat.summaries?.[0]?.brand;
    }
    const title = clampTitle(await tr(esTitle));
    const descr = await tr(es.attributes?.product_description?.[0]?.value);
    const bullets: string[] = [];
    for (const b of es.attributes?.bullet_point ?? []) {
      const v = await tr(b.value);
      if (v) bullets.push(v);
    }
    const color = await tr(es.attributes?.color?.[0]?.value);
    const size = await tr(es.attributes?.size?.[0]?.value);
    const images = Object.fromEntries(
      Object.entries(es.attributes ?? {})
        .filter(([k]) => k.endsWith("_image_locator"))
        .map(([k, v]: [string, any]) => [k, v.map((x: any) => ({ ...x, marketplace_id: mid }))]),
    );
    const attrs: Record<string, unknown[]> = {
      item_name: [{ value: title, language_tag: "fr_FR", marketplace_id: mid }],
      ...(esBrand ? { brand: [{ value: esBrand, language_tag: "fr_FR", marketplace_id: mid }] } : {}),
      ...(esBrand ? { manufacturer: [{ value: esBrand, language_tag: "fr_FR", marketplace_id: mid }] } : {}),
      product_description: [{ value: descr, language_tag: "fr_FR", marketplace_id: mid }],
      bullet_point: bullets.map((b) => ({ value: b, language_tag: "fr_FR", marketplace_id: mid })),
      ...(color ? { color: [{ value: color, language_tag: "fr_FR", marketplace_id: mid }] } : {}),
      ...(size ? { size: [{ value: size, language_tag: "fr_FR", marketplace_id: mid }] } : {}),
      ...copyAttributesFor(es.attributes, COPY, mid),
      ...images,
      list_price: [{ value_with_tax: price, currency: "EUR", marketplace_id: mid }],
      condition_type: [{ value: "new_new", marketplace_id: mid }],
      merchant_suggested_asin: [{ value: asin, marketplace_id: mid }],
      purchasable_offer: [{ currency: "EUR", marketplace_id: mid, audience: "ALL", our_price: [{ schedule: [{ value_with_tax: price }] }] }],
      fulfillment_availability: [{ fulfillment_channel_code: "AMAZON_EU", marketplace_id: mid }],
    };
    const body = () => ({ productType, requirements: "LISTING", attributes: attrs });
    const put = (preview: boolean) => client.request<any>({
      method: "PUT",
      path: `/listings/2021-08-01/items/${env.sellerId}/${encodeURIComponent(sku)}`,
      query: { marketplaceIds: mid, issueLocale: "fr_FR", ...(preview ? { mode: "VALIDATION_PREVIEW" } : {}) },
      body: body(),
      rateLimitKey: "listingsItems.putListingsItem",
    });
    let check = await put(true);
    for (let round = 0; round < 3 && check.status !== "VALID"; round += 1) {
      const missing: string[] = (check.issues ?? []).filter((i: any) => i.severity === "ERROR").flatMap((i: any) => i.attributeNames ?? []);
      const add = copyAttributesFor(es.attributes, [...new Set(missing)].filter((m) => !attrs[m] && m !== "size"), mid);
      if (!Object.keys(add).length) break;
      Object.assign(attrs, add);
      check = await put(true);
    }
    const errs = (check.issues ?? []).filter((i: any) => i.severity === "ERROR");
    console.log("FICHA", sku, "FR", price, "validación:", check.status, errs.length ? JSON.stringify(errs.map((i: any) => `${i.code} ${i.attributeNames ?? ""}: ${String(i.message).slice(0, 90)}`)).slice(0, 700) : "");
    if (!APPLY || check.status !== "VALID") continue;
    const r = await put(false);
    console.log("FICHA", sku, "envío:", r.status, r.issues?.length ? JSON.stringify(r.issues).slice(0, 400) : "");
  }
} finally {
  await saveCache(cache);
}
process.exit(0);

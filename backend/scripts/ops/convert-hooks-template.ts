/**
 * Convierte a STORAGE_HOOK las perchas que quedaron en otra categoría, clonando
 * la estructura de una percha ya correcta (30343SG) en lugar de ir atributo a atributo.
 *
 *   npx tsx scripts/ops/convert-hooks-template.ts           (simulación)
 *   APPLY=1 npx tsx scripts/ops/convert-hooks-template.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const TEMPLATE = "30343SG";
const PARENT = "PARENT-PERCHAS-HIERRO-RG";
const TARGET_TYPE = "STORAGE_HOOK";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };

type Job = { sku: string; cm: string; style: Record<Lang, string>; markets?: Lang[] };
const JOBS: Job[] = [
  { sku: "41560SGI", cm: "15 cm", style: { ES: "Caballo", DE: "Pferd", FR: "Cheval", IT: "Cavallo" } },
  { sku: "36711SGI", cm: "17 cm", style: { ES: "Pájaro", DE: "Vogel", FR: "Oiseau", IT: "Uccellino" } },
  { sku: "17979SG", cm: "16 cm", style: { ES: "Nota musical", DE: "Musiknote", FR: "Note de musique", IT: "Nota musicale" }, markets: ["IT"] },
];

/** Del molde NO heredamos identidad, oferta, fotos ni variación. */
const DROP = new Set([
  "externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price",
  "main_product_image_locator", "swatch_product_image_locator", "item_name", "style", "size", "merchant_suggested_asin",
  "child_parent_sku_relationship", "parentage_level", "variation_theme", "product_site_launch_date",
  ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`),
]);

/** Del destino conservamos oferta, stock, fotos e identidad de catálogo. */
const KEEP = ["purchasable_offer", "fulfillment_availability", "list_price", "main_product_image_locator",
  "swatch_product_image_locator", "externally_assigned_product_identifier"];

function retag<T>(v: T, mpId: string, langTag: string): T {
  if (Array.isArray(v)) return v.map((x) => retag(x, mpId, langTag)) as unknown as T;
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (k === "marketplace_id") out[k] = mpId;
      else if (k === "language_tag") out[k] = langTag;
      else out[k] = retag(val, mpId, langTag);
    }
    return out as T;
  }
  return v;
}

const get = async (sku: string, mpId: string) => {
  try {
    return (await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mpId], includedData: ["summaries", "attributes"] })) as any;
  } catch {
    return null;
  }
};

const client = new SpApiClient({ credentials: env.spApi });

for (const cc of ["ES", "DE", "FR", "IT"] as Lang[]) {
  const mp = EU_MARKETPLACES[cc];
  const lang = LANGS[cc];
  const tag = { language_tag: lang, marketplace_id: mp.id };
  const tpl = await get(TEMPLATE, mp.id);
  if (!tpl?.attributes) { console.log(`${cc}: sin molde ${TEMPLATE} → omitido`); continue; }
  console.log(`\n===== ${cc}`);

  for (const job of JOBS) {
    if (job.markets && !job.markets.includes(cc)) continue;
    const cur = await get(job.sku, mp.id);
    if (!cur?.attributes) { console.log(`  ${job.sku}: no existe`); continue; }

    const attrs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = retag(v, mp.id, lang);

    for (const k of KEEP) if (cur.attributes[k] !== undefined) attrs[k] = retag(cur.attributes[k], mp.id, lang);
    for (const [k, v] of Object.entries(cur.attributes ?? {})) {
      if (k.startsWith("other_product_image_locator_")) attrs[k] = retag(v, mp.id, lang);
    }
    // Textos propios del destino (localizados ya).
    for (const k of ["item_name", "bullet_point", "product_description"]) {
      if (cur.attributes[k] !== undefined) attrs[k] = retag(cur.attributes[k], mp.id, lang);
    }

    attrs.style = [{ value: job.style[cc], ...tag }];
    attrs.size = [{ value: job.cm, ...tag }];
    attrs.parentage_level = [{ value: "child", marketplace_id: mp.id }];
    attrs.child_parent_sku_relationship = [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }];
    attrs.unit_count = [{ value: 1, type: { language_tag: lang, value: { ES: "Unidad", DE: "Stück", FR: "Unité", IT: "Unità" }[cc] }, marketplace_id: mp.id }];
    const cmNum = parseFloat(String(job.cm).replace(",", "."));
    attrs.item_dimensions = [{
      height: { value: cmNum, unit: "centimeters" },
      length: { value: cmNum, unit: "centimeters" },
      width: { value: 5, unit: "centimeters" },
      marketplace_id: mp.id,
    }];
    attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mp.id }];
    if (attrs.list_price === undefined) {
      const po: any = (cur.attributes as any)?.purchasable_offer?.[0];
      const v = po?.our_price?.[0]?.schedule?.[0]?.value_with_tax ?? po?.discounted_price?.[0]?.schedule?.[0]?.value_with_tax;
      if (v !== undefined) attrs.list_price = [{ value_with_tax: v, currency: "EUR", marketplace_id: mp.id }];
    }
    attrs.model_name = [{ value: job.sku, ...tag }];
    attrs.model_number = [{ value: job.sku, marketplace_id: mp.id }];
    attrs.included_components = [{ value: { ES: "1 percha", DE: "1 Wandhaken", FR: "1 patère", IT: "1 appendiabiti" }[cc], ...tag }];
    if (!attrs.color) attrs.color = [{ value: { ES: "Negro", DE: "Schwarz", FR: "Noir", IT: "Nero" }[cc], ...tag }];
    if (!attrs.item_name) attrs.item_name = [{ value: `ROCKING GIFTS ${job.style[cc]} ${job.cm}`, ...tag }];
    const ownAsin = (cur.summaries ?? [])[0]?.asin;
    if (!attrs.externally_assigned_product_identifier && ownAsin) {
      attrs.merchant_suggested_asin = [{ value: ownAsin, marketplace_id: mp.id, type: "asin" }];
    }
    if (!attrs.product_description) {
      attrs.product_description = [{
        value: {
          ES: `Percha de pared decorativa con motivo de ${job.style.ES.toLowerCase()}, de ${job.cm}.` ,
          DE: `Dekorativer Wandhaken mit Motiv ${job.style.DE}, ${job.cm}.`,
          FR: `Patère murale décorative motif ${job.style.FR}, ${job.cm}.`,
          IT: `Appendiabiti da parete decorativo con motivo ${job.style.IT}, ${job.cm}.`,
        }[cc], ...tag,
      }];
    }

    const payload = { productType: TARGET_TYPE, requirements: "LISTING" as const, attributes: attrs };
    const params = { sellerId: env.sellerId, sku: job.sku, marketplaceIds: [mp.id] };

    const pv = await previewListingsItem(client, params, payload);
    const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    console.log(`  ${job.sku} (${job.style[cc]}, ${job.cm}): ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 80)}` : ""}`);
    if (APPLY && pv.status !== "INVALID") {
      const r = await putListingsItem(client, params, payload);
      console.log(`     ${cc} ${job.sku}: ${r.status}`);
    }
    await new Promise((r) => setTimeout(r, 900));
  }
}

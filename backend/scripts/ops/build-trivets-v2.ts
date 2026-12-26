/**
 * Familia de salvamanteles de cerámica (TRIVET) en ES/DE/FR/IT.
 *  - estilo = motivo + numeral romano (Gato I, Gato II…) para no colisionar
 *  - crea el listing en el país si no existe
 *  - convierte a TRIVET si la categoría es otra
 *
 *   npx tsx scripts/ops/build-trivets-v2.ts            (simulación)
 *   APPLY=1 npx tsx scripts/ops/build-trivets-v2.ts
 */
import { readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = "PARENT-SALVAMANTEL-CERAMICA-RG";
const THEME = "STYLE_NAME/SIZE_NAME";
const TYPE = "TRIVET";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };

const NAME: Record<Lang, string> = {
  ES: "ROCKING GIFTS Salvamanteles de Cerámica - Varios Diseños y Tamaños",
  DE: "ROCKING GIFTS Untersetzer aus Keramik - Verschiedene Designs und Größen",
  FR: "ROCKING GIFTS Dessous de Plat en Céramique - Plusieurs Modèles et Tailles",
  IT: "ROCKING GIFTS Sottopentole in Ceramica - Vari Modelli e Dimensioni",
};
const WORD: Record<Lang, string> = { ES: "Salvamantel de cerámica", DE: "Keramik-Untersetzer", FR: "Dessous de plat en céramique", IT: "Sottopentola in ceramica" };

const M: Record<string, Record<Lang, string>> = {
  gato: { ES: "Gato", DE: "Katze", FR: "Chat", IT: "Gatto" },
  pez: { ES: "Pez", DE: "Fisch", FR: "Poisson", IT: "Pesce" },
  limones: { ES: "Limones", DE: "Zitronen", FR: "Citrons", IT: "Limoni" },
  lavanda: { ES: "Lavanda", DE: "Lavendel", FR: "Lavande", IT: "Lavanda" },
  tortuga: { ES: "Tortuga", DE: "Schildkröte", FR: "Tortue", IT: "Tartaruga" },
  lagarto: { ES: "Lagarto", DE: "Eidechse", FR: "Lézard", IT: "Lucertola" },
  mariposa: { ES: "Mariposa", DE: "Schmetterling", FR: "Papillon", IT: "Farfalla" },
  mandala: { ES: "Mandala", DE: "Mandala", FR: "Mandala", IT: "Mandala" },
  aceitunas: { ES: "Aceitunas", DE: "Oliven", FR: "Olives", IT: "Olive" },
  arbol: { ES: "Árbol de la vida", DE: "Lebensbaum", FR: "Arbre de vie", IT: "Albero della vita" },
  hidraulico: { ES: "Hidráulico", DE: "Hydraulikmuster", FR: "Motif hydraulique", IT: "Motivo idraulico" },
  flores: { ES: "Flores", DE: "Blumen", FR: "Fleurs", IT: "Fiori" },
  corazon: { ES: "Corazón", DE: "Herz", FR: "Cœur", IT: "Cuore" },
  elefante: { ES: "Elefante", DE: "Elefant", FR: "Éléphant", IT: "Elefante" },
  gallina: { ES: "Gallina", DE: "Huhn", FR: "Poule", IT: "Gallina" },
  buho: { ES: "Búho", DE: "Eule", FR: "Hibou", IT: "Gufo" },
  flamenco: { ES: "Flamenco", DE: "Flamingo", FR: "Flamant rose", IT: "Fenicottero" },
  mar: { ES: "Mar", DE: "Meer", FR: "Mer", IT: "Mare" },
};
function motif(n: string): string {
  const t = n.toLowerCase();
  if (/arbol de la vida/.test(t)) return "arbol";
  if (/hidr[aá]ulic/.test(t)) return "hidraulico";
  for (const k of Object.keys(M)) if (new RegExp(`\\b${k}`).test(t)) return k;
  if (/pez|peces/.test(t)) return "pez";
  if (/flor/.test(t)) return "flores";
  return "hidraulico";
}
function sizeOf(n: string): string {
  const m = /(\d+[.,]?\d*)\s?(?:x\s?\d+[.,]?\d*)?\s?(?:x\s?\d+[.,]?\d*)?\s?cm/i.exec(n);
  return m ? `${m[1]} cm` : "Único";
}
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"];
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

const skus = readFileSync(".b2b-state/salvamanteles.txt", "utf8").split(/\r?\n/).filter(Boolean);
const client = new SpApiClient({ credentials: env.spApi });
const get = async (sku: string, mpId: string) => {
  try { return (await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mpId], includedData: ["summaries", "attributes"] })) as any; }
  catch { return null; }
};

// 1) metadatos desde ES + numeración estable por motivo
const metaFile = ".b2b-state/trivets_meta.json";
let meta: Record<string, { motif: string; num: number; size: string; asin?: string }> = {};
if (existsSync(metaFile)) meta = JSON.parse(readFileSync(metaFile, "utf8"));
const counter: Record<string, number> = {};
for (const [sku, m] of Object.entries(meta)) counter[m.motif] = Math.max(counter[m.motif] ?? 0, m.num);
for (const sku of skus) {
  if (meta[sku]) continue;
  const es = await get(sku, EU_MARKETPLACES.ES.id);
  if (!es) continue;
  const nm = (es.summaries ?? [])[0]?.itemName ?? "";
  const mo = motif(nm);
  counter[mo] = (counter[mo] ?? 0) + 1;
  meta[sku] = { motif: mo, num: counter[mo], size: sizeOf(nm), asin: (es.summaries ?? [])[0]?.asin };
  await new Promise((r) => setTimeout(r, 250));
}
writeFileSync(metaFile, JSON.stringify(meta, null, 1));
console.log(`metadatos: ${Object.keys(meta).length} SKUs`);

const DROP = new Set(["externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price", "main_product_image_locator", "swatch_product_image_locator", "item_name", "color", "size", "style", "child_parent_sku_relationship", "parentage_level", "variation_theme", "merchant_suggested_asin", "product_site_launch_date", "gpsr_manufacturer_reference", "gpsr_safety_attestation", ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`)]);

for (const cc of ["ES", "DE", "FR", "IT"] as Lang[]) {
  const mp = EU_MARKETPLACES[cc];
  const lang = LANGS[cc];
  const tag = { language_tag: lang, marketplace_id: mp.id };
  const csv = `.b2b-state/trivets2_${cc}.csv`;
  if (!existsSync(csv)) writeFileSync(csv, "sku;estilo;medida;accion;estado;error\n");
  console.log(`\n===== ${cc}`);

  // padre
  if (!(await get(PARENT, mp.id))?.attributes) {
    const tpl = await get(skus[0], mp.id) ?? await get(skus[0], EU_MARKETPLACES.ES.id);
    if (tpl) {
      const attrs: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = retag(v, mp.id, lang);
      attrs.item_name = [{ value: NAME[cc], ...tag }];
      attrs.parentage_level = [{ value: "parent", marketplace_id: mp.id }];
      attrs.variation_theme = [{ name: THEME, marketplace_id: mp.id }];
      if (!attrs.brand) attrs.brand = [{ value: "ROCKING GIFTS", ...tag }];
      if (!attrs.country_of_origin) attrs.country_of_origin = [{ value: "ES", marketplace_id: mp.id }];
      if (!attrs.supplier_declared_dg_hz_regulation) attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mp.id }];
      const pv = await previewListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, { productType: TYPE, requirements: "LISTING", attributes: attrs });
      const e = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
      console.log(`  padre: ${pv.status}${e.length ? ` — ${e[0].code}` : ""}`);
      if (APPLY && pv.status !== "INVALID") await putListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, { productType: TYPE, requirements: "LISTING", attributes: attrs });
    }
  } else console.log("  padre: ya existe");

  let ok = 0, ko = 0;
  for (const sku of skus) {
    const m = meta[sku];
    if (!m) { ko++; appendFileSync(csv, `${sku};;;sin_meta;skip;\n`); continue; }
    const style = `${M[m.motif][cc]} ${ROMAN[m.num - 1] ?? m.num}`;
    const cur = await get(sku, mp.id);
    let accion = "patch";
    let payload: any;
    let params = { sellerId: env.sellerId, sku, marketplaceIds: [mp.id] };

    if (!cur) {
      // crear
      accion = "crear";
      const src = await get(sku, EU_MARKETPLACES.ES.id);
      if (!src?.attributes) { ko++; appendFileSync(csv, `${sku};${style};${m.size};crear;sin_origen;\n`); continue; }
      const attrs: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(src.attributes ?? {})) if (!DROP.has(k)) attrs[k] = retag(v, mp.id, lang);
      attrs.item_name = [{ value: `${WORD[cc]} ${style} ${m.size}`, ...tag }];
      attrs.style = [{ value: style, ...tag }];
      attrs.size = [{ value: m.size, ...tag }];
      attrs.parentage_level = [{ value: "child", marketplace_id: mp.id }];
      attrs.child_parent_sku_relationship = [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }];
      if (m.asin) attrs.merchant_suggested_asin = [{ value: m.asin, marketplace_id: mp.id, type: "asin" }];
      payload = { productType: TYPE, requirements: "LISTING", attributes: attrs };
      try {
        const pv = await previewListingsItem(client, params, payload);
        const e = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
        if (pv.status === "INVALID") { ko++; appendFileSync(csv, `${sku};${style};${m.size};crear;INVALID;${e[0]?.code ?? ""}\n`); }
        else { if (APPLY) await putListingsItem(client, params, payload); ok++; appendFileSync(csv, `${sku};${style};${m.size};crear;OK;\n`); }
      } catch (err: any) { ko++; appendFileSync(csv, `${sku};${style};${m.size};crear;ERROR;${String(err?.message ?? err).slice(0, 40)}\n`); }
      await new Promise((r) => setTimeout(r, 500));
      continue;
    }

    const pt = cur.summaries?.[0]?.productType;
    if (pt && pt !== TYPE) {
      accion = `convertir_${pt}`;
      const attrs: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(cur.attributes ?? {})) if (!DROP.has(k)) attrs[k] = retag(v, mp.id, lang);
      attrs.style = [{ value: style, ...tag }];
      attrs.size = [{ value: m.size, ...tag }];
      attrs.parentage_level = [{ value: "child", marketplace_id: mp.id }];
      attrs.child_parent_sku_relationship = [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }];
      if (!attrs.brand) attrs.brand = [{ value: "ROCKING GIFTS", ...tag }];
      if (!attrs.country_of_origin) attrs.country_of_origin = [{ value: "ES", marketplace_id: mp.id }];
      payload = { productType: TYPE, requirements: "LISTING", attributes: attrs };
      try {
        const pv = await previewListingsItem(client, params, payload);
        const e = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
        if (pv.status === "INVALID") { ko++; appendFileSync(csv, `${sku};${style};${m.size};${accion};INVALID;${e[0]?.code ?? ""}\n`); }
        else { if (APPLY) await putListingsItem(client, params, payload); ok++; appendFileSync(csv, `${sku};${style};${m.size};${accion};OK;\n`); }
      } catch (err: any) { ko++; appendFileSync(csv, `${sku};${style};${m.size};${accion};ERROR;${String(err?.message ?? err).slice(0, 40)}\n`); }
    } else {
      const patches: any[] = [
        { op: "replace", path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: mp.id }] },
        { op: "replace", path: "/attributes/child_parent_sku_relationship", value: [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }] },
        { op: "replace", path: "/attributes/style", value: [{ value: style, ...tag }] },
        { op: "replace", path: "/attributes/size", value: [{ value: m.size, ...tag }] },
        { op: "replace", path: "/attributes/power_plug_type", value: [{ value: "no_plug", marketplace_id: mp.id }] },
      ];
      try {
        const pv = await patchListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, { productType: pt, patches });
        const e = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
        if (pv.status === "INVALID") { ko++; appendFileSync(csv, `${sku};${style};${m.size};patch;INVALID;${e[0]?.code ?? ""}\n`); }
        else { if (APPLY) await patchListingsItem(client, params, { productType: pt, patches }); ok++; appendFileSync(csv, `${sku};${style};${m.size};patch;OK;\n`); }
      } catch (err: any) { ko++; appendFileSync(csv, `${sku};${style};${m.size};patch;ERROR;${String(err?.message ?? err).slice(0, 40)}\n`); }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log(`  ${cc}: ok ${ok} · fallos ${ko}`);
}

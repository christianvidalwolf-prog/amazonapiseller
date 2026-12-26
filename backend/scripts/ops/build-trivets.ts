/**
 * Familia de salvamanteles de cerámica (TRIVET) en ES/DE/FR/IT.
 * Estilo = motivo (localizado) y medida extraída del título.
 *
 *   npx tsx scripts/ops/build-trivets.ts            (simulación)
 *   APPLY=1 npx tsx scripts/ops/build-trivets.ts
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

/** motivo → traducciones */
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
  peces: { ES: "Peces", DE: "Fische", FR: "Poissons", IT: "Pesci" },
};

function motif(n: string): string | null {
  const t = n.toLowerCase();
  if (/arbol de la vida/.test(t)) return "arbol";
  if (/hidr[aá]ulic/.test(t)) return "hidraulico";
  for (const k of Object.keys(M)) if (new RegExp(`\\b${k}`).test(t)) return k;
  if (/pez|peces/.test(t)) return "pez";
  if (/flor/.test(t)) return "flores";
  return null;
}
function sizeOf(n: string): string | null {
  const m = /(\d+[.,]?\d*)\s?x\s?(\d+[.,]?\d*)?\s?(?:x\s?\d+[.,]?\d*\s?)?cm/i.exec(n);
  if (m) return `${m[1]} cm`;
  const s = /(\d+[.,]?\d*)\s?cm/i.exec(n);
  return s ? `${s[1]} cm` : null;
}

const skus = readFileSync(".b2b-state/salvamanteles.txt", "utf8").split(/\r?\n/).filter(Boolean);
const client = new SpApiClient({ credentials: env.spApi });
const get = async (sku: string, mpId: string, full = true) => {
  try { return (await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mpId], includedData: full ? ["summaries", "attributes"] : ["summaries"] })) as any; }
  catch { return null; }
};

/** cache del título español para derivar estilo/medida */
const esMeta = new Map<string, { style: string | null; size: string | null }>();

for (const cc of ["ES", "DE", "FR", "IT"] as Lang[]) {
  const mp = EU_MARKETPLACES[cc];
  const lang = LANGS[cc];
  const tag = { language_tag: lang, marketplace_id: mp.id };
  const csv = `.b2b-state/salvamanteles_${cc}.csv`;
  if (!existsSync(csv)) writeFileSync(csv, "sku;estilo;medida;estado;error\n");
  console.log(`\n===== ${cc}`);

  // padre
  const par = await get(PARENT, mp.id);
  if (!par?.attributes) {
    const tpl = await get("32986SGI", mp.id);
    if (tpl) {
      const DROP = new Set(["externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price", "main_product_image_locator", "swatch_product_image_locator", "item_name", "color", "size", "style", "child_parent_sku_relationship", "parentage_level", "variation_theme", "merchant_suggested_asin", "product_site_launch_date", ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`)]);
      const attrs: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = v;
      attrs.item_name = [{ value: NAME[cc], ...tag }];
      attrs.parentage_level = [{ value: "parent", marketplace_id: mp.id }];
      attrs.variation_theme = [{ name: THEME, marketplace_id: mp.id }];
      if (!attrs.brand) attrs.brand = [{ value: "ROCKING GIFTS", ...tag }];
      if (!attrs.country_of_origin) attrs.country_of_origin = [{ value: "ES", marketplace_id: mp.id }];
      if (!attrs.supplier_declared_dg_hz_regulation) attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mp.id }];
      if (!attrs.batteries_required) attrs.batteries_required = [{ value: false, marketplace_id: mp.id }];
      const pv = await previewListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, { productType: TYPE, requirements: "LISTING", attributes: attrs });
      const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
      console.log(`  padre: ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 60)}` : ""}`);
      if (APPLY && pv.status !== "INVALID") await putListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, { productType: TYPE, requirements: "LISTING", attributes: attrs });
    }
  } else console.log("  padre: ya existe");

  let ok = 0, ko = 0;
  for (const sku of skus) {
    const cur = await get(sku, mp.id);
    if (!cur?.summaries?.[0]?.productType) { ko++; appendFileSync(csv, `${sku};;;sin_listing;\n`); continue; }
    const pt = cur.summaries[0].productType;

    let meta = esMeta.get(sku);
    if (!meta) {
      const es = cc === "ES" ? cur : await get(sku, EU_MARKETPLACES.ES.id);
      const nm = (es?.summaries ?? [])[0]?.itemName ?? "";
      meta = { style: motif(nm), size: sizeOf(nm) };
      esMeta.set(sku, meta);
    }
    const style = meta.style ? M[meta.style][cc] : (cc === "ES" ? "Cerámica" : "Keramik");
    const size = meta.size ?? "Único";
    const patches: any[] = [
      { op: "replace", path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/child_parent_sku_relationship", value: [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/style", value: [{ value: style, ...tag }] },
      { op: "replace", path: "/attributes/size", value: [{ value: size, ...tag }] },
      { op: "replace", path: "/attributes/power_plug_type", value: [{ value: "no_plug", marketplace_id: mp.id }] },
    ];
    try {
      const pv = await patchListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id], mode: "VALIDATION_PREVIEW" }, { productType: pt, patches });
      const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
      if (pv.status === "INVALID") { ko++; appendFileSync(csv, `${sku};${style};${size};INVALID;${errs[0]?.code ?? ""}\n`); }
      else {
        if (APPLY) await patchListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id] }, { productType: pt, patches });
        ok++; appendFileSync(csv, `${sku};${style};${size};OK;\n`);
      }
    } catch (e: any) {
      ko++; appendFileSync(csv, `${sku};${style};${size};ERROR;${String(e?.message ?? e).slice(0, 40)}\n`);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log(`  ${cc}: ok ${ok} · fallos ${ko}`);
}

/**
 * Cuelga del padre SOLO los SKUs que ya son TRIVET (no convierte nada).
 *
 *   npx tsx scripts/ops/attach-trivet-only.ts            (simulación)
 *   APPLY=1 npx tsx scripts/ops/attach-trivet-only.ts
 */
import { readFileSync, appendFileSync, existsSync, writeFileSync } from "node:fs";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = "PARENT-SALVAMANTEL-CERAMICA-RG";
const TYPE = "TRIVET";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };
const NAMEP: Record<Lang, string> = {
  ES: "ROCKING GIFTS Salvamanteles de Cerámica - Varios Diseños y Tamaños",
  DE: "ROCKING GIFTS Untersetzer aus Keramik - Verschiedene Designs und Größen",
  FR: "ROCKING GIFTS Dessous de Plat en Céramique - Plusieurs Modèles et Tailles",
  IT: "ROCKING GIFTS Sottopentole in Ceramica - Vari modelli e dimensioni",
};
const UNIT: Record<Lang, string> = { ES: "Unidad", DE: "Stück", FR: "Unité", IT: "Unità" };

const meta: Record<string, { motif: string; num: number; size: string; asin?: string }> =
  JSON.parse(readFileSync(".b2b-state/trivets_meta.json", "utf8"));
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
const ROMAN = ["I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII","XIII","XIV","XV","XVI","XVII","XVIII","XIX","XX"];
const skus = Object.keys(meta);
const client = new SpApiClient({ credentials: env.spApi });

for (const cc of ["ES", "DE", "FR", "IT"] as Lang[]) {
  const mp = EU_MARKETPLACES[cc];
  const lang = LANGS[cc];
  const tag = { language_tag: lang, marketplace_id: mp.id };
  const csv = `.b2b-state/attach_${cc}.csv`;
  if (!existsSync(csv)) writeFileSync(csv, "sku;tipo;estado;error\n");
  console.log(`\n===== ${cc}`);

  // padre: crear si no tiene atributos
  const par: any = await getListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id], includedData: ["summaries", "attributes"] }).catch(() => null);
  if (!par?.attributes || Object.keys(par.attributes).length === 0) {
    const attrsP: Record<string, unknown> = {
      item_name: [{ value: NAMEP[cc], ...tag }],
      brand: [{ value: "ROCKING GIFTS", ...tag }],
      country_of_origin: [{ value: "ES", marketplace_id: mp.id }],
      supplier_declared_dg_hz_regulation: [{ value: "not_applicable", marketplace_id: mp.id }],
      batteries_required: [{ value: false, marketplace_id: mp.id }],
      parentage_level: [{ value: "parent", marketplace_id: mp.id }],
      variation_theme: [{ name: "STYLE_NAME/SIZE_NAME", marketplace_id: mp.id }],
      product_description: [{ value: NAMEP[cc], ...tag }],
      bullet_point: [{ value: NAMEP[cc], ...tag }],
      unit_count: [{ value: 1, type: { language_tag: lang, value: UNIT[cc] }, marketplace_id: mp.id }],
      item_dimensions: [{ height: { value: 1, unit: "centimeters" }, length: { value: 20, unit: "centimeters" }, width: { value: 20, unit: "centimeters" }, marketplace_id: mp.id }],
      is_fragile: [{ value: false, marketplace_id: mp.id }],
      included_components: [{ value: "1", ...tag }],
      model_number: [{ value: "SALVAMANTEL-CERAMICA", marketplace_id: mp.id }],
      number_of_items: [{ value: 1, marketplace_id: mp.id }],
    };
    const pvP = await previewListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, { productType: TYPE, requirements: "LISTING", attributes: attrsP });
    const eP = ((pvP.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    console.log(`  padre: ${pvP.status}${eP.length ? ` — ${eP[0].code}: ${String(eP[0].message).slice(0, 50)}` : ""}`);
    if (APPLY && pvP.status !== "INVALID") await putListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, { productType: TYPE, requirements: "LISTING", attributes: attrsP });
  } else console.log("  padre: existe");

  let ok = 0, ko = 0, skip = 0;
  for (const sku of skus) {
    const m = meta[sku];
    const cur: any = await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id], includedData: ["summaries"] }).catch(() => null);
    const pt = cur?.summaries?.[0]?.productType;
    if (pt !== TYPE) { skip++; continue; }
    const style = `${M[m.motif][cc]} ${ROMAN[m.num - 1] ?? m.num}`;
    const patches: any[] = [
      { op: "replace", path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/child_parent_sku_relationship", value: [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/style", value: [{ value: style, ...tag }] },
      { op: "replace", path: "/attributes/size", value: [{ value: m.size, ...tag }] },
      { op: "replace", path: "/attributes/power_plug_type", value: [{ value: "no_plug", marketplace_id: mp.id }] },
    ];
    try {
      const pv = await patchListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id], mode: "VALIDATION_PREVIEW" }, { productType: pt, patches });
      const e = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
      if (pv.status === "INVALID") { ko++; appendFileSync(csv, `${sku};${pt};INVALID;${e[0]?.code ?? ""}\n`); }
      else { if (APPLY) await patchListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id] }, { productType: pt, patches }); ok++; appendFileSync(csv, `${sku};${pt};OK;\n`); }
    } catch (err: any) { ko++; appendFileSync(csv, `${sku};${pt};ERROR;${String(err?.message ?? err).slice(0, 40)}\n`); }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log(`  ${cc}: colgados ${ok} · fallos ${ko} · no-trivet ${skip}`);
}

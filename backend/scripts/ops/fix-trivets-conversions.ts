/**
 * Segunda pasada: recupera las conversiones a TRIVET que fallaron con 90220,
 * añadiendo el juego completo de atributos obligatorios.
 *
 *   APPLY=1 CCS=ES,DE,FR npx tsx scripts/ops/fix-trivets-conversions.ts
 */
import { readFileSync, appendFileSync, existsSync, writeFileSync } from "node:fs";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const CCS = (process.env.CCS ?? "ES,DE,FR,IT").split(",");
const PARENT = "PARENT-SALVAMANTEL-CERAMICA-RG";
const TYPE = "TRIVET";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };
const UNIT: Record<Lang, string> = { ES: "Unidad", DE: "Stück", FR: "Unité", IT: "Unità" };
const COMP: Record<Lang, string> = { ES: "1 salvamantel", DE: "1 Untersetzer", FR: "1 dessous de plat", IT: "1 sottopentola" };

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
const cm = (s: string) => { const m = /(\d+[.,]?\d*)/.exec(s); return m ? parseFloat(m[1].replace(",", ".")) : 20; };

const client = new SpApiClient({ credentials: env.spApi });

for (const cc of CCS as Lang[]) {
  const mp = EU_MARKETPLACES[cc];
  const lang = LANGS[cc];
  const tag = { language_tag: lang, marketplace_id: mp.id };
  const csvIn = `.b2b-state/trivets2_${cc}.csv`;
  const csvOut = `.b2b-state/trivets3_${cc}.csv`;
  if (!existsSync(csvIn)) { console.log(`${cc}: sin CSV previo`); continue; }
  if (!existsSync(csvOut)) writeFileSync(csvOut, "sku;accion;estado;error\n");
  // 1) padre con atributos completos
  const NAMEP: Record<Lang,string> = { ES:"ROCKING GIFTS Salvamanteles de Cerámica - Varios Diseños y Tamaños", DE:"ROCKING GIFTS Untersetzer aus Keramik - Verschiedene Designs und Größen", FR:"ROCKING GIFTS Dessous de Plat en Céramique - Plusieurs Modèles et Tailles", IT:"ROCKING GIFTS Sottopentole in Ceramica - Vari modelli e dimensioni" };
  const existingParent: any = await getListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id], includedData: ["summaries"] }).catch(() => null);
  if (!existingParent) {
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
      included_components: [{ value: COMP[cc], ...tag }],
      model_number: [{ value: "SALVAMANTEL-CERAMICA", marketplace_id: mp.id }],
    };
    const pvP = await previewListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, { productType: TYPE, requirements: "LISTING", attributes: attrsP });
    const eP = ((pvP.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    console.log(`  padre: ${pvP.status}${eP.length ? ` — ${eP[0].code}: ${String(eP[0].message).slice(0, 50)}` : ""}`);
    if (APPLY && pvP.status !== "INVALID") await putListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, { productType: TYPE, requirements: "LISTING", attributes: attrsP });
  } else console.log("  padre: ya existe");

  const fails = readFileSync(csvIn, "utf8").split(/\r?\n/).filter((l) => l.includes(";INVALID;"));
  console.log(`\n===== ${cc}: ${fails.length} conversiones a reintentar`);
  let ok = 0, ko = 0;

  for (const line of fails) {
    const [sku, style, size, accion, estado, err] = line.split(";");
    if (!accion?.startsWith("convertir")) continue;
    const m = meta[sku];
    if (!m) continue;
    const cur: any = await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id], includedData: ["summaries", "attributes"] }).catch(() => null);
    if (!cur?.attributes) { ko++; appendFileSync(csvOut, `${sku};${accion};sin_listing;\n`); continue; }

    const DROP = new Set(["externally_assigned_product_identifier","purchasable_offer","fulfillment_availability","list_price","main_product_image_locator","swatch_product_image_locator","item_name","color","size","style","child_parent_sku_relationship","parentage_level","variation_theme","merchant_suggested_asin","product_site_launch_date","gpsr_manufacturer_reference","gpsr_safety_attestation", ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`)]);
    const attrs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(cur.attributes)) if (!DROP.has(k)) attrs[k] = v;
    for (const k of ["purchasable_offer","fulfillment_availability","list_price","main_product_image_locator","swatch_product_image_locator"]) {
      if (cur.attributes[k] !== undefined) attrs[k] = cur.attributes[k];
    }
    for (const [k, v] of Object.entries(cur.attributes)) if (k.startsWith("other_product_image_locator_")) attrs[k] = v;

    const d = cm(size);
    attrs.style = [{ value: `${M[m.motif][cc]} ${ROMAN[m.num - 1] ?? m.num}`, ...tag }];
    attrs.size = [{ value: size, ...tag }];
    attrs.parentage_level = [{ value: "child", marketplace_id: mp.id }];
    attrs.child_parent_sku_relationship = [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }];
    attrs.brand = attrs.brand ?? [{ value: "ROCKING GIFTS", ...tag }];
    attrs.country_of_origin = attrs.country_of_origin ?? [{ value: "ES", marketplace_id: mp.id }];
    attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mp.id }];
    attrs.batteries_required = [{ value: false, marketplace_id: mp.id }];
    attrs.unit_count = [{ value: 1, type: { language_tag: lang, value: UNIT[cc] }, marketplace_id: mp.id }];
    attrs.item_dimensions = [{ height: { value: 1, unit: "centimeters" }, length: { value: d, unit: "centimeters" }, width: { value: d, unit: "centimeters" }, marketplace_id: mp.id }];
    attrs.is_fragile = [{ value: false, marketplace_id: mp.id }];
    attrs.number_of_items = [{ value: 1, marketplace_id: mp.id }];
    const BUL: Record<Lang,string[]> = {
      ES: ["Salvamantel de cerámica resistente al calor", "Protege la mesa de ollas y sartenes calientes", "Diseño decorativo con base para colgar", "Fácil de limpiar"],
      DE: ["Hitzebeständiger Keramik-Untersetzer", "Schützt den Tisch vor heißen Töpfen und Pfannen", "Dekoratives Design mit Aufhängeöse", "Leicht zu reinigen"],
      FR: ["Dessous de plat en céramique résistant à la chaleur", "Protège la table des casseroles chaudes", "Design décoratif avec anneau de suspension", "Facile à nettoyer"],
      IT: ["Sottopentola in ceramica resistente al calore", "Protegge il tavolo da pentole calde", "Design decorativo con anello per appendere", "Facile da pulire"],
    };
    attrs.bullet_point = BUL[cc].map((b) => ({ value: b, ...tag }));
    attrs.item_length_width_thickness = [{ length: { value: 1, unit: "centimeters" }, width: { value: d, unit: "centimeters" }, thickness: { value: 1, unit: "centimeters" }, marketplace_id: mp.id }];
    attrs.included_components = [{ value: COMP[cc], ...tag }];
    attrs.model_number = [{ value: sku, marketplace_id: mp.id }];
    attrs.model_name = [{ value: sku, ...tag }];
    const COLOR: Record<Lang,string> = { ES: "Cerámica", DE: "Keramik", FR: "Céramique", IT: "Ceramica" };
    const WORD: Record<Lang,string> = { ES: "Salvamantel de cerámica", DE: "Keramik-Untersetzer", FR: "Dessous de plat en céramique", IT: "Sottopentola in ceramica" };
    attrs.color = [{ value: COLOR[cc], ...tag }];
    attrs.manufacturer = [{ value: "ROCKING GIFTS", ...tag }];
    const nm = `${WORD[cc]} ${M[m.motif][cc]} ${ROMAN[m.num - 1] ?? m.num}, ${size}`;
    attrs.item_name = [{ value: nm, ...tag }];
    if (!attrs.product_description) attrs.product_description = [{ value: `${nm}. Salvamantel de cerámica resistente al calor, con base para proteger la mesa.`, ...tag }];
    if (!attrs.externally_assigned_product_identifier && m.asin) {
      attrs.merchant_suggested_asin = [{ value: m.asin, marketplace_id: mp.id, type: "asin" }];
    }
    if (attrs.list_price === undefined) {
      const po: any = (cur.attributes as any)?.purchasable_offer?.[0];
      const v = po?.our_price?.[0]?.schedule?.[0]?.value_with_tax ?? po?.discounted_price?.[0]?.schedule?.[0]?.value_with_tax;
      if (v !== undefined) attrs.list_price = [{ value_with_tax: v, currency: "EUR", marketplace_id: mp.id }];
    }

    try {
      const pv = await previewListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id] }, { productType: TYPE, requirements: "LISTING", attributes: attrs });
      const e = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
      if (pv.status === "INVALID") { ko++; appendFileSync(csvOut, `${sku};${accion};INVALID;${e[0]?.code ?? ""}:${String(e[0]?.message ?? "").slice(0, 50)}\n`); }
      else { if (APPLY) await putListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id] }, { productType: TYPE, requirements: "LISTING", attributes: attrs }); ok++; appendFileSync(csvOut, `${sku};${accion};OK;\n`); }
    } catch (err: any) { ko++; appendFileSync(csvOut, `${sku};${accion};ERROR;${String(err?.message ?? err).slice(0, 40)}\n`); }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log(`  ${cc}: recuperadas ${ok} · siguen fallando ${ko}`);
}

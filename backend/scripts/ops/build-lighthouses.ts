/**
 * Familia única de faros decorativos (SCULPTURE) en ES/DE/FR/IT.
 * Crea PARENT-FAROS-DECORATIVOS-RG y mueve a ella los faros de las familias
 * existentes y los que están sueltos.
 *
 *   npx tsx scripts/ops/build-lighthouses.ts           (simulación)
 *   APPLY=1 npx tsx scripts/ops/build-lighthouses.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = "PARENT-FAROS-DECORATIVOS-RG";
const THEME = "STYLE_NAME/SIZE_NAME";
const TYPE = "SCULPTURE";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };

const NAME: Record<Lang, string> = {
  ES: "ROCKING GIFTS Faros Decorativos - Varios Modelos y Tamaños",
  DE: "ROCKING GIFTS Dekorative Leuchttürme - Verschiedene Modelle und Größen",
  FR: "ROCKING GIFTS Phares Décoratifs - Plusieurs Modèles et Tailles",
  IT: "ROCKING GIFTS Fari Decorativi - Vari Modelli e Dimensioni",
};

const S = {
  lampara: { ES: "Lámpara de metal", DE: "Metalllampe", FR: "Lampe en métal", IT: "Lampada in metallo" },
  madera: { ES: "Faro de madera", DE: "Leuchtturm aus Holz", FR: "Phare en bois", IT: "Faro in legno" },
  figura: { ES: "Faro decorativo", DE: "Dekorativer Leuchtturm", FR: "Phare décoratif", IT: "Faro decorativo" },
  luz: { ES: "Faro con luz", DE: "Leuchtturm mit Licht", FR: "Phare avec lumière", IT: "Faro con luce" },
};

type Item = { sku: string; size: string; style: keyof typeof S };
const ITEMS: Item[] = [
  { sku: "34178SGI", size: "31 x 14 cm", style: "lampara" },
  { sku: "40644SGI", size: "31 cm", style: "lampara" },
  { sku: "37002SGI", size: "46 cm", style: "madera" },
  { sku: "37003SGI", size: "22 cm", style: "madera" },
  { sku: "39036SGI", size: "34 cm", style: "madera" },
  { sku: "39038SGI", size: "28 cm", style: "madera" },
  { sku: "25680SG", size: "25 cm", style: "figura" },
  { sku: "26120SG", size: "36 cm", style: "figura" },
  { sku: "26121SG", size: "51 cm", style: "figura" },
  { sku: "30224SGRG", size: "35 cm", style: "luz" },
];

const BULLETS: Record<Lang, string[]> = {
  ES: [
    "Faro decorativo de estilo náutico para estantería, recibidor o mesa auxiliar.",
    "Elige el modelo: lámpara de metal, faro de madera, figura decorativa o faro con luz.",
    "Varios tamaños, de 22 cm a 51 cm, para adaptarse a distintos espacios.",
    "Acabado vintage inspirado en la costa: un detalle marinero y un regalo original.",
  ],
  DE: [
    "Dekorativer Leuchtturm im maritimen Stil für Regal, Flur oder Beistelltisch.",
    "Wählen Sie das Modell: Metalllampe, Leuchtturm aus Holz, Dekofigur oder Leuchtturm mit Licht.",
    "Verschiedene Größen von 22 cm bis 51 cm für unterschiedliche Räume.",
    "Vintage-Finish im Küstenstil: ein maritimes Detail und ein originelles Geschenk.",
  ],
  FR: [
    "Phare décoratif de style marin pour étagère, entrée ou table d'appoint.",
    "Choisissez le modèle : lampe en métal, phare en bois, figurine décorative ou phare avec lumière.",
    "Plusieurs tailles, de 22 cm à 51 cm, pour s'adapter à chaque espace.",
    "Finition vintage inspirée du littoral : un détail marin et un cadeau original.",
  ],
  IT: [
    "Faro decorativo in stile marinaro per mensola, ingresso o tavolino.",
    "Scegli il modello: lampada in metallo, faro in legno, figura decorativa o faro con luce.",
    "Diverse dimensioni, da 22 cm a 51 cm, per adattarsi a ogni spazio.",
    "Finitura vintage ispirata alla costa: un dettaglio marinaro e un regalo originale.",
  ],
};

const DESC: Record<Lang, string> = {
  ES: "Faros decorativos de ROCKING GIFTS. Selecciona el modelo y el tamaño para ver cada pieza: lámparas de metal, faros de madera y figuras decorativas de estilo náutico.",
  DE: "Dekorative Leuchttürme von ROCKING GIFTS. Wählen Sie Modell und Größe, um jedes Stück zu sehen: Metalllampen, Leuchttürme aus Holz und Dekofiguren im maritimen Stil.",
  FR: "Phares décoratifs ROCKING GIFTS. Choisissez le modèle et la taille pour voir chaque pièce : lampes en métal, phares en bois et figurines décoratives de style marin.",
  IT: "Fari decorativi ROCKING GIFTS. Scegli il modello e la dimensione per vedere ogni pezzo: lampade in metallo, fari in legno e figure decorative in stile marinaro.",
};

const DROP = new Set([
  "externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price",
  "color", "size", "style", "item_name", "child_parent_sku_relationship", "parentage_level",
  "variation_theme", "main_product_image_locator", "swatch_product_image_locator",
  "merchant_suggested_asin", "product_site_launch_date", "gpsr_manufacturer_reference", "gpsr_safety_attestation",
  ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`),
]);

/** Títulos que superan 75 caracteres y bloquean la validación (100476). */
const TITLE_FIX: Record<string, Partial<Record<Lang, string>>> = {
  "39038SGI": {
    DE: "ROCKING GIFTS Leuchtturm aus Holz 28 cm Vintage Nautisch",
    FR: "ROCKING GIFTS Phare en Bois 28 cm Vintage Nautique",
    IT: "ROCKING GIFTS Faro in Legno 28 cm Vintage Nautico",
  },
};

const client = new SpApiClient({ credentials: env.spApi });
const get = async (sku: string, mpId: string) => {
  try { return (await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mpId], includedData: ["summaries", "attributes"] })) as any; }
  catch { return null; }
};

for (const cc of ["ES", "DE", "FR", "IT"] as Lang[]) {
  const mp = EU_MARKETPLACES[cc];
  const lang = LANGS[cc];
  const tag = { language_tag: lang, marketplace_id: mp.id };
  console.log(`\n===== ${cc}`);

  const cur = await get(PARENT, mp.id);
  if (!cur?.attributes) {
    const tpl = await get("34178SGI", mp.id);
    if (!tpl) { console.log("  sin plantilla 34178SGI"); continue; }
    const attrs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = v;
    attrs.item_name = [{ value: NAME[cc], ...tag }];
    attrs.bullet_point = BULLETS[cc].map((b) => ({ value: b, ...tag }));
    attrs.product_description = [{ value: DESC[cc], ...tag }];
    if (!attrs.brand) attrs.brand = [{ value: "ROCKING GIFTS", ...tag }];
    if (!attrs.country_of_origin) attrs.country_of_origin = [{ value: "ES", marketplace_id: mp.id }];
    if (!attrs.batteries_required) attrs.batteries_required = [{ value: false, marketplace_id: mp.id }];
    if (!attrs.supplier_declared_dg_hz_regulation) attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mp.id }];
    attrs.parentage_level = [{ value: "parent", marketplace_id: mp.id }];
    attrs.variation_theme = [{ name: THEME, marketplace_id: mp.id }];
    const payload = { productType: TYPE, requirements: "LISTING" as const, attributes: attrs };
    const pv = await previewListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, payload);
    const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    console.log(`  padre: ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 80)}` : ""}`);
    if (APPLY && pv.status !== "INVALID") await putListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, payload);
  } else console.log("  padre: ya existe");

  for (const it of ITEMS) {
    const c2 = await get(it.sku, mp.id);
    if (!c2?.summaries?.[0]?.productType) { console.log(`  ${it.sku}: no existe`); continue; }
    const pt = c2.summaries[0].productType;
    const payload = {
      productType: pt,
      patches: [
        { op: "replace" as const, path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: mp.id }] },
        { op: "replace" as const, path: "/attributes/child_parent_sku_relationship", value: [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }] },
        { op: "replace" as const, path: "/attributes/style", value: [{ value: S[it.style][cc], ...tag }] },
        { op: "replace" as const, path: "/attributes/size", value: [{ value: it.size, ...tag }] },
        { op: "replace" as const, path: "/attributes/power_plug_type", value: [{ value: "no_plug", marketplace_id: mp.id }] },
        ...(TITLE_FIX[it.sku]?.[cc] ? [{ op: "replace" as const, path: "/attributes/item_name", value: [{ value: TITLE_FIX[it.sku][cc]!, ...tag }] }] : []),
      ],
    };
    const pv = await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id], mode: "VALIDATION_PREVIEW" }, payload);
    const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    console.log(`  ${it.sku} (${S[it.style][cc]}, ${it.size}): ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 70)}` : ""}`);
    if (APPLY && pv.status !== "INVALID") await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id] }, payload);
    await new Promise((r) => setTimeout(r, 800));
  }
}

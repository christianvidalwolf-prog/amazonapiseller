/**
 * Reconstruye la familia PARENT-SUJETALIBROS-DECORATIVOS en DE/FR/IT replicando
 * exactamente la de ES: mismo padre, mismos hijos, color único por diseño.
 *
 *   npx tsx scripts/ops/build-sujetalibros-multipais.ts            (simulación)
 *   APPLY=1 npx tsx scripts/ops/build-sujetalibros-multipais.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, previewListingsItem, putListingsItem, patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = "PARENT-SUJETALIBROS-DECORATIVOS";
const THEME = "COLOR";
const PARENT_TYPE = "SCULPTURE";

type Lang = "DE" | "FR" | "IT";

const PARENT_NAME: Record<Lang, string> = {
  DE: "ROCKING GIFTS Dekorative Buchstützen - Verschiedene Designs",
  FR: "ROCKING GIFTS Serre-livres Décoratifs - Plusieurs Modèles",
  IT: "ROCKING GIFTS Fermalibri Decorativi - Vari Modelli",
};

const BULLETS: Record<Lang, string[]> = {
  DE: [
    "Wähle dein Design: dekorative Buchstützen aus Harz für Regal, Sideboard oder Schreibtisch.",
    "Set aus 2 Stück, das Bücher sicher hält und gleichzeitig als Dekoration dient.",
    "Hochwertiges Harz mit handbemaltem Finish, stabil und langlebig.",
    "Ideal als Geschenk oder als Blickfang im Wohnzimmer, Büro oder Arbeitszimmer.",
  ],
  FR: [
    "Choisissez votre modèle : serre-livres décoratifs en résine pour étagère, buffet ou bureau.",
    "Lot de 2 pièces qui maintient les livres tout en servant de décoration.",
    "Résine de qualité supérieure avec finition peinte à la main, stable et durable.",
    "Idéal comme cadeau ou comme élément décoratif au salon, au bureau ou dans l'entrée.",
  ],
  IT: [
    "Scegli il tuo design: fermalibri decorativi in resina per mensola, mobile o scrivania.",
    "Set da 2 pezzi che tiene i libri in ordine e allo stesso tempo decora.",
    "Resina di alta qualità con finitura dipinta a mano, stabile e durevole.",
    "Ideale come regalo o come elemento d'arredo in soggiorno, ufficio o studio.",
  ],
};

const DESC: Record<Lang, string> = {
  DE: "Kollektion dekorativer Buchstützen von ROCKING GIFTS. Wähle das Design, das am besten zu deinem Regal oder Schreibtisch passt: Tiermotive, Blumen oder klassische Skulpturen aus Harz. Jedes Set besteht aus 2 Stück und hält Bücher sicher an ihrem Platz.",
  FR: "Collection de serre-livres décoratifs ROCKING GIFTS. Choisissez le modèle qui correspond le mieux à votre étagère ou à votre bureau : motifs animaliers, fleurs ou sculptures classiques en résine. Chaque lot contient 2 pièces et maintient parfaitement les livres.",
  IT: "Collezione di fermalibri decorativi ROCKING GIFTS. Scegli il modello che meglio si adatta alla tua mensola o scrivania: motivi animali, fiori o sculture classiche in resina. Ogni set contiene 2 pezzi e mantiene i libri in ordine.",
};

const COLORS: Record<string, Record<Lang, string>> = {
  "2540346CLM": { DE: "Abstraktes Gesicht", FR: "Visage Abstrait", IT: "Volto Astratto" },
  "2836220CLM": { DE: "Affen aus Harz, groß", FR: "Singes en Résine, Grands", IT: "Scimmie in Resina, Grandi" },
  "300746CLM": { DE: "Griechische Büste", FR: "Buste Grecque", IT: "Busto Greco" },
  "300749CLM": { DE: "Goldener Affe", FR: "Singe Doré", IT: "Scimmia Dorata" },
  "300750CLM": { DE: "Goldener Elefant", FR: "Éléphant Doré", IT: "Elefante Dorato" },
  "301641CLM": { DE: "Goldene Blumen", FR: "Fleurs Dorées", IT: "Fiori Dorati" },
  "301748CLM": { DE: "Goldene Ananas", FR: "Ananas Doré", IT: "Ananas Dorato" },
  "314115DCI": { DE: "Französische Bulldogge", FR: "Bouledogue Français", IT: "Bulldog Francese" },
  "314116DCI": { DE: "Affen aus Harz", FR: "Singes en Résine", IT: "Scimmie in Resina" },
  "314117DCI": { DE: "Bären aus Harz", FR: "Ours en Résine", IT: "Orsi in Resina" },
  "314118DCI": { DE: "Hunde", FR: "Chiens", IT: "Cani" },
  "299558DCI": { DE: "Fußball", FR: "Football", IT: "Calcio" },
  "299570DCI": { DE: "Bär aus Metall", FR: "Ours en Métal", IT: "Orso in Metallo" },
  "299564DCI": { DE: "Wandfigur Mensch", FR: "Figure Murale Humaine", IT: "Figura Murale Umana" },
  "299573DCI": { DE: "Rakete Blau", FR: "Fusée Bleue", IT: "Razzo Blu" },
  "299569DCI": { DE: "Haus Gelb", FR: "Maison Jaune", IT: "Casa Gialla" },
  "299572DCI": { DE: "Dinosaurier Orange", FR: "Dinosaure Orange", IT: "Dinosauro Arancione" },
  "299559DCI": { DE: "Fahrrad", FR: "Bicyclette", IT: "Bicicletta" },
  "299563DCI": { DE: "Buchstaben", FR: "Lettres", IT: "Lettere" },
  "299562DCI": { DE: "Lesende Figur", FR: "Figure Lisant", IT: "Figura che Legge" },
  "299560DCI": { DE: "Fahrrad Detail", FR: "Bicyclette Détail", IT: "Bicicletta Dettaglio" },
  "299566DCI": { DE: "Dackel", FR: "Teckel", IT: "Bassotto" },
  "299561DCI": { DE: "Lesen", FR: "Lecture", IT: "Lettura" },
  "299571DCI": { DE: "Dino Grün", FR: "Dino Vert", IT: "Dino Verde" },
};

/** Títulos que superan los 75 caracteres y bloquean la validación (100476). */
const TITLE_FIX: Record<string, Partial<Record<Lang, string>>> = {
  "314115DCI": {
    DE: "ROCKING GIFTS Buchstützen Französische Bulldogge, 2 Stück",
    FR: "ROCKING GIFTS Serre-livres Bouledogue Français, 2 pièces",
    IT: "ROCKING GIFTS Fermalibri Bulldog Francese, 2 pezzi",
  },
};

const client = new SpApiClient({ credentials: env.spApi });
const get = async (sku: string, mpId: string) => {
  try {
    return (await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mpId], includedData: ["summaries", "attributes"] })) as any;
  } catch {
    return null;
  }
};

/** Atributos que el padre no debe heredar del hijo. */
const DROP = new Set([
  "externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price",
  "color", "size", "number_of_items", "model_number", "part_number", "item_depth_width_height", "item_weight",
  "item_dimensions", "item_package_dimensions", "merchant_shipping_group", "child_parent_sku_relationship",
  "parentage_level", "variation_theme", "title_differentiation", "item_name", "main_product_image_locator",
  "swatch_product_image_locator", "product_site_launch_date",
  ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`),
]);

const report: string[] = [];

for (const cc of ((process.env.CCS ?? "DE,FR,IT").split(",") as Lang[])) {
  const mp = EU_MARKETPLACES[cc];
  const lang = { DE: "de_DE", FR: "fr_FR", IT: "it_IT" }[cc];
  const tag = { language_tag: lang, marketplace_id: mp.id };

  // --- 1. Padre -----------------------------------------------------------
  const existing = await get(PARENT, mp.id);
  if (!existing?.attributes || Object.keys(existing.attributes).length === 0) {
    const tpl = await get("314115DCI", mp.id);
    if (!tpl) { report.push(`${cc}: sin plantilla 314115DCI → familia omitida`); continue; }
    const attrs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = v;
    attrs.item_name = [{ value: PARENT_NAME[cc], ...tag }];
    attrs.bullet_point = BULLETS[cc].map((b) => ({ value: b, ...tag }));
    attrs.product_description = [{ value: DESC[cc], ...tag }];
    // Obligatorios que la plantilla puede no traer en FR/IT.
    if (!attrs.brand) attrs.brand = [{ value: "ROCKING GIFTS", language_tag: lang, marketplace_id: mp.id }];
    if (!attrs.country_of_origin) attrs.country_of_origin = [{ value: "ES", marketplace_id: mp.id }];
    if (!attrs.supplier_declared_dg_hz_regulation) attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mp.id }];
    if (!attrs.batteries_required) attrs.batteries_required = [{ value: false, marketplace_id: mp.id }];
    attrs.parentage_level = [{ value: "parent", marketplace_id: mp.id }];
    attrs.variation_theme = [{ name: THEME, marketplace_id: mp.id }];

    const payload = { productType: PARENT_TYPE, requirements: "LISTING" as const, attributes: attrs };
    const pv = await previewListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, payload);
    const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    report.push(`${cc} padre ${PARENT}: preview ${pv.status} (${errs.length} errores)`);
    for (const e of errs.slice(0, 3)) report.push(`   ${e.code}: ${String(e.message).slice(0, 110)}`);
    if (APPLY && pv.status !== "INVALID") {
      const r = await putListingsItem(client, { sellerId: env.sellerId, sku: PARENT, marketplaceIds: [mp.id] }, payload);
      report.push(`${cc} padre: ${r.status}`);
    }
  } else {
    report.push(`${cc} padre ${PARENT}: ya existe`);
  }

  // --- 2. Hijos -----------------------------------------------------------
  for (const [sku, names] of Object.entries(COLORS)) {
    const cur = await get(sku, mp.id);
    if (!cur?.summaries?.[0]?.productType) { report.push(`${cc} ${sku}: no existe`); continue; }
    const pt = cur.summaries[0].productType as string;
    const hasPlug = cur.attributes?.power_plug_type !== undefined || pt === "SCULPTURE";
    const patches: any[] = [
      { op: "replace", path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/child_parent_sku_relationship", value: [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/color", value: [{ value: names[cc], ...tag }] },
    ];
    if (hasPlug) patches.push({ op: "replace", path: "/attributes/power_plug_type", value: [{ value: "no_plug", marketplace_id: mp.id }] });
    const fix = TITLE_FIX[sku]?.[cc];
    if (fix) patches.push({ op: "replace", path: "/attributes/item_name", value: [{ value: fix, ...tag }] });

    const payload = { productType: pt, patches };
    const pv = await patchListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id], mode: "VALIDATION_PREVIEW" }, payload);
    const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    report.push(`${cc} ${sku} → ${names[cc]}: ${pv.status}${errs.length ? ` (${errs[0].code}: ${String(errs[0].message).slice(0, 70)})` : ""}`);
    if (APPLY && pv.status !== "INVALID") {
      await patchListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id] }, payload);
    }
    await new Promise((r) => setTimeout(r, 900));
  }
}

console.log(report.join("\n"));

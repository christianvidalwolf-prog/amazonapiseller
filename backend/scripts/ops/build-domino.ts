/**
 * Familia de juegos de dominó (TABLETOP_GAME) en ES/DE/FR/IT.
 * Agrupa solo dominós: mezclar dominó con ajedrez o parchís incumple la política de variaciones.
 *
 *   npx tsx scripts/ops/build-domino.ts           (simulación)
 *   APPLY=1 npx tsx scripts/ops/build-domino.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = "PARENT-DOMINO-RG";
const THEME = "STYLE_NAME/SIZE_NAME";
const TYPE = "TABLETOP_GAME";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };

const NAME: Record<Lang, string> = {
  ES: "ROCKING GIFTS Juegos de Dominó - Varios Materiales y Tamaños",
  DE: "ROCKING GIFTS Domino-Spiele - Verschiedene Materialien und Größen",
  FR: "ROCKING GIFTS Jeux de Dominos - Plusieurs Matériaux et Tailles",
  IT: "ROCKING GIFTS Giochi del Domino - Vari Materiali e Dimensioni",
};

const S = {
  madera: { ES: "Dominó de madera", DE: "Domino aus Holz", FR: "Dominos en bois", IT: "Domino in legno" },
  resina: { ES: "Dominó de resina", DE: "Domino aus Harz", FR: "Dominos en résine", IT: "Domino in resina" },
  competicion: { ES: "Dominó de competición", DE: "Turnier-Domino", FR: "Dominos de compétition", IT: "Domino da torneo" },
  celulosa: { ES: "Dominó de celulosa", DE: "Zellulose-Domino", FR: "Dominos en cellulose", IT: "Domino in cellulosa" },
  laton: { ES: "Dominó de madera con latón", DE: "Domino aus Holz mit Messing", FR: "Dominos en bois avec laiton", IT: "Domino in legno con ottone" },
};

type Item = { sku: string; size: string; style: keyof typeof S };
const ITEMS: Item[] = [
  { sku: "41178MD", size: "18 x 6,9 cm", style: "competicion" },
  { sku: "29486SGI", size: "16 x 6 x 6 cm", style: "madera" },
  { sku: "6047SG", size: "16 cm", style: "madera" },
  { sku: "38517SGI", size: "15 cm", style: "laton" },
  { sku: "40064SGI", size: "21 cm", style: "madera" },
  { sku: "40069MD", size: "18 x 7 x 6 cm", style: "madera" },
  { sku: "42919MD", size: "18 x 7 x 7 cm", style: "celulosa" },
  { sku: "40065SGI", size: "13 cm", style: "resina" },
  { sku: "40066SGI", size: "12,5 cm", style: "resina" },
];

const BULLETS: Record<Lang, string[]> = {
  ES: [
    "Juego de dominó clásico con caja o estuche para guardar las fichas.",
    "Elige el material: madera, resina, celulosa o edición de competición.",
    "Varios tamaños, desde el formato de viaje hasta el profesional de 21 cm.",
    "Un clásico familiar para jugar en casa, de viaje o como regalo.",
  ],
  DE: [
    "Klassisches Domino-Spiel mit Schachtel oder Etui zur Aufbewahrung der Steine.",
    "Wählen Sie das Material: Holz, Harz, Zellulose oder Turnier-Edition.",
    "Verschiedene Größen, vom Reiseformat bis zum professionellen 21-cm-Set.",
    "Ein Klassiker für die Familie – zu Hause, unterwegs oder als Geschenk.",
  ],
  FR: [
    "Jeu de dominos classique avec boîte ou étui pour ranger les pièces.",
    "Choisissez le matériau : bois, résine, cellulose ou édition de compétition.",
    "Plusieurs tailles, du format voyage au professionnel de 21 cm.",
    "Un classique familial à jouer à la maison, en voyage ou à offrir.",
  ],
  IT: [
    "Classico gioco del domino con scatola o astuccio per riporre le tessere.",
    "Scegli il materiale: legno, resina, cellulosa o edizione da torneo.",
    "Diverse dimensioni, dal formato da viaggio al professionale da 21 cm.",
    "Un classico per la famiglia, da giocare a casa, in viaggio o da regalare.",
  ],
};

const DESC: Record<Lang, string> = {
  ES: "Juegos de dominó de ROCKING GIFTS. Selecciona el material y el tamaño para ver cada set: madera, resina o celulosa, con caja o estuche para guardar las fichas.",
  DE: "Domino-Spiele von ROCKING GIFTS. Wählen Sie Material und Größe, um jedes Set zu sehen: Holz, Harz oder Zellulose, mit Schachtel oder Etui.",
  FR: "Jeux de dominos ROCKING GIFTS. Choisissez le matériau et la taille pour voir chaque set : bois, résine ou cellulose, avec boîte ou étui.",
  IT: "Giochi del domino ROCKING GIFTS. Scegli il materiale e la dimensione per vedere ogni set: legno, resina o cellulosa, con scatola o astuccio.",
};

const DROP = new Set([
  "externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price",
  "color", "size", "style", "item_name", "child_parent_sku_relationship", "parentage_level",
  "variation_theme", "main_product_image_locator", "swatch_product_image_locator",
  "merchant_suggested_asin", "product_site_launch_date", "gpsr_manufacturer_reference", "gpsr_safety_attestation",
  ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`),
]);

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
    const tpl = await get("40064SGI", mp.id);
    if (!tpl) { console.log("  sin plantilla 40064SGI"); continue; }
    const attrs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(tpl.attributes ?? {})) if (!DROP.has(k)) attrs[k] = v;
    attrs.item_name = [{ value: NAME[cc], ...tag }];
    attrs.bullet_point = BULLETS[cc].map((b) => ({ value: b, ...tag }));
    attrs.product_description = [{ value: DESC[cc], ...tag }];
    if (!attrs.brand) attrs.brand = [{ value: "ROCKING GIFTS", ...tag }];
    if (!attrs.country_of_origin) attrs.country_of_origin = [{ value: "ES", marketplace_id: mp.id }];
    if (!attrs.supplier_declared_dg_hz_regulation) attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mp.id }];
    if (!attrs.batteries_required) attrs.batteries_required = [{ value: false, marketplace_id: mp.id }];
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
    const patches: any[] = [
      { op: "replace", path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/child_parent_sku_relationship", value: [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/style", value: [{ value: S[it.style][cc], ...tag }] },
      { op: "replace", path: "/attributes/size", value: [{ value: it.size, ...tag }] },
      { op: "replace", path: "/attributes/power_plug_type", value: [{ value: "no_plug", marketplace_id: mp.id }] },
    ];
    patches.push({ op: "replace", path: "/attributes/eu_toys_safety_directive_age_warning", value: [{ value: "no_warning_applicable", marketplace_id: mp.id }] });
    patches.push({ op: "replace", path: "/attributes/eu_toys_safety_directive_warning", value: [{ value: "no_warning_applicable", marketplace_id: mp.id }] });
    const pv = await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id], mode: "VALIDATION_PREVIEW" }, { productType: pt, patches });
    const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    const conv = pt === TYPE ? "" : ` [${pt}]`;
    console.log(`  ${it.sku} (${S[it.style][cc]}, ${it.size})${conv}: ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 70)}` : ""}`);
    if (APPLY && pv.status !== "INVALID") await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id] }, { productType: pt, patches });
    await new Promise((r) => setTimeout(r, 800));
  }
}

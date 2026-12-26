/**
 * Familia de ajedrez (BOARD_GAME) en ES/DE/FR/IT.
 * Solo sets completos; fuera fichas sueltas, tableros sueltos y combos 3 en 1.
 *
 *   npx tsx scripts/ops/build-chess.ts           (simulación)
 *   APPLY=1 npx tsx scripts/ops/build-chess.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = "PARENT-AJEDREZ-RG";
const THEME = "STYLE_NAME/SIZE_NAME";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };

const NAME: Record<Lang, string> = {
  ES: "ROCKING GIFTS Juegos de Ajedrez - Varios Tamaños y Acabados",
  DE: "ROCKING GIFTS Schachspiele - Verschiedene Größen und Ausführungen",
  FR: "ROCKING GIFTS Jeux d'Échecs - Plusieurs Tailles et Finitions",
  IT: "ROCKING GIFTS Scacchiere - Varie Dimensioni e Finiture",
};

const S = {
  plegable: { ES: "Ajedrez plegable de madera", DE: "Faltbares Holzschach", FR: "Jeu d'échecs pliable en bois", IT: "Scacchi pieghevoli in legno" },
  madera: { ES: "Ajedrez de madera", DE: "Schach aus Holz", FR: "Jeu d'échecs en bois", IT: "Scacchi in legno" },
  mini: { ES: "Ajedrez mini", DE: "Mini-Schach", FR: "Mini jeu d'échecs", IT: "Scacchi mini" },
  magnetico: { ES: "Ajedrez magnético", DE: "Magnet-Schach", FR: "Jeu d'échecs magnétique", IT: "Scacchi magnetici" },
  regalo: { ES: "Ajedrez de regalo", DE: "Schach-Geschenkset", FR: "Jeu d'échecs coffret cadeau", IT: "Scacchi cofanetto regalo" },
};

type Item = { sku: string; size: string; style: keyof typeof S };
const ITEMS: Item[] = [
  { sku: "40076MD", size: "Rey 6,5 cm", style: "plegable" },
  { sku: "90186SG", size: "30 x 30 cm", style: "plegable" },
  { sku: "90196SG", size: "40 x 40 cm", style: "plegable" },
  { sku: "40080MD", size: "27 cm", style: "madera" },
  { sku: "41110MD", size: "27 x 27 cm", style: "madera" },
  { sku: "40111MD", size: "32 x 32 cm", style: "mini" },
  { sku: "40565MD", size: "27 x 27 cm", style: "magnetico" },
  { sku: "90146SGI", size: "17,5 x 17,5 cm", style: "magnetico" },
  { sku: "90156SGI", size: "18 cm", style: "magnetico" },
  { sku: "41199MD", size: "Rey 7,62 cm", style: "regalo" },
];

const BULLETS: Record<Lang, string[]> = {
  ES: [
    "Juego de ajedrez completo con tablero y piezas, listo para jugar.",
    "Elige el acabado: madera natural, magnético de viaje o estuche de regalo.",
    "Varios tamaños, desde el formato compacto de 17,5 cm hasta el tablero de 40 cm.",
    "Piezas talladas y tablero plegable en varios modelos: un clásico para casa o para regalar.",
  ],
  DE: [
    "Komplettes Schachspiel mit Brett und Figuren, sofort spielbereit.",
    "Wählen Sie die Ausführung: Naturholz, magnetisch für unterwegs oder Geschenkbox.",
    "Verschiedene Größen, vom kompakten 17,5-cm-Format bis zum 40-cm-Brett.",
    "Gedrehte Figuren und klappbares Brett bei mehreren Modellen: ein Klassiker für zu Hause oder als Geschenk.",
  ],
  FR: [
    "Jeu d'échecs complet avec plateau et pièces, prêt à jouer.",
    "Choisissez la finition : bois naturel, magnétique de voyage ou coffret cadeau.",
    "Plusieurs tailles, du format compact de 17,5 cm au plateau de 40 cm.",
    "Pièces sculptées et plateau pliable selon les modèles : un classique pour la maison ou à offrir.",
  ],
  IT: [
    "Scacchiera completa con tabellone e pezzi, pronta da giocare.",
    "Scegli la finitura: legno naturale, magnetica da viaggio o cofanetto regalo.",
    "Diverse dimensioni, dal formato compatto da 17,5 cm al tabellone da 40 cm.",
    "Pezzi intagliati e tabellone pieghevole in diversi modelli: un classico per casa o da regalare.",
  ],
};

const DESC: Record<Lang, string> = {
  ES: "Juegos de ajedrez de ROCKING GIFTS. Selecciona el acabado y el tamaño para ver cada modelo: madera natural, magnéticos de viaje y estuches de regalo con piezas talladas.",
  DE: "Schachspiele von ROCKING GIFTS. Wählen Sie Ausführung und Größe, um jedes Modell zu sehen: Naturholz, magnetische Reisesets und Geschenkboxen mit gedrehten Figuren.",
  FR: "Jeux d'échecs ROCKING GIFTS. Choisissez la finition et la taille pour voir chaque modèle : bois naturel, magnétiques de voyage et coffrets cadeaux avec pièces sculptées.",
  IT: "Scacchiere ROCKING GIFTS. Scegli la finitura e la dimensione per vedere ogni modello: legno naturale, magnetici da viaggio e cofanetti regalo con pezzi intagliati.",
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
    const tpl = await get("90186SG", mp.id);
    if (!tpl) { console.log("  sin plantilla 90186SG"); continue; }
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
    const payload = { productType: "BOARD_GAME", requirements: "LISTING" as const, attributes: attrs };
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
      { op: "replace", path: "/attributes/eu_toys_safety_directive_age_warning", value: [{ value: "no_warning_applicable", marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/eu_toys_safety_directive_warning", value: [{ value: "no_warning_applicable", marketplace_id: mp.id }] },
    ];
    const pv = await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id], mode: "VALIDATION_PREVIEW" }, { productType: pt, patches });
    const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    console.log(`  ${it.sku} (${S[it.style][cc]}, ${it.size}) [${pt}]: ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 70)}` : ""}`);
    if (APPLY && pv.status !== "INVALID") await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id] }, { productType: pt, patches });
    await new Promise((r) => setTimeout(r, 800));
  }
}

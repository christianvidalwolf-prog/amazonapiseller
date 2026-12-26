/**
 * Familia única de bolas de nieve (SNOW_GLOBE) en ES/DE/FR/IT.
 * Crea PARENT-BOLAS-NIEVE-RG y cuelga las bolas que hoy están sueltas.
 *
 *   npx tsx scripts/ops/build-snowglobes.ts           (simulación)
 *   APPLY=1 npx tsx scripts/ops/build-snowglobes.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = "PARENT-BOLAS-NIEVE-RG";
const THEME = "STYLE_NAME/SIZE_NAME";
const TYPE = "SNOW_GLOBE";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };

const NAME: Record<Lang, string> = {
  ES: "ROCKING GIFTS Bolas de Nieve Decorativas - Varios Diseños",
  DE: "ROCKING GIFTS Dekorative Schneekugeln - Verschiedene Motive",
  FR: "ROCKING GIFTS Boules à Neige Décoratives - Plusieurs Modèles",
  IT: "ROCKING GIFTS Palle di Neve Decorative - Vari Modelli",
};

type Item = { sku: string; size: string; style: Record<Lang, string>; markets?: Lang[] };
const ITEMS: Item[] = [
  { sku: "39624SGI", size: "7 cm", style: { ES: "Tortuga", DE: "Schildkröte", FR: "Tortue", IT: "Tartaruga" } },
  { sku: "2915275CLM", size: "2 unidades", style: { ES: "Papá Noel y muñeco de nieve", DE: "Weihnachtsmann und Schneemann", FR: "Père Noël et bonhomme de neige", IT: "Babbo Natale e pupazzo di neve" } },
  { sku: "2915276CLM", size: "3 unidades", style: { ES: "Set navideño", DE: "Weihnachts-Set", FR: "Set de Noël", IT: "Set natalizio" } },
  { sku: "2915284CLM", size: "1 unidad", style: { ES: "Árboles nevados", DE: "Verschneite Bäume", FR: "Arbres enneigés", IT: "Alberi innevati" } },
  { sku: "2915287CLM", size: "1 unidad", style: { ES: "Papá Noel musical", DE: "Weihnachtsmann musikalisch", FR: "Père Noël musical", IT: "Babbo Natale musicale" } },
  { sku: "308543DCI", size: "6 cm", style: { ES: "Gato de la suerte", DE: "Glückskatze", FR: "Chat porte-bonheur", IT: "Gatto portafortuna" } },
  { sku: "308544DCI", size: "7,5 cm", style: { ES: "Gato de la suerte", DE: "Glückskatze", FR: "Chat porte-bonheur", IT: "Gatto portafortuna" } },
];

const BULLETS: Record<Lang, string[]> = {
  ES: [
    "Bola de nieve decorativa con base y figura central de resina y cristal.",
    "Elige el diseño: tortuga, Papá Noel, árboles nevados, muñeco de nieve o gato de la suerte.",
    "Varios tamaños y formatos, desde la pieza individual hasta el set de 2 o 3 unidades.",
    "Se agita para ver caer la nieve: un detalle decorativo para estantería, mesa o vitrina, y un regalo original.",
  ],
  DE: [
    "Dekorative Schneekugel mit Sockel und Mittelfigur aus Harz und Glas.",
    "Wählen Sie das Motiv: Schildkröte, Weihnachtsmann, verschneite Bäume, Schneemann oder Glückskatze.",
    "Verschiedene Größen und Formate, vom Einzelstück bis zum Set mit 2 oder 3 Stück.",
    "Schütteln und der Schnee fällt: ein dekorativer Akzent für Regal, Tisch oder Vitrine und ein originelles Geschenk.",
  ],
  FR: [
    "Boule à neige décorative avec socle et figure centrale en résine et verre.",
    "Choisissez le modèle : tortue, Père Noël, arbres enneigés, bonhomme de neige ou chat porte-bonheur.",
    "Plusieurs tailles et formats, de la pièce individuelle au set de 2 ou 3 unités.",
    "Secouez et la neige tombe : un détail décoratif pour étagère, table ou vitrine, et un cadeau original.",
  ],
  IT: [
    "Palla di neve decorativa con base e figura centrale in resina e vetro.",
    "Scegli il modello: tartaruga, Babbo Natale, alberi innevati, pupazzo di neve o gatto portafortuna.",
    "Diverse misure e formati, dalla singola pezzo al set da 2 o 3 pezzi.",
    "Agitala e la neve cade: un dettaglio decorativo per mensola, tavolo o vetrina e un regalo originale.",
  ],
};

const DESC: Record<Lang, string> = {
  ES: "Bolas de nieve decorativas de ROCKING GIFTS. Selecciona el diseño y el formato para ver cada pieza: figuras de resina y cristal que se agitan para ver caer la nieve.",
  DE: "Dekorative Schneekugeln von ROCKING GIFTS. Wählen Sie Motiv und Format, um jedes Stück zu sehen: Figuren aus Harz und Glas, die geschüttelt werden, damit der Schnee fällt.",
  FR: "Boules à neige décoratives ROCKING GIFTS. Choisissez le modèle et le format pour voir chaque pièce : des figures en résine et verre à secouer pour faire tomber la neige.",
  IT: "Palle di neve decorative ROCKING GIFTS. Scegli il modello e il formato per vedere ogni pezzo: figure in resina e vetro da agitare per far cadere la neve.",
};

const DROP = new Set([
  "externally_assigned_product_identifier", "purchasable_offer", "fulfillment_availability", "list_price",
  "color", "size", "style", "item_name", "child_parent_sku_relationship", "parentage_level",
  "variation_theme", "main_product_image_locator", "swatch_product_image_locator",
  "merchant_suggested_asin", "product_site_launch_date", "gpsr_manufacturer_reference", "gpsr_safety_attestation",
  ...Array.from({ length: 8 }, (_, i) => `other_product_image_locator_${i + 1}`),
]);

const UNITS: Record<Lang, string> = { ES: "unidades", DE: "Stück", FR: "pièces", IT: "pezzi" };
function sizeLabel(v: string, cc: Lang): string {
  const m = /^(\d+) unidades$/.exec(v);
  if (m) return `${m[1]} ${UNITS[cc]}`;
  if (v === "1 unidad") return { ES: "1 unidad", DE: "1 Stück", FR: "1 pièce", IT: "1 pezzo" }[cc];
  return v;
}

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

  // Padre
  const cur = await get(PARENT, mp.id);
  if (!cur?.attributes) {
    const tpl = await get("39624SGI", mp.id);
    if (!tpl) { console.log("  sin plantilla 39624SGI"); continue; }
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

  // Hijos
  for (const it of ITEMS) {
    const c2 = await get(it.sku, mp.id);
    if (!c2?.summaries?.[0]?.productType) { console.log(`  ${it.sku}: no existe`); continue; }
    const pt = c2.summaries[0].productType;
    const payload = {
      productType: pt,
      patches: [
        { op: "replace" as const, path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: mp.id }] },
        { op: "replace" as const, path: "/attributes/child_parent_sku_relationship", value: [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }] },
        { op: "replace" as const, path: "/attributes/style", value: [{ value: it.style[cc], ...tag }] },
        { op: "replace" as const, path: "/attributes/size", value: [{ value: sizeLabel(it.size, cc), ...tag }] },
        { op: "replace" as const, path: "/attributes/power_plug_type", value: [{ value: "no_plug", marketplace_id: mp.id }] },
      ],
    };
    const pv = await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id], mode: "VALIDATION_PREVIEW" }, payload);
    const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    console.log(`  ${it.sku} (${it.style[cc]}, ${it.size}): ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 70)}` : ""}`);
    if (APPLY && pv.status !== "INVALID") await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id] }, payload);
    await new Promise((r) => setTimeout(r, 800));
  }
}

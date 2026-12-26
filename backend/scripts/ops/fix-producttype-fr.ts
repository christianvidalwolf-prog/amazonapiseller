/**
 * Corrige el productType incorrecto en Amazon.fr y completa el contenido:
 *  - 30052MDFBA: CIGARETTE_CASE (restringido) → HOME_FURNITURE_AND_DECOR (como ES).
 *  - 13439VCFBA / 1700VCFBA: PRODUCT → BRACELET (como ES).
 * Valida antes de escribir. Uso: npx tsx scripts/ops/fix-producttype-fr.ts · APPLY=1 ...
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const mid = EU_MARKETPLACES.FR.id;
const client = new SpApiClient({ credentials: env.spApi });

type Item = { sku: string; productType: string; brand: string; title: string; bullets: string[]; description: string; color?: string; material?: string; origin?: string; weight?: { unit: string; value: number }; dims?: { l: number; w: number; h: number } };

const ITEMS: Item[] = [
  {
    sku: "30052MDFBA",
    productType: "HOME_FURNITURE_AND_DECOR",
    brand: "ROCKING GIFTS",
    title: "ROCKING GIFTS Fume-cigarette Denicotea avec éjecteur, modèle long 100 mm, couleur doré",
    bullets: [
      "Fume-cigarette Denicotea avec éjecteur, modèle long 100 mm, couleur doré.",
      "Usage recommandé : décorer et harmoniser n'importe quel coin de la maison.",
      "Dimensions approximatives : 15,0 x 3,0 x 3,0 cm. Poids : 100 g.",
      "Origine : Espagne. Produit neuf, vérifié avant expédition.",
      "Expédié protégé pour arriver en parfait état.",
    ],
    description: "Fume-cigarette Denicotea avec éjecteur, modèle long 100 mm, couleur doré. Produit neuf, vérifié avant expédition et protégé pour arriver en parfait état.",
    color: "Doré",
    material: "Métal",
    origin: "ES",
    weight: { unit: "kilograms", value: 0.1 },
    dims: { l: 15, w: 3, h: 3 },
  },
  {
    sku: "13439VCFBA",
    productType: "BRACELET",
    brand: "ROCKING GIFTS",
    title: "ROCKING GIFTS Bracelet en éclats de quartz fumé - Pierre naturelle pour protection et équilibre, style bohème, résistant et confortable",
    bullets: [
      "Bracelet en éclats de quartz fumé - Pierre naturelle pour protection et équilibre, style bohème…",
      "Usage recommandé : à porter sur soi ou à offrir.",
      "Dimensions approximatives : 10 x 8 x 1 cm. Poids : 100 g.",
      "Pièce unique : s'agissant d'un minéral naturel, la couleur et la forme peuvent varier légèrement par rapport à la photo.",
      "Expédié protégé pour arriver en parfait état.",
    ],
    description: "Bracelet en éclats de quartz fumé - Pierre naturelle pour protection et équilibre, style bohème. Toutes les pièces sont uniques : s'agissant de minéraux extraits et taillés à la main, la couleur et la forme peuvent varier légèrement par rapport à la photo, et la couleur réelle peut différer selon l'écran. Tous nos minéraux sont authentiques, nous ne vendons pas d'imitations, et proviennent d'un importateur agréé pouvant délivrer des certificats d'authenticité sur demande.",
    color: "Fumé",
    material: "Quartz fumé",
    weight: { unit: "kilograms", value: 0.1 },
    dims: { l: 10, w: 8, h: 1 },
  },
  {
    sku: "1700VCFBA",
    productType: "BRACELET",
    brand: "Mineral Import",
    title: "Bracelet élastique en perles de quartz blanc de 4 mm, minéraux et cristaux, beauté énergétique, méditation, amulettes spirituelles",
    bullets: [
      "Bracelet élastique en perles de quartz blanc de 4 mm.",
      "Usage recommandé : à porter sur soi ou à offrir.",
      "Dimensions approximatives : 11,00 x 6,00 x 1,00 cm. Poids : 20,00 g.",
      "Origine : Espagne. Pièce unique : s'agissant d'un minéral naturel, la couleur et la forme peuvent varier légèrement par rapport à la photo.",
      "Expédié protégé pour arriver en parfait état.",
    ],
    description: "Bracelet élastique en perles de quartz blanc de 4 mm. Toutes les pièces sont uniques : s'agissant de minéraux extraits et taillés à la main, la couleur et la forme peuvent varier légèrement par rapport à la photo, et la couleur réelle peut différer selon l'écran. Tous nos minéraux sont authentiques, nous ne vendons pas d'imitations, et proviennent d'un importateur agréé pouvant délivrer des certificats d'authenticité sur demande.",
    color: "Blanc",
    material: "Quartz blanc",
    origin: "ES",
    weight: { unit: "grams", value: 20 },
    dims: { l: 11, w: 6, h: 1 },
  },
];

const tag = "fr_FR";
for (const it of ITEMS) {
  const attributes: Record<string, unknown[]> = {
    brand: [{ language_tag: tag, value: it.brand, marketplace_id: mid }],
    item_name: [{ language_tag: tag, value: it.title, marketplace_id: mid }],
    bullet_point: it.bullets.map((value) => ({ language_tag: tag, value, marketplace_id: mid })),
    product_description: [{ language_tag: tag, value: it.description, marketplace_id: mid }],
    supplier_declared_dg_hz_regulation: [{ value: "not_applicable", marketplace_id: mid }],
  };
  if (it.color) attributes.color = [{ language_tag: tag, value: it.color, marketplace_id: mid }];
  if (it.material) attributes.material = [{ language_tag: tag, value: it.material, marketplace_id: mid }];
  if (it.origin) attributes.country_of_origin = [{ value: it.origin, marketplace_id: mid }];
  if (it.weight) attributes.item_package_weight = [{ unit: it.weight.unit, value: it.weight.value, marketplace_id: mid }];
  if (it.dims) attributes.item_package_dimensions = [{ length: { unit: "centimeters", value: it.dims.l }, width: { unit: "centimeters", value: it.dims.w }, height: { unit: "centimeters", value: it.dims.h }, marketplace_id: mid }];
  const patches = Object.entries(attributes).map(([name, value]) => ({ op: "add" as const, path: `/attributes/${name}`, value }));
  try {
    const r = await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mid], mode: APPLY ? undefined : "VALIDATION_PREVIEW" }, { productType: it.productType, patches });
    const errs = (r.issues ?? []).filter((i: any) => i.severity === "ERROR").map((i: any) => `${i.code} ${i.attributeNames?.join(",") ?? ""}`);
    console.log(it.sku, `→ ${it.productType}`, r.status, errs.length ? `· ${errs.join(" | ").slice(0, 300)}` : "");
  } catch (e) {
    console.log(it.sku, "ERROR", String(e).slice(0, 300));
  }
}
process.exit(0);

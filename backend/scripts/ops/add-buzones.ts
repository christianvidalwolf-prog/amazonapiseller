/**
 * Añade buzones a la familia existente PARENT-C420-BUZNREALREYE en ES/DE/FR/IT.
 * Solo buzones decorativos para cartas; fuera cajas de almacenaje y duplicados del mismo ASIN.
 *
 *   npx tsx scripts/ops/add-buzones.ts           (simulación)
 *   APPLY=1 npx tsx scripts/ops/add-buzones.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = "PARENT-C420-BUZNREALREYE";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };

const S = {
  reyesMetal: { ES: "Reyes Magos de metal", DE: "Heilige Drei Könige aus Metall", FR: "Rois Mages en métal", IT: "Re Magi in metallo" },
  poloNorte: { ES: "Polo Norte", DE: "Nordpol", FR: "Pôle Nord", IT: "Polo Nord" },
  papaNoel: { ES: "Papá Noel", DE: "Weihnachtsmann", FR: "Père Noël", IT: "Babbo Natale" },
  reyes: { ES: "Reyes Magos", DE: "Heilige Drei Könige", FR: "Rois Mages", IT: "Re Magi" },
};

type Item = { sku: string; size: string; style: keyof typeof S };
const ITEMS: Item[] = [
  { sku: "21821243DCI", size: "38,7 cm", style: "reyesMetal" },
  { sku: "21821265DCI", size: "30 cm", style: "poloNorte" },
  { sku: "21821214CLM", size: "26 cm", style: "papaNoel" },
  { sku: "21821204CLM", size: "26 x 13 cm", style: "reyes" },
];

const client = new SpApiClient({ credentials: env.spApi });

for (const cc of ["ES", "DE", "FR", "IT"] as Lang[]) {
  const mp = EU_MARKETPLACES[cc];
  const lang = LANGS[cc];
  const tag = { language_tag: lang, marketplace_id: mp.id };
  console.log(`\n===== ${cc}`);
  for (const it of ITEMS) {
    let cur: any;
    try {
      cur = await getListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id], includedData: ["summaries", "attributes"] });
    } catch { console.log(`  ${it.sku}: no existe`); continue; }
    const pt = (cur.summaries ?? [])[0]?.productType;
    if (!pt) { console.log(`  ${it.sku}: sin productType → omitido`); continue; }
    const patches: any[] = [
      { op: "replace", path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/child_parent_sku_relationship", value: [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }] },
      { op: "replace", path: "/attributes/color", value: [{ value: S[it.style][cc], ...tag }] },
      { op: "replace", path: "/attributes/size", value: [{ value: it.size, ...tag }] },
      { op: "replace", path: "/attributes/power_plug_type", value: [{ value: "no_plug", marketplace_id: mp.id }] },
    ];
    const pv = await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id], mode: "VALIDATION_PREVIEW" }, { productType: pt, patches });
    const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    console.log(`  ${it.sku} (${S[it.style][cc]}, ${it.size}) [${pt}]: ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 70)}` : ""}`);
    if (APPLY && pv.status !== "INVALID") await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id] }, { productType: pt, patches });
    await new Promise((r) => setTimeout(r, 800));
  }
}

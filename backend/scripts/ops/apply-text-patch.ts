/**
 * Aplica un JSON de parches de texto/atributos a un SKU en varios países.
 * Formato: { "sku": "…", "countries": { "ES": { "item_name": "…", "bullet_point": ["…"], "product_description": "…", "color": "…", "dims": [30,12,19] } } }
 * `dims` = [largo, ancho, alto] en cm → item_depth_width_height.
 * Uso: FILE=… npx tsx scripts/ops/apply-text-patch.ts [APPLY=1]
 */
import fs from "node:fs";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const FILE = process.env.FILE ?? "";
if (!FILE) throw new Error("Falta FILE");
const spec = JSON.parse(fs.readFileSync(FILE, "utf-8"));
const LANG: Record<string, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };
const client = new SpApiClient({ credentials: env.spApi });

for (const [cc, data] of Object.entries<any>(spec.countries ?? {})) {
  const mp = EU_MARKETPLACES[cc];
  if (!mp) continue;
  const lang = LANG[cc] ?? "es_ES";
  const listing: any = await getListingsItem(client, { sellerId: env.sellerId, sku: spec.sku, marketplaceIds: [mp.id], includedData: ["summaries"] });
  const pt = listing.summaries?.[0]?.productType;
  const patches: any[] = [];
  const text = (value: string) => [{ value, language_tag: lang, marketplace_id: mp.id }];

  if (data.item_name) patches.push({ op: "replace", path: "/attributes/item_name", value: text(data.item_name) });
  if (data.color) patches.push({ op: "replace", path: "/attributes/color", value: text(data.color) });
  if (data.material) patches.push({ op: "replace", path: "/attributes/material", value: text(data.material) });
  if (Array.isArray(data.bullet_point)) patches.push({ op: "replace", path: "/attributes/bullet_point", value: data.bullet_point.map((v: string) => ({ value: v, language_tag: lang, marketplace_id: mp.id })) });
  if (data.product_description) patches.push({ op: "replace", path: "/attributes/product_description", value: text(data.product_description) });
  if (Array.isArray(data.dims)) {
    const [depth, width, height] = data.dims;
    patches.push({
      op: "replace",
      path: "/attributes/item_depth_width_height",
      value: [{ depth: { value: depth, unit: "centimeters" }, width: { value: width, unit: "centimeters" }, height: { value: height, unit: "centimeters" }, marketplace_id: mp.id }],
    });
  }

  const res: any = await patchListingsItem(
    client,
    { sellerId: env.sellerId, sku: spec.sku, marketplaceIds: [mp.id] },
    { productType: pt, patches },
    APPLY ? {} : { mode: "VALIDATION_PREVIEW" }
  );
  const errs = (res.issues ?? []).filter((i: any) => i.severity === "ERROR").map((i: any) => `${i.code}: ${String(i.message).slice(0, 130)}`);
  console.log(`${cc} ${spec.sku}: ${res.status} · ${patches.length} parches${errs.length ? " · " + errs.join(" | ") : ""}`);
}

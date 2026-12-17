/**
 * Cambia la marca de un listing (para alinear familias de variantes).
 * Uso: SKU=xxx BRAND="ROCKING GIFTS" COUNTRIES=ES,DE npx tsx scripts/ops/set-brand.ts [APPLY=1]
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const SKU = process.env.SKU ?? "";
const BRAND = process.env.BRAND ?? "ROCKING GIFTS";
const COUNTRIES = (process.env.COUNTRIES ?? "ES,DE,FR,IT").split(",").map((c) => c.trim().toUpperCase());
const LANG: Record<string, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };
if (!SKU) throw new Error("Falta SKU");
const client = new SpApiClient({ credentials: env.spApi });

for (const cc of COUNTRIES) {
  const mp = EU_MARKETPLACES[cc];
  if (!mp) continue;
  try {
    const listing: any = await getListingsItem(client, { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mp.id], includedData: ["summaries"] });
    const pt = listing.summaries?.[0]?.productType;
    const res: any = await patchListingsItem(
      client,
      { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mp.id] },
      { productType: pt, patches: [{ op: "replace", path: "/attributes/brand", value: [{ value: BRAND, language_tag: LANG[cc], marketplace_id: mp.id }] }] },
      APPLY ? {} : { mode: "VALIDATION_PREVIEW" }
    );
    const errs = (res.issues ?? []).filter((i: any) => i.severity === "ERROR").map((i: any) => `${i.code}: ${String(i.message).slice(0, 120)}`);
    console.log(`${cc} ${SKU} → ${BRAND}: ${res.status}${errs.length ? " · " + errs.join(" | ") : ""}`);
  } catch (e) {
    console.log(`${cc} ${SKU}: error ${String(e).slice(0, 140)}`);
  }
}

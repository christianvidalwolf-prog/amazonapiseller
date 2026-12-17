/**
 * Quita un SKU de su familia de variantes (lo deja suelto).
 * Uso: SKU=xxx COUNTRIES=ES,DE npx tsx scripts/ops/detach-child.ts [APPLY=1]
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const SKU = process.env.SKU ?? "";
const COUNTRIES = (process.env.COUNTRIES ?? "ES,DE,FR,IT").split(",").map((c) => c.trim().toUpperCase());
if (!SKU) throw new Error("Falta SKU");
const client = new SpApiClient({ credentials: env.spApi });

for (const cc of COUNTRIES) {
  const mp = EU_MARKETPLACES[cc];
  if (!mp) continue;
  try {
    const listing: any = await getListingsItem(client, { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mp.id], includedData: ["summaries", "attributes"] });
    const attrs = listing.attributes ?? {};
    if (!attrs.child_parent_sku_relationship) {
      console.log(`${cc} ${SKU}: ya está suelto`);
      continue;
    }
    const patches: any[] = [];
    if (attrs.child_parent_sku_relationship) patches.push({ op: "delete", path: "/attributes/child_parent_sku_relationship", value: attrs.child_parent_sku_relationship });
    if (attrs.parentage_level) patches.push({ op: "delete", path: "/attributes/parentage_level", value: attrs.parentage_level });
    if (attrs.variation_theme) patches.push({ op: "delete", path: "/attributes/variation_theme", value: attrs.variation_theme });

    const res: any = await patchListingsItem(
      client,
      { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mp.id] },
      { productType: listing.summaries?.[0]?.productType ?? "PRODUCT", patches },
      APPLY ? {} : { mode: "VALIDATION_PREVIEW" }
    );
    const errs = (res.issues ?? []).filter((i: any) => i.severity === "ERROR").map((i: any) => `${i.code}: ${String(i.message).slice(0, 120)}`);
    console.log(`${cc} ${SKU}: ${res.status}${errs.length ? " · " + errs.join(" | ") : ""}`);
  } catch (e) {
    console.log(`${cc} ${SKU}: error ${String(e).slice(0, 140)}`);
  }
}

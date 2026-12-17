// READ-ONLY. Vuelca oferta/fulfillment/issues de FR para los SKUs indicados.
// Uso: npx tsx scripts/ops/dump-offer-fr.ts <SKU...>
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";
const client = new SpApiClient({ credentials: env.spApi });
const skus = process.argv.slice(2);
(async () => {
for (const sku of skus) {
  try {
    const r: any = await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [EU_MARKETPLACES.FR.id], includedData: ["summaries","attributes","issues"], issueLocale: "fr_FR" });
    console.log("====", sku, JSON.stringify(r.summaries?.[0]?.status), r.summaries?.[0]?.productType);
    console.log("OFFER", JSON.stringify(r.attributes?.purchasable_offer));
    console.log("FULF", JSON.stringify(r.attributes?.fulfillment_availability));
    console.log("PARENT", JSON.stringify(r.attributes?.child_parent_sku_relationship), JSON.stringify(r.attributes?.parentage_level));
    console.log("ISSUES", JSON.stringify(r.issues));
  } catch (e) { console.log("====", sku, "ERR", String(e).slice(0,300)); }
}
process.exit(0);
})();

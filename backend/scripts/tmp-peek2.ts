import { env } from "../src/config/env";
import { SpApiClient } from "../src/spapi/client";
import { searchListingsItems } from "../src/spapi/endpoints/listingsItems";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";

const country = process.argv[2] ?? "ES";
const skus = process.argv.slice(3);
const client = new SpApiClient({ credentials: env.spApi });
const page = await searchListingsItems(client, {
  sellerId: env.sellerId,
  marketplaceId: EU_MARKETPLACES[country].id,
  includedData: ["summaries", "attributes"],
  identifiers: skus,
  identifiersType: "SKU",
});
for (const item of page.items ?? []) {
  console.log("=".repeat(70));
  console.log(item.sku, "|", item.summaries?.[0]?.productType, "|", item.summaries?.[0]?.itemName?.slice(0, 90));
  const attrs = (item.attributes ?? {}) as Record<string, unknown>;
  for (const [key, value] of Object.entries(attrs)) {
    const first = Array.isArray(value) ? value[0] : value;
    const text = typeof first === "string" ? first : JSON.stringify(first);
    if (text && text.length > 1) console.log(`   ${key}: ${text.slice(0, 120)}`);
  }
}

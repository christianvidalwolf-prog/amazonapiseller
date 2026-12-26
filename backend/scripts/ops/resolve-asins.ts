/** READ-ONLY. Dado un listado de ASINs, resuelve SKU + color + productType en un marketplace. */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { searchListingsItems } from "../../src/spapi/endpoints/listingsItems";

const ASINS = (process.env.ASINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const CC = process.env.MP ?? "ES";
const mp = EU_MARKETPLACES[CC];
const client = new SpApiClient({ credentials: env.spApi });
const one = (v: any) => (Array.isArray(v) ? v[0]?.value : undefined) ?? "—";

for (const asin of ASINS) {
  const page: any = await searchListingsItems(client, {
    sellerId: env.sellerId, marketplaceId: mp.id, identifiers: [asin], identifiersType: "ASIN",
    includedData: ["summaries", "attributes"],
  });
  const items = page.items ?? page.listings ?? [];
  if (!items.length) { console.log(`${asin}  (sin SKU en ${CC})`); continue; }
  for (const it of items) {
    const s = (it.summaries ?? [])[0] ?? {};
    console.log(`${asin}  ${String(it.sku).padEnd(18)} ${String(s.productType ?? "—").padEnd(26)} color=${one(it.attributes?.color)}`);
  }
}

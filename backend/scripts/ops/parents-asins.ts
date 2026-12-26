/** READ-ONLY. Resuelve ASIN y tipo de una lista de SKUs padre. */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const SKUS = (process.env.SKUS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const CC = process.env.MP ?? "ES";
const mp = EU_MARKETPLACES[CC];
const client = new SpApiClient({ credentials: env.spApi });

for (const sku of SKUS) {
  try {
    const r: any = await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id], includedData: ["summaries"] });
    const s = (r.summaries ?? [])[0] ?? {};
    console.log(`${sku}\t${s.asin ?? ""}\t${s.productType ?? ""}\t${s.itemName ?? ""}`);
  } catch {
    console.log(`${sku}\t-\t-\t(no existe)`);
  }
}

import { SpApiClient } from "../../backend/src/spapi/client";
import { getInventorySummaries } from "../../backend/src/spapi/endpoints/fbaInventory";

export const stockKey = "replenishment:fba:es:v1";
export type Stock = {
  sku: string;
  asin: string;
  stock_amz: number;
  sent_to_fba: number;
  receiving: number;
  working: number;
  reserved: number;
};
export type Inventory = { at: string; items: Stock[] };
export async function fetchStock(): Promise<Inventory> {
  const client = new SpApiClient({
    credentials: {
      region: "EU",
      lwaClientId: process.env.LWA_CLIENT_ID!,
      lwaClientSecret: process.env.LWA_CLIENT_SECRET!,
      refreshToken: process.env.SP_API_REFRESH_TOKEN!,
    },
    maxRetries: 5,
    baseRetryDelayMs: 1000,
  });
  const items: Stock[] = [];
  const seen = new Set<string>();
  let nextToken: string | undefined;
  do {
    const page = await getInventorySummaries(client, {
      marketplaceIds: ["A1RKKUPIHCS9HS"],
      nextToken,
    });
    for (const entry of page.payload.inventorySummaries) {
      const d = entry.inventoryDetails;
      if (!d || !entry.sellerSku || !entry.asin) continue;
      const fields = {
        stock_amz: d.fulfillableQuantity,
        sent_to_fba: d.inboundShippedQuantity,
        receiving: d.inboundReceivingQuantity,
        working: d.inboundWorkingQuantity,
        reserved: d.reservedQuantity?.totalReservedQuantity,
      };
      if (Object.values(fields).every((n) => Number.isSafeInteger(n) && n >= 0))
        items.push({ sku: entry.sellerSku, asin: entry.asin, ...fields });
    }
    nextToken = page.pagination?.nextToken;
    if (nextToken && seen.has(nextToken)) throw Error("Paginación repetida");
    if (nextToken) seen.add(nextToken);
  } while (nextToken);
  if (!items.length) throw Error("Inventario vacío");
  return { at: new Date().toISOString(), items };
}

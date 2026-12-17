/**
 * READ-ONLY. Volcado completo de la oferta (purchasable_offer) y estado de un SKU en ES.
 * Sirve para diagnosticar DISCOVERABLE sin errores (end_at caducado, discounted_price, audience...).
 *
 *   SKU=24465SG npx tsx scripts/ops/inspect-offer-es.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const SKU = process.env.SKU ?? "";
const CC = process.env.MP ?? "ES";
if (!SKU) throw new Error("Falta SKU");
const mp = EU_MARKETPLACES[CC];
if (!mp) throw new Error(`Marketplace desconocido: ${CC}`);

const client = new SpApiClient({ credentials: env.spApi });
const res: any = await getListingsItem(client, {
  sellerId: env.sellerId,
  sku: SKU,
  marketplaceIds: [mp.id],
  includedData: ["summaries", "attributes", "issues"],
  issueLocale: "es_ES",
});

console.log(`SKU ${SKU} · ${CC} · ${mp.id}`);
for (const s of res.summaries ?? []) {
  console.log(`summary: asin=${s.asin} status=${(s.status ?? []).join(",")} productType=${s.productType}`);
  console.log(`  created=${s.createdDate} lastUpdated=${s.lastUpdatedDate}`);
  console.log(`  summary=${JSON.stringify(s)}`);
}
console.log("\npurchasable_offer:");
console.log(JSON.stringify(res.attributes?.purchasable_offer ?? null, null, 2));
console.log("\nfulfillment_availability:");
console.log(JSON.stringify(res.attributes?.fulfillment_availability ?? null, null, 2));
console.log("\nissues:");
for (const i of res.issues ?? []) console.log(`  [${i.severity}] ${i.code}: ${String(i.message).slice(0, 300)}`);

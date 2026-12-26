/** Corrige el color duplicado del calzino Bella Bear en IT (bloqueo 8801). */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const SKU = "3067551DCI";
const COLOR = process.env.COLOR ?? "Bella Bear Beige";
const mp = EU_MARKETPLACES.IT;
const client = new SpApiClient({ credentials: env.spApi });

const payload = {
  productType: "SCULPTURE",
  patches: [{ op: "replace" as const, path: "/attributes/color", value: [{ value: COLOR, language_tag: "it_IT", marketplace_id: mp.id }] }],
};
const params = { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mp.id] };

const pv = await patchListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, payload);
console.log(`preview: ${pv.status}`);
for (const i of (pv.issues ?? []) as any[]) console.log(`  [${i.severity}] ${i.code}: ${String(i.message).slice(0, 150)}`);

if (APPLY && pv.status !== "INVALID") {
  const r = await patchListingsItem(client, params, payload);
  console.log(`APLICADO ${r.status}`);
}

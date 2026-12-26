/** READ-ONLY. Muestra bullets y descripción completos de un SKU en un marketplace. */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const SKU = process.env.SKU ?? "";
const CC = process.env.MP ?? "ES";
const mp = EU_MARKETPLACES[CC];
if (!SKU || !mp) throw new Error("Falta SKU o MP");

const client = new SpApiClient({ credentials: env.spApi });
const r: any = await getListingsItem(client, {
  sellerId: env.sellerId, sku: SKU, marketplaceIds: [mp.id], includedData: ["attributes"],
});

const bullets = (r.attributes?.bullet_point ?? []) as any[];
console.log(`== ${CC} · ${SKU} · bullets=${bullets.length}`);
bullets.forEach((b, i) => console.log(`B${i + 1} [${String(b.value).length}] ${b.value}`));
const d = (r.attributes?.product_description ?? []) as any[];
console.log(`\nDESC [${String(d[0]?.value ?? "").length}]`);
console.log(d[0]?.value ?? "(sin descripción)");

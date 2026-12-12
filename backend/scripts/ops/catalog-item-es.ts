/** READ-ONLY. Ficha de catálogo de un ASIN (marca, título, nodo) para diagnosticar 18570/13013.
 *  ASIN=B076N89STY MP=ES npx tsx scripts/ops/catalog-item-es.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getCatalogItem } from "../../src/spapi/endpoints/catalogItems";

const ASIN = process.env.ASIN ?? "";
const CC = process.env.MP ?? "ES";
if (!ASIN) throw new Error("Falta ASIN");
const mp = EU_MARKETPLACES[CC];
if (!mp) throw new Error(`Marketplace desconocido: ${CC}`);
const client = new SpApiClient({ credentials: env.spApi });
const res: any = await getCatalogItem(client, {
  asin: ASIN,
  marketplaceIds: [mp.id],
  includedData: ["summaries", "attributes", "classifications", "images"],
});
const item = (res.items ?? [])[0];
if (!item) {
  console.log(`${CC} · ${ASIN} · sin ficha de catálogo (posible 13013)`);
} else {
  const attrs = item.attributes ?? {};
  console.log(JSON.stringify({
    asin: item.asin,
    summaries: item.summaries,
    classifications: item.classifications,
    brand: attrs.brand,
    item_name: attrs.item_name,
    externally_assigned_product_identifier: attrs.externally_assigned_product_identifier,
  }, null, 1));
}

import { readFileSync, appendFileSync, writeFileSync } from "node:fs";
import { SpApiClient } from "../src/spapi/client";
const [file, out] = process.argv.slice(2);
if (!file || !out) throw Error("Indica STOCK AMZ.csv y destino JSONL nuevo");
const e = process.env;
if (!e.SP_API_SELLER_ID) throw Error("Falta configuración SP-API");
const client = new SpApiClient({
  credentials: {
    region: "EU",
    lwaClientId: e.LWA_CLIENT_ID!,
    lwaClientSecret: e.LWA_CLIENT_SECRET!,
    refreshToken: e.SP_API_REFRESH_TOKEN!,
  },
});
const skus = [
  ...new Set(
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .map((line) => line.split("\t"))
      .filter((r) => r[0] && r[1]?.includes("vendedor"))
      .map((r) => r[0].trim()),
  ),
];
writeFileSync(out, "", { flag: "wx", mode: 0o600 });
const record = (entry: object) =>
  appendFileSync(out, JSON.stringify(entry) + "\n");
console.log("SKU", skus.length);
for (const [country, marketplaceIds] of Object.entries({
  ES: "A1RKKUPIHCS9HS",
  DE: "A1PA6795UKMFR9",
  FR: "A13V1IB3VIYZZH",
  IT: "APJ6JRA9NG5V4",
})) {
  for (let i = 0; i < skus.length; i += 20) {
    const batch = skus.slice(i, i + 20);
    try {
      const result: any = await client.request({
        method: "GET",
        path: "/listings/2021-08-01/items/" + e.SP_API_SELLER_ID,
        query: {
          marketplaceIds,
          identifiersType: "SKU",
          identifiers: batch.join(","),
          pageSize: 20,
          includedData: "attributes",
        },
        rateLimitKey: "listingsItems.searchListingsItems",
      });
      for (const sku of batch) {
        const item = result.items.find((x: any) => x.sku === sku);
        const matches = [];
        for (const offer of item?.attributes?.purchasable_offer ?? []) {
          const discount = offer.discounted_price;
          const sale = discount?.[0]?.schedule?.[0];
          const price = offer.our_price?.[0]?.schedule?.[0]?.value_with_tax;
          if (
            offer.marketplace_id === marketplaceIds &&
            discount?.length === 1 &&
            discount[0].schedule?.length === 1 &&
            sale.start_at === "2026-01-01" &&
            sale.end_at === "2026-01-02" &&
            price > 0 &&
            sale.value_with_tax === price
          )
            matches.push(offer.audience);
        }
        record({ country, sku, found: !!item, matches });
      }
    } catch (err: any) {
      record({ country, batch, error: err.statusCode ?? "read" });
      if ([401, 403].includes(err.statusCode)) break;
    }
  }
  console.log("Fin", country);
}

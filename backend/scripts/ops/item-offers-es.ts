/**
 * READ-ONLY. Consulta las ofertas activas de un ASIN en un marketplace (Product Pricing API).
 * Sirve para ver si nuestra oferta está publicada (Buy Box / offers) cuando el listing
 * aparece DISCOVERABLE sin errores.
 *
 *   ASIN=B09F74D1LH MP=ES npx tsx scripts/ops/item-offers-es.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getItemOffers } from "../../src/spapi/endpoints/productPricing";

const ASIN = process.env.ASIN ?? "";
const CC = process.env.MP ?? "ES";
if (!ASIN) throw new Error("Falta ASIN");
const mp = EU_MARKETPLACES[CC];
if (!mp) throw new Error(`Marketplace desconocido: ${CC}`);

const client = new SpApiClient({ credentials: env.spApi });
const res: any = await getItemOffers(client, { marketplaceId: mp.id, asin: ASIN });
const offers = res?.payload?.Offers ?? [];
console.log(`${CC} · ${ASIN} · ofertas: ${offers.length}`);
for (const o of offers) {
  console.log(
    [
      o.SellerId?.slice(0, 14),
      o.SubCondition,
      `landed=${o.ListingPrice?.Amount}${o.ListingPrice?.CurrencyCode ?? ""}`,
      `ship=${o.Shipping?.Amount ?? "?"}`,
      `prime=${o.PrimeInformation?.IsPrime ?? "?"}`,
      `fulfill=${o.FulfillmentChannel}`,
      `shipsFrom=${JSON.stringify(o.ShipsFrom ?? null)}`,
      `feedback=${o.SellerFeedbackRating ?? "?"}`,
    ].join(" | ")
  );
}
console.log("\nBuyBoxPrices:", JSON.stringify(res?.payload?.Summary ?? null));

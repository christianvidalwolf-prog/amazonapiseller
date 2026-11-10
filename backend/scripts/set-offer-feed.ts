/**
 * Cambia el precio de un SKU por FEED (JSON_LISTINGS_FEED, PARTIAL_UPDATE).
 *
 * El PATCH de Listings Items **fusiona** los campos de `purchasable_offer`: no borra el
 * `discounted_price` que ya exista, y si ese descuento queda por debajo del precio nuevo,
 * Amazon sigue vendiendo al precio del descuento. El feed, en cambio, sustituye la oferta,
 * que es el camino que usa el sync diario de stock para anular ventas sueltas.
 *
 * Uso:
 *   npm run price:feed -- --sku=14388VCI --price=19.90 --countries=DE,FR,IT
 *   npm run price:feed -- ... --apply     (sin --apply solo imprime el payload)
 */
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { buildJsonListingsFeed, createFeed, createFeedDocument, getFeed, uploadFeedDocument } from "../src/spapi/endpoints/feeds";
import { getListingsItem } from "../src/spapi/endpoints/listingsItems";

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const APPLY = process.argv.includes("--apply");
const SKU = arg("sku").trim();
const PRICE = Number(arg("price")) || 0;
const COUNTRIES = arg("countries", "DE,FR,IT").split(",").map((c) => c.trim().toUpperCase());

if (!SKU || !PRICE) throw new Error("Uso: --sku=14388VCI --price=19.90 [--countries=DE,FR,IT] [--apply]");

const client = new SpApiClient({ credentials: env.spApi });

async function main() {
  console.log(`Feed de precio · ${SKU} · ${PRICE.toFixed(2)} € · ${COUNTRIES.join("/")} · ${APPLY ? "ENVIAR" : "simulación"}\n`);
  for (const country of COUNTRIES) {
    const marketplaceId = EU_MARKETPLACES[country].id;
    const listing = (await getListingsItem(client, {
      sellerId: env.sellerId,
      sku: SKU,
      marketplaceIds: [marketplaceId],
      includedData: ["summaries"],
    })) as Record<string, unknown>;
    const productType = String(((listing.summaries as Array<Record<string, unknown>>) ?? [])[0]?.productType ?? "");
    if (!productType) {
      console.log(`${country}: sin productType`);
      continue;
    }

    const min = Number((PRICE / 2).toFixed(2));
    const max = Number((PRICE * 2).toFixed(2));
    const payload = buildJsonListingsFeed({
      sellerId: env.sellerId,
      messages: [
        {
          sku: SKU,
          operationType: "PARTIAL_UPDATE",
          productType,
          attributes: {
            purchasable_offer: [
              {
                currency: "EUR",
                marketplace_id: marketplaceId,
                audience: "ALL",
                our_price: [{ schedule: [{ value_with_tax: PRICE }] }],
                minimum_seller_allowed_price: [{ schedule: [{ value_with_tax: min }] }],
                maximum_seller_allowed_price: [{ schedule: [{ value_with_tax: max }] }],
                // Igual que el sync diario: un descuento "caducado" al mismo precio anula ofertas sueltas.
                discounted_price: [{ schedule: [{ start_at: "2026-01-01", end_at: "2026-01-02", value_with_tax: PRICE }] }],
              },
            ],
          },
        },
      ],
    });

    if (!APPLY) {
      console.log(`${country}: ${JSON.stringify(payload)}`);
      continue;
    }

    const { feedDocumentId, url } = await createFeedDocument(client);
    await uploadFeedDocument(url, payload);
    const { feedId } = await createFeed(client, { feedType: "JSON_LISTINGS_FEED", marketplaceIds: [marketplaceId], inputFeedDocumentId: feedDocumentId });
    console.log(`${country}: feed ${feedId}`);

    let status = "IN_QUEUE";
    for (let i = 0; i < 30 && !["DONE", "FATAL", "CANCELLED"].includes(status); i++) {
      await new Promise((resolve) => setTimeout(resolve, 10_000));
      const feed = await getFeed(client, feedId);
      status = feed.processingStatus;
      if (status === "DONE") {
        console.log(`  ${country}: DONE`);
        break;
      }
      if (status === "FATAL" || status === "CANCELLED") {
        console.log(`  ${country}: ${status} — ${JSON.stringify(feed.processingStatus)}`);
        break;
      }
    }
    if (!["DONE", "FATAL", "CANCELLED"].includes(status)) console.log(`  ${country}: sigue en ${status}`);
    // La API de feeds limita a ~1 feed cada 2 minutos por tipo: se deja aire entre países.
    await new Promise((resolve) => setTimeout(resolve, 120_000));
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

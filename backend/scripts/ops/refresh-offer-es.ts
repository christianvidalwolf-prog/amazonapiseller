/**
 * Reenvía la oferta de un SKU en ES sin cambiar precios: PATCH de /attributes/purchasable_offer
 * con las mismas entradas, saneando schedules caducados/sin importe (withoutStaleSales).
 * Se usa en casos DISCOVERABLE sin errores ni causa visible (posible estado atascado en Amazon).
 *
 * Uso (desde backend/):
 *   npx tsx scripts/ops/refresh-offer-es.ts <SKU> <SKU>…        (VALIDATION_PREVIEW)
 *   APPLY=1 npx tsx scripts/ops/refresh-offer-es.ts <SKU> …     (envía)
 */
import { env } from "../../src/config/env";
import { readOfferPrices, withoutStaleSales } from "../../src/lib/priceBounds";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const CC = (process.env.MP ?? "ES").toUpperCase();
const mid = EU_MARKETPLACES[CC]?.id;
if (!mid) throw new Error(`Marketplace desconocido: ${CC}`);
const skus = process.argv.slice(2);
if (!skus.length) throw new Error("Uso: refresh-offer-es.ts <SKU> [<SKU>…]");

const client = new SpApiClient({ credentials: env.spApi });

async function refresh(sku: string) {
  const listing: any = await getListingsItem(client, {
    sellerId: env.sellerId,
    sku,
    marketplaceIds: [mid],
    includedData: ["attributes", "summaries"],
    issueLocale: "es_ES",
  });
  const offers: any[] = listing.attributes?.purchasable_offer ?? [];
  const mine = offers.filter((o) => (o.marketplace_id ?? mid) === mid);
  if (!mine.length) return `${sku}: sin purchasable_offer para ${CC}`;
  const value = mine.map((o) => withoutStaleSales(o));
  const summary = value
    .map((o) => {
      const p = readOfferPrices(o);
      return `${o.audience ?? "ALL"}: ${p.price ?? "—"}/${p.sale ?? "—"} min ${p.min ?? "—"}`;
    })
    .join(" · ");
  const res: any = await client.request({
    method: "PATCH",
    path: `/listings/2021-08-01/items/${env.sellerId}/${encodeURIComponent(sku)}`,
    query: { marketplaceIds: mid, issueLocale: "es_ES", ...(APPLY ? {} : { mode: "VALIDATION_PREVIEW" }) },
    body: {
      productType: listing.summaries?.[0]?.productType ?? "PRODUCT",
      patches: [{ op: "replace", path: "/attributes/purchasable_offer", value }],
    },
    rateLimitKey: "listingsItems.patchListingsItem",
  });
  const errors = (res.issues ?? []).filter((i: any) => i.severity === "ERROR").map((i: any) => `${i.code} ${String(i.message).slice(0, 220)}`);
  return `${sku}: ${summary} · ${res.status}${errors.length ? ` · ${errors.join(" | ")}` : ""}`;
}

async function main() {
  console.log(`${CC} ${APPLY ? "APPLY" : "VALIDACIÓN"}`);
  for (const sku of skus) console.log(" ", await refresh(sku));
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });

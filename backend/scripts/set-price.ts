/**
 * Cambia el precio de venta de un SKU en uno o varios países, conservando el resto de la oferta.
 *
 * Usa `offerWithNewPrice` (priceBounds) para no borrar la oferta B2B ni los descuentos vivos,
 * y `withoutStaleSales` para no arrastrar `discounted_price` caducados (Amazon rechaza el
 * replace con 99022 si el schedule no tiene importe o ya venció).
 *
 * Uso:
 *   npm run price:set -- --sku=14388VCI --price=19.90 --countries=DE,FR,IT
 *   npm run price:set -- --sku=14388VCI --price=19.90 --countries=DE,FR,IT --apply
 *   npm run price:set -- --sku=X --prices=DE=19.90,FR=20.90
 */
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { getListingsItem, patchListingsItem } from "../src/spapi/endpoints/listingsItems";
import { offerWithNewPrice, withoutStaleSales } from "../src/lib/priceBounds";

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const APPLY = process.argv.includes("--apply");
const SKU = arg("sku").trim();
const BASE = Number(arg("price")) || 0;
const COUNTRY_PRICES = new Map(
  arg("prices")
    .split(",")
    .map((pair) => pair.split("=").map((s) => s.trim()))
    .filter((pair) => pair.length === 2)
    .map(([country, price]) => [country.toUpperCase(), Number(price)] as const)
);
const COUNTRIES = arg("countries", COUNTRY_PRICES.size ? [...COUNTRY_PRICES.keys()].join(",") : "ES")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter(Boolean);

if (!SKU || (!BASE && !COUNTRY_PRICES.size)) throw new Error("Uso: --sku=... --price=... --countries=DE,FR,IT");

const client = new SpApiClient({ credentials: env.spApi });

async function main() {
  console.log(`Precio · ${SKU} · ${COUNTRIES.join("/")} · ${APPLY ? "APLICAR" : "PREVIEW"}\n`);
  for (const country of COUNTRIES) {
    const price = COUNTRY_PRICES.get(country) ?? BASE;
    const marketplaceId = EU_MARKETPLACES[country].id;
    if (!price) {
      console.log(`${country}: sin precio`);
      continue;
    }
    try {
      const listing = (await getListingsItem(client, {
        sellerId: env.sellerId,
        sku: SKU,
        marketplaceIds: [marketplaceId],
        includedData: ["summaries", "attributes"],
      })) as Record<string, unknown>;
      const summary = ((listing.summaries as Array<Record<string, unknown>>) ?? [])[0] ?? {};
      const attributes = (listing.attributes as Record<string, unknown>) ?? {};
      const current = ((attributes.purchasable_offer as Array<Record<string, unknown>>) ?? [])
        .filter((offer) => ((offer.marketplace_id as string) ?? marketplaceId) === marketplaceId)
        .map((offer) => withoutStaleSales(offer));
      if (!current.length) {
        console.log(`${country}: sin oferta existente (no se crea nada)`);
        continue;
      }
      // El sync diario deja un `discounted_price` "centinela" (mismo importe que el precio, fechas
      // caducadas). Amazon lo sigue aplicando como precio de venta, así que hay que reenviarlo con
      // el importe nuevo: omitirlo NO lo borra y el PATCH lo conserva con el valor viejo.
      const rawOffers = ((attributes.purchasable_offer as Array<Record<string, unknown>>) ?? []).filter(
        (offer) => ((offer.marketplace_id as string) ?? marketplaceId) === marketplaceId,
      );
      const rawAll = rawOffers.find((offer) => ((offer.audience as string) ?? "ALL") === "ALL");
      const previousPrice = Number(
        (rawAll?.our_price as Array<{ schedule?: Array<{ value_with_tax?: number }> }> | undefined)?.[0]?.schedule?.[0]?.value_with_tax,
      );
      const rawSale = (rawAll?.discounted_price as Array<{ schedule?: Array<{ value_with_tax?: number; start_at?: string; end_at?: string }> }> | undefined)?.[0]?.schedule?.[0];
      const saleIsSentinel = Boolean(
        rawSale &&
          (Number(rawSale.value_with_tax) === previousPrice ||
            (rawSale.end_at && Date.parse(rawSale.end_at) <= Date.now())),
      );
      const updated = offerWithNewPrice(current, marketplaceId, price).map((offer) => {
        if (((offer.audience as string) ?? "ALL") !== "ALL" || !saleIsSentinel) return offer;
        const schedule = rawSale?.start_at || rawSale?.end_at
          ? { start_at: rawSale.start_at ?? "2026-01-01", end_at: rawSale.end_at ?? "2026-01-02" }
          : { start_at: "2026-01-01", end_at: "2026-01-02" };
        return { ...offer, discounted_price: [{ schedule: [{ ...schedule, value_with_tax: price }] }] };
      });

      const response = (await patchListingsItem(
        client,
        {
          sellerId: env.sellerId,
          sku: SKU,
          marketplaceIds: [marketplaceId],
          ...(APPLY ? {} : { mode: "VALIDATION_PREVIEW" as const }),
        },
        {
          productType: String(summary.productType ?? ""),
          patches: [{ op: "replace", path: "/attributes/purchasable_offer", value: updated }],
        }
      )) as { status?: string; issues?: Array<{ severity: string; code: string; message: string; attributeNames?: string[] }> };

      const errors = (response.issues ?? []).filter((i) => i.severity === "ERROR");
      console.log(
        `${country}  ${String(response.status).padEnd(9)} ${price.toFixed(2)} €` +
          (errors.length ? `\n    ${errors.map((e) => `${e.code} ${e.attributeNames?.join(",") ?? ""}: ${e.message.slice(0, 110)}`).join("\n    ")}` : "")
      );
    } catch (error) {
      console.log(`${country}  ERROR ${String(error).slice(0, 150)}`);
    }
  }
  if (!APPLY) console.log("\nNada enviado. Repite con --apply.");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

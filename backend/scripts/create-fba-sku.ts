/**
 * Crea la versión FBA de un SKU que hoy solo existe como FBM.
 *
 *  1. En España crea el SKU `<origen>FBA` copiando el contenido del listing FBM
 *     (título, viñetas, descripción, imágenes, marca, identificadores…) y cambiando
 *     solo lo que define una oferta FBA: `fulfillment_availability` → AMAZON_EU,
 *     precio nuevo y sin descuentos heredados.
 *  2. En DE/FR/IT crea la oferta FBA con la regla de réplica del repo:
 *     DE = precio ES, FR = ES + 2 €, IT = ES + 2 € (salvo precio fijo por SKU).
 *
 * Solo escribe con `--apply`. Uso:
 *   npm run listing:fba -- --source=11934VC --price=10.99
 *   npm run listing:fba -- --source=11934VC --price=10.99 --apply
 *   npm run listing:fba -- --source=11934VC --price=10.99 --countries=ES
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { fixedPriceForSku } from "../src/lib/priceOverrides";
import { getListingsItem, putListingsItem } from "../src/spapi/endpoints/listingsItems";
import { offerOnlyPayload, targetPrice, type TargetCode } from "./lib/fba-replication";

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const APPLY = process.argv.includes("--apply");
const SOURCE = arg("source").trim().toUpperCase();
const ES_PRICE = Number(arg("price")) || 0;
const TARGET = (arg("target") || `${SOURCE}FBA`).trim().toUpperCase();
const COUNTRIES = arg("countries", "ES,DE,FR,IT").split(",").map((c) => c.trim().toUpperCase());
if (!SOURCE || !ES_PRICE) throw new Error("Uso: --source=11934VC --price=10.99 [--target=...] [--countries=ES,DE,FR,IT] [--apply]");

const repoRoot = [path.resolve(process.cwd(), ".."), process.cwd()].find((dir) =>
  fs.existsSync(path.join(dir, "catalogo_completo.csv"))
) ?? path.resolve(process.cwd(), "..");
const client = new SpApiClient({ credentials: env.spApi });

/** Valores por defecto para atributos obligatorios que el listing FBM tampoco declara. */
const DEFAULTS: Record<string, unknown> = {
  batteries_required: { value: false },
  power_plug_type: { value: "no_plug" },
  is_fragile: { value: false },
  number_of_items: { value: 1 },
  number_of_boxes: { value: 1 },
  supplier_declared_dg_hz_regulation: { value: "not_applicable" },
};

function bounds(price: number) {
  return { min: Number((price / 2).toFixed(2)), max: Number((price * 2).toFixed(2)) };
}

async function readListing(sku: string, marketplaceId: string) {
  return (await getListingsItem(client, {
    sellerId: env.sellerId,
    sku,
    marketplaceIds: [marketplaceId],
    includedData: ["summaries", "attributes", "issues"],
  })) as Record<string, unknown>;
}

function attributesOf(listing: Record<string, unknown>): Record<string, unknown[]> {
  return (listing.attributes as Record<string, unknown[]>) ?? {};
}

async function main() {
  const source = await readListing(SOURCE, EU_MARKETPLACES.ES.id);
  const sourceAttributes = attributesOf(source);
  const asin = String(((source.summaries as Array<Record<string, unknown>>) ?? [])[0]?.asin ?? "");
  const productType = String(((source.summaries as Array<Record<string, unknown>>) ?? [])[0]?.productType ?? "");
  if (!asin || !productType) throw new Error(`No se pudo leer ${SOURCE} en ES`);

  console.log(`Origen ${SOURCE} (${asin}, ${productType}) → destino ${TARGET} · ${ES_PRICE.toFixed(2)} € en ES · ${APPLY ? "APLICAR" : "PREVIEW"}\n`);

  // ---------- Ofertas (ES + DE/FR/IT) ----------
  // Se crea una OFERTA sobre el ASIN existente, no un listing nuevo: el producto ya
  // está declarado por el SKU FBM y un listing nuevo obligaría a repetir todo el
  // esquema del product type (medidas, número de artículos, voltaje…).
  for (const country of COUNTRIES) {
    if (!["ES", "DE", "FR", "IT"].includes(country)) {
      console.log(`${country}: fuera de la regla de réplica (solo ES/DE/FR/IT)`);
      continue;
    }
    const marketplaceId = EU_MARKETPLACES[country].id;
    const price = country === "ES"
      ? ES_PRICE
      : fixedPriceForSku(TARGET, marketplaceId, targetPrice(ES_PRICE, country as TargetCode));
    const { min, max } = bounds(price);

    const offer = {
      currency: "EUR",
      audience: "ALL",
      marketplace_id: marketplaceId,
      our_price: [{ schedule: [{ value_with_tax: price }] }],
      minimum_seller_allowed_price: [{ schedule: [{ value_with_tax: min }] }],
      maximum_seller_allowed_price: [{ schedule: [{ value_with_tax: max }] }],
    };

    let payload = offerOnlyPayload({ productType, asin, marketplaceId, price });
    payload = { ...payload, attributes: { ...payload.attributes, purchasable_offer: [offer] } };
    let response = await put(country, marketplaceId, payload);

    // Amazon pide atributos obligatorios que el listing FBM sí tiene (GPSR, país de origen…).
    const missing = (response.issues ?? []).filter((i) => i.severity === "ERROR").flatMap((i) => i.attributeNames ?? []);
    if (response.status !== "VALID" && missing.length) {
      const extra: Record<string, unknown[]> = {};
      for (const name of missing) {
        const values = sourceAttributes[name];
        if (Array.isArray(values) && values.length) {
          extra[name] = values.map((entry) => ({ ...(entry as Record<string, unknown>), marketplace_id: marketplaceId }));
        } else if (DEFAULTS[name]) {
          extra[name] = [{ ...(DEFAULTS[name] as Record<string, unknown>), marketplace_id: marketplaceId }];
        }
      }
      if (Object.keys(extra).length) {
        payload = offerOnlyPayload({ productType, asin, marketplaceId, price, extra });
        payload = { ...payload, attributes: { ...payload.attributes, purchasable_offer: [offer] } };
        response = await put(country, marketplaceId, payload);
      }
    }

    const errors = (response.issues ?? []).filter((i) => i.severity === "ERROR");
    console.log(
      `${country.padEnd(3)} ${String(response.status).padEnd(9)} ${price.toFixed(2)} € (min ${min} / max ${max})` +
        (errors.length ? `\n    ${errors.map((e) => `${e.code} ${e.attributeNames?.join(",") ?? ""}: ${e.message.slice(0, 100)}`).join("\n    ")}` : "")
    );
  }

  console.log(APPLY ? "\nEnviado. El SKU FBA quedará DISCOVERABLE hasta que haya inventario FBA." : "\nNada enviado. Repite con --apply.");
}

async function put(country: string, marketplaceId: string, payload: unknown) {
  return (await putListingsItem(
    client,
    {
      sellerId: env.sellerId,
      sku: TARGET,
      marketplaceIds: [marketplaceId],
      ...(APPLY ? {} : { mode: "VALIDATION_PREVIEW" as const }),
    },
    payload as never
  )) as unknown as {
    status?: string;
    issues?: Array<{ severity: string; code: string; message: string; attributeNames?: string[] }>;
  };
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

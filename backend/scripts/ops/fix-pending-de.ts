// Caso 2026-12-12 · agente DE de la auditoría multipaís FBA: ofertas pendientes en Amazon.de
// (las que quedaron sin crear en `replicate:fba` por 90220 peligro/baterías y 90220 item_name).
// Copia reducida de la plantilla scripts/ops/fix-inactive.ts — SOLO escribe en DE.
// Uso (desde backend/): npx tsx scripts/ops/fix-pending-de.ts (solo valida)
//                       APPLY=1 npx tsx scripts/ops/fix-pending-de.ts (envía)
import { env } from "../../src/config/env";
import { readOfferPrices, withoutStaleSales } from "../../src/lib/priceBounds";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";
import { copyAttributesFor, offerOnlyPayload, targetPriceForSku } from "../lib/fba-replication";

const APPLY = process.env.APPLY === "1";
const client = new SpApiClient({ credentials: env.spApi });

// Países donde crear la oferta (siempre DE en este caso).
const CREATE: Record<string, { countries: string[]; source?: string; esPrice?: number; replaceShell?: string[] }> = {
  // 90220 supplier_declared_dg_hz_regulation / batteries_required al crear la oferta.
  "10302VCFBA": { countries: ["DE"] },
  "2080VCOFBA": { countries: ["DE"] },
  "23862SGFBA": { countries: ["DE"] },
  "3041311DCFBA": { countries: ["DE"] },
  // 90220 item_name: el ASIN no tiene ficha en DE (30626TDFBA es BUYABLE en ES: prioridad alta).
  "30626TDFBA": { countries: ["DE"] },
  "32060BLTDFBA": { countries: ["DE"] },
  "32060WHTDFBA": { countries: ["DE"] },
  "AX-IM3J-UDVG": { countries: ["DE"] },
  // Registro vacío en DE (sin ASIN ni condición): se rehace la oferta con PUT LISTING_OFFER_ONLY.
  "290911CLMFBA": { countries: ["DE"], replaceShell: ["DE"] },
};

// 90220 item_name: traducción al alemán del título ES (mismo producto, sin textos nuevos).
const ITEM_NAME: Record<string, string> = {
  "30626TDFBA": "ROCKING GIFTS Sparschwein aus Harz in Form eines Bierkrugs London 16x14x10 cm, Spardose für Münzen und Scheine, dekoratives Reisesouvenir aus London, originelles Geschenk für Erwachsene, sammelbarer Bierkrug",
  "32060BLTDFBA": "ROCKING GIFTS Wanduhr aus Harz in Form einer E-Gitarre, 35x11x3 cm, Musikdekoration für Zuhause, Wohnzimmer und Musikstudio, Geschenk für Musiker und Rockfans",
  "32060WHTDFBA": "ROCKING GIFTS Wanduhr aus Harz in Form einer E-Gitarre, 35x11x3 cm, Musikdekoration für Zuhause, Wohnzimmer und Musikstudio, Geschenk für Musiker und Rockfans, weiß",
  "AX-IM3J-UDVG": "Home Decor – Klappbarer Beistelltisch, 48 cm, Farbe Weiß",
};

// Mínimo explícito = mitad del precio en las ofertas recién creadas (evita la supresión 18155).
const SET_MIN: Array<[string, string]> = [
  ["10302VCFBA", "DE"], ["2080VCOFBA", "DE"], ["3041311DCFBA", "DE"],
];

const DG_NOT_APPLICABLE = (mid: string) => ({ supplier_declared_dg_hz_regulation: [{ value: "not_applicable", marketplace_id: mid }] });
const NO_BATTERIES = (mid: string) => ({ batteries_required: [{ value: false, marketplace_id: mid }] });

const isNotFound = (e: unknown) => /NOT_FOUND|not found/i.test(String(e));
const get = async (sku: string, code: string): Promise<any | null> => {
  try {
    return await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [EU_MARKETPLACES[code].id], includedData: ["attributes", "summaries"] });
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
};
const allOffer = (listing: any, mid: string) => (listing?.attributes?.purchasable_offer ?? []).find((o: any) => (o.audience ?? "ALL") === "ALL" && (o.marketplace_id ?? mid) === mid);
const target = (esPrice: number, sku: string, code: string) => (code === "ES" ? esPrice : targetPriceForSku(esPrice, sku, code as "DE" | "FR" | "IT"));

async function putOffer(sku: string, mid: string, body: unknown, preview: boolean): Promise<any> {
  return client.request<any>({
    method: "PUT",
    path: `/listings/2021-08-01/items/${env.sellerId}/${encodeURIComponent(sku)}`,
    query: { marketplaceIds: mid, ...(preview ? { mode: "VALIDATION_PREVIEW" } : {}) },
    body,
    rateLimitKey: "listingsItems.putListingsItem",
  });
}

for (const [sku, plan] of Object.entries(CREATE)) {
  const sourceCode = plan.source ?? "ES";
  const src = await get(sku, sourceCode);
  const esPrice = plan.esPrice ?? readOfferPrices(allOffer(src, EU_MARKETPLACES[sourceCode].id)).price;
  const productType = src?.summaries?.[0]?.productType;
  const asin = src?.summaries?.[0]?.asin;
  if (esPrice == null || !productType || !asin) { console.log("CREAR", sku, `sin datos en ${sourceCode}: se omite`); continue; }
  for (const code of plan.countries) {
    const mid = EU_MARKETPLACES[code].id;
    const existing = await get(sku, code);
    const isShell = existing && !existing.summaries?.length && plan.replaceShell?.includes(code);
    if (existing && !isShell) { console.log("CREAR", sku, code, "ya existe"); continue; }
    const price = target(esPrice, sku, code);
    let payload: any = offerOnlyPayload({ productType, asin, marketplaceId: mid, price });
    if (ITEM_NAME[sku]) payload = offerOnlyPayload({ productType, asin, marketplaceId: mid, price, extra: { item_name: [{ value: ITEM_NAME[sku], language_tag: "de_DE", marketplace_id: mid }] } });
    let check = await putOffer(sku, mid, payload, true);
    const missingOf = (r: any) => (r.issues ?? []).filter((i: any) => i.severity === "ERROR").flatMap((i: any) => i.attributeNames ?? []);
    if (check.status !== "VALID") {
      const missing = missingOf(check);
      const extra = {
        ...(ITEM_NAME[sku] ? { item_name: [{ value: ITEM_NAME[sku], language_tag: "de_DE", marketplace_id: mid }] } : {}),
        ...(missing.includes("supplier_declared_dg_hz_regulation") ? DG_NOT_APPLICABLE(mid) : {}),
        ...(missing.includes("batteries_required") ? NO_BATTERIES(mid) : {}),
        ...copyAttributesFor(src.attributes, missing, mid),
      };
      if (Object.keys(extra).length) {
        payload = offerOnlyPayload({ productType, asin, marketplaceId: mid, price, extra });
        check = await putOffer(sku, mid, payload, true);
      }
    }
    if (check.status !== "VALID") {
      console.log("CREAR", sku, code, price, "NO VÁLIDA", JSON.stringify((check.issues ?? []).filter((i: any) => i.severity === "ERROR")).slice(0, 400));
      continue;
    }
    if (!APPLY) { console.log("CREAR", sku, code, `ref ${sourceCode} ${esPrice} → ${price}`, "validado (sin aplicar)"); continue; }
    const r = await putOffer(sku, mid, payload, false);
    console.log("CREAR", sku, code, price, r.status, r.status === "ACCEPTED" ? "" : JSON.stringify(r.issues).slice(0, 400));
  }
}

// Silencia el linter: withoutStaleSales se importa para futuras ampliaciones (ofertas existentes).
void withoutStaleSales;

for (const [sku, code] of SET_MIN) {
  const mid = EU_MARKETPLACES[code].id;
  const listing = await get(sku, code);
  const offers = listing?.attributes?.purchasable_offer ?? [];
  const current = allOffer(listing, mid);
  if (!current) { console.log("MÍNIMO", sku, code, "sin oferta normal"); continue; }
  const price = readOfferPrices(current).price;
  if (price == null) { console.log("MÍNIMO", sku, code, "sin precio"); continue; }
  if (readOfferPrices(current).min != null) { console.log("MÍNIMO", sku, code, "ya tiene mínimo", readOfferPrices(current).min); continue; }
  const min = Number((price / 2).toFixed(2));
  const value = [{ ...current, marketplace_id: mid, minimum_seller_allowed_price: [{ schedule: [{ value_with_tax: min }] }] }];
  if (!APPLY) { console.log("MÍNIMO", sku, code, `precio ${price} → mín ${min}`, "validado (sin aplicar)"); continue; }
  const r: any = await client.request({
    method: "PATCH",
    path: `/listings/2021-08-01/items/${env.sellerId}/${encodeURIComponent(sku)}`,
    query: { marketplaceIds: mid },
    body: { productType: listing.summaries?.[0]?.productType ?? "PRODUCT", patches: [{ op: "replace", path: "/attributes/purchasable_offer", value }] },
    rateLimitKey: "listingsItems.patchListingsItem",
  });
  console.log("MÍNIMO", sku, code, `mín ${min}`, r.status, r.status === "ACCEPTED" ? "" : JSON.stringify(r.issues).slice(0, 300));
}

process.exit(0);

// Caso 2026-12-12 · agente FR de la auditoría multipaís FBA: ofertas pendientes en Amazon.fr
// (las que quedaron sin crear en `replicate:fba` por 90220 peligro/baterías y 90220 item_name).
// Copia reducida de la plantilla scripts/ops/fix-inactive.ts — SOLO escribe en FR.
// Uso (desde backend/): npx tsx scripts/ops/fix-pending-fr.ts (solo valida)
//                       APPLY=1 npx tsx scripts/ops/fix-pending-fr.ts (envía)
import { env } from "../../src/config/env";
import { readOfferPrices, withoutStaleSales } from "../../src/lib/priceBounds";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";
import { copyAttributesFor, offerOnlyPayload, targetPriceForSku } from "../lib/fba-replication";

const APPLY = process.env.APPLY === "1";
const client = new SpApiClient({ credentials: env.spApi });

// Países donde crear la oferta (siempre FR en este caso).
const CREATE: Record<string, { countries: string[]; source?: string; esPrice?: number; replaceShell?: string[] }> = {
  // 90220 supplier_declared_dg_hz_regulation / batteries_required al crear la oferta.
  "3041311DCFBA": { countries: ["FR"] },
  // 90220 item_name: el ASIN no tiene ficha en FR (30626TDFBA es BUYABLE en ES: prioridad alta).
  "30626TDFBA": { countries: ["FR"] },
  "32060BLTDFBA": { countries: ["FR"] },
  "32060WHTDFBA": { countries: ["FR"] },
};

// 90220 item_name: traducción al francés del título ES (mismo producto, sin textos nuevos).
const ITEM_NAME: Record<string, string> = {
  "30626TDFBA": "ROCKING GIFTS Tirelire en résine en forme de chope de bière London 16x14x10 cm, tirelire pour pièces et billets, souvenir de voyage décoratif de Londres, cadeau original pour adultes, chope de bière de collection",
  "32060BLTDFBA": "ROCKING GIFTS Horloge murale en résine en forme de guitare électrique, 35x11x3 cm, décoration musicale pour la maison, le salon et le studio de musique, cadeau pour musiciens et fans de rock",
  "32060WHTDFBA": "ROCKING GIFTS Horloge murale en résine en forme de guitare électrique, 35x11x3 cm, décoration musicale pour la maison, le salon et le studio de musique, cadeau pour musiciens et fans de rock, blanc",
};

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
    if (ITEM_NAME[sku]) payload = offerOnlyPayload({ productType, asin, marketplaceId: mid, price, extra: { item_name: [{ value: ITEM_NAME[sku], language_tag: "fr_FR", marketplace_id: mid }] } });
    let check = await putOffer(sku, mid, payload, true);
    const missingOf = (r: any) => (r.issues ?? []).filter((i: any) => i.severity === "ERROR").flatMap((i: any) => i.attributeNames ?? []);
    if (check.status !== "VALID") {
      const missing = missingOf(check);
      // Orden importante: el título FR va al final para que no lo pise el item_name ES de la fuente.
      const extra = {
        ...(missing.includes("supplier_declared_dg_hz_regulation") ? DG_NOT_APPLICABLE(mid) : {}),
        ...(missing.includes("batteries_required") ? NO_BATTERIES(mid) : {}),
        ...copyAttributesFor(src.attributes, missing.filter((k: string) => !(ITEM_NAME[sku] && k === "item_name")), mid),
        ...(ITEM_NAME[sku] ? { item_name: [{ value: ITEM_NAME[sku], language_tag: "fr_FR", marketplace_id: mid }] } : {}),
      };
      if (Object.keys(extra).length) {
        payload = offerOnlyPayload({ productType, asin, marketplaceId: mid, price, extra });
        if (process.env.DEBUG === "1") console.log("  faltan:", missing.join(","), "extra:", Object.keys(extra).join(","), JSON.stringify(extra).slice(0, 300));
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
process.exit(0);

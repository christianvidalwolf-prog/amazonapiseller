/**
 * Quita el prefijo de generador de IA («Gemini ha dicho», «Aquí tienes…») de la
 * descripción de un listing en los marketplaces indicados, conservando el resto.
 * Uso: npx tsx scripts/ops/fix-ai-description.ts <SKU> [ES,DE,FR,IT]   (solo valida)
 *      APPLY=1 npx tsx scripts/ops/fix-ai-description.ts <SKU> [ES,DE,FR,IT]
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const sku = process.argv[2];
const countries = (process.argv[3] ?? "ES").split(",").map((c) => c.trim().toUpperCase());
if (!sku) throw new Error("Falta el SKU");

const AI_PREFIX = /^\s*(gemini ha dicho|aqu[ií] tienes[^\n]*|claro,?\s*aqu[ií][^\n]*)\s*/i;

const client = new SpApiClient({ credentials: env.spApi });
for (const code of countries) {
  const mid = EU_MARKETPLACES[code]?.id;
  if (!mid) continue;
  const listing: any = await getListingsItem(client, {
    sellerId: env.sellerId,
    sku,
    marketplaceIds: [mid],
    includedData: ["attributes", "summaries"],
    issueLocale: "es_ES",
  }).catch(() => null);
  const desc = listing?.attributes?.product_description ?? [];
  const entry = desc.find((d: any) => (d.marketplace_id ?? mid) === mid);
  if (!entry?.value) {
    console.log(code, "sin descripción");
    continue;
  }
  if (!AI_PREFIX.test(entry.value)) {
    console.log(code, "sin prefijo de IA");
    continue;
  }
  const value = entry.value.replace(AI_PREFIX, "").trimStart();
  console.log(code, "prefijo detectado → se quita", JSON.stringify(entry.value.slice(0, 60)), "→", JSON.stringify(value.slice(0, 60)));
  if (!APPLY) {
    console.log(code, "validado (sin aplicar)");
    continue;
  }
  const r = await patchListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mid] }, {
    productType: listing.summaries?.[0]?.productType ?? "PRODUCT",
    patches: [{ op: "replace", path: "/attributes/product_description", value: [{ ...entry, value }] }],
  });
  console.log(code, r.status, r.status === "ACCEPTED" ? "" : JSON.stringify(r.issues ?? []).slice(0, 300));
}
process.exit(0);

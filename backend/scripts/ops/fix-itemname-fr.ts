// Caso 2026-12-12 · agente FR: las fichas FR de 13439VCFBA y 1700VCFBA existen solo como oferta,
// sin item_name (catálogo FR inexistente) y salen DISCOVERABLE sin errores.
// Añade item_name en francés (traducción del título real del producto) al listing FR. SOLO escribe en FR.
// Uso (desde backend/): npx tsx scripts/ops/fix-itemname-fr.ts (valida)
//                       APPLY=1 npx tsx scripts/ops/fix-itemname-fr.ts (envía)
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const mid = EU_MARKETPLACES.FR.id;
const client = new SpApiClient({ credentials: env.spApi });

const TITLES: Record<string, string> = {
  "13439VCFBA": "ROCKING GIFTS Bracelet en éclats de quartz fumé, pierre naturelle, style bohème",
  "1700VCFBA": "Bracelet élastique en perles de cristal de roche, 4 mm",
};

for (const [sku, title] of Object.entries(TITLES)) {
  const listing: any = await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mid], includedData: ["summaries"] });
  const productType = listing.summaries?.[0]?.productType ?? "PRODUCT";
  const body = {
    productType,
    patches: [{ op: "replace", path: "/attributes/item_name", value: [{ value: title, language_tag: "fr_FR", marketplace_id: mid }] }],
  };
  const call = (preview: boolean) => client.request<any>({
    method: "PATCH",
    path: `/listings/2021-08-01/items/${env.sellerId}/${encodeURIComponent(sku)}`,
    query: { marketplaceIds: mid, issueLocale: "fr_FR", ...(preview ? { mode: "VALIDATION_PREVIEW" } : {}) },
    body,
    rateLimitKey: "listingsItems.patchListingsItem",
  });
  const check = await call(true);
  const errs = (check.issues ?? []).filter((i: any) => i.severity === "ERROR");
  console.log("TITULO", sku, "validación:", check.status, errs.length ? JSON.stringify(errs).slice(0, 400) : "");
  if (!APPLY || check.status !== "VALID") continue;
  const r = await call(false);
  console.log("TITULO", sku, "envío:", r.status, r.issues?.length ? JSON.stringify(r.issues).slice(0, 300) : "");
}
process.exit(0);

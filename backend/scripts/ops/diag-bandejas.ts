/** READ-ONLY. Diagnóstico de comprabilidad: oferta, stock, precio, imágenes e issues. */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const SKUS = (process.env.SKUS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const CC = process.env.MP ?? "ES";
const mp = EU_MARKETPLACES[CC];
const client = new SpApiClient({ credentials: env.spApi });

for (const sku of SKUS) {
  console.log(`\n===== ${sku} · ${CC}`);
  try {
    const r: any = await getListingsItem(client, {
      sellerId: env.sellerId, sku, marketplaceIds: [mp.id],
      includedData: ["summaries", "attributes", "issues"], issueLocale: "es_ES",
    });
    const s = (r.summaries ?? [])[0] ?? {};
    const a = r.attributes ?? {};
    console.log(`status: ${(s.status ?? []).join(",") || "—"} | asin: ${s.asin ?? "—"} | type: ${s.productType ?? "—"}`);
    const po = a.purchasable_offer?.[0];
    console.log(`price our_price: ${JSON.stringify(po?.our_price?.[0]?.schedule?.[0] ?? null)}`);
    console.log(`discounted: ${JSON.stringify(po?.discounted_price?.[0]?.schedule?.[0] ?? null)}`);
    console.log(`list_price: ${JSON.stringify(a.list_price?.[0] ?? null)}`);
    console.log(`fulfillment: ${JSON.stringify(a.fulfillment_availability?.[0] ?? null).slice(0, 200)}`);
    const imgs = a.main_product_image_locator ? 1 + Object.keys(a).filter((k) => k.startsWith("other_product_image_locator_")).length : 0;
    console.log(`imágenes: ${imgs} | brand: ${a.brand?.[0]?.value ?? "—"}`);
    const issues = (r.issues ?? []) as any[];
    console.log(`issues: ${issues.length}`);
    for (const i of issues.slice(0, 8)) console.log(`  [${i.severity}] ${i.code} ${(i.attributeNames ?? []).join(",")}: ${String(i.message).slice(0, 130)}`);
  } catch (e: any) {
    console.log(`ERROR: ${String(e?.message ?? e).slice(0, 120)}`);
  }
}

/** READ-ONLY. Busca el/los SKU del vendedor para un ASIN en un marketplace. */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { searchListingsItems } from "../../src/spapi/endpoints/listingsItems";

const ASIN = process.env.ASIN ?? "";
const CC = process.env.MP ?? "IT";
if (!ASIN) throw new Error("Falta ASIN");
const mp = EU_MARKETPLACES[CC];
const client = new SpApiClient({ credentials: env.spApi });

const page = (await searchListingsItems(client, {
  sellerId: env.sellerId,
  marketplaceId: mp.id,
  identifiers: [ASIN],
  identifiersType: "ASIN",
  includedData: ["summaries", "attributes", "issues"],
})) as any;

const items = page.items ?? page.listings ?? [];
console.log(`${CC} · ${ASIN} · resultados: ${items.length}`);
for (const it of items) {
  const s = (it.summaries ?? [])[0] ?? {};
  const a = it.attributes ?? {};
  console.log(`\nSKU: ${it.sku}`);
  console.log(`  productType: ${s.productType ?? "—"} · status: ${(s.status ?? []).join(",") || "—"}`);
  console.log(`  item_name: ${s.itemName ?? "—"}`);
  console.log(`  parentage_level: ${JSON.stringify(a.parentage_level ?? null)}`);
  console.log(`  child_parent: ${JSON.stringify(a.child_parent_sku_relationship ?? null)}`);
  console.log(`  variation_theme: ${JSON.stringify(a.variation_theme ?? null)}`);
  console.log(`  color: ${JSON.stringify(a.color ?? null)}`);
  console.log(`  size: ${JSON.stringify(a.size ?? null)}`);
  const issues = (it.issues ?? []).filter((i: any) => i.severity === "ERROR" || i.severity === "WARNING");
  for (const i of issues.slice(0, 6)) console.log(`   [${i.severity}] ${i.code}: ${String(i.message).slice(0, 130)}`);
}

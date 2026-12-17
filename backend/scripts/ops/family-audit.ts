/**
 * READ-ONLY. Auditoría de una familia de variantes por país: estado, padre, eje actual,
 * imágenes (principal y swatch) y título de cada hijo.
 *
 *   SKUS=sku1,sku2,... PARENT=globoterraqueo npx tsx scripts/ops/family-audit.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const PARENT = process.env.PARENT ?? "";
const COUNTRIES = (process.env.COUNTRIES ?? "ES,DE,FR,IT").split(",").map((c) => c.trim().toUpperCase());
const SKUS = (process.env.SKUS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
if (!SKUS.length) throw new Error("Falta SKUS");

const client = new SpApiClient({ credentials: env.spApi });
const first = (a: Record<string, any>, k: string) => {
  const e = (a[k] as any[])?.[0];
  if (!e) return "";
  return String(e.value ?? e.name ?? e.media_location ?? "");
};
const isMissing = (e: unknown) => /NOT_FOUND|not found|404/i.test(String(e));

for (const cc of COUNTRIES) {
  const mp = EU_MARKETPLACES[cc];
  if (!mp) continue;
  console.log(`\n== ${cc}`);
  for (const sku of SKUS) {
    try {
      const r: any = await getListingsItem(client, {
        sellerId: env.sellerId,
        sku,
        marketplaceIds: [mp.id],
        includedData: ["summaries", "attributes", "relationships", "issues"],
        issueLocale: "es_ES",
      });
      const s = (r.summaries ?? [])[0] ?? {};
      const a = (r.attributes ?? {}) as Record<string, any>;
      const parent = (a.child_parent_sku_relationship as any[])?.[0]?.parent_sku ?? "—";
      const swatch = first(a, "swatch_product_image_locator");
      const main = first(a, "main_product_image_locator");
      const errs = ((r.issues as any[]) ?? []).filter((i: any) => i.severity === "ERROR").length;
      console.log(
        [
          sku.padEnd(14),
          (parent === PARENT ? "child" : parent === "—" ? "SUELTO" : parent).padEnd(22),
          (first(a, "variation_theme") || "—").padEnd(12),
          (first(a, "color") || "—").padEnd(38),
          (first(a, "size") || "—").padEnd(16),
          (swatch ? "swatch" : "sin-swatch").padEnd(10),
          swatch ? swatch.split("/").pop() : "",
          errs ? `ERR:${errs}` : "",
        ].join(" | ")
      );
    } catch (e) {
      console.log(`${sku.padEnd(14)} | ${isMissing(e) ? "no existe" : String(e).slice(0, 60)}`);
    }
  }
}

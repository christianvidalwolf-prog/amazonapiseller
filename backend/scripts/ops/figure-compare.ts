/**
 * READ-ONLY. Compara los atributos que definen una familia de figuras
 * (parentage, tema de variación, color, tamaño, material, modelo e imágenes).
 * Sirve para decidir qué SKU pueden compartir un parent antes de tocar nada.
 *
 *   SKUS=39632SGI,39633SGI,39635SGI MP=ES npx tsx scripts/ops/figure-compare.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";
import { SpApiClient } from "../../src/spapi/client";

const CC = process.env.MP ?? "ES";
const SKUS = (process.env.SKUS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
if (!SKUS.length) throw new Error("Falta SKUS");

const mp = EU_MARKETPLACES[CC];
if (!mp) throw new Error(`Marketplace desconocido: ${CC}`);

const client = new SpApiClient({ credentials: env.spApi });

function first(attrs: Record<string, any>, key: string): any {
  const entry = (attrs[key] as any[])?.[0];
  if (!entry) return "";
  if (key === "item_depth_width_height") {
    const d = entry.depth?.value ?? "";
    const w = entry.width?.value ?? "";
    const h = entry.height?.value ?? "";
    return [d, w, h].filter(Boolean).join("x");
  }
  if (key === "main_product_image_locator") return String(entry.media_location ?? "");
  if (key === "variation_theme") return String(entry.name ?? entry.value ?? "");
  return entry.value === undefined || entry.value === null ? "" : String(entry.value).slice(0, 120);
}

for (const sku of SKUS) {
  try {
    const res: any = await getListingsItem(client, {
      sellerId: env.sellerId,
      sku,
      marketplaceIds: [mp.id],
      includedData: ["summaries", "attributes", "relationships", "issues"],
      issueLocale: `${CC.toLowerCase()}_${CC.toUpperCase()}`,
    });
    const s = (res.summaries ?? [])[0] ?? {};
    const a = (res.attributes ?? {}) as Record<string, any>;
    const rel = (a.child_parent_sku_relationship as any[])?.[0];
    console.log(`\n${sku}  ${s.asin ?? "—"}  ${(s.status ?? []).join(",")}`);
    console.log(`  título     ${s.itemName ?? "—"}`);
    console.log(`  tipo       ${s.productType ?? "—"} · parentage ${first(a, "parentage_level") || "—"} · padre ${rel?.parent_sku ?? "—"}`);
    console.log(`  tema       ${first(a, "variation_theme") || "—"} · color "${first(a, "color")}" · talla "${first(a, "size")}"`);
    console.log(`  material   ${first(a, "material") || "—"} · modelo ${first(a, "model_number") || "—"} · part ${first(a, "part_number") || "—"}`);
    console.log(`  medidas    ${first(a, "item_depth_width_height") || "—"} · uds ${first(a, "number_of_items") || "—"}`);
    console.log(`  imagen     ${first(a, "main_product_image_locator") || "—"}`);
    const errs = ((res.issues as any[]) ?? []).filter((i: any) => i.severity === "ERROR");
    if (errs.length) console.log(`  ERRORES    ${errs.map((i: any) => i.code).join(",")}`);
  } catch (error) {
    console.log(`\n${sku}  (no existe) ${String(error).slice(0, 90)}`);
  }
}

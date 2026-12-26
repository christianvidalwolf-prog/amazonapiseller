/**
 * Diagnóstico en vivo (solo lectura) de listings que no son comprables pese a tener oferta.
 * Para cada SKU pide el listing de ES con attributes+summaries+issues y vuelca lo que decide
 * si Amazon lo muestra: estado, cantidad, precio, producto, marca, nº de imágenes y errores.
 *
 * Uso: npx tsx scripts/tmp-diag.ts <fichero-de-SKUs> <salida.csv>
 */
import fs from "node:fs";
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { getListingsItem } from "../src/spapi/endpoints/listingsItems";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Uso: ops/diagnose-nonbuyable.ts <skus.txt> <salida.csv>");
const skus = fs.readFileSync(input, "utf-8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const client = new SpApiClient({ credentials: env.spApi });
const mid = EU_MARKETPLACES.ES.id;

const esc = (v: unknown) => String(v ?? "").replace(/;/g, ",").replace(/\r?\n/g, " ").slice(0, 240);
const lines = ["SKU;Estado;Cantidad;Precio;ProductType;Marca;Imagenes;Atributos;n_errores;Codigos;Mensajes"];

for (const [i, sku] of skus.entries()) {
  try {
    const item: any = await getListingsItem(client, {
      sellerId: env.sellerId,
      sku,
      marketplaceIds: [mid],
      includedData: ["attributes", "summaries", "issues"],
    });
    const attrs = item.attributes ?? {};
    const fa = (attrs.fulfillment_availability ?? [])[0] ?? {};
    const offer = (attrs.purchasable_offer ?? []).find((o: any) => (o.audience ?? "ALL") === "ALL") ?? {};
    const price = offer?.our_price?.[0]?.schedule?.[0]?.value_with_tax;
    const errors = (item.issues ?? []).filter((x: any) => x.severity === "ERROR");
    const images = (attrs.main_product_image_locator ?? []).length;
    lines.push([
      sku,
      (item.summaries?.[0]?.status ?? []).join(" "),
      fa.quantity ?? "",
      price ?? "",
      item.summaries?.[0]?.productType ?? "",
      esc(attrs.brand?.[0]?.value ?? ""),
      images,
      Object.keys(attrs).length > 0 ? "sí" : "NO",
      errors.length,
      esc(errors.map((e: any) => e.code).join(" ")),
      esc(errors.map((e: any) => e.message).join(" | ")),
    ].join(";"));
  } catch (e) {
    lines.push([sku, "ERROR_API", "", "", "", "", "", "", "", "", esc(String(e))].join(";"));
  }
  if ((i + 1) % 20 === 0) console.log(`${i + 1}/${skus.length}`);
}

fs.writeFileSync(output, `\uFEFF${lines.join("\n")}\n`, "utf-8");
console.log(`CSV: ${output} (${skus.length} SKU)`);

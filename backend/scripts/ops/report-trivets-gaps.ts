/**
 * READ-ONLY. Informe de huecos por SKU/país para completar los listings antes de convertir a TRIVET.
 * Salida: .b2b-state/trivets_huecos.csv
 */
import { readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const CC = (process.env.CCS ?? "ES,DE,FR,IT").split(",");
const out = ".b2b-state/trivets_huecos.csv";
writeFileSync(out, "pais;sku;asin;tipo;estado;falta\n");
const client = new SpApiClient({ credentials: env.spApi });

const NEED: Array<[string, string]> = [
  ["item_name", "titulo"],
  ["product_description", "descripcion"],
  ["externally_assigned_product_identifier", "EAN"],
  ["merchant_suggested_asin", "ASIN sugerido"],
  ["color", "color"],
  ["manufacturer", "fabricante"],
  ["item_dimensions", "dimensiones"],
  ["unit_count", "unidades"],
  ["included_components", "componentes"],
  ["model_number", "modelo"],
  ["brand", "marca"],
  ["country_of_origin", "pais origen"],
];

for (const cc of CC) {
  const mp = EU_MARKETPLACES[cc];
  const fails = `.b2b-state/trivets3_${cc}.csv`;
  if (!existsSync(fails)) continue;
  const rows = readFileSync(fails, "utf8").split(/\r?\n/).filter(Boolean).slice(1);
  const skus = [...new Set(rows.map((l) => l.split(";")[0]))];
  console.log(`${cc}: ${skus.length} SKUs a inspeccionar`);
  for (const sku of skus) {
    try {
      const r: any = await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mp.id], includedData: ["summaries", "attributes"] });
      const a = r.attributes ?? {};
      const s = (r.summaries ?? [])[0] ?? {};
      const missing = NEED.filter(([k]) => a[k] === undefined).map(([, label]) => label);
      appendFileSync(out, `${cc};${sku};${s.asin ?? ""};${s.productType ?? ""};${(s.status ?? []).join("|")};${missing.join(" / ") || "completo"}\n`);
    } catch {
      appendFileSync(out, `${cc};${sku};;;sin_listing;todo\n`);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}
console.log("informe →", out);

/** READ-ONLY. Lista los variation themes permitidos para un product type. */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getProductTypeDefinition, fetchProductTypeSchema } from "../../src/spapi/endpoints/productTypeDefinitions";

const PT = process.env.PT ?? "";
const CC = process.env.MP ?? "ES";
if (!PT) throw new Error("Falta PT");

const mp = EU_MARKETPLACES[CC];
const client = new SpApiClient({ credentials: env.spApi });
const def = await getProductTypeDefinition(client, {
  productType: PT,
  marketplaceId: mp.id,
  sellerId: env.sellerId,
});
const schema = (await fetchProductTypeSchema(def)) as any;

function find(node: any, key: string, depth = 0): any {
  if (depth > 8 || !node || typeof node !== "object") return null;
  if (node.properties && node.properties[key]) return node.properties[key];
  for (const k of Object.keys(node)) {
    const r = find(node[k], key, depth + 1);
    if (r) return r;
  }
  return null;
}

const vt = find(schema, "variation_theme");
const enumVals =
  vt?.items?.properties?.name?.enum ??
  vt?.items?.properties?.name?.items?.enum ??
  vt?.items?.enum ??
  null;

console.log(`productType: ${PT} · ${CC}`);
console.log(`variation_theme enum: ${enumVals ? enumVals.join(" | ") : "(no encontrado)"}`);

const color = find(schema, "color");
const style = find(schema, "style");
console.log(`\ncolor definido: ${!!color}  | style definido: ${!!style}`);

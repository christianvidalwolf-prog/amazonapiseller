/**
 * Corrige el tipo de producto de un SKU y, en un país, su ficha escrita en otro idioma (error 8541).
 *  - CONTENT_CC: PUT completo con los textos de scripts/ops/data/<SKU>-<cc>-content.json; el resto
 *    de atributos (precio, stock, imágenes, EAN) se conserva. Quita la variación y la oferta caducada.
 *  - Los demás países: PATCH solo de tipo y nodo, sin tocar textos, precio ni ofertas B2B.
 *
 * Uso (desde backend/): SKU=314410DCI PT=LAMP CONTENT_CC=FR NODES=ES:4204460031,FR:248370031 \
 *                         npx tsx scripts/ops/fix-category-content.ts      → valida
 *                       APPLY=1 …                                          → envía si todo valida
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, type ListingsItemSubmissionResponse, patchListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const { SKU = "", PT = "", CONTENT_CC = "", NODES = "" } = process.env;
if (!SKU || !PT || !NODES) throw new Error("Faltan SKU, PT o NODES");
const LANGUAGE: Record<string, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };
const nodes = NODES.split(",").map((n) => n.split(":") as [string, string]);
const client = new SpApiClient({ credentials: env.spApi });

type Attributes = Record<string, any[]>;
type Job = { cc: string; send: (preview: boolean) => Promise<ListingsItemSubmissionResponse> };

const VARIATION = ["parentage_level", "child_parent_sku_relationship", "variation_theme"];

function withContent(current: Attributes, cc: string, node: string): Attributes {
  const marketplace_id = EU_MARKETPLACES[cc].id;
  const language_tag = LANGUAGE[cc];
  const content: Record<string, string | boolean | string[]> = JSON.parse(fs.readFileSync(path.resolve("scripts/ops/data", `${SKU}-${cc.toLowerCase()}-content.json`), "utf8"));
  const texts = Object.fromEntries(Object.entries(content).map(([k, v]) => [k, [v].flat().map((value) => ({ value, marketplace_id, ...(typeof value === "string" ? { language_tag } : {}) }))]));
  const kept = Object.fromEntries(Object.entries(current).filter(([k]) => !VARIATION.includes(k)));
  const purchasable_offer = (current.purchasable_offer ?? []).map(({ discounted_price: sale, ...offer }) => {
    const live = (sale?.[0]?.schedule ?? []).some((s: any) => !s.end_at || Date.parse(s.end_at) > Date.now());
    return live ? { ...offer, discounted_price: sale } : offer;
  });
  return { ...kept, ...texts, purchasable_offer, recommended_browse_nodes: [{ value: node, marketplace_id }] };
}

async function jobFor(cc: string, node: string): Promise<Job> {
  const marketplace_id = EU_MARKETPLACES[cc].id;
  const params = { sellerId: env.sellerId, sku: SKU, marketplaceIds: [marketplace_id] };
  if (cc !== CONTENT_CC) {
    const patch = { productType: PT, patches: [{ op: "replace" as const, path: "/attributes/recommended_browse_nodes", value: [{ value: node, marketplace_id }] }] };
    return { cc, send: (preview) => patchListingsItem(client, params, patch, preview ? { mode: "VALIDATION_PREVIEW" } : {}) };
  }
  const listing: any = await getListingsItem(client, { ...params, includedData: ["attributes"] });
  const payload = { productType: PT, requirements: "LISTING" as const, attributes: withContent(listing.attributes ?? {}, cc, node) };
  return { cc, send: (preview) => (preview ? previewListingsItem : putListingsItem)(client, params, payload) };
}

const show = (cc: string, step: string, r: ListingsItemSubmissionResponse) => {
  console.log(`${cc} ${step}: ${r.status}`);
  for (const i of r.issues ?? []) console.log(`   ${i.severity} ${i.code} ${(i.attributeNames ?? []).join()} ${i.message.slice(0, 220)}`);
};

for (const [cc, node] of nodes) {
  const job = await jobFor(cc, node);
  const check = await job.send(true);
  show(cc, "validación", check);
  if (APPLY && check.status !== "INVALID" && !(check.issues ?? []).some((i) => i.severity === "ERROR")) show(cc, "envío", await job.send(false));
}
process.exit(0);

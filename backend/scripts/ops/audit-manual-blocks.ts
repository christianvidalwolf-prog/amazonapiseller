/**
 * READ-ONLY. Auditoría de los listings bloqueados manualmente: por SKU/país muestra
 * estado, productType, nodo, issues y los atributos OBLIGATORIOS del schema que faltan.
 * Sirve para decidir si el bloqueo se arregla con atributos, cambiando de productType o no.
 *
 * Uso: npx tsx scripts/ops/audit-manual-blocks.ts [--out=../ruta.csv]
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";
import { fetchProductTypeSchema, getProductTypeDefinition } from "../../src/spapi/endpoints/productTypeDefinitions";

const CASES: Array<{ sku: string; countries: string[] }> = [
  { sku: "2293716DCIFBA", countries: ["DE", "FR", "IT"] },
  { sku: "271033CLMFBA", countries: ["DE", "IT"] },
  { sku: "2776698CLMFBA", countries: ["DE", "IT"] },
  { sku: "290911CLMFBA", countries: ["DE", "IT"] },
  { sku: "7752VCFBA", countries: ["DE", "FR", "IT"] },
  { sku: "17549SGFBA", countries: ["IT"] },
  { sku: "22092SGFBA", countries: ["IT"] },
  { sku: "5745SGFBA", countries: ["IT"] },
  { sku: "2776439CLMFBA", countries: ["IT"] },
  { sku: "23862SGFBA", countries: ["DE", "IT"] },
  { sku: "40205MDFBA", countries: ["IT"] },
  { sku: "30052MDFBA", countries: ["FR"] },
  { sku: "13439VCFBA", countries: ["FR"] },
  { sku: "1700VCFBA", countries: ["FR"] },
];

function arg(name: string, fallback = ""): string {
  const p = `--${name}=`;
  const f = process.argv.slice(2).find((a) => a.startsWith(p));
  return f ? f.slice(p.length) : fallback;
}
const repoRoot = path.resolve(process.cwd(), "..");
const outArg = arg("out", path.join("docs", "auditorias", "fba-multipais", "bloqueos-manuales.csv"));
const OUT = path.isAbsolute(outArg) ? outArg : path.join(repoRoot, outArg);
fs.mkdirSync(path.dirname(OUT), { recursive: true });

const client = new SpApiClient({ credentials: env.spApi });
const schemaCache = new Map<string, Set<string>>();

async function requiredAttrs(pt: string, mid: string): Promise<Set<string>> {
  const key = `${pt}|${mid}`;
  if (schemaCache.has(key)) return schemaCache.get(key)!;
  const out = new Set<string>();
  try {
    const def = await getProductTypeDefinition(client, { productType: pt as any, marketplaceId: mid, sellerId: env.sellerId });
    const schema: any = await fetchProductTypeSchema(def);
    const root = schema?.properties?.attributes ?? schema;
    const walk = (node: any, depth = 0) => {
      if (!node || depth > 6) return;
      if (Array.isArray(node.required)) for (const r of node.required) if (!String(r).includes("/")) out.add(String(r));
      for (const k of Object.keys(node.properties ?? {})) walk(node.properties[k], depth + 1);
    };
    walk(root);
  } catch {
    // sin schema: no se puede evaluar
  }
  schemaCache.set(key, out);
  return out;
}

const rows: string[][] = [["SKU", "Pais", "Existe", "Estado", "ProductType", "Nodo", "Issues", "FaltanObligatorios", "Tiene"]];
for (const c of CASES) {
  for (const cc of c.countries) {
    const mid = EU_MARKETPLACES[cc]?.id;
    if (!mid) continue;
    let listing: any = null;
    try {
      listing = await getListingsItem(client, { sellerId: env.sellerId, sku: c.sku, marketplaceIds: [mid], includedData: ["summaries", "attributes", "issues"], issueLocale: "es_ES" });
    } catch (e) {
      rows.push([c.sku, cc, "NO", "-", "-", "-", String(e).slice(0, 120), "-", "-"]);
      console.log(c.sku, cc, "NO EXISTE", String(e).slice(0, 100));
      continue;
    }
    const sum = listing?.summaries?.[0] ?? {};
    const attrs = listing?.attributes ?? {};
    const have = new Set(Object.keys(attrs));
    const pt = sum.productType ?? "";
    const required = pt ? await requiredAttrs(pt, mid) : new Set<string>();
    const missing = [...required].filter((r) => !have.has(r)).sort();
    const issues = (listing?.issues ?? []).filter((i: any) => i.severity === "ERROR").map((i: any) => i.code);
    const node = (attrs.recommended_browse_nodes ?? []).map((n: any) => n.value).join(" ");
    rows.push([c.sku, cc, "Si", (sum.status ?? []).join(" ") || "SIN ESTADO", pt, node, [...new Set(issues)].join(" "), missing.join(" "), [...required].filter((r) => have.has(r)).join(" ")]);
    console.log(`${c.sku} ${cc} | ${pt} | ${(sum.status ?? []).join(" ")} | nodo ${node || "—"} | issues ${[...new Set(issues)].join(",") || "—"} | faltan ${missing.join(",") || "—"}`);
  }
}
fs.writeFileSync(OUT, `\uFEFF${rows.map((r) => r.map((x) => String(x).replace(/;/g, ",")).join(";")).join("\n")}\n`, "utf-8");
console.log(`\nCSV: ${OUT}`);
process.exit(0);

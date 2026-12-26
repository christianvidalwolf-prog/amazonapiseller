/**
 * READ-ONLY. Busca en catalogo_completo.csv los cuadros/lienzos activos y comprueba en vivo
 * (Listings Items ES) su productType y el stock FBM (fulfillment_availability.quantity).
 * Los agrupa por productType para decidir qué familias de variantes se pueden crear.
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";
import { parseCsv } from "../lib/fba-replication";

const repoRoot = path.resolve(process.cwd(), "..");
const csv = fs.readFileSync(path.join(repoRoot, "catalogo_completo.csv"), "utf-8");
const rows = parseCsv(csv, ";");
const header = rows[0].map((h) => h.replace(/^\uFEFF/, ""));
const iSku = header.indexOf("seller-sku"), iName = header.indexOf("item-name"), iStatus = header.indexOf("status");

const EXCLUDE = /portafotos|marco de fotos|placa|salvamantel|manta|quemador|im[áa]n|espejo|perchero|biombo|cubre|tapones|botellas/i;
const INCLUDE = /cuadro|lienzo|l[áa]mina|p[óo]ster/i;

const candidates: Array<{ sku: string; name: string }> = [];
const seen = new Set<string>();
for (const r of rows.slice(1)) {
  const sku = (r[iSku] ?? "").trim();
  const name = (r[iName] ?? "").trim();
  const status = (r[iStatus] ?? "").trim();
  if (!sku || seen.has(sku)) continue;
  if (status !== "Active") continue;
  if (!INCLUDE.test(name) || EXCLUDE.test(name)) continue;
  seen.add(sku);
  candidates.push({ sku, name });
}

const client = new SpApiClient({ credentials: env.spApi });
const mid = EU_MARKETPLACES.ES.id;
const out: Array<{ sku: string; name: string; pt: string; qty: number; color: string; status: string }> = [];

for (const c of candidates) {
  try {
    const l: any = await getListingsItem(client, { sellerId: env.sellerId, sku: c.sku, marketplaceIds: [mid], includedData: ["summaries", "attributes"] });
    const s = l.summaries?.[0] ?? {};
    const a = l.attributes ?? {};
    const fa = (a.fulfillment_availability ?? []).find((f: any) => (f.marketplace_id ?? mid) === mid) ?? a.fulfillment_availability?.[0] ?? {};
    const qty = Number(fa.quantity ?? 0);
    const color = a.color?.[0]?.value ?? "";
    out.push({ sku: c.sku, name: c.name, pt: s.productType ?? "", qty: Number.isFinite(qty) ? qty : 0, color, status: (s.status ?? []).join(" ") });
  } catch (e) {
    out.push({ sku: c.sku, name: c.name, pt: "ERR", qty: 0, color: "", status: String(e).slice(0, 60) });
  }
}

const byPt = new Map<string, typeof out>();
for (const r of out) {
  if (!byPt.has(r.pt)) byPt.set(r.pt, []);
  byPt.get(r.pt)!.push(r);
}
console.log(`Candidatos: ${out.length} (activos con nombre de cuadro/lienzo)\n`);
for (const [pt, list] of [...byPt.entries()].sort((a, b) => b[1].length - a[1].length)) {
  const withStock = list.filter((r) => r.qty > 0 || r.status.includes("BUYABLE"));
  console.log(`## ${pt}: ${list.length} SKU · con stock/comprable: ${withStock.length}`);
  for (const r of list.filter((r) => r.qty > 0).sort((a, b) => b.qty - a.qty).slice(0, 60)) {
    console.log(`   ${r.sku.padEnd(20)} q=${String(r.qty).padStart(4)} color=${(r.color || "—").slice(0, 18).padEnd(18)} ${r.status.padEnd(22)} ${r.name.slice(0, 85)}`);
  }
}

const lines = ["SKU;ProductType;StockFBM;Color;Estado;Titulo", ...out.map((r) => [r.sku, r.pt, r.qty, r.color, r.status, r.name.replace(/;/g, ",")].join(";"))];
const outFile = path.join(repoRoot, "docs", "auditorias", "fba-multipais", "cuadros-stock-2026-12-13.csv");
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `\uFEFF${lines.join("\n")}\n`, "utf-8");
console.log(`\nCSV: ${outFile}`);
process.exit(0);

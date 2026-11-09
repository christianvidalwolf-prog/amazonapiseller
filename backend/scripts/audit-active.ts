/**
 * Auditoría EN VIVO de los listings de un marketplace: cuántos están de verdad
 * comprables (BUYABLE) y por qué no lo están los demás.
 *
 * Solo lectura. Listings Items `searchListingsItems?identifiers=` (20 SKU por llamada)
 * devuelve el estado real de Amazon, que el informe de catálogo no siempre refleja:
 * un listing puede estar `Active` en el informe y aun así suprimirse (precio, palabra
 * prohibida, marca, etc.).
 *
 * Uso:
 *   npm run listing:audit -- --country=ES
 *   npm run listing:audit -- --country=ES --status=all     (incluye Inactive/Incomplete)
 *   npm run listing:audit -- --country=ES --match="Shungit|Cuarzo"
 *   npm run listing:audit -- --country=ES --out=informe.csv
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { searchListingsItems } from "../src/spapi/endpoints/listingsItems";

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const COUNTRY = arg("country", "ES").toUpperCase();
const STATUS = arg("status", "active"); // active | all
const MATCH = arg("match", "");
const OUT = arg("out", "");
const LIMIT = Number(arg("limit", "0")) || 0;
const PAGE = 20;

const marketplace = EU_MARKETPLACES[COUNTRY];
if (!marketplace) throw new Error(`Marketplace no soportado: ${COUNTRY}`);

const repoRoot = [path.resolve(process.cwd(), ".."), process.cwd()].find((dir) =>
  fs.existsSync(path.join(dir, "catalogo_completo.csv"))
) ?? path.resolve(process.cwd(), "..");

const client = new SpApiClient({ credentials: env.spApi });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface UniverseItem {
  sku: string;
  status: string;
  qty: number;
  channel: string;
  asin: string;
  name: string;
}

function loadUniverse(): UniverseItem[] {
  const file = path.join(repoRoot, "catalogo_completo.csv");
  const lines = fs.readFileSync(file, "utf-8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const header = lines[0].split(";");
  const idx = {
    sku: header.indexOf("seller-sku"),
    status: header.indexOf("status"),
    qty: header.indexOf("quantity"),
    channel: header.indexOf("fulfillment-channel"),
    asin: header.indexOf("asin1"),
    name: header.indexOf("item-name"),
  };
  const regex = MATCH ? new RegExp(MATCH, "i") : null;
  const bySku = new Map<string, UniverseItem>();
  for (const line of lines.slice(1)) {
    const parts = line.split(";");
    const sku = (parts[idx.sku] ?? "").trim();
    if (!sku) continue;
    const status = (parts[idx.status] ?? "").trim();
    if (STATUS === "active" && status !== "Active") continue;
    if (regex && !regex.test(parts[idx.name] ?? "")) continue;
    const qty = Number.parseInt(parts[idx.qty] ?? "", 10) || 0;
    const item: UniverseItem = {
      sku,
      status,
      qty,
      channel: (parts[idx.channel] ?? "").trim(),
      asin: (parts[idx.asin] ?? "").trim(),
      name: (parts[idx.name] ?? "").trim(),
    };
    const previous = bySku.get(sku);
    if (!previous || (status === "Active" && previous.status !== "Active")) bySku.set(sku, item);
  }
  const out = [...bySku.values()];
  return LIMIT ? out.slice(0, LIMIT) : out;
}

interface Row {
  sku: string;
  status: string[];
  bueno: boolean;
  asin: string;
  productType: string;
  errors: string[];
  warnings: string[];
  title: string;
}

/** Código de error → mensaje de ejemplo, para poder explicar el informe. */
const errorSamples = new Map<string, string>();

async function fetchBatch(skus: string[]): Promise<Row[]> {
  const maxAttempts = 6;
  for (let attempt = 1; ; attempt += 1) {
    try {
      const page = await searchListingsItems(client, {
        sellerId: env.sellerId,
        marketplaceId: marketplace.id,
        includedData: ["summaries", "issues"],
        identifiers: skus,
        identifiersType: "SKU",
        pageSize: PAGE,
      });
      return (page.items ?? []).map((item) => {
        const summary = item.summaries?.[0];
        const issues = item.issues ?? [];
        for (const issue of issues) {
          if (issue.severity === "ERROR" && !errorSamples.has(issue.code)) errorSamples.set(issue.code, issue.message.slice(0, 180));
        }
        return {
          sku: item.sku,
          status: summary?.status ?? [],
          bueno: (summary?.status ?? []).includes("BUYABLE"),
          asin: summary?.asin ?? "",
          productType: summary?.productType ?? "",
          errors: [...new Set(issues.filter((i) => i.severity === "ERROR").map((i) => i.code))],
          warnings: [...new Set(issues.filter((i) => i.severity === "WARNING").map((i) => i.code))],
          title: summary?.itemName ?? "",
        };
      });
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      const code = (error as { errors?: Array<{ code?: string }> }).errors?.[0]?.code;
      if ((status !== 429 && code !== "QuotaExceeded") || attempt >= maxAttempts) throw error;
      await sleep(Math.min(4000 * 2 ** (attempt - 1), 60_000));
    }
  }
}

function family(sku: string): string {
  const match = /^[0-9]+([A-Z]*)/.exec(sku);
  if (!match) return "(sin sufijo)";
  return match[1] || "(sin sufijo)";
}

async function main() {
  const universe = loadUniverse();
  if (!universe.length) throw new Error("Sin SKU que auditar");

  const batches: string[][] = [];
  for (let i = 0; i < universe.length; i += PAGE) batches.push(universe.slice(i, i + PAGE).map((u) => u.sku));

  console.log(`Auditoría en vivo · ${COUNTRY} (${marketplace.id}) · ${universe.length} SKU · ${batches.length} llamadas`);
  const rows: Row[] = [];
  let done = 0;
  let next = 0;
  const worker = async () => {
    for (;;) {
      const index = next++;
      if (index >= batches.length) return;
      const result = await fetchBatch(batches[index]);
      rows.push(...result);
      done += result.length;
      if (index % 25 === 0) process.stderr.write(`  ${done}/${universe.length}…\n`);
    }
  };
  await Promise.all([worker(), worker(), worker()]);

  const bySku = new Map(rows.map((r) => [r.sku, r]));
  const missing = universe.filter((u) => !bySku.has(u.sku));
  const buyable = rows.filter((r) => r.bueno);
  const notBuyable = rows.filter((r) => !r.bueno);
  const withErrors = rows.filter((r) => r.errors.length);

  const errorCount = new Map<string, number>();
  for (const row of withErrors) for (const code of row.errors) errorCount.set(code, (errorCount.get(code) ?? 0) + 1);

  const families = new Map<string, { total: number; buyable: number }>();
  for (const u of universe) {
    const row = bySku.get(u.sku);
    const key = family(u.sku);
    const entry = families.get(key) ?? { total: 0, buyable: 0 };
    entry.total += 1;
    if (row?.bueno) entry.buyable += 1;
    families.set(key, entry);
  }

  const pct = (n: number) => `${Math.round((n / Math.max(rows.length, 1)) * 100)} %`;
  console.log("\n================ RESULTADO ================");
  console.log(`SKU auditados:              ${rows.length}${missing.length ? ` (+${missing.length} no devueltos por la API)` : ""}`);
  console.log(`Comprables (BUYABLE):       ${buyable.length}  (${pct(buyable.length)})`);
  console.log(`No comprables:              ${notBuyable.length}`);
  console.log(`Con errores de Amazon:      ${withErrors.length}`);
  if (errorCount.size) {
    console.log("\nErrores más frecuentes:");
    [...errorCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .forEach(([code, count]) => {
        const sample = errorSamples.get(code);
        console.log(`  ${code.padEnd(8)} ${String(count).padStart(5)}${sample ? ` · ${sample}` : ""}`);
      });
  }

  console.log("\nPor familia de SKU (sufijo):");
  [...families.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .forEach(([key, entry]) => {
      const ratio = Math.round((entry.buyable / Math.max(entry.total, 1)) * 100);
      if (entry.total >= 20) console.log(`  ${key.padEnd(8)} ${String(entry.buyable).padStart(5)}/${String(entry.total).padEnd(6)} comprables (${ratio} %)`);
    });

  if (OUT) {
    const outFile = path.isAbsolute(OUT) ? OUT : path.join(repoRoot, OUT);
    const lines = ["SKU;ASIN;Estado;Comprable;Errores;Avisos;Familia;Titulo"];
    for (const u of universe) {
      const row = bySku.get(u.sku);
      lines.push(
        [
          u.sku,
          row?.asin ?? u.asin,
          row?.status.join(" ") ?? "NO DEVUELTO",
          row?.bueno ? "Sí" : "NO",
          row?.errors.join(" ") ?? "",
          row?.warnings.join(" ") ?? "",
          family(u.sku),
          (row?.title ?? u.name).replace(/;/g, ","),
        ].join(";")
      );
    }
    fs.writeFileSync(outFile, `\uFEFF${lines.join("\n")}\n`, "utf-8");
    console.log(`\nCSV: ${outFile}`);
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

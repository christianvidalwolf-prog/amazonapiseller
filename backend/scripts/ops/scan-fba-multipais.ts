/**
 * Escáner multui-país de listings FBA (solo lectura).
 *
 * Toma los listings FBA de España de catalogo_completo.csv (fulfillment-channel=AMAZON_EU) y
 * comprueba, para ES/DE/FR/IT:
 *   - si el SKU existe en ese marketplace,
 *   - su estado real de Amazon (summaries.status: BUYABLE / DISCOVERABLE / ...),
 *   - las unidades FBA vendibles,
 *   - los errores (issues ERROR) con su código,
 *   - el detalle de precio (normal, oferta, mínimo, máximo, B2B) de los listings que no son BUYABLE.
 *
 * Escribe un CSV y un JSON con el detalle y pinta un resumen por país. No escribe nada en Amazon.
 *
 * Uso:
 *   npx tsx scripts/ops/scan-fba-multipais.ts [--countries=ES,DE,FR,IT] [--out=../ruta.csv]
 *   SCAN_ONLY_SKUS=a,b,c   → limita a esos SKU (pruebas)
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getInventorySummaries } from "../../src/spapi/endpoints/fbaInventory";
import { getListingsItem, searchListingsItems } from "../../src/spapi/endpoints/listingsItems";
import { readBusinessPrice, readOfferPrices } from "../../src/lib/priceBounds";
import { esFbaListingsFromCatalog } from "../lib/fba-replication";

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const COUNTRIES = arg("countries", "ES,DE,FR,IT")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter((c) => EU_MARKETPLACES[c]);
const ONLY_SKUS = new Set((process.env.SCAN_ONLY_SKUS ?? "").split(",").map((s) => s.trim()).filter(Boolean));
const PAGE = 20;

const repoRoot = [path.resolve(process.cwd(), ".."), process.cwd()].find((dir) =>
  fs.existsSync(path.join(dir, "catalogo_completo.csv"))
) ?? path.resolve(process.cwd(), "..");
const CATALOG = process.env.CATALOG_CSV ?? path.join(repoRoot, "catalogo_completo.csv");

const outArg = arg("out", path.join("docs", "auditorias", "fba-multipais", `scan-${new Date().toISOString().slice(0, 10)}.csv`));
const OUT = path.isAbsolute(outArg) ? outArg : path.join(repoRoot, outArg);
fs.mkdirSync(path.dirname(OUT), { recursive: true });

const client = new SpApiClient({ credentials: env.spApi });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Row {
  sku: string;
  asin: string;
  titulo: string;
  pais: string;
  existe: boolean;
  estado: string;
  comprable: boolean;
  stock_fba: number;
  precio: number | null;
  oferta: number | null;
  min: number | null;
  max: number | null;
  b2b: number | null;
  errores: string[];
  flags: string[];
  detalle: string;
}

async function fbaStock(marketplaceId: string): Promise<Map<string, number>> {
  const stock = new Map<string, number>();
  let nextToken: string | undefined;
  do {
    const page = await getInventorySummaries(client, { marketplaceIds: [marketplaceId], nextToken });
    for (const s of page.payload?.inventorySummaries ?? []) {
      const units = s.inventoryDetails?.fulfillableQuantity ?? 0;
      if (units > 0) stock.set(s.sellerSku, units);
    }
    nextToken = page.pagination?.nextToken;
  } while (nextToken);
  return stock;
}

async function searchBatch(marketplaceId: string, skus: string[]) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await searchListingsItems(client, {
        sellerId: env.sellerId,
        marketplaceId,
        includedData: ["summaries", "issues"],
        identifiers: skus,
        identifiersType: "SKU",
        pageSize: PAGE,
      });
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status !== 429 || attempt >= 6) throw e;
      await sleep(Math.min(4000 * 2 ** (attempt - 1), 60_000));
    }
  }
}

/** Detalle de precios de un listing que no está BUYABLE. */
async function priceDetail(sku: string, marketplaceId: string) {
  try {
    const listing: any = await getListingsItem(client, {
      sellerId: env.sellerId,
      sku,
      marketplaceIds: [marketplaceId],
      includedData: ["attributes", "summaries"],
      issueLocale: "es_ES",
    });
    const offers = listing?.attributes?.purchasable_offer ?? [];
    const offer = offers.find((o: any) => (o.audience ?? "ALL") === "ALL" && (o.marketplace_id ?? marketplaceId) === marketplaceId);
    const prices = readOfferPrices(offer);
    const b2b = readBusinessPrice(offers, marketplaceId);
    const flags: string[] = [];
    if (!offer) flags.push("sin_oferta_ALL");
    else if (prices.price == null) flags.push("sin_precio_normal");
    if (prices.price != null && prices.max != null && prices.max < prices.price) flags.push("max_menor_que_precio");
    if (prices.price != null && prices.min != null && prices.min > prices.price) flags.push("min_mayor_que_precio");
    if (b2b != null && prices.min != null && prices.min > b2b) flags.push("min_mayor_que_b2b");
    const end = offer?.our_price?.[0]?.schedule?.[0]?.end_at;
    if (end && Date.parse(end) <= Date.now()) flags.push("oferta_vencida");
    return { prices, b2b, flags, productType: listing?.summaries?.[0]?.productType ?? "" };
  } catch {
    return { prices: { price: null, sale: null, min: null, max: null }, b2b: null, flags: ["sin_detalle_precio"], productType: "" };
  }
}

async function main() {
  const universe = esFbaListingsFromCatalog(fs.readFileSync(CATALOG, "utf-8"))
    .filter((l) => !ONLY_SKUS.size || ONLY_SKUS.has(l.sku))
    .sort((a, b) => a.sku.localeCompare(b.sku));
  if (!universe.length) throw new Error("Sin listings FBA en el catálogo");

  const rows: Row[] = [];
  const stockByCountry: Record<string, Map<string, number>> = {};
  const summary: Record<string, Record<string, number>> = {};
  const errorCount: Record<string, Map<string, number>> = {};

  for (const code of COUNTRIES) {
    const mid = EU_MARKETPLACES[code].id;
    summary[code] = { total: 0, comprable: 0, discoverable: 0, no_existe: 0, no_comprable: 0, con_stock_no_comprable: 0, sin_stock: 0 };
    errorCount[code] = new Map();
    try {
      stockByCountry[code] = await fbaStock(mid);
    } catch (e) {
      console.error(`[${code}] inventario FBA no disponible: ${String(e).slice(0, 200)}`);
      stockByCountry[code] = new Map();
    }
    const found = new Set<string>();
    process.stderr.write(`[${code}] escaneando ${universe.length} SKU…\n`);

    for (let i = 0; i < universe.length; i += PAGE) {
      const batch = universe.slice(i, i + PAGE);
      const page = await searchBatch(mid, batch.map((b) => b.sku));
      const bySku = new Map((page.items ?? []).map((it) => [it.sku, it]));
      for (const item of batch) {
        const sku = item.sku;
        const hit = bySku.get(sku);
        const s = summary[code];
        s.total += 1;
        const stock = stockByCountry[code].get(sku) ?? 0;
        if (!hit) {
          s.no_existe += 1;
          if (stock) s.con_stock_no_comprable += 1;
          rows.push({ sku, asin: item.asin, titulo: "", pais: code, existe: false, estado: "NO EXISTE", comprable: false, stock_fba: stock, precio: null, oferta: null, min: null, max: null, b2b: null, errores: [], flags: ["no_existe"], detalle: "" });
          continue;
        }
        found.add(sku);
        const sum = hit.summaries?.[0];
        const status = sum?.status ?? [];
        const comprable = status.includes("BUYABLE");
        const errors = (hit.issues ?? []).filter((i) => i.severity === "ERROR");
        for (const e of errors) errorCount[code].set(e.code, (errorCount[code].get(e.code) ?? 0) + 1);
        if (comprable) s.comprable += 1;
        else {
          s.no_comprable += 1;
          if (status.includes("DISCOVERABLE")) s.discoverable += 1;
          if (stock) s.con_stock_no_comprable += 1;
        }
        if (!stock) s.sin_stock += 1;
        let precio: number | null = null, oferta: number | null = null, min: number | null = null, max: number | null = null, b2b: number | null = null;
        let flags: string[] = [];
        if (!comprable) {
          const detail = await priceDetail(sku, mid);
          precio = detail.prices.price; oferta = detail.prices.sale; min = detail.prices.min; max = detail.prices.max; b2b = detail.b2b;
          flags = detail.flags;
        }
        rows.push({
          sku,
          asin: sum?.asin ?? item.asin,
          titulo: sum?.itemName ?? "",
          pais: code,
          existe: true,
          estado: status.join(" ") || "SIN ESTADO",
          comprable,
          stock_fba: stock,
          precio,
          oferta,
          min,
          max,
          b2b,
          errores: [...new Set(errors.map((e) => e.code))],
          flags,
          detalle: errors.map((e) => `${e.code}: ${e.message}`).join(" | ").slice(0, 500),
        });
      }
      if ((i / PAGE) % 10 === 0) process.stderr.write(`  ${Math.min(i + PAGE, universe.length)}/${universe.length}\n`);
    }
  }

  const header = "SKU;ASIN;Titulo;Pais;Existe;Estado;Comprable;StockFBA;Precio;Oferta;Min;Max;B2B;Errores;Flags;Detalle";
  const lines = [header];
  for (const r of rows) {
    lines.push([r.sku, r.asin, (r.titulo || "").replace(/;/g, ","), r.pais, r.existe ? "Si" : "NO", r.estado, r.comprable ? "Si" : "NO", String(r.stock_fba), r.precio ?? "", r.oferta ?? "", r.min ?? "", r.max ?? "", r.b2b ?? "", r.errores.join(" "), r.flags.join(" "), r.detalle.replace(/;/g, ",")].join(";"));
  }
  fs.writeFileSync(OUT, `\uFEFF${lines.join("\n")}\n`, "utf-8");

  const jsonOut = OUT.replace(/\.csv$/, ".json");
  fs.writeFileSync(jsonOut, JSON.stringify({ at: new Date().toISOString(), catalog: CATALOG, universo: universe.length, summary, errors: Object.fromEntries(Object.entries(errorCount).map(([k, v]) => [k, Object.fromEntries([...v.entries()].sort((a, b) => b[1] - a[1]))])), rows }, null, 1), "utf-8");

  console.log(`\nEscáner FBA multui-país · ${universe.length} SKU · países ${COUNTRIES.join("/")}`);
  for (const code of COUNTRIES) {
    console.log(`\n${code}:`, JSON.stringify(summary[code]));
    console.log(`  errores:`, JSON.stringify(Object.fromEntries([...errorCount[code].entries()].sort((a, b) => b[1] - a[1]).slice(0, 15))));
  }
  console.log(`\nCSV:  ${OUT}\nJSON: ${jsonOut}`);
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });

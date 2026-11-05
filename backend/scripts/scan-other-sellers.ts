/**
 * Escáner de terceros (“hijackers”) en el catálogo propio.
 *
 * Recorre los ASIN del catálogo de un marketplace y responde a una única pregunta:
 * ¿en cuál de mis listings hay ofertas de otro vendedor que no sea yo?
 *
 * Solo lee. Usa Product Pricing API en dos pasadas para no gastar cuota de más:
 *   1) `getCompetitivePricing` (20 ASINs por llamada, 0,5 req/s) → descarta los ASIN
 *      que solo tienen mi oferta y deja como candidatos los que tienen más de una
 *      o cuyo Buy Box no es mío (posible oferta mía suprimida + tercero vendiendo).
 *   2) `getItemOffersBatch` (20 ASINs por llamada, 0,1 req/s) solo sobre los
 *      candidatos → devuelve el `SellerId` real de cada oferta, que es lo único
 *      que permite separar “tengo 2 SKU en el mismo ASIN” de “me han secuestrado
 *      la ficha”.
 *
 * Uso:
 *   npm run scan:other-sellers -- [opciones]
 *
 * Opciones:
 *   --marketplace=ES     Marketplace a escanear (ES por defecto; DE, FR, IT, UK, NL…)
 *   --scope=active|all   Solo listings Active (por defecto) o todo el catálogo
 *   --limit=N            Corta el escaneo a los N primeros ASIN (pruebas)
 *   --asins=A,B,C        Escanea exactamente esos ASIN (ignora el catálogo)
 *   --from=fichero.csv   Catálogo alternativo (por defecto catalogo_completo.csv)
 *   --out=directorio     Carpeta de salida (por defecto la raíz del repo)
 *   --workers=N          Llamadas en paralelo (por defecto 2; el rate limiter manda)
 *   --rate-a=N           Tokens/s de la pasada 1 (por defecto el límite publicado, 0,5)
 *   --rate-b=N           Tokens/s de la pasada 2 (por defecto el límite publicado, 0,1)
 *
 * Salidas (en `--out`): `otros_vendedores_<MP>_<fecha>.csv` y `.json`.
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { getCompetitivePricing, getItemOffersBatch } from "../src/spapi/endpoints/productPricing";
import { getCatalogItem } from "../src/spapi/endpoints/catalogItems";
import { searchListingsItems } from "../src/spapi/endpoints/listingsItems";
import { sleep } from "../src/spapi/rateLimiter";

// ---------------------------------------------------------------------------
// Argumentos
// ---------------------------------------------------------------------------

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const MARKETPLACE = arg("marketplace", "ES").toUpperCase();
const SCOPE = arg("scope", "active") === "all" ? "all" : "active";
const LIMIT = Number(arg("limit", "0")) || 0;
const ONLY_ASINS = arg("asins")
  .split(",")
  .map((a) => a.trim().toUpperCase())
  .filter(Boolean);
const FROM = arg("from", "catalogo_completo.csv");
/** Si se indica, solo se devuelven los ASIN cuya marca declarada coincida (p. ej. "ROCKING GIFTS"). */
const BRAND = arg("brand", "").trim();
const WORKERS = Math.max(1, Number(arg("workers", "2")) || 2);
const RATE_A = Number(arg("rate-a", "0")) || undefined;
const RATE_B = Number(arg("rate-b", "0")) || undefined;

const marketplace = EU_MARKETPLACES[MARKETPLACE];
if (!marketplace) throw new Error(`Marketplace no soportado: ${MARKETPLACE}`);

const repoRoot = [path.resolve(process.cwd(), ".."), process.cwd()].find((dir) =>
  fs.existsSync(path.join(dir, "catalogo_completo.csv"))
) ?? path.resolve(process.cwd(), "..");
const OUT_DIR = path.resolve(arg("out", repoRoot));

const MARKETPLACE_DOMAINS: Record<string, string> = {
  ES: "www.amazon.es",
  DE: "www.amazon.de",
  FR: "www.amazon.fr",
  IT: "www.amazon.it",
  UK: "www.amazon.co.uk",
  NL: "www.amazon.nl",
  PL: "www.amazon.pl",
  SE: "www.amazon.se",
  BE: "www.amazon.com.be",
};

/** IDs de Amazon Retail en cada marketplace: no son “un tercero” en el sentido de la pregunta. */const AMAZON_RETAIL_SELLER_IDS = new Set([
  "A1AT7YVPFBWXBL", // amazon.es
  "A3JWKAKR8XB7XF", // amazon.de
  "A1X6FK5RDHNB96", // amazon.fr
  "A11IL2PNWYJU7H", // amazon.it
  "A3P5ROKL5A1OLE", // amazon.co.uk
  "ATVPDKIKX0DER", // amazon.com
]);

// ---------------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------------

interface CatalogItem {
  asin: string;
  sku: string;
  name: string;
  status: string;
  stock: number;
  channel: string;
  price: number | null;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === ";" && !quoted) {
      out.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  out.push(current);
  return out;
}

function loadCatalog(): CatalogItem[] {
  if (ONLY_ASINS.length) {
    return ONLY_ASINS.map((asin) => ({ asin, sku: asin, name: asin, status: "?", stock: 0, channel: "?", price: null }));
  }

  const file = path.isAbsolute(FROM) ? FROM : path.join(repoRoot, FROM);
  if (!fs.existsSync(file)) throw new Error(`No encuentro el catálogo ${file}`);

  const lines = fs.readFileSync(file, "utf-8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const header = splitCsvLine(lines[0]);
  const col = (name: string) => header.indexOf(name);
  const idx = {
    asin: col("asin1"),
    sku: col("seller-sku"),
    name: col("item-name"),
    status: col("status"),
    qty: col("quantity"),
    channel: col("fulfillment-channel"),
    price: col("price"),
  };
  if (idx.asin < 0) throw new Error(`El catálogo ${file} no tiene columna asin1`);

  // Un ASIN puede tener varias filas (varios SKU). Se queda la mejor: Active primero,
  // luego la de más stock, para que el listing representado sea el que de verdad se vende.
  const byAsin = new Map<string, CatalogItem>();
  for (const line of lines.slice(1)) {
    const parts = splitCsvLine(line);
    const asin = (parts[idx.asin] ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9]{10}$/.test(asin)) continue;
    const status = (parts[idx.status] ?? "").trim();
    if (SCOPE === "active" && status !== "Active") continue;

    const stock = Number.parseInt(parts[idx.qty] ?? "", 10) || 0;
    const channel = (parts[idx.channel] ?? "").trim();
    const price = Number.parseFloat((parts[idx.price] ?? "").replace(",", ".")) || null;
    const item: CatalogItem = {
      asin,
      sku: (parts[idx.sku] ?? "").trim(),
      name: (parts[idx.name] ?? "").trim(),
      status,
      stock,
      channel,
      price,
    };

    const previous = byAsin.get(asin);
    if (!previous) {
      byAsin.set(asin, item);
      continue;
    }
    const score = (i: CatalogItem) => (i.status === "Active" ? 1_000_000 : 0) + i.stock;
    if (score(item) > score(previous)) byAsin.set(asin, item);
  }

  const items = [...byAsin.values()].sort((a, b) => {
    if (a.status !== b.status) return a.status === "Active" ? -1 : 1;
    return b.stock - a.stock;
  });
  return LIMIT > 0 ? items.slice(0, LIMIT) : items;
}

// ---------------------------------------------------------------------------
// Modelo de resultados
// ---------------------------------------------------------------------------

interface ParsedOffer {
  sellerId: string;
  isMine: boolean;
  isAmazon: boolean;
  price: number | null;
  shipping: number | null;
  total: number | null;
  fba: boolean;
  buyBoxWinner: boolean;
  shipsFromCountry: string | null;
  feedbackCount: number | null;
  positiveRating: number | null;
  subCondition: string | null;
}

interface HijackRow {
  asin: string;
  sku: string;
  name: string;
  brand: string;
  brandDeclared: string;
  listingStatus: string;
  stock: number;
  channel: string;
  myOffer: boolean;
  myPrice: number | null;
  others: number;
  othersHuman: number;
  otherSellerIds: string[];
  amazonOnListing: boolean;
  buyBox: "MIO" | "TERCERO" | "AMAZON" | "—";
  buyBoxSellerId: string | null;
  cheapestOtherPrice: number | null;
  hasFbaCompetitor: boolean;
  offers: ParsedOffer[];
}

const money = (value: unknown): number | null => {
  const amount = Number((value as Record<string, unknown> | undefined)?.Amount);
  return Number.isFinite(amount) ? Number(amount.toFixed(2)) : null;
};

function parseOffers(payload: Record<string, unknown> | undefined): ParsedOffer[] {
  const raw = (payload?.Offers as Array<Record<string, unknown>> | undefined) ?? [];
  return raw.map((offer) => {
    const sellerId = String(offer.SellerId ?? "").trim();
    const price = money(offer.ListingPrice);
    const shipping = money(offer.Shipping);
    const feedback = (offer.SellerFeedbackRating as Record<string, unknown> | undefined) ?? {};
    const shipsFrom = (offer.ShipsFrom as Record<string, unknown> | undefined) ?? {};
    return {
      sellerId,
      isMine: sellerId === env.sellerId,
      isAmazon: AMAZON_RETAIL_SELLER_IDS.has(sellerId),
      price,
      shipping,
      total: price !== null ? Number((price + (shipping ?? 0)).toFixed(2)) : null,
      fba: Boolean(offer.IsFulfilledByAmazon ?? (offer.FulfillmentChannel === "AMAZON")),
      buyBoxWinner: Boolean(offer.IsBuyBoxWinner),
      shipsFromCountry: shipsFrom.Country ? String(shipsFrom.Country) : null,
      feedbackCount: Number.isFinite(Number(feedback.FeedbackCount)) ? Number(feedback.FeedbackCount) : null,
      positiveRating: Number.isFinite(Number(feedback.PositiveFeedbackRating)) ? Number(feedback.PositiveFeedbackRating) : null,
      subCondition: offer.SubCondition ? String(offer.SubCondition) : null,
    };
  });
}

// ---------------------------------------------------------------------------
// Pasada 1: ¿merece la pena mirar este ASIN?
// ---------------------------------------------------------------------------

interface ScreenResult {
  offers: number;
  ownsBuyBox: boolean | null;
  found: boolean;
}

async function screenChunk(asins: string[]): Promise<Map<string, ScreenResult>> {
  const result = new Map<string, ScreenResult>();
  const response = await getCompetitivePricing(client, {
    marketplaceId: marketplace.id,
    asins,
    ...(RATE_A ? { rateLimit: { rate: RATE_A, burst: 1 } } : {}),
  });

  for (const item of (response.payload ?? []) as Array<Record<string, unknown>>) {
    const asin = String(item.ASIN ?? "").toUpperCase();
    if (!asin) continue;
    const product = (item.Product as Record<string, unknown> | undefined) ?? {};
    const competitive = (product.CompetitivePricing as Record<string, unknown> | undefined) ?? {};
    const counts = (competitive.NumberOfOfferListings as Array<Record<string, unknown>> | undefined) ?? [];
    const prices = (competitive.CompetitivePrices as Array<Record<string, unknown>> | undefined) ?? [];

    let offers = 0;
    for (const entry of counts) {
      const condition = String(entry.condition ?? "").toLowerCase();
      if (condition !== "new" && condition !== "any") continue;
      offers = Math.max(offers, Number(entry.Count) || 0);
    }
    const buyBoxEntry = prices.find((p) => String(p.condition ?? "").toLowerCase() === "new") ?? prices[0];
    const ownsBuyBox = buyBoxEntry ? Boolean(buyBoxEntry.belongsToRequester) : null;
    result.set(asin, { offers, ownsBuyBox, found: true });
  }
  return result;
}

// ---------------------------------------------------------------------------
// Pasada 2: ¿quién está colgado del ASIN?
// ---------------------------------------------------------------------------

async function inspectChunk(asins: string[]): Promise<Map<string, ParsedOffer[]>> {
  const result = new Map<string, ParsedOffer[]>();
  const response = await getItemOffersBatch(client, {
    marketplaceId: marketplace.id,
    requests: asins.map((asin) => ({ asin })),
    ...(RATE_B ? { rateLimit: { rate: RATE_B, burst: 1 } } : {}),
  });

  response.responses?.forEach((entry, index) => {
    const payload = entry.body?.payload as Record<string, unknown> | undefined;
    const asin = String(payload?.ASIN ?? asins[index] ?? "").toUpperCase();
    if (!asin) return;
    result.set(asin, parseOffers(payload));
  });
  return result;
}

// ---------------------------------------------------------------------------
// Marca declarada en la ficha (Listings Items, atributo `brand`)
// ---------------------------------------------------------------------------

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

function brandMatches(declared: string, wanted: string): boolean {
  if (!wanted) return true;
  const haystack = normalize(declared);
  const needle = normalize(wanted);
  return Boolean(needle) && haystack.includes(needle);
}

/** Lee marca, SKU y título de cada listing propio (20 ASIN por llamada, 5 req/s). */
interface ListingMeta {
  brand: string;
  sku: string;
  name: string;
}

async function resolveListingMeta(asins: string[]): Promise<Map<string, ListingMeta>> {
  const meta = new Map<string, ListingMeta>();
  for (const batch of chunks(asins, 20)) {
    try {
      const page = await searchListingsItems(client, {
        sellerId: env.sellerId,
        marketplaceId: marketplace.id,
        includedData: ["summaries", "attributes"],
        identifiers: batch,
        identifiersType: "ASIN",
        pageSize: 20,
      });
      for (const item of page.items ?? []) {
        const summary = item.summaries?.[0];
        const asin = String(summary?.asin ?? "").toUpperCase();
        if (!asin) continue;
        const entries = (item.attributes?.brand as Array<{ value?: unknown; marketplace_id?: string }> | undefined) ?? [];
        const chosen =
          entries.find((entry) => entry.marketplace_id === marketplace.id)?.value ??
          entries[0]?.value ??
          "";
        meta.set(asin, {
          brand: String(chosen ?? "").trim(),
          sku: item.sku ?? "",
          name: summary?.itemName ?? "",
        });
      }
    } catch (error) {
      console.warn(`  aviso: no se pudo leer la ficha de ${batch.length} ASIN (${String(error).slice(0, 120)})`);
    }
    await sleep(220);
  }
  return meta;
}

// ---------------------------------------------------------------------------
// Marca visible en la ficha (Catalog Items): es la que ve el comprador
// ---------------------------------------------------------------------------

async function resolveCatalogBrands(asins: string[]): Promise<Map<string, string>> {
  const brands = new Map<string, string>();
  await runPool(chunks(asins, 5), async (batch) => {
    for (const asin of batch) {
      try {
        const item = await getCatalogItem(client, { asin, marketplaceIds: [marketplace.id], includedData: ["summaries"] });
        const summary = item.summaries?.find((s) => s.marketplaceId === marketplace.id) ?? item.summaries?.[0];
        const brand = summary?.brand?.trim();
        if (brand) brands.set(asin, brand);
      } catch (error) {
        console.warn(`  aviso: el catálogo no devolvió marca para ${asin} (${String(error).slice(0, 100)})`);
      }
    }
    return true;
  });
  return brands;
}

// ---------------------------------------------------------------------------
// Orquestación
// ---------------------------------------------------------------------------

const client = new SpApiClient({ credentials: env.spApi });

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Lanza `chunk` con como mucho `WORKERS` llamadas simultáneas. */
async function runPool<T, R>(batches: T[][], worker: (batch: T[]) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(batches.length);
  let next = 0;
  const run = async () => {
    for (;;) {
      const index = next++;
      if (index >= batches.length) return;
      results[index] = await worker(batches[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(WORKERS, batches.length) }, run));
  return results;
}

const startedAt = Date.now();
const formatDuration = (ms: number) => {
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes ? `${minutes} min ${seconds} s` : `${seconds} s`;
};
const progress = (done: number, total: number, label: string) => {
  const elapsed = Date.now() - startedAt;
  const perItem = elapsed / Math.max(done, 1);
  const remaining = perItem * (total - done);
  console.log(
    `  ${label} ${done}/${total} (${Math.round((done / total) * 100)} %) · ${formatDuration(elapsed)} transcurridos · ~${formatDuration(remaining)} restantes`
  );
};

async function main() {
  const catalog = loadCatalog();
  if (!catalog.length) throw new Error("El catálogo no tiene ASIN que escanear");

  const byAsin = new Map(catalog.map((item) => [item.asin, item]));
  const asins = [...byAsin.keys()];

  console.log(`Escaneo de terceros · ${MARKETPLACE} (${marketplace.id}) · ${asins.length} ASIN · scope=${SCOPE} · vendedor=${env.sellerId}`);
  console.log(`Catálogo: ${ONLY_ASINS.length ? "--asins" : FROM} · salida: ${OUT_DIR}\n`);

  // Pasada 1
  const screenBatches = chunks(asins, 20);
  let screened = 0;
  const candidates: string[] = [];
  let withoutOffers = 0;
  const failedAsins: string[] = [];

  const screenResults = await runPool(screenBatches, async (batch) => {
    let result: Map<string, ScreenResult>;
    try {
      result = await screenChunk(batch);
    } catch (error) {
      console.warn(`  aviso: fallo al consultar ${batch.length} ASIN (${String(error).slice(0, 120)})`);
      result = new Map();
      failedAsins.push(...batch);
    }
    screened += batch.length;
    if (screened % 400 < 20) progress(screened, asins.length, "pasada 1");
    return { batch, result };
  });

  for (const { batch, result } of screenResults) {
    for (const asin of batch) {
      const info = result.get(asin);
      if (!info || !info.found) continue;
      if (info.offers === 0) {
        withoutOffers += 1;
        continue;
      }
      // Más de una oferta, o una sola que no es mía (mi oferta suprimida y otro vendiendo).
      if (info.offers > 1 || info.ownsBuyBox === false) candidates.push(asin);
    }
  }

  console.log(
    `\nPasada 1 terminada: ${candidates.length} ASIN con más de una oferta o Buy Box ajeno de ${asins.length} (${withoutOffers} sin ninguna oferta).\n`
  );
  if (failedAsins.length) {
    console.warn(`Aviso: ${failedAsins.length} ASIN no se pudieron consultar (cuota). Se guardan para repetir el escaneo.\n`);
  }

  // Pasada 2
  const inspectBatches = chunks(candidates, 20);
  let inspected = 0;
  const rows: HijackRow[] = [];

  const inspectResults = await runPool(inspectBatches, async (batch) => {
    let result: Map<string, ParsedOffer[]>;
    try {
      result = await inspectChunk(batch);
    } catch (error) {
      console.warn(`  aviso: fallo al inspeccionar ${batch.length} ASIN (${String(error).slice(0, 120)})`);
      result = new Map();
    }
    inspected += batch.length;
    if (inspected % 200 < 20) progress(inspected, candidates.length, "pasada 2");
    return { batch, result };
  });

  for (const { batch, result } of inspectResults) {
    for (const asin of batch) {
      const offers = result.get(asin);
      if (!offers || !offers.length) continue;
      const item = byAsin.get(asin);
      const mine = offers.filter((o) => o.isMine);
      const otherSellers = offers.filter((o) => !o.isMine && !o.isAmazon);
      const amazon = offers.filter((o) => o.isAmazon);
      const others = [...otherSellers, ...amazon];
      if (!others.length) continue;

      const buyBoxOffer = offers.find((o) => o.buyBoxWinner);
      const buyBox = !buyBoxOffer
        ? "—"
        : buyBoxOffer.isMine
          ? "MIO"
          : buyBoxOffer.isAmazon
            ? "AMAZON"
            : "TERCERO";
      const otherPrices = otherSellers.map((o) => o.total).filter((p): p is number => p !== null);

      rows.push({
        asin,
        sku: item?.sku ?? "",
        name: item?.name ?? "",
        brand: "",
        brandDeclared: "",
        listingStatus: item?.status ?? "",
        stock: item?.stock ?? 0,
        channel: item?.channel ?? "",
        myOffer: mine.length > 0,
        myPrice: mine.length ? Math.min(...mine.map((o) => o.total ?? Number.POSITIVE_INFINITY)) : null,
        others: others.length,
        othersHuman: otherSellers.length,
        otherSellerIds: [
          ...new Set(otherSellers.map((o) => o.sellerId).filter(Boolean)),
        ],
        amazonOnListing: amazon.length > 0,
        buyBox,
        buyBoxSellerId: buyBoxOffer?.sellerId ?? null,
        cheapestOtherPrice: otherPrices.length ? Math.min(...otherPrices) : null,
        hasFbaCompetitor: otherSellers.some((o) => o.fba),
        offers,
      });
    }
  }

  // Orden: primero donde el tercero tiene el Buy Box, luego donde no tengo oferta.
  rows.sort((a, b) => {
    const score = (r: HijackRow) => (r.buyBox === "TERCERO" ? 2 : 0) + (r.myOffer ? 0 : 1);
    return score(b) - score(a) || b.stock - a.stock;
  });

  // Marca declarada en la ficha: es lo que permite responder "solo mi marca registrada"
  // sin depender del nombre del producto ni del SKU.
  if (rows.length) {
    const meta = await resolveListingMeta(rows.map((row) => row.asin));
    const catalogBrands = await resolveCatalogBrands(rows.map((row) => row.asin));
    for (const row of rows) {
      const entry = meta.get(row.asin);
      if (entry) {
        row.brandDeclared = entry.brand;
        // En modo --asins no hay catálogo del que sacar SKU ni nombre: los pone la ficha.
        if (entry.sku) row.sku = entry.sku;
        if (entry.name) row.name = entry.name;
      }
      // La marca del catálogo manda: es la que se ve en la ficha. Si el atributo del
      // listing está vacío o es basura ("0"), se usa esa; y al revés si falta la primera.
      row.brand = catalogBrands.get(row.asin) || row.brandDeclared;
    }
  }
  const affected = BRAND ? rows.filter((row) => brandMatches(row.brand, BRAND)) : rows;
  if (BRAND) {
    console.log(`Filtro de marca "${BRAND}": ${affected.length} de ${rows.length} ASIN afectados.\n`);
  }

  const result = writeReports(affected, asins.length, candidates.length, failedAsins);
  printSummary(affected, result);
}

// ---------------------------------------------------------------------------
// Salidas
// ---------------------------------------------------------------------------

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function writeReports(rows: HijackRow[], scanned: number, candidates: number, failedAsins: string[] = []) {
  const date = new Date().toISOString().slice(0, 10);
  const brandSlug = BRAND ? `_${normalize(BRAND).toLowerCase().replace(/\s+/g, "-")}` : "";
  const base = path.join(OUT_DIR, `otros_vendedores_${MARKETPLACE}_${date}${brandSlug}`);

  const headers = [
    "ASIN",
    "SKU",
    "Nombre",
    "Marca",
    "Marca declarada en el listing",
    "Estado listing",
    "Stock",
    "Canal",
    "Tengo oferta",
    "Mi precio",
    "Otros vendedores",
    "Terceros (sin Amazon)",
    "IDs terceros",
    "Amazon en la ficha",
    "Buy Box",
    "ID Buy Box",
    "Precio más bajo tercero",
    "Competidor FBA",
    "URL",
  ];
  const lines = [headers.join(";")];
  for (const row of rows) {
    lines.push(
      [
        row.asin,
        row.sku,
        row.name,
        row.brand,
        row.brandDeclared,
        row.listingStatus,
        row.stock,
        row.channel,
        row.myOffer ? "Sí" : "NO",
        row.myPrice ?? "",
        row.others,
        row.othersHuman,
        row.otherSellerIds.join(" "),
        row.amazonOnListing ? "Sí" : "",
        row.buyBox,
        row.buyBoxSellerId ?? "",
        row.cheapestOtherPrice ?? "",
        row.hasFbaCompetitor ? "Sí" : "",
        `https://${MARKETPLACE_DOMAINS[MARKETPLACE] ?? "www.amazon.es"}/dp/${row.asin}`,
      ]
        .map(csvCell)
        .join(";")
    );
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(`${base}.csv`, `\uFEFF${lines.join("\n")}\n`, "utf-8");

  const detail = {
    generatedAt: new Date().toISOString(),
    marketplace: MARKETPLACE,
    marketplaceId: marketplace.id,
    sellerId: env.sellerId,
    scope: SCOPE,
    brandFilter: BRAND || null,
    scannedAsins: scanned,
    candidateAsins: candidates,
    failedAsins,
    hijackedAsins: rows.length,
    asins: rows.map((row) => ({
      asin: row.asin,
      sku: row.sku,
      name: row.name,
      brand: row.brand,
      brandDeclared: row.brandDeclared,
      listingStatus: row.listingStatus,
      stock: row.stock,
      channel: row.channel,
      myOffer: row.myOffer,
      myPrice: row.myPrice,
      buyBox: row.buyBox,
      buyBoxSellerId: row.buyBoxSellerId,
      otherSellerIds: row.otherSellerIds,
      amazonOnListing: row.amazonOnListing,
      cheapestOtherPrice: row.cheapestOtherPrice,
      hasFbaCompetitor: row.hasFbaCompetitor,
      offers: row.offers,
    })),
  };
  fs.writeFileSync(`${base}.json`, JSON.stringify(detail, null, 2), "utf-8");
  if (failedAsins.length) {
    fs.writeFileSync(`${base}_pendientes.txt`, `${failedAsins.join("\n")}\n`, "utf-8");
  }
  return { base, csv: `${base}.csv`, json: `${base}.json`, detail };
}

function printSummary(rows: HijackRow[], report: ReturnType<typeof writeReports>) {
  const withOtherSeller = rows.filter((r) => r.othersHuman > 0);
  const amazonOnly = rows.filter((r) => r.othersHuman === 0 && r.amazonOnListing);
  const withoutMyOffer = rows.filter((r) => !r.myOffer);
  const buyBoxLost = rows.filter((r) => r.buyBox === "TERCERO");

  const perSeller = new Map<string, { asins: number; fba: number; buyBox: number }>();
  for (const row of rows) {
    for (const id of row.otherSellerIds) {
      const entry = perSeller.get(id) ?? { asins: 0, fba: 0, buyBox: 0 };
      entry.asins += 1;
      if (row.offers.some((o) => o.sellerId === id && o.fba)) entry.fba += 1;
      if (row.buyBoxSellerId === id) entry.buyBox += 1;
      perSeller.set(id, entry);
    }
  }

  console.log("\n================ RESULTADO ================");
  console.log(`ASIN escaneados:            ${report.detail.scannedAsins}`);
  console.log(`Candidatos (pasada 1):      ${report.detail.candidateAsins}`);
  console.log(`ASIN con tercero vendiendo: ${withOtherSeller.length}`);
  console.log(`  · de ellos, con Buy Box del tercero: ${buyBoxLost.length}`);
  console.log(`  · sin mi oferta en la ficha:         ${withoutMyOffer.length}`);
  console.log(`ASIN solo con Amazon dentro: ${amazonOnly.length}`);
  console.log(`Vendedores distintos:       ${perSeller.size}`);

  if (perSeller.size) {
    console.log("\nVendedores por número de ASIN afectados:");
    [...perSeller.entries()]
      .sort((a, b) => b[1].asins - a[1].asins)
      .slice(0, 25)
      .forEach(([id, entry]) => {
        console.log(
          `  ${id}  ${String(entry.asins).padStart(4)} ASIN` +
            (entry.buyBox ? ` · ${entry.buyBox} con Buy Box` : "") +
            (entry.fba ? ` · ${entry.fba} en FBA` : "")
        );
      });
  }

  if (withOtherSeller.length) {
    console.log("\nASIN afectados (ASIN · SKU · marca · terceros · Buy Box · mi precio / más bajo tercero):");
    for (const row of withOtherSeller) {
      console.log(
        `  ${row.asin} · ${row.sku || "—"} · ${row.brand || "marca sin declarar"} · ${row.othersHuman} tercero(s)${row.amazonOnListing ? " + Amazon" : ""} · BuyBox ${row.buyBox}` +
          ` · ${row.myPrice ?? "—"} € / ${row.cheapestOtherPrice ?? "—"} €`
      );
    }
  }

  console.log(`\nCSV:  ${report.csv}`);
  console.log(`JSON: ${report.json}`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

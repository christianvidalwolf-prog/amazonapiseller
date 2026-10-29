/**
 * Auditoría de contenido por país: qué listings ACTIVOS no tienen bullet points
 * y/o descripción de producto en cada marketplace.
 *
 * SOLO LEE: no escribe nada en Amazon (ni precios, ni stock, ni contenido).
 *
 * Dos modos:
 *   MODE=ids (por defecto) — barre el catálogo por lotes de 20 SKUs con
 *     `searchListingsItems?identifiers=…&identifiersType=SKU`. Es la única forma
 *     de cubrir TODOS los listings: el listado sin filtro se corta a 1.000 items.
 *   MODE=search — paginación normal del listado (rápida, pero topada a 1.000).
 *
 * Uso:
 *   npm run listing:audit-content                       # ES,DE,FR,IT en modo ids
 *   COUNTRIES=ES,DE,FR,IT,UK,NL,PL,BE npm run listing:audit-content
 *   MODE=search COUNTRIES=ES MAX_PAGES=2 npm run listing:audit-content
 *   SKUS_FILE=../catalogo_completo.csv ONLY_ACTIVE_UNIVERSE=1 …
 *
 * Salida (gitignored, en backend/data/listing-content-audit/<fecha>/):
 *   <CC>.json        detalle por SKU
 *   <CC>.csv         una fila por SKU (para Excel)
 *   <CC>-gaps.txt    SKUs activos con contenido incompleto
 *   summary.json     resumen por país
 *
 * Runbook: docs/runbooks/listings-inactivos.md
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import {
  searchListingsItems,
  type ListingsSearchAttributeValue,
  type ListingsSearchItem,
} from "../src/spapi/endpoints/listingsItems";

/** Estados que consideramos "listing activo" (visible y/o comprable). */
const ACTIVE_STATUSES = new Set(["BUYABLE", "DISCOVERABLE"]);

/** Amazon devuelve como máximo 20 items por página y 20 identificadores por consulta. */
const PAGE_SIZE = 20;
const ID_CHUNK = 20;

const countries = (process.env.COUNTRIES ?? "ES,DE,FR,IT")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter(Boolean);
const mode = (process.env.MODE ?? "ids").toLowerCase() as "ids" | "search";
const maxPages = Number(process.env.MAX_PAGES ?? "0") || Infinity;
const maxSkus = Number(process.env.MAX_SKUS ?? "0") || Infinity;
const skusFile = process.env.SKUS_FILE ?? "../catalogo_completo.csv";
const onlyActiveUniverse = (process.env.ONLY_ACTIVE_UNIVERSE ?? "1") !== "0";
const outDir = path.resolve(
  process.cwd(),
  process.env.OUT_DIR ?? path.join("data/listing-content-audit", new Date().toISOString().slice(0, 10))
);

const client = new SpApiClient({ credentials: env.spApi });

interface FieldInfo {
  /** Nº de valores no vacíos para el marketplace. */
  count: number;
  /** Idiomas (language_tag) en los que viene el contenido. */
  languages: string[];
  /** Longitud total del texto (solo descripción). */
  chars: number;
}

interface AuditRow {
  country: string;
  marketplaceId: string;
  sku: string;
  asin: string | null;
  productType: string | null;
  itemName: string | null;
  status: string[];
  active: boolean;
  bulletPoints: FieldInfo;
  description: FieldInfo;
  missingBullets: boolean;
  missingDescription: boolean;
}

function textOf(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(textOf).join(" ");
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key of ["value", "text", "name"]) {
      if (typeof obj[key] === "string") return obj[key] as string;
    }
  }
  return "";
}

/**
 * Normaliza un atributo tipo `bullet_point`/`product_description` a sus valores
 * para el marketplace dado. Cada entrada lleva su propio `marketplace_id` y
 * `language_tag`, así que un mismo listing puede traer varios idiomas.
 */
function readField(
  attributes: Record<string, unknown> | undefined,
  key: string,
  marketplaceId: string
): FieldInfo {
  const raw = attributes?.[key];
  if (!Array.isArray(raw)) return { count: 0, languages: [], chars: 0 };

  const languages = new Set<string>();
  let count = 0;
  let chars = 0;

  for (const entry of raw as ListingsSearchAttributeValue[]) {
    const entryMarket = entry?.marketplace_id;
    if (entryMarket && entryMarket !== marketplaceId) continue;
    const text = textOf(entry?.value ?? entry).trim();
    if (!text) continue;
    count += 1;
    chars += text.length;
    if (typeof entry?.language_tag === "string") languages.add(entry.language_tag);
  }

  return { count, languages: [...languages].sort(), chars };
}

function buildRow(item: ListingsSearchItem, country: string, marketplaceId: string): AuditRow {
  const summary =
    item.summaries?.find((s) => s.marketplaceId === marketplaceId) ?? item.summaries?.[0];
  const status = summary?.status ?? [];
  const attributes = item.attributes as Record<string, unknown> | undefined;
  const bulletPoints = readField(attributes, "bullet_point", marketplaceId);
  const description = readField(attributes, "product_description", marketplaceId);

  return {
    country,
    marketplaceId,
    sku: item.sku,
    asin: summary?.asin ?? null,
    productType: summary?.productType ?? null,
    itemName: summary?.itemName ?? null,
    status,
    active: status.some((s) => ACTIVE_STATUSES.has(s)),
    bulletPoints,
    description,
    missingBullets: bulletPoints.count === 0,
    missingDescription: description.count === 0,
  };
}

/** Parser mínimo para el flat file de Amazon (delimitador `;`, campos entre comillas). */
function parseDelimited(text: string, delimiter = ";"): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") field += ch;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Universo de SKUs a comprobar (por defecto los activos del catálogo ES). */
async function loadUniverse(): Promise<string[]> {
  const file = path.resolve(process.cwd(), skusFile);
  const text = (await readFile(file, "utf8")).replace(/^\uFEFF/, "");

  // Lista simple, un SKU por línea.
  if (file.endsWith(".txt")) {
    return [...new Set(text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean))].sort();
  }

  const rows = parseDelimited(text);
  const header = rows.shift() ?? [];
  const skuIdx = header.findIndex((h) => h.trim().toLowerCase() === "seller-sku");
  const statusIdx = header.findIndex((h) => h.trim().toLowerCase() === "status");
  if (skuIdx < 0) throw new Error(`No encuentro la columna seller-sku en ${skusFile}`);

  const seen = new Set<string>();
  for (const row of rows) {
    const sku = (row[skuIdx] ?? "").trim();
    if (!sku) continue;
    if (onlyActiveUniverse && statusIdx >= 0 && (row[statusIdx] ?? "").trim() !== "Active") continue;
    seen.add(sku);
  }
  return [...seen].sort();
}

async function auditCountryBySearch(
  country: string,
  marketplaceId: string
): Promise<{ rows: AuditRow[]; pages: number; truncated: boolean }> {
  const rows: AuditRow[] = [];
  let pageToken: string | undefined;
  let pages = 0;
  let truncated = false;

  for (;;) {
    if (pages >= maxPages) {
      truncated = true;
      break;
    }
    const page = await searchListingsItems(client, {
      sellerId: env.sellerId,
      marketplaceId,
      includedData: ["summaries", "attributes"],
      pageSize: PAGE_SIZE,
      pageToken,
    });
    pages += 1;
    for (const item of page.items ?? []) rows.push(buildRow(item, country, marketplaceId));
    pageToken = page.pagination?.nextToken;
    process.stderr.write(
      `[${country}] página ${pages} · items ${rows.length} · activos ${rows.filter((r) => r.active).length}\n`
    );
    if (!pageToken) break;
  }

  return { rows, pages, truncated };
}

/** Reintenta un lote cuando Amazon devuelve 429 (QuotaExceeded): es transitorio, no fatal. */
async function withThrottleRetry<T>(country: string, chunk: number, fn: () => Promise<T>): Promise<T> {
  const maxAttempts = 8;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      const code = (error as { errors?: Array<{ code?: string }> }).errors?.[0]?.code;
      const throttled = status === 429 || code === "QuotaExceeded";
      if (!throttled || attempt >= maxAttempts) throw error;
      // Espera creciente (5s, 10s, 20s…) para dejar que el resto de procesos libere cuota.
      const delayMs = Math.min(5000 * 2 ** (attempt - 1), 120_000);
      process.stderr.write(
        `[${country}] lote ${chunk + 1}: 429 (intento ${attempt}/${maxAttempts}), espero ${Math.round(delayMs / 1000)}s\n`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function auditCountryByIds(
  country: string,
  marketplaceId: string,
  universe: string[]
): Promise<{ rows: AuditRow[]; pages: number; truncated: boolean }> {
  const skus = universe.slice(0, maxSkus);
  const chunks = Math.ceil(skus.length / ID_CHUNK);
  const partialFile = path.join(outDir, `${country}.partial.json`);

  // START_CHUNK permite retomar una barrida interrumpida sin repetir lotes ya hechos.
  const startChunk = Math.max(0, Number(process.env.START_CHUNK ?? "0") || 0);
  let rows: AuditRow[] = [];
  if (startChunk > 0) {
    try {
      rows = JSON.parse(await readFile(partialFile, "utf8")) as AuditRow[];
      // El log va por stderr (con buffer) y puede quedarse atrás respecto al parcial,
      // así que al retomar podemos repetir algún lote: deduplicamos por SKU.
      rows = [...new Map(rows.map((r) => [r.sku, r])).values()];
      process.stderr.write(`[${country}] retomando en lote ${startChunk + 1} con ${rows.length} filas previas\n`);
    } catch {
      process.stderr.write(`[${country}] sin parcial previo, empiezo de cero\n`);
    }
  }

  for (let c = startChunk; c < chunks; c += 1) {
    if (c >= maxPages) return { rows, pages: c, truncated: true };
    const batch = skus.slice(c * ID_CHUNK, (c + 1) * ID_CHUNK);
    const page = await withThrottleRetry(country, c, () =>
      searchListingsItems(client, {
        sellerId: env.sellerId,
        marketplaceId,
        includedData: ["summaries", "attributes"],
        pageSize: PAGE_SIZE,
        identifiers: batch,
        identifiersType: "SKU",
      })
    );
    for (const item of page.items ?? []) rows.push(buildRow(item, country, marketplaceId));

    // Guardamos el parcial en cada lote: si el proceso muere, se puede retomar sin perder nada.
    await writeFile(partialFile, JSON.stringify(rows));

    if (c % 50 === 0 || c === chunks - 1) {
      const active = rows.filter((r) => r.active).length;
      const gaps = rows.filter((r) => r.active && (r.missingBullets || r.missingDescription)).length;
      process.stderr.write(
        `[${country}] lote ${c + 1}/${chunks} · encontrados ${rows.length} · activos ${active} · con huecos ${gaps}\n`
      );
    }
  }

  return { rows, pages: chunks, truncated: false };
}

function toCsv(rows: AuditRow[]): string {
  const header = [
    "country",
    "sku",
    "asin",
    "product_type",
    "item_name",
    "status",
    "active",
    "bullet_count",
    "bullet_languages",
    "has_description",
    "description_chars",
    "description_languages",
    "missing_bullets",
    "missing_description",
  ];
  const escape = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = rows.map((r) =>
    [
      r.country,
      r.sku,
      r.asin ?? "",
      r.productType ?? "",
      r.itemName ?? "",
      r.status.join("|"),
      r.active ? "si" : "no",
      r.bulletPoints.count,
      r.bulletPoints.languages.join("|"),
      r.description.count > 0 ? "si" : "no",
      r.description.chars,
      r.description.languages.join("|"),
      r.missingBullets ? "si" : "no",
      r.missingDescription ? "si" : "no",
    ]
      .map(escape)
      .join(",")
  );
  return [header.join(","), ...lines].join("\n");
}

function summarize(country: string, rows: AuditRow[], pages: number, truncated: boolean) {
  const active = rows.filter((r) => r.active);
  return {
    country,
    mode,
    pages,
    truncated,
    totalListings: rows.length,
    activeListings: active.length,
    inactiveListings: rows.length - active.length,
    withGaps: active.filter((r) => r.missingBullets || r.missingDescription).length,
    missingBullets: active.filter((r) => r.missingBullets).length,
    missingDescription: active.filter((r) => r.missingDescription).length,
    missingBoth: active.filter((r) => r.missingBullets && r.missingDescription).length,
    withBullets: active.filter((r) => !r.missingBullets).length,
    withDescription: active.filter((r) => !r.missingDescription).length,
    languagesSeen: {
      bullets: [...new Set(active.flatMap((r) => r.bulletPoints.languages))].sort(),
      description: [...new Set(active.flatMap((r) => r.description.languages))].sort(),
    },
  };
}

async function main() {
  if (!countries.length) throw new Error("COUNTRIES vacío");
  await mkdir(outDir, { recursive: true });

  const universe = mode === "ids" ? await loadUniverse() : [];
  if (mode === "ids") {
    console.log(`Universo: ${universe.length} SKUs de ${skusFile} (${onlyActiveUniverse ? "solo activos" : "todos"})`);
  }

  const summaries: ReturnType<typeof summarize>[] = [];

  for (const country of countries) {
    const marketplace = EU_MARKETPLACES[country];
    if (!marketplace) {
      console.log(`\n== ${country}  OMITIDO: marketplace desconocido`);
      continue;
    }
    const marketplaceId = marketplace.id;

    let result: { rows: AuditRow[]; pages: number; truncated: boolean };
    try {
      result =
        mode === "ids"
          ? await auditCountryByIds(country, marketplaceId, universe)
          : await auditCountryBySearch(country, marketplaceId);
    } catch (e) {
      // Un marketplace no registrado en la cuenta devuelve 403 Unauthorized:
      // se anota y se sigue con el resto en vez de abortar la auditoría.
      if (/Unauthorized|Access to requested resource is denied/i.test(String(e))) {
        console.log(`\n== ${country}  OMITIDO: marketplace no autorizado para esta cuenta (403)`);
        continue;
      }
      throw e;
    }

    const { pages, truncated } = result;
    // Red de seguridad: una barrida retomada nunca debe contar un SKU dos veces.
    const rows = [...new Map(result.rows.map((r) => [r.sku, r])).values()];
    const summary = summarize(country, rows, pages, truncated);
    summaries.push(summary);

    await writeFile(path.join(outDir, `${country}.json`), JSON.stringify(rows, null, 2));
    await writeFile(path.join(outDir, `${country}.csv`), toCsv(rows));
    // Un fichero de resumen por país: permite lanzar un proceso por país en paralelo.
    await writeFile(path.join(outDir, `summary-${country}.json`), JSON.stringify(summary, null, 2));

    const gapSkus = rows
      .filter((r) => r.active && (r.missingBullets || r.missingDescription))
      .map((r) => r.sku);
    await writeFile(
      path.join(outDir, `${country}-gaps.txt`),
      gapSkus.join("\n") + (gapSkus.length ? "\n" : "")
    );

    console.log(
      `\n== ${country} (${summary.activeListings} activos de ${summary.totalListings} encontrados)` +
        `\n   sin bullets: ${summary.missingBullets} · sin descripción: ${summary.missingDescription}` +
        ` · ambos: ${summary.missingBoth}` +
        `\n   idiomas bullets: ${summary.languagesSeen.bullets.join(",") || "—"}` +
        ` · descripción: ${summary.languagesSeen.description.join(",") || "—"}`
    );
  }

  console.log(`\nInforme en ${outDir}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  }
);

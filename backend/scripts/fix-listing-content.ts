/**
 * Rellena viñetas y/o descripción que faltan en listings de un marketplace EU,
 * tomando el contenido de España como origen y traduciéndolo al idioma destino.
 *
 * Solo toca `bullet_point` y `product_description`: nunca precios, stock ni imágenes.
 * Por defecto hace VALIDATION_PREVIEW (no publica nada). Para publicar: APPLY=1.
 *
 * Entrada: los `<CC>.json` que genera audit-listing-content.ts.
 *
 * Uso:
 *   npm run listing:fix-content                          # preview de ES,DE,FR,IT
 *   COUNTRIES=DE npm run listing:fix-content             # solo Alemania
 *   COUNTRIES=DE MAX_SKUS=5 npm run listing:fix-content   # prueba con 5 SKUs
 *   COUNTRIES=DE APPLY=1 npm run listing:fix-content      # publicar de verdad
 *   SKUS_FILE=/tmp/universe/DE.txt COUNTRIES=DE ...       # lista explícita
 *
 * Salidas en la carpeta de auditoría:
 *   fix-<CC>.jsonl   una línea por SKU con el resultado
 *   fix-<CC>.json    resumen por país
 */
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import {
  getListingsItem,
  patchListingsItem,
  type ListingsItemPatch,
} from "../src/spapi/endpoints/listingsItems";

interface FieldInfo {
  count: number;
  languages: string[];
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

/** Idioma de destino por marketplace (language_tag de Amazon + código Google Translate). */
const LOCALES: Record<string, { tag: string; google: string }> = {
  ES: { tag: "es_ES", google: "es" },
  DE: { tag: "de_DE", google: "de" },
  FR: { tag: "fr_FR", google: "fr" },
  IT: { tag: "it_IT", google: "it" },
  UK: { tag: "en_GB", google: "en" },
  NL: { tag: "nl_NL", google: "nl" },
  PL: { tag: "pl_PL", google: "pl" },
  SE: { tag: "sv_SE", google: "sv" },
  BE: { tag: "nl_BE", google: "nl" },
};

const countries = (process.env.COUNTRIES ?? "ES,DE,FR,IT")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter((c) => LOCALES[c]);

const apply = (process.env.APPLY ?? "0") === "1";
const maxSkus = Number(process.env.MAX_SKUS ?? "0") || Infinity;
const onlyFields = (process.env.FIELDS ?? "bullets,description")
  .split(",")
  .map((f) => f.trim().toLowerCase())
  .filter(Boolean);
const skusFile = process.env.SKUS_FILE;
const sourceCountry = (process.env.SOURCE_COUNTRY ?? "ES").toUpperCase();

const auditDir = path.resolve(
  process.cwd(),
  process.env.AUDIT_DIR ?? path.join("data/listing-content-audit", new Date().toISOString().slice(0, 10))
);
const cacheDir = path.resolve(process.cwd(), "data/listing-content-audit/_cache");
const sourceCacheFile = path.join(cacheDir, `source-${sourceCountry}.json`);
const translationCacheFile = path.join(cacheDir, "translations.json");

const client = new SpApiClient({ credentials: env.spApi });

type TranslationCache = Record<string, string>;
type SourceCache = Record<string, { bullets: string[]; description: string }>;

function log(msg: string) {
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

/** Extrae el texto de un valor de atributo de Listings Items. */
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

/** Valores de un atributo filtrados por marketplace e idioma, sin vacíos. */
function valuesFor(
  attributes: Record<string, unknown> | undefined,
  attribute: string,
  marketplaceId: string
): string[] {
  const raw = attributes?.[attribute];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      const obj = entry as Record<string, unknown>;
      if (obj.marketplace_id && obj.marketplace_id !== marketplaceId) return "";
      return textOf(obj).trim();
    })
    .filter(Boolean);
}

/**
 * Traduce ES → idioma destino. Google GTX primero y MyMemory de respaldo,
 * con caché en disco para no repetir llamadas entre ejecuciones.
 */
async function translate(text: string, cache: TranslationCache, target: string): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return "";
  const key = `${target}::${clean}`;
  if (cache[key]) return cache[key];

  try {
    const url =
      "https://translate.googleapis.com/translate_a/single?client=gtx&sl=es&dt=t&tl=" +
      encodeURIComponent(target) +
      "&q=" +
      encodeURIComponent(clean);
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const data = (await res.json()) as unknown[];
      const parts = (data?.[0] ?? []) as Array<[string] | null>;
      const out = parts.map((p) => (p && p[0]) || "").join("").trim();
      if (out) {
        cache[key] = out;
        return out;
      }
    }
  } catch {
    // seguimos con el respaldo
  }

  try {
    const url =
      "https://api.mymemory.translated.net/get?langpair=es|" +
      encodeURIComponent(target) +
      "&q=" +
      encodeURIComponent(clean.slice(0, 450));
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const data = (await res.json()) as { responseData?: { translatedText?: string } };
      const out = data.responseData?.translatedText?.trim();
      if (out && !out.startsWith("MYMEMORY WARNING")) {
        cache[key] = out;
        return out;
      }
    }
  } catch {
    // sin traducción
  }

  // Sin traducción: no escribimos texto en español en otro marketplace.
  return null;
}

/** Contenido de origen (ES) por SKU, con caché en disco. */
async function getSourceContent(sku: string, cache: SourceCache): Promise<{ bullets: string[]; description: string }> {
  const cached = cache[sku];
  if (cached) return cached;

  const result: { bullets: string[]; description: string } = { bullets: [], description: "" };
  try {
    const listing = (await getListingsItem(client, {
      sellerId: env.sellerId,
      sku,
      marketplaceIds: [EU_MARKETPLACES[sourceCountry].id],
      includedData: ["attributes"],
      issueLocale: LOCALES[sourceCountry].tag,
    })) as { attributes?: Record<string, unknown> };

    const sourceMarketplace = EU_MARKETPLACES[sourceCountry].id;
    result.bullets = valuesFor(listing.attributes, "bullet_point", sourceMarketplace);
    result.description = valuesFor(listing.attributes, "product_description", sourceMarketplace).join("\n");
  } catch {
    // SKU inexistente en el país de origen: queda sin contenido de origen
  }

  cache[sku] = result;
  return result;
}

async function loadSkus(country: string): Promise<AuditRow[]> {
  const rows = await readJson<AuditRow[]>(path.join(auditDir, `${country}.json`), []);
  const gaps = rows.filter(
    (r) =>
      r.active &&
      ((r.missingBullets && onlyFields.includes("bullets")) ||
        (r.missingDescription && onlyFields.includes("description")))
  );

  if (!skusFile) return gaps;

  const wanted = new Set(
    (await readFile(skusFile, "utf8"))
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
  );
  return gaps.filter((r) => wanted.has(r.sku));
}

async function fixSku(
  row: AuditRow,
  country: string,
  sourceCache: SourceCache,
  translationCache: TranslationCache
): Promise<Record<string, unknown>> {
  const locale = LOCALES[country];
  const marketplaceId = EU_MARKETPLACES[country].id;
  const patches: ListingsItemPatch["patches"] = [];
  const skipped: string[] = [];

  const needBullets = row.missingBullets && onlyFields.includes("bullets");
  const needDescription = row.missingDescription && onlyFields.includes("description");

  if (needBullets || needDescription) {
    const source = await getSourceContent(row.sku, sourceCache);

    if (needBullets) {
      if (!source.bullets.length) {
        skipped.push("sin_viñetas_en_origen");
      } else {
        const translated: string[] = [];
        for (const bullet of source.bullets) {
          const out = await translate(bullet, translationCache, locale.google);
          if (out === null) {
            skipped.push("fallo_traduccion");
            break;
          }
          translated.push(out);
        }
        if (translated.length === source.bullets.length && translated.length) {
          patches.push({
            op: "add",
            path: "/attributes/bullet_point",
            value: translated.map((value) => ({
              value,
              language_tag: locale.tag,
              marketplace_id: marketplaceId,
            })),
          });
        }
      }
    }

    if (needDescription) {
      if (!source.description.trim()) {
        skipped.push("sin_descripcion_en_origen");
      } else {
        const out = await translate(source.description, translationCache, locale.google);
        if (out === null) {
          skipped.push("fallo_traduccion");
        } else {
          patches.push({
            op: "add",
            path: "/attributes/product_description",
            value: [{ value: out, language_tag: locale.tag, marketplace_id: marketplaceId }],
          });
        }
      }
    }
  }

  if (!patches.length) {
    return { sku: row.sku, country, status: "saltado", reasons: skipped };
  }

  try {
    const res = await patchListingsItem(
      client,
      {
        sellerId: env.sellerId,
        sku: row.sku,
        marketplaceIds: [marketplaceId],
        mode: apply ? undefined : "VALIDATION_PREVIEW",
      },
      { productType: row.productType ?? "PRODUCT", patches }
    );

    const ok = res.status === "ACCEPTED" || res.status === "VALID";
    return {
      sku: row.sku,
      country,
      status: ok ? (apply ? "enviado" : "preview_ok") : "rechazado",
      amazonStatus: res.status,
      submissionId: res.submissionId,
      patched: patches.map((p) => p.path),
      issues: res.issues?.slice(0, 5),
    };
  } catch (error) {
    return {
      sku: row.sku,
      country,
      status: "error",
      error: error instanceof Error ? error.message : String(error),
      patched: patches.map((p) => p.path),
    };
  }
}

async function main() {
  await mkdir(auditDir, { recursive: true });
  await mkdir(cacheDir, { recursive: true });

  const sourceCache = await readJson<SourceCache>(sourceCacheFile, {});
  const translationCache = await readJson<TranslationCache>(translationCacheFile, {});

  log(
    `Modo: ${apply ? "APPLY (publica)" : "VALIDATION_PREVIEW (no publica)"} · países ${countries.join(", ")} · campos ${onlyFields.join(", ")}`
  );

  for (const country of countries) {
    if (country === sourceCountry) {
      log(`${country}: es el país de origen, se salta`);
      continue;
    }

    const gaps = (await loadSkus(country)).slice(0, maxSkus);
    if (!gaps.length) {
      log(`${country}: sin huecos que rellenar`);
      continue;
    }

    log(`${country}: ${gaps.length} listings con huecos`);
    const resultsFile = path.join(auditDir, `fix-${country}.jsonl`);
    await writeFile(resultsFile, "");

    const counts: Record<string, number> = {};
    for (let i = 0; i < gaps.length; i++) {
      const result = await fixSku(gaps[i], country, sourceCache, translationCache);
      const status = String(result.status);
      counts[status] = (counts[status] ?? 0) + 1;
      await appendFile(resultsFile, JSON.stringify(result) + "\n");

      if ((i + 1) % 25 === 0 || i === gaps.length - 1) {
        log(`${country}: ${i + 1}/${gaps.length} · ${JSON.stringify(counts)}`);
        await writeFile(sourceCacheFile, JSON.stringify(sourceCache));
        await writeFile(translationCacheFile, JSON.stringify(translationCache));
      }
    }

    await writeFile(
      path.join(auditDir, `fix-${country}.json`),
      JSON.stringify({ country, mode: apply ? "apply" : "preview", totals: counts }, null, 2)
    );
  }

  await writeFile(sourceCacheFile, JSON.stringify(sourceCache));
  await writeFile(translationCacheFile, JSON.stringify(translationCache));
  log("Hecho");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  }
);

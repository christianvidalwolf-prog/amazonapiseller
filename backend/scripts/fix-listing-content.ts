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
 *   COUNTRIES=ES DERIVE=1 npm run listing:fix-content     # ES: completa solo la
 *     descripción (título + sus propias viñetas); los SKUs sin viñetas quedan
 *     como `requiere_redaccion_nueva`
 *
 * Salidas en la carpeta de auditoría:
 *   fix-<CC>.jsonl   una línea por SKU con el resultado
 *   fix-<CC>.json    resumen por país
 */
import { appendFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import {
  getListingsItem,
  patchListingsItem,
  searchListingsItems,
  type ListingsItemPatch,
} from "../src/spapi/endpoints/listingsItems";
import {
  gtxBreaker,
  isQuotaStatus,
  loadSupabaseTranslationCache,
  mergeTranslationCaches,
  myMemoryBreaker,
  myMemoryEmail,
  myMemoryUrl,
  saveSupabaseTranslationCache,
} from "./lib/translate";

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
/**
 * DERIVE=1: en el país de origen (ES) no hay de dónde traducir, así que la
 * descripción se compone con material que ya es del propio listing (título +
 * sus viñetas). No inventa características: solo reordena lo ya publicado.
 * Los SKUs sin viñetas se marcan `requiere_redaccion_nueva` y no se tocan.
 */
const derive = (process.env.DERIVE ?? "0") === "1";
/** RESUME=1: no repite los SKU ya enviados en el `fix-<CC>.jsonl` de esta carpeta. */
const resume = (process.env.RESUME ?? "0") === "1";

const auditDir = path.resolve(
  process.cwd(),
  process.env.AUDIT_DIR ?? (await latestAuditDir())
);
const cacheDir = path.resolve(process.cwd(), "data/listing-content-audit/_cache");
const sourceCacheFile = path.join(cacheDir, `source-${sourceCountry}.json`);
const translationCacheFile = path.join(cacheDir, "translations.json");
/** Viñetas/título propios del listing de origen, leídos por lotes de 20 SKU. */
const ownCacheFile = path.join(cacheDir, `own-${sourceCountry}.json`);

const client = new SpApiClient({ credentials: env.spApi });

type TranslationCache = Record<string, string>;
type SourceCache = Record<string, { bullets: string[]; description: string }>;
type OwnCache = Record<string, { itemName: string; bullets: string[] }>;

function log(msg: string) {
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
}

/**
 * Carpeta de auditoría a usar cuando no se pasa AUDIT_DIR: la de hoy si existe
 * y tiene datos, y si no la más reciente con datos. Evita el fallo silencioso
 * de "sin huecos que rellenar" al cruzar la medianoche o tras un `mkdir` vacío.
 */
async function latestAuditDir(): Promise<string> {
  const base = path.resolve(process.cwd(), "data/listing-content-audit");
  const today = new Date().toISOString().slice(0, 10);
  try {
    const dirs = (await readdir(base, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(entry.name))
      .map((entry) => entry.name)
      .sort()
      .reverse();
    for (const dir of dirs) {
      const files = await readdir(path.join(base, dir)).catch(() => [] as string[]);
      if (!files.some((file) => /^[A-Z]{2}\.json$/.test(file))) continue;
      if (dir !== today) log(`AVISO: no hay auditoría con datos de hoy; uso la más reciente (${dir})`);
      return path.join(base, dir);
    }
  } catch {
    // sin carpeta base: se usa la de hoy y el script dirá que no hay huecos
  }
  return path.join(base, today);
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

/** Lee un `.jsonl` de resultados tolerando líneas a medias (proceso cortado). */
async function readJsonl(file: string): Promise<Array<Record<string, unknown>>> {
  const raw = await readFile(file, "utf8").catch(() => "");
  const out: Array<Record<string, unknown>> = [];
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line) as Record<string, unknown>);
    } catch {
      // línea truncada por un corte: se ignora y se rehará ese SKU
    }
  }
  return out;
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

  // Cuota agotada en ambos proveedores (breakers abiertos): no martillear,
  // esta ficha queda pendiente para el siguiente bloque tras el reset.
  if (!gtxBreaker.canCall() && !myMemoryBreaker.canCall()) return null;

  try {
    if (gtxBreaker.canCall()) {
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
          gtxBreaker.recordSuccess();
          cache[key] = out;
          return out;
        }
        gtxBreaker.recordOtherFailure();
      } else if (isQuotaStatus(res.status)) {
        gtxBreaker.recordQuotaFailure();
      } else {
        gtxBreaker.recordOtherFailure();
      }
    }
  } catch {
    gtxBreaker.recordOtherFailure();
    // seguimos con el respaldo
  }

  try {
    // MyMemory no acepta más de ~450 caracteres: se parte en trozos por frase
    // para no publicar descripciones truncadas.
    const pieces: string[] = [];
    let rest = clean;
    while (rest.length > 450) {
      const cut = Math.max(rest.lastIndexOf(". ", 450), rest.lastIndexOf(" ", 450));
      const at = cut > 200 ? cut : 450;
      pieces.push(rest.slice(0, at + 1).trim());
      rest = rest.slice(at + 1).trim();
    }
    if (rest) pieces.push(rest);

    if (!myMemoryBreaker.canCall()) return null;
    const translated: string[] = [];
    for (const piece of pieces) {
      const url = myMemoryUrl(piece, target, myMemoryEmail());
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) {
        if (isQuotaStatus(res.status)) myMemoryBreaker.recordQuotaFailure();
        else myMemoryBreaker.recordOtherFailure();
        return null;
      }
      const data = (await res.json()) as { responseData?: { translatedText?: string }; quotaFinished?: boolean };
      const out = data.responseData?.translatedText?.trim();
      if (!out || out.startsWith("MYMEMORY WARNING")) {
        if (data.quotaFinished || out?.startsWith("MYMEMORY WARNING")) myMemoryBreaker.recordQuotaFailure();
        else myMemoryBreaker.recordOtherFailure();
        return null;
      }
      translated.push(out);
    }
    const joined = translated.join(" ").trim();
    if (joined) {
      myMemoryBreaker.recordSuccess();
      cache[key] = joined;
      return joined;
    }
  } catch {
    myMemoryBreaker.recordOtherFailure();
    // sin traducción
  }

  // Sin traducción: no escribimos texto en español en otro marketplace.
  return null;
}

/**
 * Traduce varios fragmentos en una sola llamada usando un separador raro
 * (`@@@`). Si el motor lo estropea, se cae a traducirlos uno a uno.
 */
async function translateMany(
  texts: string[],
  cache: TranslationCache,
  target: string
): Promise<Array<string | null>> {
  const out: Array<string | null> = texts.map(() => null);
  const pending: number[] = [];
  texts.forEach((text, index) => {
    const clean = text.trim();
    if (!clean) out[index] = "";
    else if (cache[`${target}::${clean}`]) out[index] = cache[`${target}::${clean}`];
    else pending.push(index);
  });
  if (!pending.length) return out;

  const SEP = "\n\n@@@\n\n";
  const joined = pending.map((i) => texts[i].trim()).join(SEP);
  if (pending.length > 1 && joined.length <= 4500) {
    const translated = await translate(joined, cache, target);
    if (translated !== null) {
      const parts = translated.split(/\s*@@@\s*/);
      if (parts.length === pending.length) {
        pending.forEach((index, position) => {
          const value = parts[position].trim();
          out[index] = value;
          if (value) cache[`${target}::${texts[index].trim()}`] = value;
        });
        return out;
      }
    }
  }

  // Respaldo: uno a uno (más lento, pero nunca deja texto sin traducir).
  for (const index of pending) {
    out[index] = await translate(texts[index], cache, target);
  }
  return out;
}


/**
 * Precarga el contenido de origen (ES) en lotes de 20 SKU. Antes se hacía una
 * petición por SKU (`GET /items/{sku}`), que además no es fiable con esta app:
 * era el mayor coste del proceso.
 */
async function fetchSourceContent(skus: string[], cache: SourceCache): Promise<void> {
  const marketplaceId = EU_MARKETPLACES[sourceCountry].id;
  const pending = skus.filter((sku) => !cache[sku]);
  for (let i = 0; i < pending.length; i += 20) {
    const chunk = pending.slice(i, i + 20);
    const page = await withThrottleRetry(() =>
      searchListingsItems(client, {
        sellerId: env.sellerId,
        marketplaceId,
        includedData: ["summaries", "attributes"],
        identifiers: chunk,
        identifiersType: "SKU",
      })
    );
    for (const item of page.items ?? []) {
      const attributes = item.attributes as Record<string, unknown> | undefined;
      cache[item.sku] = {
        bullets: valuesFor(attributes, "bullet_point", marketplaceId),
        description: valuesFor(attributes, "product_description", marketplaceId).join("\n"),
      };
    }
    // Los que el origen no devuelve se memorizan vacíos para no repetir la llamada.
    for (const sku of chunk) cache[sku] ??= { bullets: [], description: "" };
    if (i + 20 < pending.length && (i / 20) % 25 === 0) {
      log(`${sourceCountry}: origen leído ${Math.min(i + 20, pending.length)}/${pending.length}`);
    }
  }
}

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

/** Reintenta un lote cuando Amazon devuelve 429 (QuotaExceeded). */
async function withThrottleRetry<T>(fn: () => Promise<T>): Promise<T> {
  const maxAttempts = 8;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      const code = (error as { errors?: Array<{ code?: string }> }).errors?.[0]?.code;
      if (!(status === 429 || code === "QuotaExceeded") || attempt >= maxAttempts) throw error;
      const delayMs = Math.min(5000 * 2 ** (attempt - 1), 120_000);
      log(`429 en lote de 20 SKU (intento ${attempt}/${maxAttempts}), espero ${Math.round(delayMs / 1000)}s`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

/**
 * Lee título y viñetas del propio listing en el país de origen.
 * `GET /items/{sku}` no es fiable con esta app, así que se usa el mismo
 * `searchListingsItems?identifiers=` de la auditoría (máx. 20 por petición).
 */
async function fetchOwnContent(country: string, skus: string[], cache: OwnCache): Promise<void> {
  const marketplaceId = EU_MARKETPLACES[country].id;
  const pending = skus.filter((sku) => !cache[sku]);
  for (let i = 0; i < pending.length; i += 20) {
    const chunk = pending.slice(i, i + 20);
    const page = await withThrottleRetry(() =>
      searchListingsItems(client, {
        sellerId: env.sellerId,
        marketplaceId,
        includedData: ["summaries", "attributes"],
        identifiers: chunk,
        identifiersType: "SKU",
      })
    );
    for (const item of page.items ?? []) {
      cache[item.sku] = {
        itemName: item.summaries?.[0]?.itemName?.trim() ?? "",
        bullets: valuesFor(item.attributes as Record<string, unknown> | undefined, "bullet_point", marketplaceId),
      };
    }
    // Los que Amazon no devuelve se memorizan vacíos para no repetir la llamada.
    for (const sku of chunk) cache[sku] ??= { itemName: "", bullets: [] };
    if (i + 20 < pending.length) {
      log(`${country}: leídos ${Math.min(i + 20, pending.length)}/${pending.length} SKU propios`);
    }
  }
}

/** Limpia restos de marcado y CTAs que no pintan nada dentro de una descripción. */
function cleanFragment(text: string): string {
  return text
    .replace(/\*\*/g, "")
    .replace(/a[ñn]adir (a la cesta|al carrito)\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Descripción compuesta solo con material ya publicado del propio listing:
 * el título como entradilla y sus viñetas como lista. No añade ninguna
 * característica, medida ni promesa que no estuviera ya en el anuncio.
 * Respeta el límite de 2.000 caracteres de `product_description`: van
 * entrando viñetas completas y se corta en la última que quepa.
 */
function deriveDescription(itemName: string, bullets: string[], maxChars = 1900): string {
  let lead = cleanFragment(itemName);
  if (lead.length > maxChars) lead = lead.slice(0, maxChars - 1).trimEnd() + "…";
  if (!lead) lead = cleanFragment(bullets[0] ?? "");

  const parts: string[] = [];
  let used = lead.length;
  for (const bullet of bullets) {
    const clean = cleanFragment(bullet);
    if (!clean) continue;
    // +8 por el salto de línea y el punto de lista.
    if (used + clean.length + 8 > maxChars) break;
    parts.push(`• ${clean}`);
    used += clean.length + 8;
  }
  return parts.length ? `${lead}<br><br>${parts.join("<br>")}` : lead;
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
  translationCache: TranslationCache,
  ownCache: OwnCache
): Promise<Record<string, unknown>> {
  const locale = LOCALES[country];
  const marketplaceId = EU_MARKETPLACES[country].id;
  const patches: ListingsItemPatch["patches"] = [];
  const skipped: string[] = [];

  const needBullets = row.missingBullets && onlyFields.includes("bullets");
  const needDescription = row.missingDescription && onlyFields.includes("description");

  if (derive) {
    // País de origen: no hay de dónde traducir. La descripción se compone con
    // el título y las viñetas que el propio anuncio ya tiene publicados.
    const own = ownCache[row.sku] ?? { itemName: row.itemName ?? "", bullets: [] };
    if (!needDescription) {
      skipped.push("sin_hueco_de_descripcion");
    } else if (!own.bullets.length) {
      skipped.push("requiere_redaccion_nueva");
    } else {
      const value = deriveDescription(own.itemName || (row.itemName ?? row.sku), own.bullets);
      patches.push({
        op: "add",
        path: "/attributes/product_description",
        value: [{ value, language_tag: locale.tag, marketplace_id: marketplaceId }],
      });
    }
  } else if (needBullets || needDescription) {
    const source = await getSourceContent(row.sku, sourceCache);

    if (needBullets) {
      if (!source.bullets.length) {
        skipped.push("sin_viñetas_en_origen");
      } else {
        const translated = await translateMany(source.bullets, translationCache, locale.google);
        if (translated.some((value) => value === null)) {
          skipped.push("fallo_traduccion");
        } else if (translated.length) {
          patches.push({
            op: "add",
            path: "/attributes/bullet_point",
            value: (translated as string[]).map((value) => ({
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
  const ownCache = await readJson<OwnCache>(ownCacheFile, {});
  // Caché persistente en Supabase: en runners efímeros el disco se pierde
  // entre corridas y sin esto cada bloque retransduciría lo ya hecho.
  try {
    const remoteCache = await loadSupabaseTranslationCache();
    if (Object.keys(remoteCache).length) {
      Object.assign(translationCache, mergeTranslationCaches(remoteCache, translationCache));
      log(`[translate] caché Supabase: ${Object.keys(translationCache).length} segmentos`);
    }
  } catch (err) {
    log(`[translate] caché Supabase no leída (${err instanceof Error ? err.message : err}); sigo con disco`);
  }

  log(
    `Modo: ${apply ? "APPLY (publica)" : "VALIDATION_PREVIEW (no publica)"}${derive ? " · DERIVE (título + viñetas propias)" : ""} · países ${countries.join(", ")} · campos ${onlyFields.join(", ")}`
  );

  for (const country of countries) {
    if (country === sourceCountry && !derive) {
      log(`${country}: es el país de origen, se salta (usa DERIVE=1 para completar solo con su propio contenido)`);
      continue;
    }

    const gaps = (await loadSkus(country)).slice(0, maxSkus);
    if (!gaps.length) {
      log(`${country}: sin huecos que rellenar`);
      continue;
    }

    if (derive) await fetchOwnContent(country, gaps.map((r) => r.sku), ownCache);
    else await fetchSourceContent(gaps.map((r) => r.sku), sourceCache);

    log(`${country}: ${gaps.length} listings con huecos`);
    const resultsFile = path.join(auditDir, `fix-${country}.jsonl`);
    let pending = gaps;
    if (resume) {
      const done = await readJsonl(resultsFile);
      const doneStatus = apply ? "enviado" : "preview_ok";
      const finished = new Set(
        done.filter((r) => r.status === doneStatus).map((r) => String(r.sku))
      );
      pending = gaps.filter((row) => !finished.has(row.sku));
      log(`${country}: reanudando, ${finished.size} ya hechos, quedan ${pending.length}`);
    } else {
      await writeFile(resultsFile, "");
    }

    const counts: Record<string, number> = {};
    for (let i = 0; i < pending.length; i++) {
      const result = await fixSku(pending[i], country, sourceCache, translationCache, ownCache);
      const status = String(result.status);
      counts[status] = (counts[status] ?? 0) + 1;
      await appendFile(resultsFile, JSON.stringify(result) + "\n");

      if ((i + 1) % 25 === 0 || i === pending.length - 1) {
        log(`${country}: ${i + 1}/${pending.length} · ${JSON.stringify(counts)}`);
        await writeFile(sourceCacheFile, JSON.stringify(sourceCache));
        await writeFile(translationCacheFile, JSON.stringify(translationCache));
        await writeFile(ownCacheFile, JSON.stringify(ownCache));
      }
    }

    await writeFile(
      path.join(auditDir, `fix-${country}.json`),
      JSON.stringify({ country, mode: apply ? "apply" : "preview", totals: counts }, null, 2)
    );
  }

  await writeFile(sourceCacheFile, JSON.stringify(sourceCache));
  await writeFile(translationCacheFile, JSON.stringify(translationCache));
  await writeFile(ownCacheFile, JSON.stringify(ownCache));
  // Persistir la caché de segmentos en Supabase solo al final: los checkpoints
  // intermedios ya quedan en disco (local); en CI el disco no sobrevive.
  try {
    await saveSupabaseTranslationCache(translationCache);
  } catch (err) {
    log(`[translate] caché Supabase no guardada (${err instanceof Error ? err.message : err})`);
  }
  log("Hecho");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  }
);

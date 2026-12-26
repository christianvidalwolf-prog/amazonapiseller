/**
 * Traducción ES → idioma destino con caché, pensada para quemar el catálogo
 * por bloques con los traductores gratuitos:
 *
 * - Google GTX (endpoint no oficial, sin clave) primero; MyMemory de respaldo.
 *   MyMemory limita a 5.000 caracteres/día anónimo o 50.000/día si se pasa un
 *   email de contacto (`de=`), y el cupo se renueva cada día. GTX no publica
 *   cuota ni reset: en la práctica devuelve 429 tras ~2.000 fichas seguidas.
 * - Cada proveedor tiene su circuit-breaker: tras varios 429/403 seguidos deja
 *   de llamarlo durante un cooldown (half-open al vencer) en vez de martillear.
 *   Martillear un bloqueo solo lo alarga.
 * - La caché de segmentos se persiste en disco (`translations.json`, mismo
 *   comportamiento histórico en local) y, si SUPABASE_URL +
 *   SUPABASE_SERVICE_ROLE_KEY están definidos, también en la tabla `snapshots`
 *   troceada (`rules:translation-cache:meta` + `:NNNN`). Así un job en GitHub
 *   Actions (disco efímero) no retraduce lo ya hecho en la corrida anterior.
 *
 * Se usa para traducir *etiquetas y diccionarios* una sola vez por idioma, no
 * para traducir ficha a ficha: así 17 k borradores cuestan ~350 llamadas, no 120 k.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type TranslationCache = Record<string, string>;

const CACHE_DIR = path.resolve(process.cwd(), "data/listing-content-audit/_cache");
const CACHE_FILE = path.join(CACHE_DIR, "translations.json");
const CACHE_META_KEY = "rules:translation-cache:meta";
export const TRANSLATION_CACHE_CHUNK_SIZE = 500;

function envInt(name: string, fallback: number): number {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

/** ¿Este HTTP huele a cuota/bloqueo (429) o a IP/client bloqueado (403)? */
export function isQuotaStatus(status: number): boolean {
  return status === 429 || status === 403;
}

/**
 * Circuit-breaker por proveedor: se abre tras `threshold` fallos de cuota
 * consecutivos y no deja llamar hasta que vence el cooldown; entonces permite
 * una llamada de prueba (half-open) que lo reabre si vuelve a fallar por cuota
 * o lo cierra si tiene éxito. Los fallos de red/otros no abren el breaker.
 */
export class QuotaCircuitBreaker {
  private failures = 0;
  private openUntil = 0;

  constructor(
    private readonly opts: { threshold?: number; cooldownMs?: number; now?: () => number } = {},
  ) {}

  private get threshold(): number {
    return this.opts.threshold ?? 3;
  }
  private get cooldownMs(): number {
    return this.opts.cooldownMs ?? envInt("TRANSLATE_QUOTA_COOLDOWN_MS", 15 * 60_000);
  }
  private now(): number {
    return (this.opts.now ?? Date.now)();
  }

  get open(): boolean {
    return this.openUntil !== 0 && this.now() < this.openUntil;
  }

  canCall(): boolean {
    return !this.open;
  }

  recordQuotaFailure(): void {
    this.failures += 1;
    if (this.failures >= this.threshold) {
      this.openUntil = this.now() + this.cooldownMs;
    }
  }

  recordSuccess(): void {
    this.failures = 0;
    this.openUntil = 0;
  }

  /** Fallo transitorio (red, 5xx, respuesta vacía): no alimenta el breaker. */
  recordOtherFailure(): void {}

  reset(): void {
    this.failures = 0;
    this.openUntil = 0;
  }
}

/** Breakers compartidos por proceso (los usa también fix-listing-content). */
export const gtxBreaker = new QuotaCircuitBreaker();
export const myMemoryBreaker = new QuotaCircuitBreaker();

export function resetTranslationBreakers(): void {
  gtxBreaker.reset();
  myMemoryBreaker.reset();
}

/** Email de contacto para MyMemory (`de=`): sube el cupo gratuito 5k → 50k chars/día. */
export function myMemoryEmail(env: NodeJS.ProcessEnv = process.env): string | null {
  const email = (env.MYMEMORY_EMAIL || env.GMAIL_USER || "").trim();
  return email || null;
}

export function myMemoryUrl(text: string, target: string, email: string | null): string {
  const params = new URLSearchParams({ langpair: `es|${target}`, q: text.slice(0, 450) });
  if (email) params.set("de", email);
  return `https://api.mymemory.translated.net/get?${params}`;
}

export function chunkTranslationCache(
  cache: TranslationCache,
  size: number = TRANSLATION_CACHE_CHUNK_SIZE,
): TranslationCache[] {
  const entries = Object.entries(cache);
  const chunks: TranslationCache[] = [];
  for (let i = 0; i < entries.length; i += size) {
    chunks.push(Object.fromEntries(entries.slice(i, i + size)));
  }
  return chunks.length ? chunks : [{}];
}

export function mergeTranslationCaches(...caches: Array<TranslationCache | null | undefined>): TranslationCache {
  return Object.assign({}, ...(caches.filter(Boolean) as TranslationCache[]));
}

function cacheChunkKey(index: number): string {
  return `rules:translation-cache:${String(index).padStart(4, "0")}`;
}

function supabaseConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || "").trim().replace(/\/$/, "");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return url && key ? { url, key } : null;
}

async function sbGet(key: string): Promise<unknown> {
  const cfg = supabaseConfig();
  if (!cfg) return null;
  const res = await fetch(`${cfg.url}/rest/v1/snapshots?key=eq.${encodeURIComponent(key)}&select=data`, {
    headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Supabase GET ${key} -> ${res.status}`);
  const rows = (await res.json()) as Array<{ data: unknown }>;
  return rows[0]?.data ?? null;
}

async function sbUpsert(key: string, data: unknown): Promise<void> {
  const cfg = supabaseConfig();
  if (!cfg) return;
  const res = await fetch(`${cfg.url}/rest/v1/snapshots?on_conflict=key`, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({ key, data, updated_at: new Date().toISOString() }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Supabase upsert ${key} -> ${res.status}`);
}

/** Caché persistente en Supabase (vacía si no hay SUPABASE_* configurado). */
export async function loadSupabaseTranslationCache(): Promise<TranslationCache> {
  if (!supabaseConfig()) return {};
  const meta = (await sbGet(CACHE_META_KEY)) as { chunks?: number } | null;
  const n = meta?.chunks ?? 0;
  if (!n) return {};
  const parts = await Promise.all(
    Array.from({ length: n }, (_, i) => sbGet(cacheChunkKey(i)) as Promise<TranslationCache | null>),
  );
  return mergeTranslationCaches(...parts);
}

/** Persiste la caché troceada en Supabase (best effort lo decide el llamador). */
export async function saveSupabaseTranslationCache(cache: TranslationCache): Promise<boolean> {
  if (!supabaseConfig()) return false;
  const chunks = chunkTranslationCache(cache);
  for (let i = 0; i < chunks.length; i += 1) {
    await sbUpsert(cacheChunkKey(i), chunks[i]);
  }
  await sbUpsert(CACHE_META_KEY, {
    chunks: chunks.length,
    entries: Object.keys(cache).length,
    updatedAt: new Date().toISOString(),
  });
  return true;
}

async function loadDiskCache(): Promise<TranslationCache> {
  try {
    return JSON.parse(await readFile(CACHE_FILE, "utf8")) as TranslationCache;
  } catch {
    return {};
  }
}

export async function loadCache(): Promise<TranslationCache> {
  const disk = await loadDiskCache();
  let remote: TranslationCache = {};
  try {
    remote = await loadSupabaseTranslationCache();
  } catch (err) {
    console.warn(`[translate] caché Supabase no leída (${err instanceof Error ? err.message : err}); sigo con disco`);
  }
  return mergeTranslationCaches(remote, disk);
}

export async function saveCache(cache: TranslationCache): Promise<void> {
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(CACHE_FILE, JSON.stringify(cache));
  try {
    await saveSupabaseTranslationCache(cache);
  } catch (err) {
    console.warn(`[translate] caché Supabase no guardada (${err instanceof Error ? err.message : err}); queda en disco`);
  }
}

type ProviderResult = { out: string | null; quota: boolean };

async function gtx(text: string, target: string): Promise<ProviderResult> {
  if (!gtxBreaker.canCall()) return { out: null, quota: true };
  try {
    const url =
      "https://translate.googleapis.com/translate_a/single?client=gtx&sl=es&dt=t&tl=" +
      encodeURIComponent(target) +
      "&q=" +
      encodeURIComponent(text);
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const quota = isQuotaStatus(res.status);
      if (quota) gtxBreaker.recordQuotaFailure();
      else gtxBreaker.recordOtherFailure();
      return { out: null, quota };
    }
    const data = (await res.json()) as unknown[];
    const parts = (data?.[0] ?? []) as Array<[string] | null>;
    const out = parts.map((part) => (part && part[0]) || "").join("").trim();
    if (out) gtxBreaker.recordSuccess();
    else gtxBreaker.recordOtherFailure();
    return { out: out || null, quota: false };
  } catch {
    gtxBreaker.recordOtherFailure();
    return { out: null, quota: false };
  }
}

async function myMemory(text: string, target: string): Promise<ProviderResult> {
  if (!myMemoryBreaker.canCall()) return { out: null, quota: true };
  try {
    const res = await fetch(myMemoryUrl(text, target, myMemoryEmail()), {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const quota = isQuotaStatus(res.status);
      if (quota) myMemoryBreaker.recordQuotaFailure();
      else myMemoryBreaker.recordOtherFailure();
      return { out: null, quota };
    }
    const data = (await res.json()) as {
      responseData?: { translatedText?: string };
      quotaFinished?: boolean;
    };
    const out = data.responseData?.translatedText?.trim();
    if (!out || out.startsWith("MYMEMORY WARNING")) {
      // "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY"
      const quota = Boolean(data.quotaFinished) || (out?.startsWith("MYMEMORY WARNING") ?? false);
      if (quota) myMemoryBreaker.recordQuotaFailure();
      else myMemoryBreaker.recordOtherFailure();
      return { out: null, quota };
    }
    myMemoryBreaker.recordSuccess();
    return { out, quota: false };
  } catch {
    myMemoryBreaker.recordOtherFailure();
    return { out: null, quota: false };
  }
}

/**
 * Traduce un texto. Devuelve `null` si no hay forma de traducirlo.
 * Si ambos breakers están abiertos (cuota agotada en los dos proveedores),
 * devuelve null al instante sin tocar la red: la corrida por bloques debe
 * parar y reanudar en la siguiente ventana, no martillear el bloqueo.
 */
export async function translate(
  text: string,
  cache: TranslationCache,
  target: string
): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return "";
  const key = `${target}::${clean}`;
  if (cache[key]) return cache[key];

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    if (!gtxBreaker.canCall() && !myMemoryBreaker.canCall()) return null;
    const out = (await gtx(clean, target)).out ?? (await myMemory(clean, target)).out;
    if (out !== null) {
      cache[key] = out;
      return out;
    }
    // Un proveedor acaba de abrir su breaker por cuota: no insistir en esta
    // corrida; el siguiente bloque (tras el reset) continuará la cola.
    if (gtxBreaker.open && myMemoryBreaker.open) return null;
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
  }
  return null;
}

/** Traduce un lote secuencialmente y devuelve qué se quedó sin traducir. */
export async function translateAll(
  texts: string[],
  cache: TranslationCache,
  target: string
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const text of texts) {
    const value = await translate(text, cache, target);
    if (value !== null && value !== "") out[text] = value;
  }
  return out;
}

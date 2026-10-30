/**
 * Traducción ES → idioma destino con caché en disco.
 * Google GTX primero (sin clave) y MyMemory de respaldo.
 *
 * Se usa para traducir *etiquetas y diccionarios* una sola vez por idioma, no
 * para traducir ficha a ficha: así 17 k borradores cuestan ~350 llamadas, no 120 k.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type TranslationCache = Record<string, string>;

const CACHE_DIR = path.resolve(process.cwd(), "data/listing-content-audit/_cache");
const CACHE_FILE = path.join(CACHE_DIR, "translations.json");

export async function loadCache(): Promise<TranslationCache> {
  try {
    return JSON.parse(await readFile(CACHE_FILE, "utf8")) as TranslationCache;
  } catch {
    return {};
  }
}

export async function saveCache(cache: TranslationCache): Promise<void> {
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(CACHE_FILE, JSON.stringify(cache));
}

async function gtx(text: string, target: string): Promise<string | null> {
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
    if (!res.ok) return null;
    const data = (await res.json()) as unknown[];
    const parts = (data?.[0] ?? []) as Array<[string] | null>;
    const out = parts.map((part) => (part && part[0]) || "").join("").trim();
    return out || null;
  } catch {
    return null;
  }
}

async function myMemory(text: string, target: string): Promise<string | null> {
  try {
    const url =
      "https://api.mymemory.translated.net/get?langpair=es|" +
      encodeURIComponent(target) +
      "&q=" +
      encodeURIComponent(text.slice(0, 450));
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { responseData?: { translatedText?: string } };
    const out = data.responseData?.translatedText?.trim();
    return out && !out.startsWith("MYMEMORY WARNING") ? out : null;
  } catch {
    return null;
  }
}

/** Traduce un texto. Devuelve `null` si no hay forma de traducirlo. */
export async function translate(
  text: string,
  cache: TranslationCache,
  target: string
): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return "";
  const key = `${target}::${clean}`;
  if (cache[key]) return cache[key];

  // Varios intentos: si otro proceso está usando el mismo traductor, aparecen
  // fallos transitorios (429 / respuesta vacía) y no queremos cachear el hueco.
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const out = (await gtx(clean, target)) ?? (await myMemory(clean, target));
    if (out !== null) {
      cache[key] = out;
      return out;
    }
    if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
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

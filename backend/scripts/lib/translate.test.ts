import assert from "node:assert/strict";
import test from "node:test";
import {
  chunkTranslationCache,
  gtxBreaker,
  isQuotaStatus,
  loadSupabaseTranslationCache,
  mergeTranslationCaches,
  myMemoryBreaker,
  myMemoryEmail,
  myMemoryUrl,
  QuotaCircuitBreaker,
  resetTranslationBreakers,
  saveSupabaseTranslationCache,
  translate,
  TRANSLATION_CACHE_CHUNK_SIZE,
  type TranslationCache,
} from "./translate";

test("myMemoryEmail: MYMEMORY_EMAIL manda, GMAIL_USER es el respaldo, si no null", () => {
  assert.equal(myMemoryEmail({ MYMEMORY_EMAIL: " a@b.com ", GMAIL_USER: "g@b.com" }), "a@b.com");
  assert.equal(myMemoryEmail({ GMAIL_USER: "g@b.com" }), "g@b.com");
  assert.equal(myMemoryEmail({}), null);
  assert.equal(myMemoryEmail({ MYMEMORY_EMAIL: "  " }), null);
});

test("myMemoryUrl: con email lleva de= (cupo 50k/día); sin email, anónimo (5k/día)", () => {
  const conEmail = myMemoryUrl("Figura de resina", "de", "a@b.com");
  assert.ok(conEmail.startsWith("https://api.mymemory.translated.net/get?"));
  assert.ok(conEmail.includes("langpair=es%7Cde") || conEmail.includes("langpair=es|de"));
  assert.ok(conEmail.includes("de=a%40b.com"));
  const sinEmail = myMemoryUrl("Figura de resina", "de", null);
  assert.ok(!sinEmail.includes("&de="));
});

test("isQuotaStatus: 429 y 403 cuentan como cuota; 200/500 no", () => {
  assert.equal(isQuotaStatus(429), true);
  assert.equal(isQuotaStatus(403), true);
  assert.equal(isQuotaStatus(500), false);
  assert.equal(isQuotaStatus(200), false);
});

test("breaker: se abre tras N fallos de cuota seguidos y bloquea las llamadas", () => {
  let now = 1_000;
  const b = new QuotaCircuitBreaker({ threshold: 3, cooldownMs: 60_000, now: () => now });
  assert.equal(b.canCall(), true);
  b.recordQuotaFailure();
  b.recordQuotaFailure();
  assert.equal(b.canCall(), true, "aún por debajo del umbral");
  b.recordQuotaFailure();
  assert.equal(b.open, true);
  assert.equal(b.canCall(), false, "abierto: no llamar al proveedor");
});

test("breaker: éxito resetea el contador; fallo no-cuota no abre", () => {
  const b = new QuotaCircuitBreaker({ threshold: 2, cooldownMs: 60_000, now: () => 0 });
  b.recordQuotaFailure();
  b.recordSuccess();
  b.recordQuotaFailure();
  assert.equal(b.canCall(), true, "el éxito previo reinició la racha");
  b.recordOtherFailure();
  b.recordOtherFailure();
  b.recordOtherFailure();
  assert.equal(b.canCall(), true, "fallos de red no abren el breaker");
});

test("breaker: tras el cooldown prueba una llamada (half-open); si falla, reabre", () => {
  let now = 0;
  const b = new QuotaCircuitBreaker({ threshold: 1, cooldownMs: 30_000, now: () => now });
  b.recordQuotaFailure();
  assert.equal(b.canCall(), false);
  now = 29_999;
  assert.equal(b.canCall(), false);
  now = 30_000;
  assert.equal(b.canCall(), true, "cooldown cumplido: llamada de prueba");
  b.recordQuotaFailure();
  assert.equal(b.canCall(), false, "la prueba falló: reabre otros 30 s");
  now = 60_000;
  assert.equal(b.canCall(), true);
  b.recordSuccess();
  assert.equal(b.open, false);
  assert.equal(b.canCall(), true);
});

test("chunkTranslationCache trocea en porciones y merge los reconstruye", () => {
  const cache: TranslationCache = {};
  for (let i = 0; i < TRANSLATION_CACHE_CHUNK_SIZE * 2 + 7; i += 1) {
    cache[`de::texto ${i}`] = `Übersetzung ${i}`;
  }
  const chunks = chunkTranslationCache(cache);
  assert.equal(chunks.length, 3);
  assert.equal(Object.keys(chunks[0]).length, TRANSLATION_CACHE_CHUNK_SIZE);
  assert.equal(Object.keys(chunks[2]).length, 7);
  assert.deepEqual(mergeTranslationCaches(...chunks), cache);
});

test("translate a caché pega aunque los breakers estén abiertos; sin caché devuelve null sin llamar", async () => {
  resetTranslationBreakers();
  for (let i = 0; i < 3; i += 1) {
    gtxBreaker.recordQuotaFailure();
    myMemoryBreaker.recordQuotaFailure();
  }
  try {
    const cache: TranslationCache = { "de::Hola": "Hallo" };
    assert.equal(await translate("Hola", cache, "de"), "Hallo");
    assert.equal(await translate("Sin traducir", cache, "de"), null);
  } finally {
    resetTranslationBreakers();
  }
});

test("caché Supabase: guarda trozos + meta y los vuelve a leer (fetch simulado)", async () => {
  const prevFetch = globalThis.fetch;
  const prevEnv = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
  process.env.SUPABASE_URL = "https://sb.example";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
  const calls: Array<{ url: string; method: string; body?: unknown }> = [];
  try {
    globalThis.fetch = (async (input: unknown, init?: { method?: string; body?: string }) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(init.body) : undefined });
      const data = url.includes("meta")
        ? { chunks: 1, entries: 1 }
        : { "de::Hola": "Hallo" };
      return { ok: true, status: 200, json: async () => [{ data }] } as Response;
    }) as typeof fetch;

    assert.equal(await saveSupabaseTranslationCache({ "de::Hola": "Hallo" }), true);
    assert.equal(calls.length, 2, "1 trozo + meta");
    assert.ok(calls[0].url.includes("on_conflict=key"));
    assert.deepEqual((calls[0].body as { data: unknown }).data, { "de::Hola": "Hallo" });
    assert.deepEqual((calls[1].body as { data: { chunks: number } }).data.chunks, 1);

    calls.length = 0;
    assert.deepEqual(await loadSupabaseTranslationCache(), { "de::Hola": "Hallo" });
    assert.ok(calls.length >= 2, "meta + cada trozo");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevEnv.url === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevEnv.url;
    if (prevEnv.key === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevEnv.key;
  }
});

test("translate: éxito de GTX devuelve la traducción y la cachea (fetch simulado)", async () => {
  const prevFetch = globalThis.fetch;
  resetTranslationBreakers();
  let calls = 0;
  try {
    globalThis.fetch = (async () => {
      calls += 1;
      return { ok: true, status: 200, json: async () => [[["Hallo Welt", "Hola mundo"]]] } as Response;
    }) as typeof fetch;
    const cache: TranslationCache = {};
    assert.equal(await translate("Hola mundo", cache, "de"), "Hallo Welt");
    assert.equal(calls, 1);
    assert.equal(cache["de::Hola mundo"], "Hallo Welt");
  } finally {
    globalThis.fetch = prevFetch;
    resetTranslationBreakers();
  }
});

test("translate: 429 en GTX + WARNING en MyMemory abren ambos breakers y deja de llamar (fetch simulado)", async () => {
  const prevFetch = globalThis.fetch;
  resetTranslationBreakers();
  let calls = 0;
  try {
    globalThis.fetch = (async (input: unknown) => {
      calls += 1;
      if (String(input).includes("googleapis")) {
        return { ok: false, status: 429, json: async () => [] } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY" },
          quotaFinished: true,
        }),
      } as Response;
    }) as typeof fetch;
    const cache: TranslationCache = {};
    assert.equal(await translate("Uno", cache, "de"), null);
    assert.equal(gtxBreaker.open, true);
    assert.equal(myMemoryBreaker.open, true);
    const callsWhenOpen = calls;
    assert.equal(await translate("Dos", cache, "de"), null);
    assert.equal(calls, callsWhenOpen, "con ambos breakers abiertos no toca la red");
  } finally {
    globalThis.fetch = prevFetch;
    resetTranslationBreakers();
  }
});

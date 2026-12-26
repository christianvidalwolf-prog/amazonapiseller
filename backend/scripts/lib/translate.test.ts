import assert from "node:assert/strict";
import test from "node:test";
import {
  chunkTranslationCache,
  gtxBreaker,
  isQuotaStatus,
  mergeTranslationCaches,
  myMemoryBreaker,
  myMemoryEmail,
  myMemoryUrl,
  QuotaCircuitBreaker,
  resetTranslationBreakers,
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

/**
 * Fase 2 del agente de calidad: aplica los arreglos APROBADOS desde el panel
 * (claves `rules:quality-fix:<sku>:<pais>:<codigo>` en Supabase con
 * status=approved). Solo corrige idioma y huecos de contenido traduciendo
 * desde ES; el resto de códigos se marca needs-manual. Ver
 * specs/listings/quality.spec.md §8.
 *
 * Seguridad:
 * - Sin QUALITY_FIX_APPLY=1 es PREVIEW: traduce, valida con VALIDATION_PREVIEW
 *   y no escribe en Amazon ni consume las aprobaciones.
 * - Invarianza numérica: si la traducción altera los números del origen, el
 *   campo se descarta. Si el traductor devuelve otro idioma, también.
 * - Tope por corrida (MAX_FIXES, def. 25 grupos). Si la cuota gratuita se
 *   agota (breaker de lib/translate), para y deja el resto aprobado para el
 *   siguiente bloque.
 * - Al aplicar, cada clave pasa a applied/failed:*; el detector diario
 *   verifica al día siguiente que el hallazgo ha desaparecido de verdad.
 *
 * Uso:
 *   npm run listing:quality:fix                              # preview
 *   QUALITY_FIX_APPLY=1 MAX_FIXES=25 npm run listing:quality:fix
 *   QUALITY_APPROVED_FILE=./data/listing-quality/approved.json npm run listing:quality:fix   # piloto local
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import {
  patchListingsItem,
  searchListingsItems,
  type ListingsItemPatch,
  type ListingsSearchItem,
} from "../src/spapi/endpoints/listingsItems";
import {
  EXPECTED_LANG,
  classifyLanguage,
  fixQueueKey,
  groupApprovedFixes,
  isAutoFixable,
  numbersMatch,
  patchedEntries,
  proposeTitle,
  textsIdentical,
  type QualityCountry,
} from "./lib/listing-quality";
import { entriesFor, fieldTexts, type AttrEntry } from "./lib/listing-quality-extract";
import { loadCache, saveCache, translate, type TranslationCache } from "./lib/translate";

const REPORT_KEY = "alerts:listing-quality:fix-last-run";
const APPLY = process.env.QUALITY_FIX_APPLY === "1";
const MAX_FIXES = Number(process.env.MAX_FIXES ?? "25") || 25;

const client = new SpApiClient({ credentials: env.spApi });

/* ---------------- Supabase ---------------- */

function supabaseConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || "").trim().replace(/\/$/, "");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return url && key ? { url, key } : null;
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

interface QueueEntry {
  key: string;
  value: { status?: unknown; sku?: string; pais?: string; codigo?: string } | null;
}

async function loadApprovedEntries(): Promise<QueueEntry[]> {
  const file = process.env.QUALITY_APPROVED_FILE;
  if (file) {
    const raw = JSON.parse(await readFile(file, "utf8")) as unknown;
    if (Array.isArray(raw)) return raw as QueueEntry[];
    return Object.entries(raw as Record<string, QueueEntry["value"]>).map(([key, value]) => ({ key, value }));
  }
  const cfg = supabaseConfig();
  if (!cfg) return [];
  const prefix = encodeURIComponent("rules:quality-fix:");
  const res = await fetch(`${cfg.url}/rest/v1/snapshots?key=like.${prefix}*&select=key,data&limit=1000`, {
    headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Supabase like quality-fix -> ${res.status}`);
  const rows = (await res.json()) as Array<{ key: string; data: QueueEntry["value"] }>;
  return rows.map((r) => ({ key: r.key, value: r.data }));
}

async function setQueueStatus(sku: string, pais: string, codigo: string, status: string, detail?: string): Promise<void> {
  await sbUpsert(fixQueueKey(sku, pais, codigo), {
    sku,
    pais,
    codigo,
    status,
    at: new Date().toISOString(),
    source: "quality-agent",
    ...(detail ? { detail } : {}),
  });
}

/* ---------------- fetch de listings ---------------- */

async function fetchItems(skus: string[], cc: string): Promise<Map<string, ListingsSearchItem>> {
  const mid = EU_MARKETPLACES[cc].id;
  const out = new Map<string, ListingsSearchItem>();
  for (let i = 0; i < skus.length; i += 20) {
    const batch = skus.slice(i, i + 20);
    let page: Awaited<ReturnType<typeof searchListingsItems>> | undefined;
    let lastErr: unknown;
    for (let attempt = 1; attempt <= 5 && !page; attempt += 1) {
      try {
        page = await searchListingsItems(client, {
          sellerId: env.sellerId,
          marketplaceId: mid,
          identifiers: batch,
          identifiersType: "SKU",
          includedData: ["summaries", "attributes"],
          pageSize: 20,
        });
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (!/429|QuotaExceeded|throttl/i.test(msg) || attempt === 5) throw err;
        await new Promise((r) => setTimeout(r, Math.min(60_000, 1000 * 2 ** attempt)));
      }
    }
    if (lastErr && !page) throw lastErr;
    for (const item of page?.items ?? []) out.set(item.sku, item);
  }
  return out;
}

interface SourceTexts {
  titulo: string;
  bullets: string[];
  descripcion: string;
  highlight: string | null;
}

function sourceTexts(item: ListingsSearchItem, mid: string): SourceTexts {
  const tituloF = fieldTexts(item, "item_name", mid);
  const summary = item.summaries?.find((s) => s.marketplaceId === mid) ?? item.summaries?.[0];
  return {
    titulo: tituloF.texts[0] ?? summary?.itemName ?? "",
    bullets: fieldTexts(item, "bullet_point", mid).texts,
    descripcion: fieldTexts(item, "product_description", mid).texts.join("\n"),
    highlight: fieldTexts(item, "title_differentiation", mid).texts[0] ?? null,
  };
}

/* ---------------- traducción ---------------- */

async function translateBullets(bullets: string[], cache: TranslationCache, target: string): Promise<string[] | null> {
  const SEP = "\n\n@@@\n\n";
  const joined = bullets.join(SEP);
  if (bullets.length > 1 && joined.length <= 4500) {
    const translated = await translate(joined, cache, target);
    if (translated !== null) {
      const parts = translated.split(/\s*@@@\s*/).map((p) => p.trim());
      if (parts.length === bullets.length && parts.every(Boolean)) {
        bullets.forEach((b, i) => { cache[`${target}::${b.trim()}`] = parts[i]; });
        return parts;
      }
    }
  }
  const out: string[] = [];
  for (const b of bullets) {
    const t = await translate(b, cache, target);
    if (t === null) return null;
    out.push(t);
  }
  return out;
}

function chunkText(text: string, max = 3000): string[] {
  const pieces: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const cut = Math.max(rest.lastIndexOf(". ", max), rest.lastIndexOf("\n", max));
    const at = cut > 200 ? cut : max;
    pieces.push(rest.slice(0, at + 1).trim());
    rest = rest.slice(at + 1).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}

async function translateLong(text: string, cache: TranslationCache, target: string): Promise<string | null> {
  const parts: string[] = [];
  for (const piece of chunkText(text)) {
    const t = await translate(piece, cache, target);
    if (t === null) return null;
    parts.push(t);
  }
  return parts.join(" ");
}

/* ---------------- main ---------------- */

type Outcome =
  | { kind: "applied"; detalle: string }
  | { kind: "preview-ok"; detalle: string }
  | { kind: "failed"; detalle: string }
  | { kind: "quota" };

async function main() {
  const entries = await loadApprovedEntries();
  const groups = groupApprovedFixes(entries)
    .sort((a, b) => a.sku.localeCompare(b.sku))
    .slice(0, MAX_FIXES);
  console.log(`[quality-fix] modo=${APPLY ? "APPLY" : "preview"} grupos aprobados=${groups.length} (tope ${MAX_FIXES})`);
  if (!groups.length) {
    console.log("[quality-fix] nada aprobado; aprueba hallazgos desde el panel /dashboard/listing-quality");
    return;
  }

  const cache = await loadCache();
  const skus = [...new Set(groups.map((g) => g.sku))];
  const esItems = await fetchItems(skus, "ES");
  const targetItems = new Map<string, Map<string, ListingsSearchItem>>();
  for (const cc of [...new Set(groups.map((g) => g.pais))]) {
    if (cc !== "ES") targetItems.set(cc, await fetchItems(skus, cc));
  }

  const applied: string[] = [];
  const failed: Array<{ sku: string; pais: string; detalle: string }> = [];
  const manual: string[] = [];
  let quotaStop = false;
  let attempted = 0;

  for (const group of groups) {
    if (quotaStop) break;
    const cc = group.pais as QualityCountry;
    const expected = EXPECTED_LANG[cc];
    if (!expected) {
      failed.push({ sku: group.sku, pais: group.pais, detalle: "failed:bad-country" });
      if (APPLY) for (const c of group.codigos) await setQueueStatus(group.sku, group.pais, c, "failed:bad-country").catch(() => {});
      continue;
    }
    const autoCodigos = group.codigos.filter(isAutoFixable);
    const manualCodigos = group.codigos.filter((c) => !isAutoFixable(c));
    if (manualCodigos.length) {
      manual.push(...manualCodigos.map((c) => `${group.sku}|${cc}|${c}`));
      if (APPLY) for (const c of manualCodigos) await setQueueStatus(group.sku, group.pais, c, "failed:needs-manual").catch(() => {});
    }
    if (!autoCodigos.length) continue;

    attempted += 1;
    const mid = EU_MARKETPLACES[cc].id;
    const esItem = esItems.get(group.sku);
    const targetItem = (cc === "ES" ? esItems : targetItems.get(cc))?.get(group.sku);
    if (!esItem || !targetItem) {
      failed.push({ sku: group.sku, pais: cc, detalle: "failed:no-listing" });
      if (APPLY) for (const c of autoCodigos) await setQueueStatus(group.sku, cc, c, "failed:no-listing").catch(() => {});
      continue;
    }
    const src = sourceTexts(esItem, EU_MARKETPLACES.ES.id);
    const cur = sourceTexts(targetItem, mid);
    const tag = `${expected.tagPrefix}_${cc}`;
    const hasLang = autoCodigos.some((c) => c.startsWith("LANG_"));
    const fieldWrong = (curText: string, esText: string) =>
      textsIdentical(curText, esText) ||
      (() => { const cls = classifyLanguage(curText); return cls.determinate && cls.lang !== expected.lang; })();

    const needTitle =
      (hasLang && src.titulo.trim() !== "" && (!cur.titulo.trim() || fieldWrong(cur.titulo, src.titulo))) ||
      (autoCodigos.includes("TITLE_TOO_LONG") && cur.titulo.trim() !== "");
    const needBullets =
      (autoCodigos.includes("NO_BULLETS") || autoCodigos.includes("FEW_BULLETS") ||
        (hasLang && src.bullets.length > 0 && fieldWrong(cur.bullets.join(" "), src.bullets.join(" "))));
    const needDesc =
      (autoCodigos.includes("NO_DESCRIPTION") || autoCodigos.includes("SHORT_DESCRIPTION") ||
        (hasLang && src.descripcion.trim() !== "" && (!cur.descripcion.trim() || fieldWrong(cur.descripcion, src.descripcion))));

    if (!needTitle && !needBullets && !needDesc) {
      const detalle = "ya-ok: el contenido ya no está en idioma equivocado";
      applied.push(`${group.sku}|${cc}|${detalle}`);
      if (APPLY) for (const c of autoCodigos) await setQueueStatus(group.sku, cc, c, "applied", detalle).catch(() => {});
      continue;
    }
    if ((needBullets && !src.bullets.length) || (needDesc && !src.descripcion.trim())) {
      const detalle = "failed:no-es-source";
      failed.push({ sku: group.sku, pais: cc, detalle });
      if (APPLY) for (const c of autoCodigos) await setQueueStatus(group.sku, cc, c, detalle).catch(() => {});
      continue;
    }

    // Traducir campos necesarios con invarianza numérica y control de idioma.
    let patches: ListingsItemPatch["patches"] = [];
    let outcome: Outcome | null = null;
    const rawEntries = (name: string): AttrEntry[] =>
      ((targetItem.attributes as Record<string, unknown> | undefined)?.[name] as AttrEntry[] | undefined) ?? [];

    let propuestaHighlight: string | null = null;
    if (needTitle) {
      // Base del título: traducido desde ES si está en idioma equivocado; si no, el actual.
      let rawTitle = cur.titulo;
      let numbersSource = cur.titulo;
      if (hasLang && fieldWrong(cur.titulo, src.titulo)) {
        const t = await translate(src.titulo, cache, expected.lang);
        if (t === null) outcome = { kind: "quota", detalle: "sin cupo de traducción" };
        else if (!numbersMatch(src.titulo, t)) outcome = { kind: "failed", detalle: "failed:numeric-mismatch:titulo" };
        else if (classifyLanguage(t).determinate && classifyLanguage(t).lang !== expected.lang) outcome = { kind: "failed", detalle: "failed:still-wrong-lang:titulo" };
        else {
          rawTitle = t;
          numbersSource = src.titulo;
        }
      }
      if (!outcome && autoCodigos.includes("TITLE_TOO_LONG")) {
        const propuesta = proposeTitle({
          titulo: rawTitle,
          pais: cc,
          sku: group.sku,
          bullets: cur.bullets,
          highlightActual: cur.highlight,
        });
        if (!propuesta) outcome = { kind: "failed", detalle: "failed:proposal-null:titulo" };
        else if (!numbersMatch(numbersSource, propuesta.tituloNuevo)) outcome = { kind: "failed", detalle: "failed:numeric-mismatch:titulo" };
        else {
          propuestaHighlight = propuesta.highlightNuevo;
          patches.push({ op: "replace", path: "/attributes/item_name", value: patchedEntries(rawEntries("item_name"), { value: propuesta.tituloNuevo, language_tag: tag, marketplace_id: mid }) });
        }
      } else if (!outcome && rawTitle !== cur.titulo) {
        patches.push({ op: "replace", path: "/attributes/item_name", value: patchedEntries(rawEntries("item_name"), { value: rawTitle, language_tag: tag, marketplace_id: mid }) });
      }
    }
    if (!outcome && needBullets) {
      const ts = await translateBullets(src.bullets, cache, expected.lang);
      if (ts === null) outcome = { kind: "quota", detalle: "sin cupo de traducción" };
      else if (!numbersMatch(src.bullets.join(" "), ts.join(" "))) outcome = { kind: "failed", detalle: "failed:numeric-mismatch:bullets" };
      else if (classifyLanguage(ts.join(" ")).determinate && classifyLanguage(ts.join(" ")).lang !== expected.lang) outcome = { kind: "failed", detalle: "failed:still-wrong-lang:bullets" };
      else {
        const first = { value: ts[0], language_tag: tag, marketplace_id: mid };
        const entries = patchedEntries(rawEntries("bullet_point"), first);
        for (const b of ts.slice(1)) entries.push({ value: b, language_tag: tag, marketplace_id: mid });
        patches.push({ op: "replace", path: "/attributes/bullet_point", value: entries });
      }
    }
    if (!outcome && needDesc) {
      const t = await translateLong(src.descripcion, cache, expected.lang);
      if (t === null) outcome = { kind: "quota", detalle: "sin cupo de traducción" };
      else if (!numbersMatch(src.descripcion, t)) outcome = { kind: "failed", detalle: "failed:numeric-mismatch:descripcion" };
      else if (classifyLanguage(t).determinate && classifyLanguage(t).lang !== expected.lang) outcome = { kind: "failed", detalle: "failed:still-wrong-lang:descripcion" };
      else patches.push({ op: "replace", path: "/attributes/product_description", value: patchedEntries(rawEntries("product_description"), { value: t, language_tag: tag, marketplace_id: mid }) });
    }

    // Highlight (title_differentiation): crear si falta (propuesta o traducción
    // del de ES) o traducirlo si está en idioma equivocado y el grupo aprobó idioma.
    if (!outcome) {
      let highlightText = propuestaHighlight;
      if (
        highlightText &&
        classifyLanguage(highlightText).determinate &&
        classifyLanguage(highlightText).lang !== expected.lang
      ) {
        highlightText = null; // venía de bullets en otro idioma: se omite, no bloquea el título
      }
      if (
        !highlightText &&
        src.highlight &&
        (hasLang || autoCodigos.includes("TITLE_TOO_LONG")) &&
        (!cur.highlight || (hasLang && fieldWrong(cur.highlight, src.highlight)))
      ) {
        const th = await translateLong(src.highlight, cache, expected.lang);
        if (th === null) outcome = { kind: "quota", detalle: "sin cupo de traducción" };
        else {
          let candidate = th.trim();
          while (candidate.length > 125) {
            const sp = candidate.lastIndexOf(" ", 125);
            candidate = candidate.slice(0, sp > 40 ? sp : 125).trim();
          }
          if (numbersMatch(src.highlight, candidate) &&
              !(classifyLanguage(candidate).determinate && classifyLanguage(candidate).lang !== expected.lang)) {
            highlightText = candidate;
          }
        }
      }
      if (!outcome && highlightText) {
        patches.push({
          op: "replace",
          path: "/attributes/title_differentiation",
          value: patchedEntries(rawEntries("title_differentiation"), { value: highlightText, language_tag: tag, marketplace_id: mid }),
        });
      }
    }

    if (!outcome && !patches.length) {
      const detalle = "ya-ok: nada que parchear";
      applied.push(`${group.sku}|${cc}|${detalle}`);
      if (APPLY) for (const c of autoCodigos) await setQueueStatus(group.sku, cc, c, "applied", detalle).catch(() => {});
      continue;
    }

    if (outcome?.kind === "quota") {
      quotaStop = true;
      log(`[quality-fix] ${group.sku} ${cc}: cupo de traducción agotado; paro aquí y sigo en el siguiente bloque`);
      break;
    }
    if (outcome?.kind === "failed") {
      failed.push({ sku: group.sku, pais: cc, detalle: outcome.detalle });
      if (APPLY) for (const c of autoCodigos) await setQueueStatus(group.sku, cc, c, outcome.detalle).catch(() => {});
      continue;
    }

    const summary = targetItem.summaries?.find((s) => s.marketplaceId === mid) ?? targetItem.summaries?.[0];
    const productType = summary?.productType ?? "PRODUCT";
    const payload: ListingsItemPatch = { productType, patches };
    const params = { sellerId: env.sellerId, sku: group.sku, marketplaceIds: [mid] };

    let preview = await patchListingsItem(client, params, payload, { mode: "VALIDATION_PREVIEW" });
    if (preview.status === "INVALID" && patches.some((p) => p.path === "/attributes/title_differentiation")) {
      // El highlight puede ser rechazado (p. ej. claims, error 99300): se reintenta solo el título.
      patches = patches.filter((p) => p.path !== "/attributes/title_differentiation");
      payload.patches = patches;
      log(`[quality-fix] ${group.sku} ${cc}: highlight rechazado en preview; reintento sin highlight`);
      preview = await patchListingsItem(client, params, payload, { mode: "VALIDATION_PREVIEW" });
    }
    if (preview.status === "INVALID") {
      const detalle = `failed:preview-invalid:${preview.issues?.[0]?.code ?? ""} ${preview.issues?.[0]?.message ?? ""}`.trim();
      failed.push({ sku: group.sku, pais: cc, detalle });
      if (APPLY) for (const c of autoCodigos) await setQueueStatus(group.sku, cc, c, detalle.slice(0, 180)).catch(() => {});
      continue;
    }

    if (!APPLY) {
      applied.push(`${group.sku}|${cc}|preview-ok (${patches.map((p) => p.path).join(", ")})`);
      log(`[quality-fix] PREVIEW ${group.sku} ${cc}: ${patches.map((p) => p.path).join(", ")}`);
      continue;
    }

    const res = await patchListingsItem(client, params, payload);
    if (res.status === "ACCEPTED" || res.status === "VALID") {
      applied.push(`${group.sku}|${cc}|applied (${patches.map((p) => p.path).join(", ")})`);
      for (const c of autoCodigos) await setQueueStatus(group.sku, cc, c, "applied").catch(() => {});
      log(`[quality-fix] APLICADO ${group.sku} ${cc}: ${patches.map((p) => p.path).join(", ")}`);
    } else {
      const detalle = `failed:patch-rejected:${res.issues?.[0]?.code ?? ""} ${res.issues?.[0]?.message ?? ""}`.trim();
      failed.push({ sku: group.sku, pais: cc, detalle });
      for (const c of autoCodigos) await setQueueStatus(group.sku, cc, c, detalle.slice(0, 180)).catch(() => {});
    }

    if (attempted % 10 === 0) await saveCache(cache).catch(() => {});
  }

  await saveCache(cache).catch(() => {});
  const report = {
    at: new Date().toISOString(),
    modo: APPLY ? "apply" : "preview",
    gruposAprobados: groups.length,
    intentados: attempted,
    aplicados: applied,
    fallidos: failed,
    manual: manual.slice(0, 200),
    cortePorCupo: quotaStop,
  };
  try {
    await sbUpsert(REPORT_KEY, report);
    await mkdir(path.resolve(process.cwd(), "data/listing-quality"), { recursive: true });
    await writeFile(path.resolve(process.cwd(), "data/listing-quality/fix-last-run.json"), JSON.stringify(report, null, 2));
  } catch {
    // best-effort
  }
  console.log("[quality-fix] informe:", JSON.stringify(report));
}

const log = (...args: unknown[]) => console.log(...(args as [unknown, ...unknown[]]));

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

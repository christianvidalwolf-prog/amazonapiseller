/**
 * Agente diario de calidad de listings (fase 1: SOLO LECTURA).
 * Barre el catálogo en ES/DE/FR/IT y detecta incompletos, idioma equivocado y
 * medidas contradictorias (ver specs/listings/quality.spec.md). No escribe en
 * Amazon. Guarda estado + hallazgos en Supabase y avisa por email solo de lo
 * nuevo P0/P1.
 *
 * Uso:
 *   npm run listing:quality
 *   MAX_SKUS_PER_COUNTRY=150 QUALITY_COUNTRIES=DE,FR npm run listing:quality   # piloto
 *   SKUS=12345VC,67890VC npm run listing:quality                               # lista explícita
 *
 * Salidas (Supabase): alerts:listing-quality:last-run (+ findings por trozos,
 * estado por trozos para el diff entre días). Sin SUPABASE_*: consola y
 * data/listing-quality/last-summary.json.
 */
import { createTransport } from "nodemailer";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import {
  searchListingsItems,
  type ListingsSearchItem,
} from "../src/spapi/endpoints/listingsItems";
import { parseIgnoreRules } from "./lib/fba-watch";
import {
  evaluateListing,
  findingKey,
  hashContent,
  newFindings,
  qualityHtml,
  qualitySubject,
  sortFindings,
  type Finding,
  type QualityCountry,
  type StructuredMeasures,
} from "./lib/listing-quality";

const REPORT_KEY = "alerts:listing-quality:last-run";
const STATE_META_KEY = "alerts:listing-quality:state:meta";
const stateChunkKey = (i: number) => `alerts:listing-quality:state:${String(i).padStart(4, "0")}`;
const FINDINGS_META_KEY = "alerts:listing-quality:findings:meta";
const findingsChunkKey = (i: number) => `alerts:listing-quality:findings:${String(i).padStart(4, "0")}`;
const STATE_CHUNK = 1000;
const FINDINGS_CHUNK = 500;
const WORKERS = 3;

const countries = (process.env.QUALITY_COUNTRIES ?? "ES,DE,FR,IT")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter((c): c is QualityCountry => c in EU_MARKETPLACES && c !== "UK" && c !== "NL" && c !== "PL" && c !== "SE" && c !== "BE");
// ES primero siempre: sus textos son la referencia para detectar copias sin traducir.
const orderedCountries = [...countries].sort((a, b) => (a === "ES" ? -1 : b === "ES" ? 1 : 0));
const maxSkus = Number(process.env.MAX_SKUS_PER_COUNTRY ?? "0") || Infinity;
const explicitSkus = (process.env.SKUS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const ignoreFile = process.env.LISTING_QUALITY_IGNORE_FILE ?? path.resolve(process.cwd(), "..", "listing_quality_ignore.txt");
const catalogFile = process.env.CATALOG_FILE ?? path.resolve(process.cwd(), "..", "catalogo_completo.csv");

const client = new SpApiClient({ credentials: env.spApi });

/* ---------------- universo ---------------- */

/** Parser delimitado mínimo con entrecomillado (el catálogo trae títulos con `;`). */
function parseDelimited(text: string, delimiter = ";"): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1; }
        else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field); field = "";
      if (row.some((f) => f.trim())) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

async function loadUniverse(): Promise<string[]> {
  if (explicitSkus.length) return explicitSkus;
  let text: string;
  try {
    text = await readFile(catalogFile, "utf8");
  } catch {
    throw new Error(`No se encuentra ${catalogFile} (el workflow lo restaura de caché o lo regenera)`);
  }
  const rows = parseDelimited(text.replace(/^\uFEFF/, ""));
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const skuCol = header.indexOf("seller-sku");
  const statusCol = header.indexOf("status");
  if (skuCol < 0 || statusCol < 0) throw new Error("catalogo_completo.csv sin columnas seller-sku/status");
  const skus = rows
    .slice(1)
    .filter((r) => (r[statusCol] ?? "").trim().toLowerCase() === "active")
    .map((r) => (r[skuCol] ?? "").trim())
    .filter(Boolean);
  return [...new Set(skus)];
}

/* ---------------- extracción de atributos ---------------- */

type AttrEntry = { marketplace_id?: string; language_tag?: string; value?: unknown; media_location?: string; [k: string]: unknown };

function entriesFor(item: ListingsSearchItem, name: string, mid: string): AttrEntry[] {
  const raw = (item.attributes as Record<string, unknown> | undefined)?.[name];
  if (!Array.isArray(raw)) return [];
  return (raw as AttrEntry[]).filter((e) => !e?.marketplace_id || e.marketplace_id === mid);
}

function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "value" in (value as Record<string, unknown>)) {
    const v = (value as Record<string, unknown>).value;
    return typeof v === "string" ? v : "";
  }
  return "";
}

function fieldTexts(item: ListingsSearchItem, name: string, mid: string): { texts: string[]; tags: string[] } {
  const texts: string[] = [];
  const tags = new Set<string>();
  for (const e of entriesFor(item, name, mid)) {
    const t = textOf(e.value ?? e).trim();
    if (!t) continue;
    texts.push(t);
    if (typeof e.language_tag === "string") tags.add(e.language_tag);
  }
  return { texts, tags: [...tags].sort() };
}

function firstMeasureValue(v: unknown): number | null {
  if (typeof v === "number") return v;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.value === "number") {
      const unit = String(o.unit ?? "centimeters").toLowerCase();
      if (unit.includes("milli")) return o.value / 10;
      if (unit.includes("inch") || unit.includes("pouce") || unit.includes("pollic") || unit === "in") return o.value * 2.54;
      if (unit === "meters" || unit === "metres") return o.value * 100;
      return o.value;
    }
  }
  return null;
}

function dimsFromEntry(entries: AttrEntry[]): number[] | null {
  if (!entries.length) return null;
  let v: unknown = entries[0].value ?? entries[0];
  if (Array.isArray(v)) v = v[0];
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const dims: number[] = [];
  for (const k of ["length", "depth", "width", "height", "thickness"]) {
    const n = firstMeasureValue(o[k]);
    if (n !== null) dims.push(Math.round(n * 100) / 100);
  }
  return dims.length ? dims : null;
}

function scalarMeasure(item: ListingsSearchItem, name: string, mid: string): number | null {
  for (const e of entriesFor(item, name, mid)) {
    const n = firstMeasureValue(e.value ?? e);
    if (n !== null) return Math.round(n * 100) / 100;
  }
  return null;
}

function structuredMeasures(item: ListingsSearchItem, mid: string): StructuredMeasures {
  let itemDims: number[] | null = null;
  for (const name of ["item_dimensions", "item_length_width_height", "item_depth_width_height", "item_length_width_thickness", "item_display_dimensions"]) {
    itemDims = dimsFromEntry(entriesFor(item, name, mid));
    if (itemDims) break;
  }
  if (!itemDims) {
    const len = scalarMeasure(item, "item_length", mid);
    if (len !== null) itemDims = [len];
  }
  const pkg = dimsFromEntry(entriesFor(item, "item_package_dimensions", mid));
  return { item: itemDims, paquete: pkg };
}

/* ---------------- Supabase (mismo patrón que el resto de scripts) ---------------- */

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

type StateEntry = { h: string; k: string[] };
type QualityState = Record<string, StateEntry>;

async function loadState(): Promise<QualityState> {
  if (!supabaseConfig()) return {};
  const meta = (await sbGet(STATE_META_KEY)) as { chunks?: number } | null;
  const n = meta?.chunks ?? 0;
  if (!n) return {};
  const parts = await Promise.all(
    Array.from({ length: n }, (_, i) => sbGet(stateChunkKey(i)) as Promise<QualityState | null>),
  );
  return Object.assign({}, ...parts.filter(Boolean));
}

async function saveState(state: QualityState): Promise<void> {
  const entries = Object.entries(state);
  const chunks: QualityState[] = [];
  for (let i = 0; i < entries.length; i += STATE_CHUNK) chunks.push(Object.fromEntries(entries.slice(i, i + STATE_CHUNK)));
  const list = chunks.length ? chunks : [{}];
  for (let i = 0; i < list.length; i += 1) await sbUpsert(stateChunkKey(i), list[i]);
  await sbUpsert(STATE_META_KEY, { chunks: list.length, entries: entries.length, updatedAt: new Date().toISOString() });
}

async function saveFindings(findings: Finding[]): Promise<void> {
  const chunks: Finding[][] = [];
  for (let i = 0; i < findings.length; i += FINDINGS_CHUNK) chunks.push(findings.slice(i, i + FINDINGS_CHUNK));
  const list = chunks.length ? chunks : [[]];
  for (let i = 0; i < list.length; i += 1) await sbUpsert(findingsChunkKey(i), list[i]);
  await sbUpsert(FINDINGS_META_KEY, { chunks: list.length, entries: findings.length, updatedAt: new Date().toISOString() });
}

async function saveReport(report: Record<string, unknown>): Promise<void> {
  await sbUpsert(REPORT_KEY, report);
  try {
    await mkdir(path.resolve(process.cwd(), "data/listing-quality"), { recursive: true });
    await writeFile(path.resolve(process.cwd(), "data/listing-quality/last-summary.json"), JSON.stringify(report, null, 2));
  } catch {
    // el resumen local es best-effort
  }
}

/* ---------------- email ---------------- */

async function sendEmail(subject: string, html: string): Promise<string> {
  const user = (process.env.GMAIL_USER || "").trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s/g, "");
  if (!user || !pass) return "sin-secretos-gmail";
  const to = (process.env.ALERT_EMAIL_TO || "").trim() || "christianvidalwolf@gmail.com";
  const transport = createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  await transport.sendMail({ from: `Calidad listings <${user}>`, to, subject, html });
  return `enviado a ${to}`;
}

/* ---------------- barrido ---------------- */

async function searchWithRetry(skus: string[], mid: string) {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      return await searchListingsItems(client, {
        sellerId: env.sellerId,
        marketplaceId: mid,
        identifiers: skus,
        identifiersType: "SKU",
        includedData: ["summaries", "attributes", "issues"],
        pageSize: 20,
      });
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!/429|QuotaExceeded|throttl/i.test(msg) || attempt === 5) throw err;
      await new Promise((r) => setTimeout(r, Math.min(60_000, 1000 * 2 ** attempt)));
    }
  }
  throw lastErr;
}

interface CountryResult {
  findings: Finding[];
  state: QualityState;
  revisados: number;
  sinFicha: number;
  errores: Array<{ sku: string; error: string }>;
  ignorados: number;
}

async function crawlCountry(
  cc: QualityCountry,
  universe: string[],
  esTexts: Map<string, { titulo: string; bulletsJoined: string; descripcion: string }>,
  ignoreRules: ReturnType<typeof parseIgnoreRules>,
): Promise<CountryResult> {
  const mid = EU_MARKETPLACES[cc].id;
  const skus = universe.slice(0, maxSkus === Infinity ? undefined : maxSkus);
  const chunks: string[][] = [];
  for (let i = 0; i < skus.length; i += 20) chunks.push(skus.slice(i, i + 20));

  const findings: Finding[] = [];
  const state: QualityState = {};
  const errores: CountryResult["errores"] = [];
  let revisados = 0;
  let sinFicha = 0;
  let ignorados = 0;
  let nextChunk = 0;

  const worker = async () => {
    while (nextChunk < chunks.length) {
      const chunk = chunks[nextChunk];
      nextChunk += 1;
      let page;
      try {
        page = await searchWithRetry(chunk, mid);
      } catch (err) {
        for (const sku of chunk) errores.push({ sku, error: err instanceof Error ? err.message.slice(0, 160) : String(err) });
        continue;
      }
      const bySku = new Map((page.items ?? []).map((it) => [it.sku, it]));
      for (const sku of chunk) {
        const item = bySku.get(sku);
        const summary = item?.summaries?.find((s) => s.marketplaceId === mid) ?? item?.summaries?.[0];
        if (!item || !summary) { sinFicha += 1; continue; }
        revisados += 1;

        const tituloF = fieldTexts(item, "item_name", mid);
        const bulletsF = fieldTexts(item, "bullet_point", mid);
        const descF = fieldTexts(item, "product_description", mid);
        const kwF = fieldTexts(item, "generic_keyword", mid);
        const sizeF = fieldTexts(item, "size", mid);
        const titulo = tituloF.texts[0] ?? summary.itemName ?? "";
        const descripcion = descF.texts.join("\n");
        const bulletsJoined = bulletsF.texts.join(" ");

        if (cc === "ES") {
          esTexts.set(sku, { titulo, bulletsJoined, descripcion });
        }

        const imagenPrincipal = entriesFor(item, "main_product_image_locator", mid).some(
          (e) =>
            (typeof e.media_location === "string" && e.media_location.trim()) ||
            textOf(e.value ?? e).trim(),
        );
        const estructuradas = structuredMeasures(item, mid);
        const comprable = (summary.status ?? []).includes("BUYABLE");

        let itemFindings = evaluateListing({
          sku,
          pais: cc,
          asin: summary.asin ?? null,
          comprable,
          titulo,
          bullets: bulletsF.texts,
          descripcion,
          keywords: kwF.texts,
          sizeTexts: sizeF.texts,
          tags: { titulo: tituloF.tags, bullets: bulletsF.tags, descripcion: descF.tags },
          es: cc === "ES" ? null : (esTexts.get(sku) ?? null),
          estructuradas,
          imagenPrincipal,
          issues: (item.issues ?? []).map((i) => ({ code: i.code, message: i.message, severity: i.severity })),
        });

        if (ignoreRules.length) {
          const kept = itemFindings.filter(
            (f) => !ignoreRules.some(
              (r) => r.sku === sku && (r.pais === "*" || r.pais === cc) && (!r.motivo || f.codigo === r.motivo || f.detalle.includes(r.motivo)),
            ),
          );
          ignorados += itemFindings.length - kept.length;
          itemFindings = kept;
        }
        findings.push(...itemFindings);

        const h = hashContent([
          titulo,
          bulletsJoined,
          descripcion,
          kwF.texts.join(" "),
          JSON.stringify(estructuradas),
          imagenPrincipal ? "img" : "noimg",
        ]);
        state[`${sku}|${cc}`] = { h, k: itemFindings.map(findingKey) };
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(WORKERS, chunks.length) }, worker));
  return { findings, state, revisados, sinFicha, errores, ignorados };
}

/* ---------------- main ---------------- */

async function main() {
  const universe = await loadUniverse();
  let ignoreRules: ReturnType<typeof parseIgnoreRules> = [];
  try {
    ignoreRules = parseIgnoreRules(await readFile(ignoreFile, "utf8"));
  } catch {
    // sin fichero: sin ignorados
  }

  let prevState: QualityState = {};
  try {
    prevState = await loadState();
  } catch (err) {
    console.warn(`[quality] estado previo no leído (${err instanceof Error ? err.message : err}); el diff tratará todo como nuevo`);
  }
  const prevKeys = new Set(Object.values(prevState).flatMap((e) => e.k));

  const esTexts = new Map<string, { titulo: string; bulletsJoined: string; descripcion: string }>();
  const allFindings: Finding[] = [];
  const mergedState: QualityState = { ...prevState };
  const countryErrors: Array<{ pais: string; error: string }> = [];
  let revisados = 0;
  let sinFicha = 0;
  let ignorados = 0;
  const errores: CountryResult["errores"] = [];
  const doneCountries: string[] = [];

  const snapshotReport = (parcial: boolean, emailNote: string) => {
    const porCodigo: Record<string, number> = {};
    const porPais: Record<string, number> = {};
    const severidades = { P0: 0, P1: 0, P2: 0 };
    for (const f of allFindings) {
      porCodigo[f.codigo] = (porCodigo[f.codigo] ?? 0) + 1;
      porPais[f.pais] = (porPais[f.pais] ?? 0) + 1;
      severidades[f.severidad] += 1;
    }
    const curKeys = new Set(allFindings.map(findingKey));
    return {
      at: new Date().toISOString(),
      parcial,
      paises: doneCountries,
      universo: universe.length,
      revisados,
      sinFicha,
      ignorados,
      errores: errores.slice(0, 200),
      erroresPaises: countryErrors,
      totales: { severidades, porCodigo, porPais, hallazgos: allFindings.length },
      nuevos: newFindings(prevKeys, allFindings).length,
      resueltos: [...prevKeys].filter((k) => !curKeys.has(k)).length,
      email: emailNote,
      items: sortFindings(allFindings).slice(0, 2000),
    };
  };

  for (const cc of orderedCountries) {
    try {
      const res = await crawlCountry(cc, universe, esTexts, ignoreRules);
      allFindings.push(...res.findings);
      Object.assign(mergedState, res.state);
      revisados += res.revisados;
      sinFicha += res.sinFicha;
      ignorados += res.ignorados;
      errores.push(...res.errores);
      doneCountries.push(cc);
      console.log(
        `[quality] ${cc}: revisados=${res.revisados} sinFicha=${res.sinFicha} hallazgos=${res.findings.length} errores=${res.errores.length}`,
      );
      // Checkpoint por país: si la corrida se corta, el estado queda guardado.
      try {
        await saveState(mergedState);
        await saveFindings(sortFindings(allFindings));
        await saveReport(snapshotReport(doneCountries.length < orderedCountries.length, "pendiente"));
      } catch (err) {
        console.warn(`[quality] checkpoint ${cc} no guardado (${err instanceof Error ? err.message : err})`);
      }
    } catch (err) {
      countryErrors.push({ pais: cc, error: err instanceof Error ? err.message.slice(0, 200) : String(err) });
      console.error(`[quality] ${cc} falló:`, err);
    }
  }

  if (!doneCountries.length) {
    console.error("[quality] ningún país completado");
    process.exit(1);
  }

  const nuevos = sortFindings(newFindings(prevKeys, allFindings));
  const nuevosP0P1 = nuevos.filter((f) => f.severidad !== "P2");
  let emailNote = "sin-novedades-p0p1";
  let emailFailed = false;
  if (nuevosP0P1.length) {
    try {
      emailNote = await sendEmail(qualitySubject(nuevosP0P1), qualityHtml(nuevosP0P1, new Date().toISOString().slice(0, 10)));
    } catch (err) {
      emailFailed = true;
      emailNote = `error: ${err instanceof Error ? err.message.slice(0, 160) : String(err)}`;
    }
  }

  const report = snapshotReport(countryErrors.length > 0 || doneCountries.length < orderedCountries.length, emailNote);
  try {
    await saveState(mergedState);
    await saveFindings(sortFindings(allFindings));
    await saveReport(report);
  } catch (err) {
    console.warn(`[quality] guardado final no completado (${err instanceof Error ? err.message : err})`);
  }
  console.log("[quality] informe:", JSON.stringify({ ...report, items: `${report.items.length} (top)` }));
  if (emailFailed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

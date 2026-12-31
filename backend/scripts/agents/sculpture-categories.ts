/**
 * Equipo de agentes de saneamiento de categoría SCULPTURE: escanea todo el catálogo en todos
 * los países configurados, detecta los listings SCULPTURE erróneos y, por bloques con topes,
 * los pasa a su `productType` correcto (solo tipo + nodo de navegación; nunca precio, stock
 * ni contenido).
 *
 *   1. Escáner     → universo por marketplace desde `GET_MERCHANT_LISTINGS_ALL_DATA` y
 *                     `searchListingsItems` por identifiers en lotes de 20 (summaries:
 *                     productType, ASIN y título). Paginar sin identifiers cortaría a 1.000.
 *   2. Evidencia   → por cada SCULPTURE: S1 (mismo ASIN en otro país), S2 (Catalog Items API:
 *                     productTypes + nodo) y léxico del título. La lógica vive en
 *                     `src/lib/sculpture-case.ts` (pura y testeada); aquí solo se recoge.
 *   3. Corrector   → lo CONFIRMADO con nodo: sueltos por PUT (o LISTING_OFFER_ONLY si es fino)
 *                     y familias por lote automático (padre+hijos, preview de todo el lote
 *                     antes de escribir ninguno; topes de lotes/miembros). Sin preview válido
 *                     de todo el lote no se escribe nada de ese lote.
 *   4. Verificador → relee el listing: el tipo tiene que ser el destino y el precio intacto;
 *                     cada intento (también los fallos) cuenta en el estado hasta escalar.
 *
 * Estado e informe en Supabase (`rules:sculpture-categories:state` y `:last-run`; en simulación
 * el informe va a `:last-run:simulation` y el estado no se toca). Contrato:
 * `specs/listings/sculpture-categories.spec.md`.
 *
 * Env:
 *   SCULPTURE_AGENTS_APPLY=1       → escribe en Amazon (si no, solo valida con previews; por defecto NO escribe).
 *   SCULPTURE_COUNTRIES            → países (por defecto ES,DE,FR,IT,BE,NL,PL).
 *   SCULPTURE_AGENTS_MAX_FIXES     → tope de arreglos por ejecución (por defecto 25).
 *   SCULPTURE_AGENTS_MAX_ATTEMPTS  → intentos por caso antes de escalar (por defecto 2).
 *   SCULPTURE_AGENTS_SKUS          → lista de SKU para un bloque/piloto (sustituye al barrido completo).
 *   SCULPTURE_AGENTS_SCAN_LIMIT    → máx. de listings escaneados por país en un bloque (0 = todos).
 *   SCULPTURE_REPORT_FILE          → ruta opcional de un JSON local con el informe de la corrida.
 *   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY → estado e informes.
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { caseKey, classifyCase, evaluateFamilyLot, lexicalCandidate, planFixes, summarizePlan, type SculptureCase } from "../../src/lib/sculpture-case";
import { SpApiClient } from "../../src/spapi/client";
import { getCatalogItem } from "../../src/spapi/endpoints/catalogItems";
import { fetchProductTypeSchema, getProductTypeDefinition } from "../../src/spapi/endpoints/productTypeDefinitions";
import { createReport, downloadReportDocument, getReport, getReportDocument } from "../../src/spapi/endpoints/reports";
import { sleep } from "../../src/spapi/rateLimiter";
import { getListingsItem, previewListingsItem, putListingsItem, searchListingsItems, type ListingsItemSubmissionResponse } from "../../src/spapi/endpoints/listingsItems";
import { isGradeAndResell, isIgnored, parseIgnoreRules } from "../lib/fba-watch";

const APPLY = process.env.SCULPTURE_AGENTS_APPLY === "1";
const MAX_FIXES = Math.max(0, Number(process.env.SCULPTURE_AGENTS_MAX_FIXES ?? 25) || 25);
const MAX_ATTEMPTS = Math.max(1, Number(process.env.SCULPTURE_AGENTS_MAX_ATTEMPTS ?? 2) || 2);
const MAX_FAMILY_LOTS = Math.max(0, Number(process.env.SCULPTURE_AGENTS_MAX_FAMILY_LOTS ?? 3) || 3);
const MAX_FAMILY_MEMBERS = Math.max(0, Number(process.env.SCULPTURE_AGENTS_MAX_FAMILY_MEMBERS ?? 60) || 60);
/** Intentos por lote familiar: la propagación a summaries en hijos tarda (precedente: revisiones de 48 h). */
const MAX_FAMILY_ATTEMPTS = Math.max(1, Number(process.env.SCULPTURE_AGENTS_MAX_FAMILY_ATTEMPTS ?? 4) || 4);
const SCAN_LIMIT = Math.max(0, Number(process.env.SCULPTURE_AGENTS_SCAN_LIMIT ?? 0) || 0);
const ONLY_SKUS = new Set(
  (process.env.SCULPTURE_AGENTS_SKUS ?? "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
);
const COUNTRIES = (process.env.SCULPTURE_COUNTRIES ?? "ES,DE,FR,IT,BE,NL,PL")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter((c) => c in EU_MARKETPLACES);

const BLOCKED_FILE = path.resolve(process.cwd(), "..", "blocked_skus.txt");
const BLOCKED = new Set(
  fs.existsSync(BLOCKED_FILE)
    ? fs.readFileSync(BLOCKED_FILE, "utf-8").split(/\r?\n/).map((l) => l.trim().toUpperCase()).filter((l) => l && !l.startsWith("#"))
    : [],
);
const IGNORE_FILE = process.env.SCULPTURE_IGNORE_FILE ?? path.resolve(process.cwd(), "..", "sculpture_ignore.txt");
const ignoreRules = fs.existsSync(IGNORE_FILE) ? parseIgnoreRules(fs.readFileSync(IGNORE_FILE, "utf-8")) : [];

const STATE_KEY = "rules:sculpture-categories:state";
const NODES_KEY = "rules:sculpture-categories:nodes";
const REPORT_KEY = "rules:sculpture-categories:last-run";
const SIMULATION_REPORT_KEY = "rules:sculpture-categories:last-run:simulation";

const supabaseUrl = (() => {
  const raw = (process.env.SUPABASE_URL ?? "").trim();
  return (raw && !/^https?:\/\//.test(raw) ? `https://${raw}` : raw).replace(/\/+$/, "");
})();
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

const client = new SpApiClient({ credentials: env.spApi });

// ───────────────────────────── Supabase ─────────────────────────────

async function readJson<T>(key: string): Promise<T | null> {
  if (!supabaseUrl || !supabaseKey) return null;
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/snapshots?key=eq.${encodeURIComponent(key)}&select=data&limit=1`, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ data: T }>;
    return rows[0]?.data ?? null;
  } catch {
    return null;
  }
}

async function writeJson(key: string, data: unknown): Promise<void> {
  if (!supabaseUrl || !supabaseKey) return;
  const res = await fetch(`${supabaseUrl}/rest/v1/snapshots?on_conflict=key`, {
    method: "POST",
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({ key, data, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`Supabase upsert ${key} ${res.status}: ${await res.text()}`);
}

// ───────────────────────────── Escáner ─────────────────────────────

interface ScannedEntry {
  sku: string;
  country: string;
  asin: string | null;
  productType: string | null;
  title: string;
  status: string[];
}

interface CountryScan {
  total: number;
  sculpture: number;
  ok: boolean;
  error?: string;
}

/**
 * Universo de un marketplace: todos sus SKU según `GET_MERCHANT_LISTINGS_ALL_DATA`.
 * No se pagina `searchListingsItems` sin identifiers: la API corta a 1.000 resultados
 * por búsqueda (verificado en ES: el catálogo real ronda 12.500 listings).
 */
async function universeSkus(cc: string): Promise<string[]> {
  const mpId = EU_MARKETPLACES[cc].id;
  const { reportId } = await createReport(client, { reportType: "GET_MERCHANT_LISTINGS_ALL_DATA", marketplaceIds: [mpId] });
  for (let i = 0; i < 90; i++) {
    await sleep(20_000);
    const status = await getReport(client, reportId);
    if (status.processingStatus === "FATAL" || status.processingStatus === "CANCELLED") {
      throw new Error(`GET_MERCHANT_LISTINGS_ALL_DATA ${status.processingStatus}`);
    }
    if (status.processingStatus === "DONE" && status.reportDocumentId) {
      const text = (await downloadReportDocument(await getReportDocument(client, status.reportDocumentId))).toString("utf-8");
      const [head, ...lines] = text.split(/\r?\n/).filter(Boolean);
      const skuCol = (head ?? "").replace(/^\uFEFF/, "").split("\t").indexOf("seller-sku");
      if (skuCol < 0) throw new Error("informe de listings sin columna seller-sku");
      const skus = new Set<string>();
      for (const line of lines) {
        const sku = line.split("\t")[skuCol]?.trim();
        if (sku) skus.add(sku);
      }
      return [...skus];
    }
  }
  throw new Error("GET_MERCHANT_LISTINGS_ALL_DATA: Amazon no completó el informe en 30 min");
}

/** Búsqueda por identifiers (lotes de 20) con reintento propio ante 429/cuota, como el agente de calidad. */
async function searchChunk(cc: string, skus: string[]): Promise<ScannedEntry[]> {
  const mpId = EU_MARKETPLACES[cc].id;
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const page = await searchListingsItems(client, {
        sellerId: env.sellerId,
        marketplaceId: mpId,
        includedData: ["summaries"],
        identifiers: skus,
        identifiersType: "SKU",
      });
      return (page.items ?? []).map((item) => {
        const s = item.summaries?.[0];
        return {
          sku: item.sku,
          country: cc,
          asin: s?.asin ?? null,
          productType: s?.productType ?? null,
          title: s?.itemName ?? "",
          status: s?.status ?? [],
        };
      });
    } catch (e) {
      lastError = e;
      if (!/429|QuotaExceeded|throttl/i.test(String(e))) throw e;
      await sleep(Math.min(60_000, 2 ** attempt * 2_000));
    }
  }
  throw lastError;
}

async function scanCountry(cc: string): Promise<{ entries: ScannedEntry[]; scan: CountryScan }> {
  try {
    let skus: string[];
    if (ONLY_SKUS.size) {
      skus = [...ONLY_SKUS];
    } else {
      skus = await universeSkus(cc);
      if (SCAN_LIMIT) skus = skus.slice(0, SCAN_LIMIT);
    }
    const entries: ScannedEntry[] = [];
    for (let i = 0; i < skus.length; i += 20) {
      entries.push(...(await searchChunk(cc, skus.slice(i, i + 20))));
    }
    const sculpture = entries.filter((e) => (e.productType ?? "").toUpperCase() === "SCULPTURE").length;
    console.log(`[scan] ${cc}: universo ${skus.length} SKU, ${entries.length} listings con summaries, ${sculpture} SCULPTURE`);
    return { entries, scan: { total: entries.length, sculpture, ok: true } };
  } catch (e) {
    const detail = String(e).slice(0, 300);
    console.error(`[scan] ${cc} ERROR ${detail}`);
    return { entries: [], scan: { total: 0, sculpture: 0, ok: false, error: detail } };
  }
}

// ───────────────────────────── Evidencia (S1 + S2 + familia) ─────────────────────────────

interface AttemptState {
  count: number;
  target: string;
  lastAt: string;
  lastResult: string;
}

interface AgentState {
  attempts: Record<string, AttemptState>;
  updatedAt: string;
}

/** ¿El ASIN tiene en otro país un único tipo distinto de SCULPTURE? (dispara la llamada a catálogo) */
function consistentSibling(siblings: Record<string, string | null>, ownCountry: string): string | null {
  const pts = new Set<string>();
  for (const [cc, pt] of Object.entries(siblings)) {
    if (cc === ownCountry) continue;
    const v = (pt ?? "").trim().toUpperCase();
    if (v && v !== "SCULPTURE") pts.add(v);
  }
  return pts.size === 1 ? [...pts][0] : null;
}

async function catalogEvidence(asin: string, cc: string): Promise<{ pt: string | null; node: string | null; nodeName: string | null }> {
  const mpId = EU_MARKETPLACES[cc].id;
  const resp: any = await getCatalogItem(client, { asin, marketplaceIds: [mpId], includedData: ["summaries", "productTypes", "classifications"] });
  const ptEntry = (resp.productTypes ?? []).find((p: any) => !p.marketplaceId || p.marketplaceId === mpId) ?? resp.productTypes?.[0];
  const summary = (resp.summaries ?? []).find((s: any) => s.marketplaceId === mpId) ?? resp.summaries?.[0];
  const node =
    summary?.browseClassification?.classificationId ??
    resp.classifications?.[0]?.browseNodeId ??
    resp.classifications?.[0]?.classificationId ??
    resp.classifications?.[0]?.classifications?.[0]?.classificationId ??
    null;
  return { pt: ptEntry?.productType ?? null, node: node ? String(node) : null, nodeName: summary?.browseClassification?.displayName ?? null };
}

/** Lee atributos para saber si es familia de variantes (y de qué padre) y el precio de partida. */
async function listingAttrs(sku: string, cc: string): Promise<{ isVariation: boolean; parentSku: string | null; parentage: string | null; attrs: Record<string, any> }> {
  const listing: any = await getListingsItem(client, {
    sellerId: env.sellerId,
    sku,
    marketplaceIds: [EU_MARKETPLACES[cc].id],
    includedData: ["summaries", "attributes"],
  });
  const attrs = (listing.attributes ?? {}) as Record<string, any>;
  const rel = attrs.child_parent_sku_relationship?.[0];
  const parentSku =
    typeof rel?.parent_sku === "string" ? rel.parent_sku : rel?.parent_sku?.[0]?.value ?? rel?.parent_sku?.value ?? null;
  return {
    isVariation: Boolean(attrs.parentage_level?.length || attrs.variation_theme?.length),
    parentSku: parentSku ? String(parentSku) : null,
    parentage: attrs.parentage_level?.[0]?.value ? String(attrs.parentage_level[0].value) : null,
    attrs,
  };
}

/** Importes de la oferta normal (ALL) para comprobar que el precio no se toca. */
function normalOfferAmounts(attrs: Record<string, any>): string[] {
  const offers = Array.isArray(attrs.purchasable_offer) ? attrs.purchasable_offer : [];
  const amounts: string[] = [];
  for (const offer of offers) {
    const audience = offer?.audience?.[0]?.value ?? offer?.audience?.value ?? "ALL";
    if (audience !== "ALL") continue;
    const schedule = offer?.our_price?.[0]?.schedule?.[0];
    const amount = schedule?.value_with_tax?.amount ?? schedule?.amount ?? offer?.our_price?.[0]?.value_with_tax?.amount;
    if (amount != null) amounts.push(String(amount));
  }
  return amounts.sort();
}

const issueSummary = (r: ListingsItemSubmissionResponse) =>
  (r.issues ?? []).filter((i) => i.severity === "ERROR").map((i) => i.code).join(",") || "sin errores";

const previewValid = (r: ListingsItemSubmissionResponse) =>
  r.status !== "INVALID" && !(r.issues ?? []).some((i) => i.severity === "ERROR");

/**
 * Rellena obligatorios del schema destino que el preview nombra (90220), solo con datos ya
 * presentes en el listing (nunca medidas inventadas): `item_length_width_thickness` se deriva
 * de `item_depth_width_height` (depth→length, width→width, height→thickness, patrón de
 * `fix-trivets-conversions.ts`); `power_plug_type=no_plug` y `batteries_required=false` cuando
 * el tipo destino los exige y faltan. Devuelve true si cambió algo (para re-previsualizar).
 */
function applySchemaFills(attrs: Record<string, any>, mpId: string, issues: ListingsItemSubmissionResponse["issues"]): boolean {
  let changed = false;
  for (const issue of issues ?? []) {
    const names = issue.attributeNames ?? [];
    const text = `${issue.code} ${issue.message} ${names.join(" ")}`;
    if (!attrs.item_length_width_thickness && /item_length_width_thickness|ancho artículo|item width/i.test(text)) {
      const d = attrs.item_depth_width_height?.[0];
      if (d?.depth && d?.width && d?.height) {
        attrs.item_length_width_thickness = [{ length: d.depth, width: d.width, thickness: d.height, marketplace_id: mpId }];
        changed = true;
      }
    }
    if (attrs.item_length_width_thickness?.[0] && /item_length_width_thickness|ancho artículo|item width/i.test(text)) {
      const cur = attrs.item_length_width_thickness[0];
      const d = attrs.item_depth_width_height?.[0];
      const unitOf = (v: any) => v?.unit ?? d?.width?.unit ?? d?.depth?.unit ?? "centimeters";
      const fixed = {
        length: cur.length?.value != null ? cur.length : d?.depth,
        width: cur.width?.value != null ? { value: cur.width.value, unit: unitOf(cur.width) } : d?.width,
        thickness: cur.thickness?.value != null ? cur.thickness : d?.height,
        marketplace_id: mpId,
      };
      if (fixed.length && fixed.width && fixed.thickness) {
        attrs.item_length_width_thickness = [fixed];
        changed = true;
      }
    }
    if (!attrs.power_plug_type && /power_plug_type/i.test(text)) {
      attrs.power_plug_type = [{ value: "no_plug", marketplace_id: mpId }];
      changed = true;
    }
    if (!attrs.batteries_required && /batteries_required/i.test(text)) {
      attrs.batteries_required = [{ value: false, marketplace_id: mpId }];
      changed = true;
    }
  }
  return changed;
}

// ───────────────────────────── Corrector ─────────────────────────────

interface FixOutcome {
  outcome: string;
  method?: "put" | "put-offer";
  detail: string;
}

/**
 * Relee el listing en fresco, valida el cambio de tipo con preview (PUT completo y, para
 * listings finos de solo oferta, PUT LISTING_OFFER_ONLY) y —solo con APPLY— lo envía y lo
 * verifica (tipo destino y precio intacto). Sin APPLY se queda en la validación: no escribe nada.
 */
async function attemptRetype(item: SculptureCase, target: string, node: string): Promise<FixOutcome> {
  const cc = item.country;
  const mpId = EU_MARKETPLACES[cc].id;
  const params = { sellerId: env.sellerId, sku: item.sku, marketplaceIds: [mpId] };
  const fresh: any = await getListingsItem(client, { ...params, includedData: ["summaries", "attributes"] });
  const currentPt = String(fresh.summaries?.[0]?.productType ?? "").toUpperCase();
  if (currentPt !== "SCULPTURE") return { outcome: "ya-no-es-sculpture", detail: `productType actual ${currentPt || "(sin tipo)"}` };
  const attrs = (fresh.attributes ?? {}) as Record<string, any>;
  if (attrs.parentage_level?.length || attrs.variation_theme?.length) {
    return { outcome: "es-familia", detail: "tiene atributos de variación; no se toca un hijo suelto" };
  }
  const pricesBefore = normalOfferAmounts(attrs);

  // Cambiar de tipo por PUT (determinista): el PATCH también acaba aplicando, pero con
  // propagación de minutos-horas que la relectura inmediata no ve (verificado en 16864SGI).
  // Cadena: PUT LISTING completo; si el listing
  // es fino (solo oferta, sin contenido propio), PUT LISTING_OFFER_ONLY con sus atributos
  // actuales + ASIN sugerida y el GTIN del mismo SKU en ES cuando falte localmente.
  const putAttrs = { ...attrs, recommended_browse_nodes: [{ value: node, marketplace_id: mpId }] };
  let putPreview = await previewListingsItem(client, params, { productType: target, requirements: "LISTING" as const, attributes: putAttrs });
  let fillRounds = 0;
  while (!previewValid(putPreview) && fillRounds < 3 && applySchemaFills(putAttrs, mpId, putPreview.issues)) {
    fillRounds += 1;
    putPreview = await previewListingsItem(client, params, { productType: target, requirements: "LISTING" as const, attributes: putAttrs });
  }
  let method: "put" | "put-offer" = "put";
  let requirements: "LISTING" | "LISTING_OFFER_ONLY" = "LISTING";
  let payloadAttrs = putAttrs;
  let valid = previewValid(putPreview);
  let detail = `PUT preview ${putPreview.status} (${issueSummary(putPreview)}${fillRounds ? `, ${fillRounds} relleno(s) 90220` : ""})`;
  if (!valid) {
    const offerAttrs: Record<string, any> = { ...attrs };
    const asin = fresh.summaries?.[0]?.asin;
    if (!offerAttrs.merchant_suggested_asin && asin) offerAttrs.merchant_suggested_asin = [{ value: asin, marketplace_id: mpId }];
    if (!offerAttrs.externally_assigned_product_identifier && cc !== "ES") {
      try {
        const es: any = await getListingsItem(client, { sellerId: env.sellerId, sku: item.sku, marketplaceIds: [EU_MARKETPLACES.ES.id], includedData: ["attributes"] });
        const gtin = es.attributes?.externally_assigned_product_identifier;
        if (gtin) offerAttrs.externally_assigned_product_identifier = gtin.map((e: any) => ({ ...e, marketplace_id: mpId }));
      } catch {
        // sin GTIN prestado el preview lo dirá; no se inventa ninguno
      }
    }
    const offerPreview = await previewListingsItem(client, params, { productType: target, requirements: "LISTING_OFFER_ONLY" as const, attributes: offerAttrs });
    detail = `${detail}; PUT OFFER_ONLY preview ${offerPreview.status} (${issueSummary(offerPreview)})`;
    valid = previewValid(offerPreview);
    if (!valid) return { outcome: "preview-invalid", detail };
    method = "put-offer";
    requirements = "LISTING_OFFER_ONLY";
    payloadAttrs = offerAttrs;
  }
  if (APPLY) {
    const sent = await putListingsItem(client, params, { productType: target, requirements, attributes: payloadAttrs });
    detail += ` · envío PUT ${sent.status}`;
  }
  if (!APPLY) return { outcome: "preview-valid", method, detail };

  const after: any = await getListingsItem(client, { ...params, includedData: ["summaries", "attributes"] });
  const afterPt = String(after.summaries?.[0]?.productType ?? "").toUpperCase();
  const pricesAfter = normalOfferAmounts((after.attributes ?? {}) as Record<string, any>);
  if (afterPt !== target.toUpperCase()) return { outcome: "no-aplicado", method, detail: `${detail} · al releer sigue ${afterPt || "(sin tipo)"}` };
  if (JSON.stringify(pricesBefore) !== JSON.stringify(pricesAfter)) {
    return { outcome: "aplicado-precio-distinto", method, detail: `${detail} · precio antes ${pricesBefore.join("/")} después ${pricesAfter.join("/")}` };
  }
  return { outcome: "aplicado", method, detail };
}

// ───────────────────────────── Principal ─────────────────────────────

async function main() {
  const startedAt = new Date().toISOString();
  const state: AgentState = (await readJson<AgentState>(STATE_KEY)) ?? { attempts: {}, updatedAt: startedAt };
  const nodeCache: Record<string, { node: string; votes: number; exemplars: string[]; updatedAt: string }> =
    (await readJson(NODES_KEY)) ?? {};

  // 1) Escáner por país.
  const scans: Record<string, CountryScan> = {};
  const byAsin = new Map<string, Record<string, string | null>>();
  const sculptureEntries: ScannedEntry[] = [];
  const allEntries: ScannedEntry[] = [];
  for (const cc of COUNTRIES) {
    const { entries, scan } = await scanCountry(cc);
    scans[cc] = scan;
    allEntries.push(...entries);
    for (const e of entries) {
      if (e.asin && !byAsin.has(e.asin)) byAsin.set(e.asin, {});
      if (e.asin) byAsin.get(e.asin)![cc] = (e.productType ?? "").toUpperCase() || null;
      if ((e.productType ?? "").toUpperCase() === "SCULPTURE" && !BLOCKED.has(e.sku.toUpperCase()) && !isGradeAndResell(e.sku)) {
        sculptureEntries.push(e);
      }
    }
  }

  // 2) Evidencia y casos.
  const cases: SculptureCase[] = [];
  let catalogErrors = 0;
  let ignoredByFile = 0;
  for (const e of sculptureEntries) {
    const siblings = e.asin ? byAsin.get(e.asin) ?? {} : {};
    const sibling = consistentSibling(siblings, e.country);
    const lexical = lexicalCandidate(e.title, e.country);
    let catalogPt: string | null = null;
    let node: string | null = null;
    let nodeName: string | null = null;
    if (e.asin && (sibling || lexical)) {
      try {
        const ev = await catalogEvidence(e.asin, e.country);
        catalogPt = ev.pt ? ev.pt.toUpperCase() : null;
        node = ev.node;
        nodeName = ev.nodeName;
      } catch {
        catalogErrors += 1;
      }
    }
    const item: SculptureCase = {
      sku: e.sku,
      country: e.country,
      asin: e.asin,
      title: e.title,
      productType: "SCULPTURE",
      siblingProductTypes: siblings,
      catalogProductType: catalogPt,
      catalogClassificationName: nodeName,
      browseNodeId: node,
      ...(node ? { nodeSource: "catalog" as const } : {}),
      status: e.status,
    };
    if (sibling || lexical || (catalogPt && catalogPt !== "SCULPTURE")) {
      // Solo merece la lectura de atributos si preliminary parece incidencia (familia/nodo).
      try {
        const { isVariation, parentSku, parentage } = await listingAttrs(e.sku, e.country);
        item.isVariation = isVariation;
        item.parentSku = parentSku;
        item.parentageLevel = parentage;
      } catch {
        item.isVariation = false;
      }
    }
    cases.push(item);
  }

  // 2b) Nodos destino aprendidos: para cada CONFIRMADO sin nodo (sin familia), el nodo del
  // tipo destino en ese país se aprende de listings propios ya en ese tipo (patrón NODE de
  // `scripts/variantes/eu_run.py`): hasta 5 ejemplares, voto mayoritario con mínimo 2.
  const learnedNow: Record<string, { node: string | null; votes: number; sampled: number }> = {};
  const learnNode = async (cc: string, pt: string): Promise<string | null> => {
    const key = `${cc}|${pt}`;
    if (nodeCache[key]?.node) return nodeCache[key].node;
    if (learnedNow[key]) return learnedNow[key].node;
    const exemplars = allEntries
      .filter((x) => x.country === cc && (x.productType ?? "").toUpperCase() === pt)
      .sort((a, b) => {
        const score = (x: ScannedEntry) =>
          (lexicalCandidate(x.title, cc) === pt ? 0 : 2) + (x.status.includes("BUYABLE") ? 0 : 1);
        return score(a) - score(b) || a.sku.localeCompare(b.sku);
      })
      .slice(0, 5);
    const votes = new Map<string, number>();
    for (const ex of exemplars) {
      try {
        const { attrs } = await listingAttrs(ex.sku, cc);
        const node = attrs.recommended_browse_nodes?.[0]?.value;
        if (node) votes.set(String(node), (votes.get(String(node)) ?? 0) + 1);
      } catch {
        // ejemplar ilegible: cuenta como muestreado pero sin voto
      }
    }
    const [bestNode, bestVotes] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    const node = bestNode && bestVotes >= 2 ? bestNode : null;
    learnedNow[key] = { node, votes: bestVotes, sampled: exemplars.length };
    if (node) {
      nodeCache[key] = { node, votes: bestVotes, exemplars: exemplars.map((x) => x.sku), updatedAt: new Date().toISOString() };
      if (APPLY) await writeJson(NODES_KEY, nodeCache).catch(() => undefined);
    }
    console.log(`[nodo] ${key}: ${node ?? "(sin nodo aprendido)"} votos=${bestVotes} ejemplares=${exemplars.length}`);
    return node;
  };
  for (const item of cases) {
    if (item.browseNodeId || item.isVariation) continue;
    const prelim = classifyCase(item);
    if (prelim.confidence === "CONFIRMADO" && prelim.targetProductType) {
      const node = await learnNode(item.country, prelim.targetProductType);
      if (node) {
        item.browseNodeId = node;
        item.nodeSource = "exemplar";
      }
    }
  }

  // 3) Plan: filtro de ignorados por fichero sobre la clasificación final.
  const kept: SculptureCase[] = [];
  for (const item of cases) {
    const c = classifyCase(item);
    if (c.action !== "legit" && c.action !== "ignore" && isIgnored({ sku: item.sku, pais: item.country, motivos: [c.reason] }, ignoreRules)) {
      ignoredByFile += 1;
      continue;
    }
    kept.push(item);
  }
  const attemptCounts = Object.fromEntries(Object.entries(state.attempts).map(([k, v]) => [k, v.count]));
  const plan = planFixes(kept, { maxFixes: MAX_FIXES, attempts: attemptCounts, maxAttempts: MAX_ATTEMPTS });

  // 4) Corrector en serie (nunca en paralelo escribiendo) + verificador por caso.
  const results: Array<{ sku: string; country: string; target: string | null; outcome: string; method?: string; detail: string }> = [];
  for (const p of plan.work) {
    const target = p.classification.targetProductType;
    if (!target || !p.item.browseNodeId) continue;
    let outcome: FixOutcome;
    try {
      outcome = await attemptRetype(p.item, target, p.item.browseNodeId);
    } catch (e) {
      outcome = { outcome: "error", detail: String(e).slice(0, 300) };
    }
    const key = caseKey({ ...p.item, targetProductType: target });
    results.push({ sku: p.item.sku, country: p.item.country, target, outcome: outcome.outcome, method: outcome.method, detail: outcome.detail });
    console.log(`[fix] ${p.item.sku}|${p.item.country} SCULPTURE>${target} ${outcome.method ?? ""} ${outcome.outcome} — ${outcome.detail}`);
    if (APPLY) {
      const prev = state.attempts[key];
      state.attempts[key] = {
        count: (prev?.count ?? 0) + 1,
        target,
        lastAt: new Date().toISOString(),
        lastResult: outcome.outcome,
      };
      state.updatedAt = new Date().toISOString();
      await writeJson(STATE_KEY, state).catch(() => undefined); // incremental: un corte no pierde intentos
    }
  }

  // 4b) Lotes familiares automáticos: padre + todos sus hijos de un país se migran juntos al
  // mismo tipo destino. Se enumeran los hijos por las relaciones de catálogo del ASIN del
  // padre; se previsualiza el lote ENTERO (sin preview válido de todos, no se escribe ninguno)
  // y solo entonces se envía (padre primero). Topes: lotes y miembros por ejecución, e intentos
  // por lote en el estado (`FAMILY:<padre>|<país>|SCULPTURE>DESTINO`).
  const familyResults: Array<{ parentSku: string; country: string; target: string | null; members: string[]; outcome: string; detail: string; attempts: number }> = [];
  const familyAborted: Array<{ parentSku: string; country: string; reason: string }> = [];
  {
    interface MemberInfo { sku: string; pt: string | null; asin: string | null; title: string; brand: string | null; theme: string | null; attrs: Record<string, any> }
    const caseBySkuCc = new Map(kept.map((c) => [`${c.sku}|${c.country}`, c] as const));
    const fetchMember = async (sku: string, cc: string): Promise<MemberInfo | null> => {
      try {
        const listing: any = await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [EU_MARKETPLACES[cc].id], includedData: ["summaries", "attributes"] });
        const attrs = (listing.attributes ?? {}) as Record<string, any>;
        const s = listing.summaries?.[0] ?? {};
        return {
          sku,
          pt: s.productType ? String(s.productType).toUpperCase() : null,
          asin: s.asin ?? null,
          title: s.itemName ?? "",
          brand: attrs.brand?.[0]?.value ? String(attrs.brand[0].value) : null,
          theme: attrs.variation_theme?.[0]?.name ? String(attrs.variation_theme[0].name) : null,
          attrs,
        };
      } catch {
        return null;
      }
    };
    const asinToSkuIn = (cc: string) => {
      const m = new Map<string, string>();
      for (const e of allEntries) if (e.country === cc && e.asin) m.set(e.asin, e.sku);
      return m;
    };
    const resolveAsins = async (cc: string, asins: string[]): Promise<Map<string, string>> => {
      const out = new Map<string, string>();
      for (let i = 0; i < asins.length; i += 20) {
        try {
          const page = await searchListingsItems(client, { sellerId: env.sellerId, marketplaceId: EU_MARKETPLACES[cc].id, includedData: ["summaries"], identifiers: asins.slice(i, i + 20), identifiersType: "ASIN" });
          for (const item of page.items ?? []) {
            const asin = item.summaries?.[0]?.asin;
            if (asin) out.set(asin, item.sku);
          }
        } catch {
          // sin resolver: el lote abortará por hijo sin SKU
        }
      }
      return out;
    };
    const themeEnumCache = new Map<string, string[] | null>();
    const findThemeEnum = (node: any, depth = 0): any => {
      if (depth > 8 || !node || typeof node !== "object") return null;
      if (node.properties?.variation_theme) return node.properties.variation_theme;
      for (const k of Object.keys(node)) {
        const r = findThemeEnum(node[k], depth + 1);
        if (r) return r;
      }
      return null;
    };
    const themeEnumFor = async (cc: string, target: string): Promise<string[] | null> => {
      const key = `${cc}|${target}`;
      if (themeEnumCache.has(key)) return themeEnumCache.get(key) ?? null;
      let vals: string[] | null = null;
      try {
        const def = await getProductTypeDefinition(client, { productType: target, marketplaceId: EU_MARKETPLACES[cc].id, sellerId: env.sellerId });
        const schema: any = await fetchProductTypeSchema(def);
        const vt = findThemeEnum(schema);
        const found = vt?.items?.properties?.name?.enum ?? vt?.items?.properties?.name?.items?.enum ?? vt?.items?.enum ?? null;
        vals = Array.isArray(found) ? found.map(String) : null;
      } catch {
        vals = null;
      }
      themeEnumCache.set(key, vals);
      return vals;
    };

    // Padres candidatos: hijos CONFIRMADO de familia (clasificación con veto) y padres a sí mismos.
    const parentGroups = new Map<string, { parentSku: string; country: string; sculptureMembers: Set<string> }>();
    for (const item of kept) {
      if (!item.isVariation || classifyCase(item).confidence !== "CONFIRMADO") continue;
      const parentSku = item.parentageLevel === "parent" ? item.sku : item.parentSku;
      if (!parentSku) continue;
      const key = `${parentSku}|${item.country}`;
      if (!parentGroups.has(key)) parentGroups.set(key, { parentSku, country: item.country, sculptureMembers: new Set() });
      parentGroups.get(key)!.sculptureMembers.add(item.sku);
    }

    interface LotCandidate { parentSku: string; country: string; members: MemberInfo[]; confirmedTargets: string[] }
    const candidates: LotCandidate[] = [];
    const globalTargets = new Map<string, Set<string>>();
    const sortedGroups = [...parentGroups.values()].sort((a, b) => a.sculptureMembers.size - b.sculptureMembers.size || a.parentSku.localeCompare(b.parentSku));
    for (const g of sortedGroups) {
      const cc = g.country;
      const mpId = EU_MARKETPLACES[cc].id;
      const abort = (reason: string) => familyAborted.push({ parentSku: g.parentSku, country: cc, reason });
      const parent = await fetchMember(g.parentSku, cc);
      if (!parent?.asin) { abort("sin padre legible en este país"); continue; }
      let childAsins: string[] = [];
      try {
        const resp: any = await getCatalogItem(client, { asin: parent.asin, marketplaceIds: [mpId], includedData: ["summaries", "relationships"] });
        for (const r of resp.relationships ?? []) for (const v of r.relationships ?? []) childAsins.push(...(v.childAsins ?? []));
      } catch {
        abort("sin relaciones de catálogo del padre");
        continue;
      }
      childAsins = [...new Set(childAsins)].filter((a) => a !== parent.asin);
      if (!childAsins.length) { abort("el catálogo no lista hijos del padre"); continue; }
      const amap = asinToSkuIn(cc);
      const unmapped = childAsins.filter((a) => !amap.has(a));
      if (unmapped.length) for (const [asin, sku] of await resolveAsins(cc, unmapped)) amap.set(asin, sku);
      if (unmapped.some((a) => !amap.has(a))) { abort(`hijo ASIN sin SKU propio: ${unmapped.filter((a) => !amap.has(a)).join(",")}`); continue; }
      const members: MemberInfo[] = [parent];
      let illegible = false;
      for (const asin of childAsins) {
        const m = await fetchMember(amap.get(asin)!, cc);
        if (!m) { abort(`miembro ilegible: ${amap.get(asin)}`); illegible = true; break; }
        members.push(m);
      }
      if (illegible) continue;
      if (members.some((m) => BLOCKED.has(m.sku.toUpperCase()))) { abort("un miembro está en blocked_skus"); continue; }
      const confirmedTargets: string[] = [];
      for (const m of members) {
        if (m.pt !== "SCULPTURE") continue;
        const item = caseBySkuCc.get(`${m.sku}|${cc}`);
        if (!item) continue;
        const c = classifyCase({ ...item, isVariation: false, hasBrowseNode: true });
        if (c.confidence === "CONFIRMADO" && c.targetProductType) confirmedTargets.push(c.targetProductType);
      }
      candidates.push({ parentSku: g.parentSku, country: cc, members, confirmedTargets });
      if (!globalTargets.has(g.parentSku)) globalTargets.set(g.parentSku, new Set());
      for (const t of confirmedTargets) globalTargets.get(g.parentSku)!.add(t);
    }

    let lotsDone = 0;
    let membersSent = 0;
    for (const cand of candidates) {
      const { parentSku, country: cc, members, confirmedTargets } = cand;
      const abort = (reason: string) => familyAborted.push({ parentSku, country: cc, reason });
      if ((globalTargets.get(parentSku)?.size ?? 0) > 1) { abort(`objetivo distinto por país: ${[...globalTargets.get(parentSku)!].join(", ")}`); continue; }
      const distinct = [...new Set(confirmedTargets)];
      const target = distinct.length === 1 ? distinct[0] : null;
      if (!target) { abort("ningún miembro alcanza CONFIRMADO en este país"); continue; }
      const node =
        members.map((m) => caseBySkuCc.get(`${m.sku}|${cc}`)?.browseNodeId).find(Boolean) ?? (await learnNode(cc, target));
      const theme = members[0]?.theme ?? members.find((m) => m.theme)?.theme ?? null;
      const enumVals = theme ? await themeEnumFor(cc, target) : null;
      const themeAllowed = !theme || (Array.isArray(enumVals) && enumVals.includes(theme));
      const ev = evaluateFamilyLot({
        members: members.map((m) => ({ sku: m.sku, productType: m.pt, brand: m.brand })),
        confirmedTargets,
        hasNode: Boolean(node),
        themeAllowed,
        hasParent: true,
      });
      if (!ev.eligible) { abort(ev.abortReason ?? "no elegible"); continue; }
      const lotKey = `FAMILY:${parentSku}|${cc}|SCULPTURE>${target}`;
      const attempts = state.attempts[lotKey]?.count ?? 0;
      if (attempts >= MAX_FAMILY_ATTEMPTS) { abort(`escalado tras ${attempts} intentos`); continue; }
      if (lotsDone >= MAX_FAMILY_LOTS || membersSent + members.length > MAX_FAMILY_MEMBERS) { abort("tope de lotes/miembros de esta ejecución"); continue; }

      // Preview de TODO el lote antes de escribir ninguno. Los miembros ya en el tipo destino
      // no necesitan preview ni envío (solo cuentan para la elegibilidad del lote).
      const toMigrate = members.filter((m) => m.pt !== target);
      const mpId = EU_MARKETPLACES[cc].id;
      const paramsFor = (sku: string) => ({ sellerId: env.sellerId, sku, marketplaceIds: [mpId] });
      const payloads = new Map<string, Record<string, any>>();
      let previewDetail = "";
      let allValid = true;
      for (const m of toMigrate) {
        const putAttrs = { ...m.attrs, recommended_browse_nodes: [{ value: node, marketplace_id: mpId }] };
        let preview = await previewListingsItem(client, paramsFor(m.sku), { productType: target, requirements: "LISTING" as const, attributes: putAttrs });
        let rounds = 0;
        while (!previewValid(preview) && rounds < 3 && applySchemaFills(putAttrs, mpId, preview.issues)) {
          rounds += 1;
          preview = await previewListingsItem(client, paramsFor(m.sku), { productType: target, requirements: "LISTING" as const, attributes: putAttrs });
        }
        if (!previewValid(preview)) {
          abort(`preview inválido ${m.sku}: ${issueSummary(preview)}`);
          allValid = false;
          break;
        }
        payloads.set(m.sku, putAttrs);
        previewDetail += `${m.sku} OK; `;
      }
      if (!allValid) continue;
      lotsDone += 1;
      membersSent += toMigrate.length;
      if (!APPLY) {
        familyResults.push({ parentSku, country: cc, target, members: members.map((m) => m.sku), outcome: "preview-valid", detail: `${members.length} previews OK`, attempts });
        console.log(`[familia] ${parentSku}|${cc} SCULPTURE>${target} lote=${members.length} preview-valid`);
        continue;
      }
      let sentDetail = "";
      let sendFailed = false;
      for (const m of toMigrate) {
        try {
          const sent = await putListingsItem(client, paramsFor(m.sku), { productType: target, requirements: "LISTING" as const, attributes: payloads.get(m.sku)! });
          sentDetail += `${m.sku}:${sent.status} `;
          if (sent.status === "INVALID") { sendFailed = true; break; }
        } catch (e) {
          sentDetail += `${m.sku}:ERROR ${String(e).slice(0, 80)} `;
          sendFailed = true;
          break;
        }
      }
      const afterPts: string[] = [];
      if (!sendFailed) {
        for (const m of toMigrate) {
          const after: any = await getListingsItem(client, { ...paramsFor(m.sku), includedData: ["summaries"] }).catch(() => null);
          afterPts.push(`${m.sku}:${String(after?.summaries?.[0]?.productType ?? "?").toUpperCase()}`);
        }
      }
      const allTarget = !sendFailed && afterPts.every((s) => s.endsWith(`:${target}`));
      const outcome = sendFailed ? "fallo-envio" : allTarget ? "aplicado" : "enviado-propaga";
      const detail = `${previewDetail}· envío ${sentDetail.trim()}${afterPts.length ? ` · al releer ${afterPts.join(", ")}` : ""}`;
      familyResults.push({ parentSku, country: cc, target, members: members.map((m) => m.sku), outcome, detail, attempts: attempts + 1 });
      console.log(`[familia] ${parentSku}|${cc} SCULPTURE>${target} lote=${members.length} ${outcome} — ${detail}`);
      state.attempts[lotKey] = { count: attempts + 1, target, lastAt: new Date().toISOString(), lastResult: outcome };
      state.updatedAt = new Date().toISOString();
      await writeJson(STATE_KEY, state).catch(() => undefined);
    }
  }

  // 5) Cierre diferido: intento de un país escaneado bien cuyo SKU ya no es SCULPTURE = resuelto.
  let resolved = 0;
  if (APPLY && !SCAN_LIMIT && !ONLY_SKUS.size) {
    const currentKeys = new Set(cases.map((c) => `${c.sku}|${c.country}`));
    const parentsStillSculpture = new Set(
      cases.filter((c) => c.isVariation).map((c) => `${c.parentageLevel === "parent" ? c.sku : c.parentSku}|${c.country}`),
    );
    for (const key of Object.keys(state.attempts)) {
      if (key.startsWith("FAMILY:")) {
        const [parentSku, cc] = key.slice("FAMILY:".length).split("|");
        if (scans[cc]?.ok && !parentsStillSculpture.has(`${parentSku}|${cc}`)) {
          delete state.attempts[key];
          resolved += 1;
        }
        continue;
      }
      const [sku, cc] = key.split("|");
      if (scans[cc]?.ok && !currentKeys.has(`${sku}|${cc}`)) {
        delete state.attempts[key];
        resolved += 1;
      }
    }
    state.updatedAt = new Date().toISOString();
    await writeJson(STATE_KEY, state).catch(() => undefined);
  }

  const report = {
    updatedAt: new Date().toISOString(),
    apply: APPLY,
    startedAt,
    countries: COUNTRIES,
    scanLimit: SCAN_LIMIT || null,
    onlySkus: ONLY_SKUS.size || null,
    scanned: scans,
    catalogErrors,
    nodesLearned: learnedNow,
    ignoredByFile,
    resolvedAttempts: resolved,
    counts: summarizePlan(plan),
    familyResults,
    familyAborted,
    results,
    findings: [...plan.work, ...plan.manual].map((p) => ({
      sku: p.item.sku,
      country: p.item.country,
      asin: p.item.asin,
      title: p.item.title,
      action: p.classification.action,
      confidence: p.classification.confidence,
      target: p.classification.targetProductType,
      lexical: p.classification.lexicalProductType,
      reason: p.classification.reason,
      signals: p.classification.signals,
      parentSku: p.item.parentSku ?? null,
      nodeSource: p.item.nodeSource ?? null,
      browseNodeId: p.item.browseNodeId ?? null,
      attempts: p.attempts,
      escalated: p.escalate,
    })),
  };
  const reportFile = process.env.SCULPTURE_REPORT_FILE;
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  await writeJson(APPLY ? REPORT_KEY : SIMULATION_REPORT_KEY, report);
  console.log(`[fin] apply=${APPLY} counts=${JSON.stringify(report.counts)} results=${results.length} -> ${APPLY ? REPORT_KEY : SIMULATION_REPORT_KEY}`);
}

await main();

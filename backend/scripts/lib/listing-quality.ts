/**
 * Calidad de listings: lógica pura (sin SP-API) del agente diario.
 * Detecta incompletos, idioma equivocado por marketplace y medidas que no
 * cuadran entre atributos y texto. Especificación: specs/listings/quality.spec.md
 */
import { createHash } from "node:crypto";

export type QualityCountry = "ES" | "DE" | "FR" | "IT";
export type Severity = "P0" | "P1" | "P2";
export type Confidence = "CONFIRMADO" | "PROBABLE" | "DETECTADO";

export interface TitleProposal {
  tituloNuevo: string;
  highlightNuevo: string | null;
}

export interface Finding {
  sku: string;
  pais: string;
  asin: string | null;
  codigo: string;
  severidad: Severity;
  campo: string | null;
  detalle: string;
  confianza: Confidence;
  comprable?: boolean;
  propuesta?: TitleProposal;
}

export const EXPECTED_LANG: Record<QualityCountry, { lang: string; tagPrefix: string }> = {
  ES: { lang: "es", tagPrefix: "es" },
  DE: { lang: "de", tagPrefix: "de" },
  FR: { lang: "fr", tagPrefix: "fr" },
  IT: { lang: "it", tagPrefix: "it" },
};

/* ---------------- texto / idioma ---------------- */

const stripDiacritics = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function normalizeForCompare(text: string): string {
  return stripDiacritics(text.toLowerCase())
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Idéntico tras normalizar (y con longitud suficiente para que no sea casualidad). */
export function textsIdentical(a: string, b: string): boolean {
  const na = normalizeForCompare(a);
  return na.length >= 15 && na === normalizeForCompare(b);
}

const STOPWORDS: Record<string, string[]> = {
  es: ["de", "la", "el", "los", "las", "para", "con", "tu", "su", "ideal", "regalar", "decorar", "hogar", "bodas", "hecho", "mano", "una", "un", "en", "del", "por", "mide"],
  de: ["der", "die", "das", "und", "für", "mit", "als", "geschenk", "ideal", "ihr", "ihren", "ihrem", "haus", "zuhause", "hochzeiten", "sie", "ist", "ein", "eine", "aus", "verpackung"],
  fr: ["le", "les", "des", "du", "et", "pour", "avec", "votre", "vous", "idéale", "idéal", "cadeau", "maison", "mariages", "à", "la", "main", "jardin", "aux", "vos"],
  it: ["il", "lo", "gli", "le", "di", "per", "con", "tuo", "suo", "ideale", "regalo", "casa", "matrimoni", "decorare", "regalare", "una", "uno", "che", "la", "della"],
  en: ["the", "a", "an", "and", "for", "with", "your", "gift", "home", "ideal", "house", "to", "of", "handmade"],
};
const STOPWORD_SETS: Record<string, Set<string>> = Object.fromEntries(
  Object.entries(STOPWORDS).map(([k, v]) => [k, new Set(v)]),
);

/**
 * Clasificador determinista por stopwords. Indeterminado si hay poco texto
 * (<40 letras) o no hay un ganador claro: mejor no marcar que marcar mal.
 */
export function classifyLanguage(text: string): {
  lang: string | null;
  determinate: boolean;
  scores: Record<string, number>;
} {
  const tokens = text.toLowerCase().match(/[a-zà-ÿ]+/g) ?? [];
  const scores: Record<string, number> = {};
  for (const [lang, set] of Object.entries(STOPWORD_SETS)) {
    scores[lang] = tokens.reduce((n, t) => n + (set.has(t) ? 1 : 0), 0);
  }
  const alphaChars = tokens.join("").length;
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [topLang, topScore] = ranked[0] ?? [null, 0];
  const second = ranked[1]?.[1] ?? 0;
  const determinate = alphaChars >= 40 && topScore >= 3 && topScore > second;
  return { lang: determinate ? topLang : null, determinate, scores };
}

/* ---------------- medidas ---------------- */

export interface TextMeasure {
  /** Medidas en cm (2-3 valores) o null si es una medida única con contexto. */
  dimsCm: number[] | null;
  valueCm: number | null;
  contexto: string | null;
  raw: string;
}

const NUM = "\\d+(?:[.,]\\d+)?";
const r2 = (n: number): number => Math.round(n * 100) / 100;

function unitToCm(value: number, unit: string | undefined): number {
  const u = (unit ?? "cm").toLowerCase();
  if (u === "mm") return value / 10;
  if (u === "inch" || u === "inches" || u === "in" || u === "zoll" || u === "pollici" || u === "pouces") return value * 2.54;
  return value;
}

const CONTEXT_WORDS: Record<string, string[]> = {
  diametro: ["diámetro", "diametro", "durchmesser", "diamètre", "diameter", "ø"],
  altura: ["altura", "höhe", "hauteur", "altezza", "height"],
  ancho: ["ancho", "breite", "largeur", "larghezza", "width"],
  largo: ["largo", "länge", "longueur", "lunghezza", "length"],
  profundidad: ["profundidad", "tiefe", "profondeur", "profondità", "depth"],
  grosor: ["grosor", "dicke", "épaisseur", "spessore", "thickness"],
};

/** Extrae medidas de un texto: patrones «N x N (x N) unidad» y medidas únicas con contexto. */
export function parseTextMeasures(text: string): TextMeasure[] {
  const out: TextMeasure[] = [];
  const multi = new RegExp(
    `(${NUM})\\s*(?:x|×)\\s*(${NUM})(?:\\s*(?:x|×)\\s*(${NUM}))?\\s*(cm|mm|inches|inch|zoll|pollici|pouces|in)?\\b`,
    "gi",
  );
  for (const m of text.matchAll(multi)) {
    const [, a, b, c, unit] = m;
    if (!unit && !c) continue; // sin unidad y con solo 2 números: casi seguro cantidades, no medidas
    const dims = [a, b, c].filter(Boolean).map((v) => r2(unitToCm(parseFloat(v.replace(",", ".")), unit)));
    out.push({ dimsCm: dims, valueCm: null, contexto: null, raw: m[0] });
  }
  for (const [contexto, words] of Object.entries(CONTEXT_WORDS)) {
    const re = new RegExp(`(${words.join("|")})[^0-9\\n]{0,15}?(${NUM})\\s*(cm|mm|inches|inch|in|zoll|pollici|pouces)\\b`, "i");
    const m = text.match(re);
    if (m) {
      out.push({
        dimsCm: null,
        valueCm: r2(unitToCm(parseFloat(m[2].replace(",", ".")), m[3])),
        contexto,
        raw: m[0],
      });
    }
  }
  return out;
}

export interface StructuredMeasures {
  item: number[] | null;
  paquete: number[] | null;
}

const sortedDesc = (dims: number[]): number[] => [...dims].map(r2).sort((a, b) => b - a);

function dimsMatch(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 0.6);
}

/** ¿Cada medida del texto casa con una distinta del atributo? (info parcial ≠ contradicción) */
function dimsSubset(textDims: number[], attrDims: number[]): boolean {
  const used = new Array(attrDims.length).fill(false);
  return textDims.every((v) => {
    const i = attrDims.findIndex((d, j) => !used[j] && Math.abs(d - v) <= 0.6);
    if (i >= 0) used[i] = true;
    return i >= 0;
  });
}

function isConversion(textDims: number[], attrDims: number[]): boolean {
  if (textDims.length !== attrDims.length || !attrDims.length) return false;
  const ratios = textDims.map((v, i) => v / attrDims[i]);
  return ratios.every((r) => r >= 2.35 && r <= 2.75) || ratios.every((r) => r >= 0.33 && r <= 0.45);
}

export interface MeasureIssue {
  codigo: "MEASURE_MISMATCH" | "MEASURE_PACKAGE_CONFUSION" | "MEASURE_UNIT_CONVERSION";
  detalle: string;
}

/** Compara las medidas del texto contra las estructuradas (y entre sí si no hay estructuradas). */
export function compareMeasures(structured: StructuredMeasures, measures: TextMeasure[]): MeasureIssue[] {
  const out: MeasureIssue[] = [];
  const item = structured.item ? sortedDesc(structured.item) : null;
  const pkg = structured.paquete ? sortedDesc(structured.paquete) : null;
  const triples = measures.filter((m) => m.dimsCm && m.dimsCm.length >= 2).map((m) => sortedDesc(m.dimsCm as number[]));

  if (item || pkg) {
    const seen = new Set<string>();
    for (const dims of triples) {
      const key = dims.join("x");
      if (seen.has(key)) continue;
      seen.add(key);
      if (item && (dimsMatch(dims, item) || dimsSubset(dims, item))) continue;
      if (pkg && dimsMatch(dims, pkg) && !(item && dimsMatch(dims, item))) {
        out.push({
          codigo: "MEASURE_PACKAGE_CONFUSION",
          detalle: `el texto dice ${dims.join(" x ")} cm (medida del paquete) y el producto es ${item?.join(" x ")} cm`,
        });
      } else if (item && isConversion(dims, item)) {
        out.push({
          codigo: "MEASURE_UNIT_CONVERSION",
          detalle: `el texto dice ${dims.join(" x ")} cm y el atributo ${item.join(" x ")} cm: posible conversión cm/pulgadas`,
        });
      } else if (pkg && !item && (dimsMatch(dims, pkg) || dimsSubset(dims, pkg))) {
        continue;
      } else {
        out.push({
          codigo: "MEASURE_MISMATCH",
          detalle: `el texto dice ${dims.join(" x ")} cm y el atributo del producto es ${(item ?? pkg)?.join(" x ")} cm`,
        });
      }
    }
  } else if (triples.length > 1) {
    // Sin atributo estructurado: que el propio texto no se contradiga.
    const unique = [...new Map(triples.map((d) => [d.join("x"), d])).values()];
    for (const dims of unique.slice(1)) {
      out.push({
        codigo: "MEASURE_MISMATCH",
        detalle: `el texto dice ${unique[0].join(" x ")} cm y también ${dims.join(" x ")} cm`,
      });
    }
  }

  const ref = item ?? pkg;
  if (ref) {
    for (const m of measures) {
      if (m.dimsCm || m.valueCm === null) continue;
      if (!ref.some((d) => Math.abs(d - m.valueCm!) <= 0.6)) {
        out.push({
          codigo: "MEASURE_MISMATCH",
          detalle: `${m.contexto} en texto: ${m.valueCm} cm, no está entre las medidas del producto (${ref.join(" x ")} cm)`,
        });
      }
    }
  }
  return out;
}

/* ---------------- términos prohibidos ---------------- */

const FR_HEALING_TERMS = [
  "pouvoir de guerison",
  "guerison energetique",
  "guerison spirituelle",
  "guerisseur",
  "curatif",
  "curative",
  "curatives",
  "proprietes curatives",
  "guerir",
];

/** Términos (normalizados, sin diacríticos) encontrados en el texto. */
export function scanBannedTerms(text: string, pais: string): string[] {
  const haystack = ` ${normalizeForCompare(text)} `;
  const found: string[] = [];
  if (haystack.includes(" sagrada madre ")) found.push("sagrada madre");
  if (pais === "FR") {
    for (const term of FR_HEALING_TERMS) {
      if (haystack.includes(term)) found.push(term);
    }
  }
  return found;
}

/* ---------------- propuesta de título conforme + highlight ---------------- */

const TITLE_FILLERS = [
  "ideal para", "perfecto para", "para decorar", "para regalar", "regalo ideal",
  "ideal für", "perfekt für", "für ihr zuhause", "geschenkidee",
  "idéal pour", "parfait pour", "pour décorer",
  "ideale per", "perfetto per", "per decorare",
  "perfect for", "ideal gift",
];

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const byteLen = (s: string): number => new TextEncoder().encode(s).length;

/**
 * Propone un título que cumple las normas (DE ≤75 caracteres; resto ≤200 bytes),
 * sin SKU, sin perder medidas ni números, y un highlight (`title_differentiation`,
 * ≤125) si no hay uno: sale de lo retirado del título o del primer bullet.
 * Devuelve null si no puede cumplir sin perder información (entonces es manual).
 */
export function proposeTitle(input: {
  titulo: string;
  pais: QualityCountry;
  sku: string;
  bullets: string[];
  highlightActual: string | null;
}): TitleProposal | null {
  if (scanBannedTerms(input.titulo, input.pais).length) return null;
  let text = input.titulo.replace(/\s+/g, " ").trim();
  if (input.sku) {
    text = text.replace(new RegExp(escapeRegExp(input.sku), "gi"), " ").replace(/\s+/g, " ").trim();
  }
  const letters = text.match(/[A-Za-zÀ-ÿ]/g) ?? [];
  const upper = text.match(/[A-ZÀ-Ý]/g) ?? [];
  if (letters.length >= 10 && upper.length / letters.length > 0.8) {
    text = text.toLowerCase().replace(/(^\w|[.!?]\s+\w)/u, (m) => m.toUpperCase());
  }
  const isDE = input.pais === "DE";
  const fits = (s: string): boolean => (!isDE || s.length <= 75) && byteLen(s) <= 200;

  if (!fits(text)) {
    for (const filler of TITLE_FILLERS) {
      text = text.replace(new RegExp(escapeRegExp(filler), "gi"), " ");
    }
    text = text.replace(/\s+/g, " ").trim();
  }

  const measureStrs: string[] = [];
  const multiRe = new RegExp(`(${NUM})\\s*(?:x|×)\\s*(${NUM})(?:\\s*(?:x|×)\\s*(${NUM}))?\\s*(cm|mm|inches|inch|in|zoll|pollici|pouces)?\\b`, "gi");
  for (const m of text.matchAll(multiRe)) {
    if (!m[4] && !m[3]) continue;
    measureStrs.push(m[0].replace(/\s+/g, " "));
  }
  for (const words of Object.values(CONTEXT_WORDS)) {
    const re = new RegExp(`(${words.join("|")})[^0-9\\n]{0,15}?(${NUM})\\s*(cm|mm|inches|inch|in|zoll|pollici|pouces)\\b`, "i");
    const m = text.match(re);
    if (m) measureStrs.push(m[0].replace(/\s+/g, " "));
  }
  const uniqueMeasures = [...new Set(measureStrs)];

  interface Word { w: string; start: number; end: number }
  const wordSpans = (s: string): Word[] => {
    const out: Word[] = [];
    for (const m of s.matchAll(/\S+/g)) out.push({ w: m[0], start: m.index, end: m.index + m[0].length });
    return out;
  };
  const protectedIndexes = (s: string): Set<number> => {
    const spans: Array<[number, number]> = [];
    const multi = new RegExp(`(${NUM})\\s*(?:x|×)\\s*(${NUM})(?:\\s*(?:x|×)\\s*(${NUM}))?\\s*(cm|mm|inches|inch|in|zoll|pollici|pouces)?\\b`, "gi");
    for (const m of s.matchAll(multi)) { if (m[4] || m[3]) spans.push([m.index, m.index + m[0].length]); }
    for (const words of Object.values(CONTEXT_WORDS)) {
      const re = new RegExp(`(${words.join("|")})[^0-9\\n]{0,15}?(${NUM})\\s*(cm|mm|inches|inch|in|zoll|pollici|pouces)\\b`, "i");
      const m = s.match(re);
      if (m && m.index !== undefined) spans.push([m.index, m.index + m[0].length]);
    }
    const prot = new Set<number>();
    wordSpans(s).forEach((wd, i) => {
      if (spans.some(([a, b]) => wd.start < b && wd.end > a)) prot.add(i);
    });
    return prot;
  };

  const removedWords: string[] = [];
  const popRemovable = (s: string): string | null => {
    const words = wordSpans(s);
    const prot = protectedIndexes(s);
    for (let i = words.length - 1; i >= 0; i -= 1) {
      if (!prot.has(i) && !/\d/.test(words[i].w)) {
        const next = `${s.slice(0, words[i].start)} ${s.slice(words[i].end)}`.replace(/\s+/g, " ").trim();
        if (next === s) return null;
        removedWords.push(words[i].w);
        return next;
      }
    }
    return null;
  };

  let result = text;
  while (!fits(result)) {
    const next = popRemovable(result);
    if (next === null) break;
    result = next;
  }
  for (const measure of uniqueMeasures) {
    if (result.includes(measure)) continue;
    let candidate = `${result} ${measure}`.trim();
    while (!fits(candidate)) {
      const next = popRemovable(candidate.replace(` ${measure}`, ""));
      if (next === null) return null;
      candidate = `${next} ${measure}`;
    }
    result = candidate;
  }
  if (!fits(result)) return null;

  const missingNumbers = [...extractNumbers(text)];
  for (const n of extractNumbers(result)) {
    const idx = missingNumbers.indexOf(n);
    if (idx >= 0) missingNumbers.splice(idx, 1);
  }
  if (missingNumbers.length) {
    const origWords = wordSpans(text);
    for (const n of missingNumbers) {
      const tok = origWords.find((w) => extractNumbers(w.w).includes(n));
      if (!tok) return null;
      let candidate = `${result} ${tok.w}`.trim();
      while (!fits(candidate)) {
        const shortened = popRemovable(result);
        if (shortened === null) return null;
        result = shortened;
        candidate = `${result} ${tok.w}`.trim();
      }
      result = candidate;
    }
  }
  result = result.replace(/[\s,;\-–|]+$/u, "").replace(/\s+/g, " ").trim();
  if (!result || !fits(result)) return null;

  let highlightNuevo: string | null = null;
  if (!input.highlightActual?.trim()) {
    // Amazon rechaza highlights con claims de eficacia (error 99300 en el piloto
    // real: «strafft, reduziert dunkle Augenringe»). Esas fuentes se descartan.
    const CLAIM_TERMS = [
      "strafft", "reduziert", "dunkle augenringe", "anti-aging", "Anti-Aging",
      "reafirma", "reduce las", "reduce la", "antiarrugas", "flacidez", "arrugas",
      "raffermit", "réduit", "anti-âge", "rides", "rassodanti",
    ];
    const hasClaim = (s: string): boolean => {
      const n = normalizeForCompare(s);
      return CLAIM_TERMS.some((t) => n.includes(normalizeForCompare(t)));
    };
    const sources = [removedWords.reverse().join(" "), input.bullets[0] ?? "", input.bullets[1] ?? ""];
    for (const raw of sources) {
      let candidate = raw;
      for (const measure of uniqueMeasures) {
        if (result.includes(measure)) candidate = candidate.split(measure).join(" ");
      }
      candidate = candidate.replace(/\s+/g, " ").trim().replace(/^[([{¿¡"\s]+/, "").replace(/[\s,;]+$/u, "");
      while (candidate.length > 125) {
        const lastSpace = candidate.lastIndexOf(" ", 125);
        candidate = candidate.slice(0, lastSpace > 40 ? lastSpace : 125).trim();
      }
      if (candidate.length >= 10 && !hasClaim(candidate)) {
        highlightNuevo = candidate;
        break;
      }
    }
  }
  return { tituloNuevo: result, highlightNuevo };
}

/* ---------------- severidad y orden ---------------- */

export function severityFor(codigo: string, comprable: boolean): Severity {
  switch (codigo) {
    case "BANNED_TERM":
    case "ISSUE_ERROR":
      return "P0";
    case "LANG_IDENTICAL_ES":
      return comprable ? "P0" : "P1";
    case "LANG_MISMATCH":
    case "MEASURE_MISMATCH":
    case "MEASURE_PACKAGE_CONFUSION":
    case "MEASURE_UNIT_CONVERSION":
    case "NO_BULLETS":
    case "NO_DESCRIPTION":
    case "NO_MAIN_IMAGE":
      return "P1";
    default:
      return "P2";
  }
}

/* ---------------- evaluación completa de un listing ---------------- */

export interface ListingEvaluationInput {
  sku: string;
  pais: QualityCountry;
  asin: string | null;
  comprable: boolean;
  titulo: string;
  bullets: string[];
  descripcion: string;
  keywords: string[];
  sizeTexts: string[];
  tags: { titulo: string[]; bullets: string[]; descripcion: string[] };
  highlight?: string | null;
  highlightEs?: string | null;
  highlightTags?: string[];
  es: { titulo: string; bulletsJoined: string; descripcion: string } | null;
  estructuradas: StructuredMeasures;
  imagenPrincipal: boolean;
  issues: Array<{ code: string; message: string; severity: string }>;
}

const AI_ARTIFACTS = ["gemini ha dicho", "aqui tienes", "como modelo de lenguaje", "**"];

export function evaluateListing(input: ListingEvaluationInput): Finding[] {
  const findings: Finding[] = [];
  const add = (codigo: string, campo: string | null, detalle: string, confianza: Confidence, propuesta?: TitleProposal) => {
    findings.push({
      sku: input.sku,
      pais: input.pais,
      asin: input.asin,
      codigo,
      severidad: severityFor(codigo, input.comprable),
      campo,
      detalle,
      confianza,
      comprable: input.comprable,
      ...(propuesta ? { propuesta } : {}),
    });
  };

  const expected = EXPECTED_LANG[input.pais];
  const bulletsJoined = input.bullets.join(" ");
  const fields: Array<{ campo: string; texto: string; tags: string[]; esTexto?: string }> = [
    { campo: "titulo", texto: input.titulo, tags: input.tags.titulo, esTexto: input.es?.titulo },
    { campo: "bullets", texto: bulletsJoined, tags: input.tags.bullets, esTexto: input.es?.bulletsJoined },
    { campo: "descripcion", texto: input.descripcion, tags: input.tags.descripcion, esTexto: input.es?.descripcion },
    { campo: "highlight", texto: input.highlight ?? "", tags: input.highlightTags ?? [], esTexto: input.highlightEs ?? undefined },
  ];

  for (const f of fields) {
    let identical = false;
    // En títulos, una copia truncada (DE corta a 75 caracteres) también es copia:
    // el texto corto es prefijo del largo (≥30 caracteres normalizados).
    const normTexto = normalizeForCompare(f.texto);
    const normEs = f.esTexto ? normalizeForCompare(f.esTexto) : "";
    const truncatedCopy =
      f.campo === "titulo" &&
      normEs.length > normTexto.length &&
      normTexto.length >= 30 &&
      normEs.startsWith(normTexto);
    if (input.pais !== "ES" && f.esTexto && (textsIdentical(f.texto, f.esTexto) || truncatedCopy)) {
      add(
        "LANG_IDENTICAL_ES",
        f.campo,
        `contenido idéntico al de ES: «${f.texto.trim().slice(0, 80)}»`,
        "CONFIRMADO",
      );
      identical = true;
    }
    if (!identical) {
      const cls = classifyLanguage(f.texto);
      if (cls.determinate && cls.lang !== expected.lang) {
        add(
          "LANG_MISMATCH",
          f.campo,
          `detectado ${cls.lang}, esperado ${expected.lang}: «${f.texto.trim().slice(0, 80)}»`,
          "PROBABLE",
        );
      }
    }
    if (f.tags.length && !f.tags.some((t) => t.toLowerCase().startsWith(expected.tagPrefix))) {
      add("LANG_TAG_MISMATCH", f.campo, `language_tag ${f.tags.join(",")} ≠ ${expected.tagPrefix}_*`, "DETECTADO");
    }
  }

  // Términos prohibidos en cualquier campo de texto.
  const scanned: Array<{ campo: string; texto: string }> = [
    { campo: "titulo", texto: input.titulo },
    { campo: "bullets", texto: bulletsJoined },
    { campo: "descripcion", texto: input.descripcion },
    { campo: "generic_keyword", texto: input.keywords.join(" ") },
  ];
  for (const f of scanned) {
    if (!f.texto.trim()) continue;
    for (const term of scanBannedTerms(f.texto, input.pais)) {
      add("BANNED_TERM", f.campo, `término prohibido: ${term}`, "CONFIRMADO");
    }
    const normalized = normalizeForCompare(f.texto);
    if (AI_ARTIFACTS.some((a) => normalized.includes(a)) || f.texto.includes("**")) {
      add("AI_ARTIFACT", f.campo, "artefacto de IA/markdown en el texto", "DETECTADO");
    }
  }

  // Medidas.
  const allText = [input.titulo, bulletsJoined, input.descripcion, ...input.sizeTexts].join("\n");
  const measures = parseTextMeasures(allText);
  for (const issue of compareMeasures(input.estructuradas, measures)) {
    add(issue.codigo, "medidas", issue.detalle, "CONFIRMADO");
  }
  if ((input.estructuradas.item || input.estructuradas.paquete) && measures.length === 0) {
    add("MEASURE_ONLY_ATTRIBUTE", "medidas", "hay medidas en atributos pero ninguna en título/bullets/descripción/size", "DETECTADO");
  }

  // Higiene del título.
  const titulo = input.titulo.trim();
  if (titulo) {
    const bytes = new TextEncoder().encode(titulo).length;
    if ((input.pais === "DE" && titulo.length > 75) || bytes > 200) {
      const propuesta =
        proposeTitle({
          titulo,
          pais: input.pais,
          sku: input.sku,
          bullets: input.bullets,
          highlightActual: input.highlight ?? null,
        }) ?? undefined;
      add("TITLE_TOO_LONG", "titulo", `${titulo.length} caracteres · ${bytes} bytes`, "CONFIRMADO", propuesta);
    }
    if (input.sku && normalizeForCompare(titulo).includes(normalizeForCompare(input.sku))) {
      add("SKU_IN_TITLE", "titulo", "el título contiene el SKU", "CONFIRMADO");
    }
    const letters = titulo.match(/[A-Za-zÀ-ÿ]/g) ?? [];
    const upper = titulo.match(/[A-ZÀ-Ý]/g) ?? [];
    if (letters.length >= 10 && upper.length / letters.length > 0.8) {
      add("TITLE_ALL_CAPS", "titulo", "título en mayúsculas", "DETECTADO");
    }
  }

  // Completitud.
  const bulletCount = input.bullets.map((b) => b.trim()).filter(Boolean).length;
  if (bulletCount === 0) add("NO_BULLETS", "bullets", "sin bullets", "CONFIRMADO");
  else if (bulletCount < 3) add("FEW_BULLETS", "bullets", `${bulletCount} bullet(s)`, "CONFIRMADO");
  const descChars = input.descripcion.trim().length;
  if (descChars === 0) add("NO_DESCRIPTION", "descripcion", "sin descripción", "CONFIRMADO");
  else if (descChars < 150) add("SHORT_DESCRIPTION", "descripcion", `${descChars} caracteres`, "CONFIRMADO");
  if (!input.imagenPrincipal) add("NO_MAIN_IMAGE", "imagenes", "sin imagen principal", "CONFIRMADO");

  // Issues de Amazon (la API a veces los repite: deduplicar por código+mensaje).
  const seenIssues = new Set<string>();
  for (const issue of input.issues) {
    const issueKey = `${issue.code}|${issue.message}`;
    if (seenIssues.has(issueKey)) continue;
    seenIssues.add(issueKey);
    add(
      issue.severity === "ERROR" ? "ISSUE_ERROR" : "ISSUE_WARNING",
      null,
      `${issue.code}: ${issue.message}`,
      "CONFIRMADO",
    );
  }
  return findings.filter(
    (f, i, arr) => arr.findIndex((g) => g.codigo === f.codigo && g.campo === f.campo && g.detalle === f.detalle) === i,
  );
}

/* ---------------- estado / diff ---------------- */

export function findingKey(f: Pick<Finding, "sku" | "pais" | "codigo" | "campo">): string {
  return `${f.sku}|${f.pais}|${f.codigo}|${f.campo ?? ""}`;
}

export function newFindings(prevKeys: Set<string>, findings: Finding[]): Finding[] {
  return findings.filter((f) => !prevKeys.has(findingKey(f)));
}

export function sortFindings(findings: Finding[]): Finding[] {
  const rank: Record<Severity, number> = { P0: 0, P1: 1, P2: 2 };
  return [...findings].sort(
    (a, b) =>
      rank[a.severidad] - rank[b.severidad] ||
      Number(b.comprable ?? false) - Number(a.comprable ?? false) ||
      a.sku.localeCompare(b.sku) ||
      a.codigo.localeCompare(b.codigo),
  );
}

export function hashContent(parts: string[]): string {
  return createHash("sha256").update(parts.join("\u0001")).digest("hex").slice(0, 16);
}

/* ---------------- fase 2: cola de arreglos aprobados ---------------- */

/** Números de un texto (coma decimal → punto), ordenados. Para invarianza al traducir. */
export function extractNumbers(text: string): number[] {
  return (text.match(/\d+(?:[.,]\d+)?/g) ?? [])
    .map((m) => Math.round(parseFloat(m.replace(",", ".")) * 100) / 100)
    .sort((a, b) => a - b);
}

/** ¿El texto traducido conserva los mismos números que el origen? */
export function numbersMatch(source: string, translated: string): boolean {
  const a = extractNumbers(source);
  const b = extractNumbers(translated);
  return a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 0.01);
}

/** Códigos que el agente puede corregir solo (traduciendo desde ES). El resto es manual u otro agente. */
const AUTO_FIXABLE = new Set([
  "LANG_IDENTICAL_ES",
  "LANG_MISMATCH",
  "LANG_TAG_MISMATCH",
  "NO_BULLETS",
  "FEW_BULLETS",
  "NO_DESCRIPTION",
  "SHORT_DESCRIPTION",
  "TITLE_TOO_LONG",
]);

export function isAutoFixable(codigo: string): boolean {
  return AUTO_FIXABLE.has(codigo);
}

export function fixQueueKey(sku: string, pais: string, codigo: string): string {
  return `rules:quality-fix:${sku}:${pais}:${codigo}`;
}

export function parseFixQueueKey(key: string): { sku: string; pais: string; codigo: string } | null {
  const prefix = "rules:quality-fix:";
  if (!key.startsWith(prefix)) return null;
  const parts = key.slice(prefix.length).split(":");
  if (parts.length !== 3 || parts.some((p) => !p)) return null;
  return { sku: parts[0], pais: parts[1], codigo: parts[2] };
}

export interface ApprovedFixGroup {
  sku: string;
  pais: string;
  codigos: string[];
}

/** Agrupa las aprobaciones vigentes (status=approved) por SKU×país. */
export function groupApprovedFixes(
  entries: Array<{ key: string; value: { status?: unknown } | null | undefined }>,
): ApprovedFixGroup[] {
  const byGroup = new Map<string, ApprovedFixGroup>();
  for (const e of entries) {
    if (e.value?.status !== "approved") continue;
    const parsed = parseFixQueueKey(e.key);
    if (!parsed) continue;
    const gk = `${parsed.sku}|${parsed.pais}`;
    const group = byGroup.get(gk) ?? { sku: parsed.sku, pais: parsed.pais, codigos: [] };
    if (!group.codigos.includes(parsed.codigo)) group.codigos.push(parsed.codigo);
    byGroup.set(gk, group);
  }
  return [...byGroup.values()];
}

/**
 * Entradas de un atributo tras sustituir solo las del marketplace destino:
 * conserva las de otros marketplaces y añade la nueva al final.
 */
export function patchedEntries<T extends { marketplace_id?: string }>(current: T[], target: T): T[] {
  return [...current.filter((e) => e.marketplace_id && e.marketplace_id !== target.marketplace_id), target];
}

/* ---------------- email ---------------- */

const escapeHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function qualitySubject(findings: Finding[]): string {
  const p0 = findings.filter((f) => f.severidad === "P0").length;
  const p1 = findings.filter((f) => f.severidad === "P1").length;
  return `Calidad listings: ${findings.length} hallazgo(s) nuevo(s) · ${p0} P0 · ${p1} P1`;
}

export function qualityHtml(findings: Finding[], date: string): string {
  const domain: Record<string, string> = { ES: "es", DE: "de", FR: "fr", IT: "it" };
  const cell = "padding:6px 8px;border-bottom:1px solid #ddd;vertical-align:top";
  const rows = sortFindings(findings)
    .slice(0, 100)
    .map((f) => {
      const asin = f.asin
        ? `<a href="https://www.amazon.${domain[f.pais] ?? "es"}/dp/${escapeHtml(f.asin)}">${escapeHtml(f.asin)}</a>`
        : "—";
      const detalle = f.detalle.length > 220 ? `${f.detalle.slice(0, 220)}…` : f.detalle;
      return `<tr><td style="${cell}">${escapeHtml(f.sku)}</td><td style="${cell}">${f.pais}</td><td style="${cell}">${asin}</td><td style="${cell}"><b>${f.codigo}</b> (${f.severidad})</td><td style="${cell}">${escapeHtml(detalle)}</td></tr>`;
    })
    .join("");
  const head = ["SKU", "País", "ASIN", "Hallazgo", "Detalle"]
    .map((h) => `<th style="${cell};text-align:left;background:#f4f4f4">${h}</th>`)
    .join("");
  return `<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">
<p>Revisión del ${escapeHtml(date)}: <b>${findings.length}</b> hallazgo(s) nuevo(s) de calidad de listings (arriba los 100 prioritarios si hay más).</p>
<table style="border-collapse:collapse;font-size:13px"><tr>${head}</tr>${rows}</table>
<p style="color:#777;font-size:12px">Agente de calidad de listings (GitHub Actions, backend/scripts/watch-listing-quality.ts). Informe completo en Supabase: alerts:listing-quality:last-run · Panel: /dashboard/listing-quality.</p>
</div>`;
}

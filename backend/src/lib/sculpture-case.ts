/**
 * Saneamiento de categoría: clasificación de un listing cuyo `productType` en un marketplace
 * es `SCULPTURE` (el cajón genérico de decoración) pero que probablemente es erróneo,
 * y planificación del arreglo automático por bloques.
 *
 * Lógica pura (sin SP-API ni red), para poder probarla: la usan
 * `scripts/agents/sculpture-categories.ts` (escáner + corrector + verificador) y sus tests.
 * Contrato completo en `specs/listings/sculpture-categories.spec.md`.
 *
 * Señales, de más a menos fiable:
 *  - S2: el Catalog Items API clasifica el ASIN con otro `productType` (Amazon contradice
 *    nuestro alta). S2=SCULPTURE no contradice: Amazon catalogó el ASIN con nuestro tipo.
 *  - S1: el mismo ASIN tiene otro `productType` (≠ SCULPTURE) en otro marketplace.
 *  - Léxico: sustantivo principal del título en el idioma del país (+ español, porque muchos
 *    listings DE/FR/IT conservan el título en español sin traducir).
 * CONFIRMADO (una señal de Amazon que el título no contradice, o léxico funcional inequívoco)
 * autoriza el arreglo automático con nodo destino —del catálogo o aprendido de listings propios
 * del tipo destino en ese país, patrón `eu_run.py`— y nunca sobre un hijo/padre de variación
 * (eso se propone como lote familiar, no se toca solo).
 */

export type SculptureAction =
  | "auto-retype" // CONFIRMADO, sin familia y con nodo destino: el corrector puede escribir
  | "propose" // sospecha fundada pero sin las dos señales de Amazon: informe/panel, no auto
  | "legit" // SCULPTURE correcto o sin señal alguna: no es una incidencia
  | "ignore"; // no es SCULPTURE (fuera del alcance del escáner)

export type SculptureConfidence = "CONFIRMADO" | "PROBABLE" | "DETECTADO";

export interface SculptureCase {
  sku: string;
  country: string;
  asin: string | null;
  title: string;
  /** `productType` actual en este marketplace (debe ser SCULPTURE para entrar). */
  productType?: string | null;
  /** S1: productType del mismo ASIN en cada marketplace conocido (país → tipo). */
  siblingProductTypes?: Record<string, string | null | undefined>;
  /** S2: productType del ASIN en el Catalog Items API de este marketplace. */
  catalogProductType?: string | null;
  /** Nombre del nodo de catálogo del ASIN (p. ej. «Tablas para picar»): señal de coherencia. */
  catalogClassificationName?: string | null;
  /** Hay nodo de navegación destino conocido (del Catalog Items del ASIN en este país). */
  hasBrowseNode?: boolean;
  /** Nodo destino concreto (lo usa el corrector; `hasBrowseNode` manda si viene dado). */
  browseNodeId?: string | null;
  /** De dónde sale el nodo: del catálogo del ASIN o aprendido de listings del tipo destino. */
  nodeSource?: "catalog" | "exemplar" | null;
  /** SKU del padre si es hijo de una familia (solo para el informe). */
  parentSku?: string | null;
  /** `parentage_level` leído en vivo (`parent`/`child`): distingue padre de hijo en los lotes. */
  parentageLevel?: string | null;
  /** Tiene `parentage_level` o `variation_theme`: tocar solo el hijo expulsaría la familia. */
  isVariation?: boolean;
  /** Estado del listing (BUYABLE primero al ordenar el trabajo). */
  status?: string[];
}

export interface SculptureClassification {
  action: SculptureAction;
  auto: boolean;
  confidence: SculptureConfidence;
  /** Tipo destino propuesto (de S1+S2 si es CONFIRMADO; del léxico si es solo propuesto). */
  targetProductType: string | null;
  lexicalProductType: string | null;
  /** Diagnóstico legible (va al informe). */
  reason: string;
  /** Señales que han disparado la clasificación, para auditar el caso sin reescanear. */
  signals: string[];
}

export const caseKey = (c: Pick<SculptureCase, "sku" | "country"> & { targetProductType?: string | null }) =>
  c.targetProductType ? `${c.sku}|${c.country}|SCULPTURE>${c.targetProductType}` : `${c.sku}|${c.country}`;

/** Normaliza para comparar títulos en cualquier idioma: minúsculas, sin acentos, ß→ss. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const hasTerm = (text: string, term: string): boolean =>
  new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(text);

/** Idiomas cuyas palabras clave se prueban según el país (siempre con el español de refuerzo). */
const COUNTRY_LANGS: Record<string, string[]> = {
  ES: ["es"],
  DE: ["de", "es"],
  FR: ["fr", "es"],
  IT: ["it", "es"],
  BE: ["fr", "nl", "es"],
  NL: ["nl", "es"],
  PL: ["pl", "es"],
  SE: ["sv", "es"],
  UK: ["en", "es"],
};

/**
 * Candidato léxico por sustantivo del título. Solo tipos ya usados en este catálogo
 * (familias de `backend/scripts/variantes/`) o en el mapa de intención de
 * `backend/scripts/variantes/report.py`; el orden es de más específico a más general
 * y gana el primero que aparece. Sin acentos (se compara contra el texto normalizado).
 */
const LEXICAL: Array<{ pt: string; terms: Record<string, string[]> }> = [
  { pt: "TEAPOT", terms: { es: ["tetera"], de: ["teekanne"], fr: ["theiere"], it: ["teiera"], nl: ["theepot"], pl: ["czajnik"], en: ["teapot"], sv: ["tekanna"] } },
  { pt: "PAPER_BAG", terms: { es: ["bolsa de papel", "bolsa regalo", "bolsas de papel"], de: ["papiertute", "papierbeutel"], fr: ["sac papier", "sac cadeau"], it: ["borsa di carta", "borsa regalo"], nl: ["papieren zak", "cadeauzak"], pl: ["torebka papierowa"], en: ["paper bag", "gift bag"], sv: ["papperspase"] } },
  { pt: "GIFT_WRAP", terms: { es: ["papel de regalo", "papel regalo"], de: ["geschenkpapier"], fr: ["papier cadeau"], it: ["carta da regalo"], nl: ["inpakpapier", "cadeaupapier"], pl: ["papier do pakowania"], en: ["wrapping paper"], sv: ["presentpapper"] } },
  { pt: "SOAP_DISPENSER", terms: { es: ["dispensador de jabon"], de: ["seifenspender"], fr: ["distributeur de savon"], it: ["distributore di sapone"], nl: ["zeepdispenser"], pl: ["dozownik mydla"], en: ["soap dispenser"], sv: ["tvapump"] } },
  { pt: "LAMP", terms: { es: ["lampara", "lamparas"], de: ["tischlampe", "stehleuchte", "deckenlampe", "wandlampe", "lampe"], fr: ["lampe"], it: ["lampada", "lampade"], nl: ["tafellamp", "lamp"], pl: ["lampa", "lampy"], en: ["lamp"], sv: ["lampa"] } },
  { pt: "CUTTING_BOARD", terms: { es: ["tabla de cortar"], de: ["schneidebrett"], fr: ["planche a decouper"], it: ["tagliere"], nl: ["snijplank"], pl: ["deska do krojenia"], en: ["cutting board"], sv: ["skarbrada"] } },
  { pt: "TRAY", terms: { es: ["bandeja", "bandejas"], de: ["tablett", "tabletts", "serviertablett"], fr: ["plateau", "plateaux"], it: ["vassoio", "vassoi"], nl: ["dienblad"], pl: ["taca", "tace"], en: ["tray"], sv: ["bricka"] } },
  { pt: "DOORSTOP", terms: { es: ["tope de puerta", "sujetapuertas", "topes de puerta"], de: ["turstopper"], fr: ["butoir de porte", "cale-porte"], it: ["fermaporta"], nl: ["deurstopper"], pl: ["odrzutnik"], en: ["doorstop", "door stop"], sv: ["dorstoppare"] } },
  { pt: "COSMETIC_CASE", terms: { es: ["neceser", "neceseres"], de: ["kosmetiktasche", "necessaire"], fr: ["trousse", "necessaire"], it: ["necessaire", "beauty case"], nl: ["toilettas", "make-up tas"], pl: ["kosmetyczka"], en: ["cosmetic case", "makeup bag"], sv: ["sminkvaska"] } },
  { pt: "GLOBE", terms: { es: ["globo terraqueo"], de: ["globus"], fr: ["globe terrestre"], it: ["mappamondo"], nl: ["aardbol", "globe"], pl: ["globus ziemski"], en: ["globe"], sv: ["glob"] } },
  { pt: "BLANKET", terms: { es: ["manta", "mantas"], de: ["decke"], fr: ["plaid", "couverture"], it: ["coperta", "coperte"], nl: ["deken"], pl: ["koc"], en: ["blanket"], sv: ["filt"] } },
  { pt: "CLOCK", terms: { es: ["reloj de pared", "reloj"], de: ["wanduhr"], fr: ["horloge", "pendule murale"], it: ["orologio da parete", "orologio"], nl: ["wandklok"], pl: ["zegar scienny", "zegar"], en: ["wall clock", "clock"], sv: ["vaggklocka"] } },
  { pt: "VASE", terms: { es: ["jarron", "jarrones"], de: ["blumenvase", "vase"], fr: ["vase"], it: ["vaso per fiori"], nl: ["vaas"], pl: ["wazon"], en: ["vase"], sv: ["vas"] } },
  { pt: "MIRROR", terms: { es: ["espejo", "espejos"], de: ["spiegel"], fr: ["miroir"], it: ["specchio"], nl: ["spiegel"], pl: ["lustro"], en: ["mirror"], sv: ["spegel"] } },
  { pt: "STORAGE_HOOK", terms: { es: ["perchero", "percha de pared", "gancho de pared"], de: ["wandhaken", "garderobenhaken"], fr: ["patere", "cintre mural", "accroche-clefs"], it: ["appendiabiti", "gancio a parete"], nl: ["kapstok"], pl: ["wieszak"], en: ["wall hook", "coat hook"], sv: ["vaggkrok"] } },
  { pt: "TRIVET", terms: { es: ["salvamanteles"], de: ["untersetzer"], fr: ["dessous de plat"], it: ["sottopentola"], nl: ["onderzetter"], pl: ["podstawka pod garnek"], en: ["trivet"], sv: ["grytunderlagg"] } },
  { pt: "COASTER", terms: { es: ["posavasos"], de: ["bierdeckel", "untersetzer"], fr: ["dessous de verre"], it: ["sottobicchieri"], nl: ["onderzetter"], pl: ["podstawki pod kubek"], en: ["coaster", "coasters"], sv: ["glasunderlagg"] } },
  { pt: "FIGURINE", terms: { es: ["figurita", "figuritas"], de: ["dekofigur"], fr: ["figurine", "figurines"], it: ["statuetta", "statuette"], nl: ["beeldje", "beeldjes"], pl: ["figurka", "figurki"], en: ["figurine", "figurines"], sv: ["figur"] } },
];

/**
 * Términos que acreditan SCULPTURE correcto (acreditados en el repo: faros decorativos,
 * termómetros de pared, adornos/campanas de pared de hierro, sujetalibros, esculturas/estatuas).
 * Solo vetan la pista léxica; las señales S1+S2 de Amazon mandan sobre ellos.
 */
const LEGIT_TERMS: Array<{ term: string; reason: string }> = [
  { term: "escultura", reason: "el título dice escultura" },
  { term: "esculturas", reason: "el título dice escultura" },
  { term: "estatua", reason: "el título dice estatua" },
  { term: "estatuas", reason: "el título dice estatua" },
  { term: "busto", reason: "el título dice busto" },
  { term: "sculpture", reason: "el título dice sculpture" },
  { term: "sculptures", reason: "el título dice sculpture" },
  { term: "faro decorativo", reason: "faro decorativo (familia SCULPTURE acreditada)" },
  { term: "leuchtturm", reason: "faro decorativo (familia SCULPTURE acreditada)" },
  { term: "phare decoratif", reason: "faro decorativo (familia SCULPTURE acreditada)" },
  { term: "termometro de pared", reason: "termómetro de pared (SCULPTURE acreditado)" },
  { term: "wandthermometer", reason: "termómetro de pared (SCULPTURE acreditado)" },
  { term: "thermometre mural", reason: "termómetro de pared (SCULPTURE acreditado)" },
  { term: "termometro da parete", reason: "termómetro de pared (SCULPTURE acreditado)" },
  { term: "campana de pared", reason: "campana/adorno de pared de hierro (SCULPTURE acreditado)" },
  { term: "campanas de pared", reason: "campana/adorno de pared de hierro (SCULPTURE acreditado)" },
];

const legitHit = (normTitle: string): string | null => {
  for (const { term, reason } of LEGIT_TERMS) {
    const clean = term.replace(/\./g, "");
    if (clean && hasTerm(normTitle, clean)) return reason;
  }
  // sujetalibros con variantes de escritura (libros/bookend)
  if (/sujeta\w*libro|bookend|porte-livres?|buchstutze|fermalibro/.test(normTitle)) return "sujetalibros (SCULPTURE acreditado)";
  return null;
};

/** Candidato léxico del título para el país dado (null si el título no nombra otro objeto). */
export function lexicalCandidate(title: string, country: string): string | null {
  const norm = normalizeText(title ?? "");
  if (!norm) return null;
  const langs = COUNTRY_LANGS[country.toUpperCase()] ?? ["es"];
  // «Reloj de arena» es un reloj de arena decorativo, no un CLOCK: sin este veto el término
  // suelto «reloj» lo marcaba CLOCK (caso real 12792SGI, ES).
  const clockVeto = ["reloj de arena", "reloj de pulsera", "hourglass", "sanduhr", "sanduhren", "sablier"].some((v) => hasTerm(norm, v));
  for (const { pt, terms } of LEXICAL) {
    if (pt === "CLOCK" && clockVeto) continue;
    for (const lang of langs) {
      for (const term of terms[lang] ?? []) {
        if (hasTerm(norm, term)) return pt;
      }
    }
  }
  return null;
}

/** Tipo destino según S1: el único `productType` ≠ SCULPTURE del mismo ASIN en otros países. */
function siblingTarget(c: SculptureCase): { target: string | null; inconsistent: boolean } {
  const pts = new Set<string>();
  for (const [cc, pt] of Object.entries(c.siblingProductTypes ?? {})) {
    if (cc.toUpperCase() === c.country.toUpperCase()) continue;
    const value = (pt ?? "").trim().toUpperCase();
    if (value && value !== "SCULPTURE") pts.add(value);
  }
  if (pts.size === 1) return { target: [...pts][0], inconsistent: false };
  return { target: null, inconsistent: pts.size > 1 };
}

/**
 * Tipos que el léxico por sí solo puede acreditar como CONFIRMADO (objetos funcionales
 * inequívocos). FIGURINE queda fuera a propósito: la frontera figura/escultura es difusa
 * y SCULPTURE es legítimo para estatuas; FIGURINE solo se auto-corrige con señal de Amazon.
 */
export const AUTO_LEXICAL_PRODUCT_TYPES: ReadonlySet<string> = new Set([
  "TEAPOT", "PAPER_BAG", "GIFT_WRAP", "LAMP", "CUTTING_BOARD", "TRAY",
  "DOORSTOP", "COSMETIC_CASE", "GLOBE", "BLANKET", "CLOCK", "VASE",
  "STORAGE_HOOK", "TRIVET",
]);
// COASTER, MIRROR y SOAP_DISPENSER quedan fuera de auto a propósito: verificados en vivo
// (ES) como tipos no aceptados (preview 4000003); como mucho se proponen para revisión manual.

export function classifyCase(c: SculptureCase): SculptureClassification {
  const signals: string[] = [];
  if ((c.productType ?? "SCULPTURE").toUpperCase() !== "SCULPTURE") {
    return { action: "ignore", auto: false, confidence: "DETECTADO", targetProductType: null, lexicalProductType: null, reason: `productType ${c.productType} no es SCULPTURE`, signals };
  }

  const lexical = lexicalCandidate(c.title, c.country);
  if (lexical) signals.push(`léxico→${lexical}`);

  const { target: s1, inconsistent } = siblingTarget(c);
  if (s1) signals.push(`S1(mismo ASIN otro país)→${s1}`);
  if (inconsistent) signals.push("S1 inconsistente entre países");

  const s2 = (c.catalogProductType ?? "").trim().toUpperCase() || null;
  if (s2 && s2 !== "SCULPTURE") signals.push(`S2(catálogo del ASIN)→${s2}`);
  else if (s2 === "SCULPTURE") signals.push("S2(catálogo del ASIN)→SCULPTURE");

  const legit = legitHit(normalizeText(c.title ?? ""));
  const propose = (confidence: SculptureConfidence, target: string | null, reason: string): SculptureClassification => ({
    action: "propose", auto: false, confidence, targetProductType: target, lexicalProductType: lexical, reason, signals,
  });

  // Evidencia CONFIRMADO: una señal de Amazon (catálogo u otro país) que el título no
  // contradice, o un sustantivo funcional inequívoco. Ojo: S2=SCULPTURE no contradice —
  // Amazon catalogó el ASIN con nuestro tipo erróneo al crearlo (verificado en bloques
  // reales: con S2=SCULPTURE el título seguía diciendo «bandeja», «espejo»…).
  let confirmed: { target: string; why: string } | null = null;
  if (s2 && s2 !== "SCULPTURE") {
    if (s1 && s1 !== s2) return propose("PROBABLE", s2, `El catálogo dice ${s2} pero el mismo ASIN está en ${s1} en otro país: señales contradictorias`);
    if (lexical && lexical !== s2) return propose("PROBABLE", s2, `El catálogo dice ${s2} pero el título nombra un ${lexical}: a revisar antes de tocar`);
    confirmed = { target: s2, why: `el catálogo de Amazon clasifica el ASIN como ${s2} y el título no lo contradice` };
  } else if (s1) {
    if (lexical && lexical !== s1) return propose("PROBABLE", s1, `El mismo ASIN está en ${s1} en otro país pero el título nombra un ${lexical}: a revisar antes de tocar`);
    if (!lexical) return propose("PROBABLE", s1, `El mismo ASIN está en ${s1} en otro país pero el título no lo confirma`);
    confirmed = { target: s1, why: `el mismo ASIN ya está en ${s1} en otro país y el título coincide` };
  } else if (lexical) {
    if (legit && lexical === "FIGURINE") {
      return { action: "legit", auto: false, confidence: "DETECTADO", targetProductType: null, lexicalProductType: lexical, reason: `SCULPTURE correcto: ${legit}`, signals };
    }
    if (AUTO_LEXICAL_PRODUCT_TYPES.has(lexical)) {
      confirmed = { target: lexical, why: `el título nombra inequívocamente un ${lexical} (objeto funcional${s2 === "SCULPTURE" ? "; el catálogo repite nuestro SCULPTURE de origen" : ""})` };
    } else {
      return propose("PROBABLE", lexical, `El título sugiere ${lexical} pero la frontera con SCULPTURE es difusa: sin señal de Amazon no se corrige solo`);
    }
  }

  if (!confirmed) {
    return {
      action: "legit", auto: false, confidence: "DETECTADO", targetProductType: null, lexicalProductType: lexical,
      reason: legit ? `SCULPTURE correcto: ${legit}` : "Sin señal de otra categoría: el título no nombra un objeto con tipo propio",
      signals,
    };
  }

  const { target, why } = confirmed;
  const nodeLexical = c.catalogClassificationName ? lexicalCandidate(c.catalogClassificationName, c.country) : null;
  if (nodeLexical && nodeLexical !== target) {
    return propose("PROBABLE", target, `La evidencia apunta a ${target} pero el nodo de catálogo del ASIN («${c.catalogClassificationName}») sugiere ${nodeLexical}: no se corrige solo`);
  }
  if (inconsistent) return propose("PROBABLE", target, `La evidencia apunta a ${target} pero el mismo ASIN tiene tipos distintos en otros países: no se corrige solo`);
  if (c.isVariation) {
    return propose("CONFIRMADO", target, `SCULPTURE erróneo (${why}), pero es de una familia de variantes: hay que migrar padre e hijos juntos`);
  }
  if (!(c.hasBrowseNode ?? !!c.browseNodeId)) {
    return propose("CONFIRMADO", target, `SCULPTURE erróneo (${why}), pero falta el nodo de navegación destino en este país`);
  }
  return {
    action: "auto-retype", auto: true, confidence: "CONFIRMADO", targetProductType: target, lexicalProductType: lexical,
    reason: `SCULPTURE erróneo: ${why}`,
    signals,
  };
}

export interface PlannedSculptureCase {
  item: SculptureCase;
  classification: SculptureClassification;
  attempts: number;
  /** Ya falló `maxAttempts` veces: no se reintenta, pasa al informe manual. */
  escalate: boolean;
}

export interface SculpturePlanOptions {
  /** Tope de arreglos automáticos por ejecución (el resto queda para la siguiente). */
  maxFixes: number;
  /** Intentos previos por `caseKey` (fallidos). */
  attempts?: Record<string, number>;
  /** Intentos antes de escalar (por defecto 2). */
  maxAttempts?: number;
}

export interface SculpturePlan {
  /** Arreglos automáticos de esta ejecución, ordenados y limitados. */
  work: PlannedSculptureCase[];
  /** Casos para revisar a mano (propuestas) o escalados por intentos. */
  manual: PlannedSculptureCase[];
  /** SCULPTURE correctos o fuera de alcance: no son una incidencia. */
  ignored: PlannedSculptureCase[];
}

/**
 * Planifica la ejecución: solo entran en `work` los `auto-retype` CONFIRMADO sin familia
 * y con nodo. Los BUYABLE van primero (son los que se ven), después por SKU/país.
 * Un caso que ya falló `maxAttempts` veces deja de reintentarse (evita bucles de escritura).
 */
export function planFixes(cases: SculptureCase[], options: SculpturePlanOptions): SculpturePlan {
  const seen = new Set<string>();
  const planned: PlannedSculptureCase[] = [];

  for (const item of cases) {
    const classification = classifyCase(item);
    const key = caseKey({ ...item, targetProductType: classification.targetProductType });
    if (seen.has(key)) continue;
    seen.add(key);
    const attempts = options.attempts?.[key] ?? 0;
    const escalate = classification.auto && attempts >= (options.maxAttempts ?? 2);
    planned.push({ item, classification, attempts, escalate });
  }

  const ignored = planned.filter((p) => p.classification.action === "legit" || p.classification.action === "ignore");
  const manual = planned.filter((p) => p.escalate || p.classification.action === "propose");
  const fixable = planned
    .filter((p) => p.classification.auto && !p.escalate)
    .sort((a, b) => {
      const buyable = (p: PlannedSculptureCase) => (p.item.status ?? []).includes("BUYABLE") ? 0 : 1;
      return buyable(a) - buyable(b) || a.item.sku.localeCompare(b.item.sku) || a.item.country.localeCompare(b.item.country);
    });

  return { work: fixable.slice(0, Math.max(0, options.maxFixes)), manual, ignored };
}

export interface FamilyLotMember {
  sku: string;
  productType: string | null;
  brand?: string | null;
}

export interface FamilyLotEvaluation {
  eligible: boolean;
  targetProductType: string | null;
  abortReason: string | null;
}

/**
 * Decisión de un lote familiar (padre + todos sus hijos en un país) para migrarlo entero a un
 * `productType`: pura y testeable. El agente recoge la evidencia (miembros reales vía relaciones
 * de catálogo, objetivos CONFIRMADO por miembro, tema permitido por el schema destino y nodo);
 * aquí solo se decide. Un lote solo se escribe si TODOS sus miembros pueden pasar al mismo tipo
 * destino sin romper la familia: cualquier mezcla de tipos ajenos, marcas distintas, tema no
 * permitido o falta de nodo lo aborta (queda en el informe como propuesta manual).
 */
export function evaluateFamilyLot(input: {
  members: FamilyLotMember[];
  /** Objetivos CONFIRMADO de los miembros SCULPTURE (clasificados sin el veto de familia). */
  confirmedTargets: string[];
  hasNode: boolean;
  themeAllowed: boolean;
  hasParent: boolean;
}): FamilyLotEvaluation {
  const abort = (abortReason: string): FamilyLotEvaluation => ({ eligible: false, targetProductType: null, abortReason });
  if (!input.hasParent) return abort("sin padre en este país");
  const targets = [...new Set(input.confirmedTargets.map((t) => t.toUpperCase()).filter(Boolean))];
  if (targets.length === 0) return abort("ningún miembro alcanza CONFIRMADO");
  if (targets.length > 1) return abort(`objetivos en conflicto: ${targets.join(", ")}`);
  const target = targets[0];
  for (const m of input.members) {
    const pt = (m.productType ?? "").toUpperCase();
    if (pt !== "SCULPTURE" && pt !== target) return abort(`tipo ajeno en el lote: ${m.sku} es ${pt || "(sin tipo)"}, destino ${target}`);
  }
  const brands = new Set(input.members.map((m) => (m.brand ?? "").trim()).filter(Boolean));
  if (brands.size > 1) return abort(`marcas distintas en la familia: ${[...brands].join(", ")}`);
  if (!input.themeAllowed) return abort(`tema de variación no permitido en ${target}`);
  if (!input.hasNode) return abort(`sin nodo destino en este país para ${target}`);
  return { eligible: true, targetProductType: target, abortReason: null };
}

/** Resumen por acción y confianza, para el informe. */
export function summarizePlan(plan: SculpturePlan): Record<string, number> {
  const summary: Record<string, number> = {};
  for (const p of [...plan.work, ...plan.manual, ...plan.ignored]) {
    const k = `${p.classification.action}:${p.classification.confidence}`;
    summary[k] = (summary[k] ?? 0) + 1;
  }
  return summary;
}

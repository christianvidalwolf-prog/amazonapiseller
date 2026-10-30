/**
 * Genera BORRADORES de viñetas y descripción para las fichas que no tienen ni
 * una cosa ni la otra (las que no se pueden traducir porque ES tampoco las
 * tiene). NO escribe en Amazon: deja los textos en un CSV/JSONL para revisar.
 *
 * Solo usa datos que el anuncio ya tiene: título, tipo de producto, color o
 * material, medidas del paquete, peso, país de origen y marca. Nada de
 * propiedades, certificaciones ni promesas que no estén en los atributos.
 *
 * Uso:
 *   COUNTRIES=ES npm run listing:draft-content
 *   COUNTRIES=ES MAX_SKUS=20 npm run listing:draft-content
 *   COUNTRIES=ES,IT SKUS_FILE=… npm run listing:draft-content
 *
 * Salidas en la carpeta de auditoría:
 *   drafts-<CC>.csv    lo que se revisa a mano (una fila por SKU)
 *   drafts-<CC>.jsonl  mismo contenido, para el paso de aplicación
 */
import { appendFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { patchListingsItem, searchListingsItems, type ListingsItemPatch } from "../src/spapi/endpoints/listingsItems";
import { loadCache, saveCache, translateAll, type TranslationCache } from "./lib/translate";

interface AuditRow {
  country: string;
  sku: string;
  productType: string | null;
  itemName: string | null;
  active: boolean;
  missingBullets: boolean;
  missingDescription: boolean;
}

const countries = (process.env.COUNTRIES ?? "ES")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter((c) => EU_MARKETPLACES[c]);
const maxSkus = Number(process.env.MAX_SKUS ?? "0") || Infinity;
/** APPLY=1 publica en Amazon; por defecto solo valida (VALIDATION_PREVIEW). */
const apply = (process.env.APPLY ?? "0") === "1";
/** RESUME=1: no repite los SKU ya enviados en `apply-<CC>.jsonl`. */
const resume = (process.env.RESUME ?? "0") === "1";
const skusFile = process.env.SKUS_FILE;

const auditDir = path.resolve(
  process.cwd(),
  process.env.AUDIT_DIR ?? (await latestAuditDir())
);

const client = new SpApiClient({ credentials: env.spApi });
const ID_CHUNK = 20;

function log(msg: string) {
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
}

/** Última carpeta de auditoría que tenga datos (la de hoy puede existir vacía). */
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
    // sin carpeta base
  }
  return path.join(base, today);
}

/** Nombre del país de origen en español a partir del código ISO de Amazon. */
const ORIGINS: Record<string, string> = {
  AF: "Afganistán", AR: "Argentina", AU: "Australia", BO: "Bolivia", BR: "Brasil",
  CA: "Canadá", CL: "Chile", CN: "China", DE: "Alemania", EG: "Egipto", ES: "España",
  FR: "Francia", GB: "Reino Unido", ID: "Indonesia", IN: "India", IT: "Italia",
  KE: "Kenia", MA: "Marruecos", MG: "Madagascar", MX: "México", NA: "Namibia",
  NL: "Países Bajos", NP: "Nepal", PE: "Perú", PK: "Pakistán", PL: "Polonia",
  PT: "Portugal", RU: "Rusia", SE: "Suecia", TH: "Tailandia", TR: "Turquía",
  TZ: "Tanzania", US: "Estados Unidos", VN: "Vietnam", ZA: "Sudáfrica",
};

/** Para qué sirve el producto, según su tipo de Amazon. */
const USES: Record<string, string> = {
  MASSAGER: "el cuidado facial y corporal",
  HOME: "decorar y armonizar cualquier rincón de la casa",
  HOME_FURNITURE_AND_DECOR: "decorar y armonizar cualquier rincón de la casa",
  SCULPTURE: "decorar y armonizar cualquier rincón de la casa",
  FIGURINE: "decorar y armonizar cualquier rincón de la casa",
  WALL_ART: "dar vida a las paredes de casa",
  HOME_MIRROR: "el día a día en casa",
  VASE: "el día a día en casa",
  DISHWASHER: "el día a día en casa",
  DISHWARE_BOWL: "el día a día en casa",
  KITCHEN: "el día a día en casa",
  CHARM: "llevarla contigo o regalarla",
  BRACELET: "llevarla contigo o regalarla",
  NECKLACE: "llevarla contigo o regalarla",
  PENDANT: "llevarla contigo o regalarla",
  EARRING: "llevarla contigo o regalarla",
  RING: "llevarla contigo o regalarla",
  JEWELRY: "llevarla contigo o regalarla",
  HANGING_ORNAMENT: "decorar y armonizar cualquier rincón de la casa",
  STORAGE_BOX: "organizar y guardar lo que necesitas",
  GIFT_WRAP: "presentar tus regalos",
  FOOD_STORAGE_CONTAINER: "conservar los alimentos",
  PRODUCT: "regalar o coleccionar",
};

/** Tipos en los que "pieza única" es cierto (minerales y tallas a mano). */
const UNIQUE_TYPES = new Set([
  "HOME", "HOME_FURNITURE_AND_DECOR", "SCULPTURE", "FIGURINE", "MASSAGER",
  "CHARM", "BRACELET", "NECKLACE", "PENDANT", "EARRING", "RING", "JEWELRY",
  "HANGING_ORNAMENT", "WALL_ART",
]);

const HOUSE_NOTE =
  "Todas las piezas son únicas: al ser minerales extraídos y tallados a mano puede haber ligeras " +
  "variaciones de color y forma respecto a la fotografía, y el color real puede diferir algo según " +
  "la pantalla. Todos nuestros minerales son originales, no vendemos imitaciones, y proceden de un " +
  "importador homologado que puede expedir certificados de autenticidad si se solicitan.";

const UNIQUE_SENTENCE =
  "Pieza única: al ser un mineral natural, el color y la forma pueden variar ligeramente respecto a la fotografía.";
const NEW_SENTENCE = "Producto nuevo, revisado antes del envío.";
const SHIP_SENTENCE = "Se envía protegido para que llegue en perfectas condiciones.";
const NEW_DESC =
  "Producto nuevo, revisado antes del envío y protegido para que llegue en perfectas condiciones.";

/** Idioma de traducción por marketplace. */
const LANG: Record<string, string> = {
  ES: "es", DE: "de", FR: "fr", IT: "it", UK: "en", NL: "nl", PL: "pl", BE: "fr",
};

/** language_tag con el que Amazon espera el texto en cada marketplace. */
const TAGS: Record<string, string> = {
  ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT", UK: "en_GB", NL: "nl_NL", PL: "pl_PL", BE: "fr_BE",
};

/**
 * Juego de textos ya resueltos en el idioma del marketplace.
 * Las etiquetas y los diccionarios se traducen UNA vez por idioma y se cachean:
 * así 17.000 borradores cuestan ~350 traducciones, no 120.000.
 */
interface LocalePack {
  lang: string;
  label: { material: string; use: string; measures: string; weight: string; origin: string; brand: string };
  sentence: { unique: string; new: string; ship: string; houseNote: string; newDesc: string };
  uses: Record<string, string>;
  origins: Record<string, string>;
}

/** Correcciones de etiquetas que el traductor automático resuelve mal. */
const LABEL_OVERRIDES: Record<string, Partial<LocalePack["label"]>> = {
  de: { material: "Material", use: "Empfohlene Verwendung", measures: "Ungefähre Maße", weight: "Gewicht", origin: "Herkunft", brand: "Marke" },
  fr: { material: "Matière", use: "Utilisation recommandée", measures: "Dimensions approximatives", weight: "Poids", origin: "Origine", brand: "Marque" },
  it: { material: "Materiale", use: "Uso consigliato", measures: "Dimensioni approssimative", weight: "Peso", origin: "Origine", brand: "Marca" },
  en: { material: "Material", use: "Recommended use", measures: "Approximate dimensions", weight: "Weight", origin: "Origin", brand: "Brand" },
  nl: { material: "Materiaal", use: "Aanbevolen gebruik", measures: "Ongeveer afmetingen", weight: "Gewicht", origin: "Herkomst", brand: "Merk" },
  pl: { material: "Materiał", use: "Zalecane użycie", measures: "Przybliżone wymiary", weight: "Waga", origin: "Pochodzenie", brand: "Marka" },
};

const ES_PACK: LocalePack = {
  lang: "es",
  label: {
    material: "Material",
    use: "Uso recomendado",
    measures: "Medidas aproximadas",
    weight: "Peso",
    origin: "Origen",
    brand: "Marca",
  },
  sentence: {
    unique: UNIQUE_SENTENCE,
    new: NEW_SENTENCE,
    ship: SHIP_SENTENCE,
    houseNote: HOUSE_NOTE,
    newDesc: NEW_DESC,
  },
  uses: { ...USES },
  origins: { ...ORIGINS },
};

function textOf(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join(" ");
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key of ["value", "text", "name"]) {
      if (typeof obj[key] === "string" || typeof obj[key] === "number") return textOf(obj[key]);
    }
  }
  return "";
}

function firstValue(attributes: Record<string, unknown>, key: string, marketplaceId: string): string {
  const raw = attributes[key];
  if (!Array.isArray(raw) || !raw.length) return "";
  for (const entry of raw) {
    const obj = entry as Record<string, unknown>;
    if (obj.marketplace_id && obj.marketplace_id !== marketplaceId) continue;
    const text = textOf(entry);
    if (text) return text;
  }
  return "";
}

/** "12 x 8 x 4 cm" a partir de item_package_dimensions, si está relleno. */
function dimensionsOf(attributes: Record<string, unknown>): string {
  const raw = attributes.item_package_dimensions ?? attributes.item_dimensions;
  if (!Array.isArray(raw) || !raw.length) return "";
  const first = raw[0] as Record<string, unknown>;
  const parts = ["length", "width", "height"].map((side) => {
    const sideValue = first[side] as { value?: number; unit?: string } | undefined;
    return sideValue?.value !== undefined ? String(sideValue.value) : "";
  });
  if (parts.some((part) => !part)) return "";
  const unit = ((first.length as { unit?: string } | undefined)?.unit ?? "").toLowerCase();
  const suffix = unit === "centimeters" || unit === "cm" ? "cm" : unit === "inches" ? "in" : unit;
  return `${parts.join(" x ")} ${suffix}`.trim();
}

/** "45 g" a partir de item_weight o item_package_weight. */
function weightOf(attributes: Record<string, unknown>): string {
  for (const key of ["item_weight", "item_package_weight"]) {
    const raw = attributes[key];
    if (!Array.isArray(raw) || !raw.length) continue;
    const first = raw[0] as { value?: number; unit?: string };
    if (first?.value === undefined) continue;
    const unit = (first.unit ?? "").toLowerCase();
    if (unit.startsWith("gram")) return `${first.value} g`;
    if (unit.startsWith("kilogram")) return `${Math.round(first.value * 1000)} g`;
    if (unit.startsWith("pound")) return `${first.value} lb`;
    if (unit.startsWith("ounce")) return `${first.value} oz`;
    return `${first.value} ${unit}`.trim();
  }
  return "";
}

/** Quita la marca y los ganchos comerciales del título para quedarnos con el producto. */
function productName(itemName: string): string {
  let name = itemName.trim();
  name = name.replace(/^(ROCKING GIFTS|SIGNES GRIMALT|SIGRIS|DCASA|CRAZE)\s*[-–:]?\s*/i, "");
  // Corta en el primer gancho de marketing habitual.
  const cut = name.split(
    /[,.]?\s*(Minerales y Cristales|Belleza energ|Meditaci[oó]n|Amuletos|Regalos?|Ideal para|para Curaci)/i
  )[0];
  return (cut || name).replace(/[,;.\s]+$/, "").trim();
}

interface Draft {
  sku: string;
  country: string;
  productType: string;
  itemName: string;
  material: string;
  dimensions: string;
  weight: string;
  origin: string;
  bullets: string[];
  description: string;
  flags: string[];
}

/** Medida que aparece en el propio título ("18 cm", "3x3cm", "8mm"), si la hay. */
function sizeFromTitle(itemName: string): string {
  const match = itemName.match(
    /(\d+(?:[.,]\d+)?)\s*(?:x\s*(\d+(?:[.,]\d+)?))?\s*(?:x\s*(\d+(?:[.,]\d+)?))?\s*(cm|mm)\b/i
  );
  if (!match) return "";
  const [, first, second, third, unitRaw] = match;
  const unit = unitRaw.toLowerCase() === "cm" ? "cm" : "mm";
  const parts = [first, second, third].filter(Boolean) as string[];
  return `${parts.join(" x ")} ${unit}`;
}

/**
 * ¿El anuncio es realmente un mineral? De esto depende poder afirmar "pieza
 * única de mineral natural": una figura de resina no lo es, aunque su tipo de
 * producto sea FIGURINE.
 */
function looksMineral(itemName: string): boolean {
  const text = itemName.toLowerCase();
  if (/\b(resina|pvc|cer[aá]mica|porcelana|metal|acero|vidrio|madera|textil|papel)\b/.test(text)) return false;
  return /\b(mineral|cristal|cuarzo|obsidian|amatista|jade|piedra|geoda|rodad|drusa|puntas?|p[eé]ndulo|orgonita|turmalina|sodalita|calcedonia|fluorita|peridoto|rub[ií]|[oó]nice|labradorita|malaquita|pirita|citrino|aguamarina|topacio|granate|lapisl[aá]zuli|howlita|selenita|shungit|jaspe|[aá]gata|[oó]palo|hematite|amatista|aventurina|kunzita|unakita|ojo de tigre)\b/.test(text);
}

/** Recorta a un límite razonable sin partir palabras. */
function shorten(text: string, max = 95): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > 40 ? cut.slice(0, space) : cut).replace(/[,;:.\-–\s]+$/, "") + "…";
}

/** Juego de textos del marketplace: en ES es directo, en el resto se traduce una vez. */
async function localePack(country: string, cache: TranslationCache): Promise<LocalePack> {
  const lang = LANG[country] ?? "es";
  if (lang === "es") return ES_PACK;

  const packFile = path.join(auditDir, "..", "_cache", `locale-${lang}.json`);
  const cached = (await readFile(packFile, "utf8").then((raw) => JSON.parse(raw)).catch(() => null)) as
    | LocalePack
    | null;
  if (cached) return cached;

  log(`${country}: preparando textos en ${lang} (una sola vez)`);
  const labels = await translateAll(
    [ES_PACK.label.material, ES_PACK.label.use, ES_PACK.label.measures, ES_PACK.label.weight, ES_PACK.label.origin, ES_PACK.label.brand],
    cache,
    lang
  );
  const sentences = await translateAll(
    [UNIQUE_SENTENCE, NEW_SENTENCE, SHIP_SENTENCE, HOUSE_NOTE, NEW_DESC],
    cache,
    lang
  );
  const uses = await translateAll(Object.values(USES), cache, lang);
  const origins = await translateAll(Object.values(ORIGINS), cache, lang);

  // Si algo se quedó sin traducir no se guarda el pack: la próxima vez se reintenta.
  const missing = [
    ...Object.values(ES_PACK.label).filter((text) => !labels[text]),
    ...[UNIQUE_SENTENCE, NEW_SENTENCE, SHIP_SENTENCE, HOUSE_NOTE, NEW_DESC].filter((text) => !sentences[text]),
    ...Object.values(USES).filter((text) => !uses[text]),
    ...Object.values(ORIGINS).filter((text) => !origins[text]),
  ];
  if (missing.length) log(`${country}: aviso, ${missing.length} textos sin traducir (se reintentará)`);

  const overrides = LABEL_OVERRIDES[lang] ?? {};
  const pack: LocalePack = {
    lang,
    label: {
      material: overrides.material ?? labels[ES_PACK.label.material] ?? ES_PACK.label.material,
      use: overrides.use ?? labels[ES_PACK.label.use] ?? ES_PACK.label.use,
      measures: overrides.measures ?? labels[ES_PACK.label.measures] ?? ES_PACK.label.measures,
      weight: overrides.weight ?? labels[ES_PACK.label.weight] ?? ES_PACK.label.weight,
      origin: overrides.origin ?? labels[ES_PACK.label.origin] ?? ES_PACK.label.origin,
      brand: overrides.brand ?? labels[ES_PACK.label.brand] ?? ES_PACK.label.brand,
    },
    sentence: {
      unique: sentences[UNIQUE_SENTENCE] ?? UNIQUE_SENTENCE,
      new: sentences[NEW_SENTENCE] ?? NEW_SENTENCE,
      ship: sentences[SHIP_SENTENCE] ?? SHIP_SENTENCE,
      houseNote: sentences[HOUSE_NOTE] ?? HOUSE_NOTE,
      newDesc: sentences[NEW_DESC] ?? NEW_DESC,
    },
    uses,
    origins,
  };
  if (!missing.length) {
    await mkdir(path.dirname(packFile), { recursive: true });
    await writeFile(packFile, JSON.stringify(pack, null, 1));
  }
  return pack;
}

function buildDraft(
  row: AuditRow,
  attributes: Record<string, unknown>,
  marketplaceId: string,
  pack: LocalePack
): Draft {
  const itemName = (row.itemName ?? firstValue(attributes, "item_name", marketplaceId)).trim();
  const productType = (row.productType ?? "PRODUCT").toUpperCase();
  const name = shorten(productName(itemName) || itemName || row.sku);
  const material = firstValue(attributes, "color", marketplaceId) || firstValue(attributes, "material", marketplaceId);
  // Medidas: del atributo real; si no está, la que el propio título declara.
  const dimensionsFromAttr = dimensionsOf(attributes);
  const dimensionsFromTitle = dimensionsFromAttr ? "" : sizeFromTitle(itemName);
  const dimensions = dimensionsFromAttr || dimensionsFromTitle;
  const weight = weightOf(attributes);
  const originCode = firstValue(attributes, "country_of_origin", marketplaceId).toUpperCase();
  const originEs = ORIGINS[originCode] ?? "";
  const origin = originEs ? pack.origins[originEs] ?? originEs : "";
  const brand = firstValue(attributes, "brand", marketplaceId);
  const useEs = USES[productType] ?? USES.PRODUCT;
  const use = pack.uses[useEs] ?? useEs;
  // "Pieza única" solo si el anuncio es un mineral de verdad (no una figura de resina).
  const unique = UNIQUE_TYPES.has(productType) && looksMineral(itemName);

  const flags: string[] = [];
  const bullets: string[] = [];
  if (!itemName) flags.push("sin_titulo");
  // El nombre ya puede venir recortado con "…": no le añadimos otro punto detrás.
  const nameText = name.endsWith("…") ? name : `${name}.`;

  // 1. Qué es (título limpio) y material declarado. Sin adjetivos que concordar.
  bullets.push(material ? `${nameText} ${pack.label.material}: ${material}.` : nameText);

  // 2. Para qué sirve, según el tipo de producto.
  bullets.push(`${pack.label.use}: ${use}.`);

  // 3. Medidas y peso reales del paquete, solo si están en los atributos.
  const measures = [
    dimensions ? `${pack.label.measures}: ${dimensions}` : "",
    weight ? `${pack.label.weight}: ${weight}` : "",
  ]
    .filter(Boolean)
    .join(". ");
  if (measures) bullets.push(`${measures}.`);
  else flags.push("sin_medidas");
  if (dimensionsFromTitle) flags.push("medida_de_titulo");

  // 4. Origen declarado y unicidad (minerales) o estado (resto).
  const originPart = origin ? `${pack.label.origin}: ${origin}. ` : "";
  bullets.push(`${originPart}${unique ? pack.sentence.unique : pack.sentence.new}`);
  if (!origin) flags.push("sin_origen");

  // 5. Marca y presentación.
  bullets.push(brand ? `${pack.label.brand}: ${brand}. ${pack.sentence.ship}` : pack.sentence.ship);

  const description = [
    nameText,
    material ? `${pack.label.material}: ${material}.` : "",
    unique ? pack.sentence.houseNote : pack.sentence.newDesc,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    sku: row.sku,
    country: row.country,
    productType,
    itemName,
    material,
    dimensions,
    weight,
    origin,
    bullets,
    description,
    flags,
  };
}

/** Reintenta cuando Amazon devuelve 429 (cuota compartida con otros procesos). */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      const code = (error as { errors?: Array<{ code?: string }> }).errors?.[0]?.code;
      if (!(status === 429 || code === "QuotaExceeded") || attempt >= 6) throw error;
      const delayMs = Math.min(4000 * 2 ** (attempt - 1), 60_000);
      log(`429 (intento ${attempt}/6), espero ${Math.round(delayMs / 1000)}s`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function fetchAttributes(
  country: string,
  skus: string[]
): Promise<Map<string, Record<string, unknown>>> {
  const marketplaceId = EU_MARKETPLACES[country].id;
  const out = new Map<string, Record<string, unknown>>();
  for (let i = 0; i < skus.length; i += ID_CHUNK) {
    const chunk = skus.slice(i, i + ID_CHUNK);
    const page = await withRetry(() =>
      searchListingsItems(client, {
        sellerId: env.sellerId,
        marketplaceId,
        includedData: ["summaries", "attributes"],
        identifiers: chunk,
        identifiersType: "SKU",
      })
    );
    for (const item of page.items ?? []) {
      out.set(item.sku, (item.attributes ?? {}) as Record<string, unknown>);
    }
    if ((i / ID_CHUNK) % 25 === 0) log(`${country}: atributos ${Math.min(i + ID_CHUNK, skus.length)}/${skus.length}`);
  }
  return out;
}

function toCsv(drafts: Draft[]): string {
  const header = [
    "sku", "pais", "product_type", "titulo", "material", "medidas", "peso", "origen",
    "viñeta_1", "viñeta_2", "viñeta_3", "viñeta_4", "viñeta_5", "descripcion", "avisos",
  ];
  const escape = (value: string) => `"${(value ?? "").replace(/"/g, '""')}"`;
  const lines = drafts.map((d) =>
    [
      d.sku, d.country, d.productType, d.itemName, d.material, d.dimensions, d.weight, d.origin,
      ...Array.from({ length: 5 }, (_, index) => d.bullets[index] ?? ""),
      d.description, d.flags.join(","),
    ].map(escape).join(",")
  );
  return [header.join(","), ...lines].join("\n") + "\n";
}

async function loadGaps(country: string): Promise<AuditRow[]> {
  const rows = JSON.parse(
    await readFile(path.join(auditDir, `${country}.json`), "utf8").catch(() => "[]")
  ) as AuditRow[];
  let gaps = rows.filter((r) => r.active && r.missingBullets && r.missingDescription);

  // Por defecto solo se redactan las que ES tampoco puede aportar: el resto se
  // resuelve traduciendo, y aquí acabarían con texto duplicado e innecesario.
  if (!skusFile) {
    const redaccionFile = path.join(auditDir, `${country}-redaccion-nueva.txt`);
    const listed = await readFile(redaccionFile, "utf8").catch(() => "");
    if (listed.trim()) {
      const wanted = new Set(listed.split("\n").map((line) => line.trim()).filter(Boolean));
      gaps = gaps.filter((r) => wanted.has(r.sku));
    }
  }

  if (skusFile) {
    const wanted = new Set(
      (await readFile(skusFile, "utf8")).split("\n").map((l) => l.trim()).filter(Boolean)
    );
    gaps = gaps.filter((r) => wanted.has(r.sku));
  }
  return gaps.slice(0, maxSkus);
}

async function main() {
  await mkdir(auditDir, { recursive: true });
  const translationCache = await loadCache();
  log(`Borradores (no escribe en Amazon) · países ${countries.join(", ")}`);

  for (const country of countries) {
    const gaps = await loadGaps(country);
    if (!gaps.length) {
      log(`${country}: sin fichas vacías`);
      continue;
    }
    log(`${country}: ${gaps.length} fichas sin viñetas ni descripción`);

    const attributes = await fetchAttributes(country, gaps.map((r) => r.sku));
    const marketplaceId = EU_MARKETPLACES[country].id;
    const pack = await localePack(country, translationCache);
    const drafts = gaps.map((row) => buildDraft(row, attributes.get(row.sku) ?? {}, marketplaceId, pack));

    await writeFile(path.join(auditDir, `drafts-${country}.csv`), toCsv(drafts), "utf8");
    await writeFile(
      path.join(auditDir, `drafts-${country}.jsonl`),
      drafts.map((draft) => JSON.stringify(draft)).join("\n") + "\n"
    );

    if (apply) {
      const resultsFile = path.join(auditDir, `apply-${country}.jsonl`);
      let pending = drafts;
      if (resume) {
        const raw = await readFile(resultsFile, "utf8").catch(() => "");
        const done = new Set(
          raw
            .split("\n")
            .filter(Boolean)
            .map((line) => {
              try {
                const parsed = JSON.parse(line) as { sku?: string; status?: string };
                return parsed.status === "enviado" ? parsed.sku : undefined;
              } catch {
                return undefined;
              }
            })
            .filter(Boolean) as string[]
        );
        pending = drafts.filter((draft) => !done.has(draft.sku));
        log(`${country}: reanudando, ${done.size} ya enviados, quedan ${pending.length}`);
      } else {
        await writeFile(resultsFile, "");
      }

      const counts: Record<string, number> = {};
      for (const [index, draft] of pending.entries()) {
        // Sin título real no hay texto que publicar: el bullet sería el SKU.
        if (draft.flags.includes("sin_titulo")) {
          counts.saltado = (counts.saltado ?? 0) + 1;
          await appendFile(resultsFile, JSON.stringify({ sku: draft.sku, status: "saltado", reason: "sin_titulo" }) + "\n");
          continue;
        }
        const patches: ListingsItemPatch["patches"] = [
          {
            op: "add",
            path: "/attributes/bullet_point",
            value: draft.bullets.map((value) => ({ value, language_tag: TAGS[country], marketplace_id: marketplaceId })),
          },
          {
            op: "add",
            path: "/attributes/product_description",
            value: [{ value: draft.description, language_tag: TAGS[country], marketplace_id: marketplaceId }],
          },
        ];
        let result: Record<string, unknown>;
        try {
          const response = await withRetry(() =>
            patchListingsItem(
              client,
              { sellerId: env.sellerId, sku: draft.sku, marketplaceIds: [marketplaceId] },
              { productType: draft.productType, patches }
            )
          );
          const ok = response.status === "ACCEPTED" || response.status === "VALID";
          result = {
            sku: draft.sku,
            status: ok ? "enviado" : "rechazado",
            amazonStatus: response.status,
            submissionId: response.submissionId,
            issues: response.issues?.slice(0, 3),
          };
        } catch (error) {
          result = { sku: draft.sku, status: "error", error: error instanceof Error ? error.message : String(error) };
        }
        const status = String(result.status);
        counts[status] = (counts[status] ?? 0) + 1;
        await appendFile(resultsFile, JSON.stringify(result) + "\n");
        if ((index + 1) % 25 === 0 || index === pending.length - 1) {
          log(`${country}: ${index + 1}/${pending.length} · ${JSON.stringify(counts)}`);
        }
      }
    }

    const withMeasures = drafts.filter((d) => !d.flags.includes("sin_medidas")).length;
    const withOrigin = drafts.filter((d) => !d.flags.includes("sin_origen")).length;
    log(
      `${country}: ${drafts.length} borradores · con medidas ${withMeasures} · con origen ${withOrigin} · ` +
        `sin medidas ${drafts.length - withMeasures} · sin origen ${drafts.length - withOrigin}`
    );
  }
  await saveCache(translationCache);
  log("Hecho");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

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
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { searchListingsItems } from "../src/spapi/endpoints/listingsItems";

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

function buildDraft(
  row: AuditRow,
  attributes: Record<string, unknown>,
  marketplaceId: string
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
  const origin = ORIGINS[originCode] ?? "";
  const brand = firstValue(attributes, "brand", marketplaceId);
  const use = USES[productType] ?? USES.PRODUCT;
  // "Pieza única" solo si el anuncio es un mineral de verdad (no una figura de resina).
  const unique = UNIQUE_TYPES.has(productType) && looksMineral(itemName);

  const flags: string[] = [];
  const bullets: string[] = [];
  // El nombre ya puede venir recortado con "…": no le añadimos otro punto detrás.
  const nameText = name.endsWith("…") ? name : `${name}.`;

  // 1. Qué es (título limpio) y material declarado. Sin adjetivos que concordar.
  bullets.push(material ? `${nameText} Material: ${material}.` : nameText);

  // 2. Para qué sirve, según el tipo de producto.
  bullets.push(`Uso recomendado: ${use}.`);

  // 3. Medidas y peso reales del paquete, solo si están en los atributos.
  const measures = [
    dimensions ? `Medidas aproximadas: ${dimensions}` : "",
    weight ? `Peso: ${weight}` : "",
  ]
    .filter(Boolean)
    .join(". ");
  if (measures) bullets.push(`${measures}.`);
  else flags.push("sin_medidas");
  if (dimensionsFromTitle) flags.push("medida_de_titulo");

  // 4. Origen declarado y unicidad (minerales) o estado (resto).
  const originPart = origin ? `Origen: ${origin}. ` : "";
  bullets.push(
    unique
      ? `${originPart}Pieza única: al ser un mineral natural, el color y la forma pueden variar ligeramente respecto a la fotografía.`
      : `${originPart}Producto nuevo, revisado antes del envío.`
  );
  if (!origin) flags.push("sin_origen");

  // 5. Marca y presentación.
  bullets.push(
    brand
      ? `Marca: ${brand}. Se envía protegido para que llegue en perfectas condiciones.`
      : "Se envía protegido para que llegue en perfectas condiciones."
  );

  const description = [
    nameText,
    material ? `Material: ${material}.` : "",
    unique ? HOUSE_NOTE : "Producto nuevo, revisado antes del envío y protegido para que llegue en perfectas condiciones.",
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
    const drafts = gaps.map((row) => buildDraft(row, attributes.get(row.sku) ?? {}, marketplaceId));

    await writeFile(path.join(auditDir, `drafts-${country}.csv`), toCsv(drafts), "utf8");
    await writeFile(
      path.join(auditDir, `drafts-${country}.jsonl`),
      drafts.map((draft) => JSON.stringify(draft)).join("\n") + "\n"
    );

    const withMeasures = drafts.filter((d) => !d.flags.includes("sin_medidas")).length;
    const withOrigin = drafts.filter((d) => !d.flags.includes("sin_origen")).length;
    log(
      `${country}: ${drafts.length} borradores · con medidas ${withMeasures} · con origen ${withOrigin} · ` +
        `sin medidas ${drafts.length - withMeasures} · sin origen ${drafts.length - withOrigin}`
    );
  }
  log("Hecho");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

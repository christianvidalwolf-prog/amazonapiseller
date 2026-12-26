/**
 * Extracción de campos desde un item de Listings Items (searchListingsItems),
 * compartida por el barrido de calidad y el aplicador de arreglos.
 * Filtra por marketplace_id; las entradas sin marketplace se aplican al consultado.
 */
import type { ListingsSearchItem } from "../../src/spapi/endpoints/listingsItems";
import type { StructuredMeasures } from "./listing-quality";

export type AttrEntry = {
  marketplace_id?: string;
  language_tag?: string;
  value?: unknown;
  media_location?: string;
  [k: string]: unknown;
};

export function entriesFor(item: ListingsSearchItem, name: string, mid: string): AttrEntry[] {
  const raw = (item.attributes as Record<string, unknown> | undefined)?.[name];
  if (!Array.isArray(raw)) return [];
  return (raw as AttrEntry[]).filter((e) => !e?.marketplace_id || e.marketplace_id === mid);
}

export function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "value" in (value as Record<string, unknown>)) {
    const v = (value as Record<string, unknown>).value;
    return typeof v === "string" ? v : "";
  }
  return "";
}

export function fieldTexts(
  item: ListingsSearchItem,
  name: string,
  mid: string,
): { texts: string[]; tags: string[] } {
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

export function hasMainImage(item: ListingsSearchItem, mid: string): boolean {
  return entriesFor(item, "main_product_image_locator", mid).some(
    (e) => (typeof e.media_location === "string" && e.media_location.trim()) || textOf(e.value ?? e).trim(),
  );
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

export function structuredMeasures(item: ListingsSearchItem, mid: string): StructuredMeasures {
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

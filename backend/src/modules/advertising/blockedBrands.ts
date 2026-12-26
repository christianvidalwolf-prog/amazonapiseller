/**
 * Third-party trademarks / brand names that must never be promoted into manual ad groups
 * or injected into product copy by automated agents (Amazon IP & trademark compliance).
 * Extend via ADS_BLOCKED_BRANDS (comma-separated).
 */
export const DEFAULT_BLOCKED_BRANDS = [
  "jellycat",
  "jelly cat",
  "sagrada madre",
  "lego",
  "disney",
  "harry potter",
  "pokemon",
  "marvel",
  "star wars",
  "barbie",
  "playmobil",
  "funko",
  "swarovski",
  "pandora",
  "mr wonderful",
  "stanley",
  "yeti",
  "tupperware",
  "ikea",
  "zara home",
  "maisons du monde",
  "yankee candle",
  "rituals",
  "le creuset",
  "pyrex",
  "bormioli",
  "luminarc",
  "alessi",
  "lladro",
  "sargadelos",
] as const;

function norm(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function envBrands(): string[] {
  return (process.env.ADS_BLOCKED_BRANDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Returns the matched blocked brand if `text` references a third-party brand, or null. */
export function blockedBrandIn(text: string, extra: string[] = []): string | null {
  const clean = norm(text);
  if (!clean) return null;
  const list = [...DEFAULT_BLOCKED_BRANDS, ...envBrands(), ...extra];
  for (const raw of list) {
    const brand = norm(raw);
    if (!brand) continue;
    const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(brand)}(?=$|[^a-z0-9])`);
    if (re.test(clean)) return brand;
  }
  return null;
}

// Caso 2026-12-26: huchas de cerámica 3149xxDCI anunciaban 45x24x46 cm (o "45 cm") en vez de sus medidas reales,
// y DE/FR/IT tenían el contenido en español. ES: corrige medidas y frases de tamaño; DE/FR/IT: traducción completa
// (scripts/ops/data/huchas-3149xx.ts). En todos: size e item_length_width_height (MONEY_BANK ignora item_depth_width_height).
// SCULPTURE (314907DCI) lleva las medidas en item_depth_width_height.
// Uso (desde backend/): npx tsx scripts/ops/fix-huchas-3149xx.ts [SKU…] (valida) · APPLY=1 … (envía)
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";
import { HUCHAS, type Hucha, type Localized } from "./data/huchas-3149xx";

const APPLY = process.env.APPLY === "1";
const client = new SpApiClient({ credentials: env.spApi });
const only = process.argv.slice(2);

const fmt = (n: number) => String(n).replace(".", ",");
const dimsText = (h: Hucha) => `${h.dims.map(fmt).join(" x ")} cm`;
const cm = (value: number) => ({ unit: "centimeters", value });

function fixEs(text: string, h: Hucha): string {
  const fixed = h.esFixes.reduce((s, [from, to]) => s.replace(from, to), text);
  return fixed.replace(/45\s*x\s*24\s*x\s*46\s*cm/g, dimsText(h)).replace(/\b45 cm\b/g, dimsText(h));
}

function patchesFor(cc: string, mid: string, a: any, h: Hucha, productType: string): any[] {
  const [length, width, height] = h.dims;
  const tag = a.item_name?.[0]?.language_tag ?? `${cc.toLowerCase()}_${cc}`;
  const text = (value: string) => ({ value, language_tag: tag, marketplace_id: mid });
  const dims = [
    { op: "replace", path: "/attributes/item_length_width_height", value: [{ length: cm(length), width: cm(width), height: cm(height), marketplace_id: mid }] },
    ...(a.item_depth_width_height || productType === "SCULPTURE" ? [{ op: "replace", path: "/attributes/item_depth_width_height", value: [{ depth: cm(length), width: cm(width), height: cm(height), marketplace_id: mid }] }] : []),
    { op: "replace", path: "/attributes/size", value: [text(dimsText(h))] },
  ];
  if (cc === "ES") {
    const mapText = (key: string) => a[key] ? [{ op: "replace", path: `/attributes/${key}`, value: a[key].map((v: any) => ({ ...v, value: fixEs(String(v.value), h) })) }] : [];
    return [...mapText("item_name"), ...mapText("bullet_point"), ...mapText("product_description"), ...dims];
  }
  const c = h[cc as "DE" | "FR" | "IT"] as Localized | undefined;
  if (!c) return [];
  if (Buffer.byteLength(c.keywords) > 250) throw new Error(`${cc}: keywords > 250 bytes`);
  return [
    { op: "replace", path: "/attributes/item_name", value: [text(c.title)] },
    { op: "replace", path: "/attributes/bullet_point", value: c.bullets.map(text) },
    { op: "replace", path: "/attributes/product_description", value: [text(c.description)] },
    { op: "replace", path: "/attributes/generic_keyword", value: [text(c.keywords)] },
    ...dims,
  ];
}

for (const [sku, h] of Object.entries(HUCHAS)) {
  if (only.length && !only.includes(sku)) continue;
  for (const cc of ["ES", "DE", "FR", "IT"]) {
    const mid = EU_MARKETPLACES[cc].id;
    const r: any = await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [mid], includedData: ["attributes", "summaries"] });
    const patches = patchesFor(cc, mid, r.attributes ?? {}, h, r.summaries?.[0]?.productType ?? "");
    if (!patches.length) { console.log(sku, cc, "sin contenido: no se toca"); continue; }
    if (cc === "ES") console.log(sku, "ES título →", patches[0].value[0].value);
    const call = (preview: boolean) => client.request<any>({
      method: "PATCH",
      path: `/listings/2021-08-01/items/${env.sellerId}/${encodeURIComponent(sku)}`,
      query: { marketplaceIds: mid, issueLocale: "es_ES", ...(preview ? { mode: "VALIDATION_PREVIEW" } : {}) },
      body: { productType: r.summaries?.[0]?.productType ?? "PRODUCT", patches },
      rateLimitKey: "listingsItems.patchListingsItem",
    });
    const check = await call(true);
    const errs = (check.issues ?? []).filter((i: any) => i.severity === "ERROR");
    console.log(sku, cc, "validación:", check.status, errs.length ? JSON.stringify(errs).slice(0, 400) : "");
    if (!APPLY || check.status !== "VALID") continue;
    const res = await call(false);
    const warns = (res.issues ?? []).filter((i: any) => i.code !== "90000900");
    console.log(sku, cc, "envío:", res.status, warns.length ? JSON.stringify(warns).slice(0, 300) : "");
  }
}
process.exit(0);

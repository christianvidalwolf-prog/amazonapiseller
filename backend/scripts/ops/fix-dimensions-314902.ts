// Caso 2026-12-26: 314902DCI (hucha cerdito, B0HRSLL57K) anunciaba 45x24x46 cm en título, bullets,
// descripción, size y dimensiones; las reales son 11 x 9,5 x 14,1 cm (largo x ancho x alto).
// Reescribe esos atributos en ES/DE/FR/IT partiendo del valor vivo de cada país.
// Uso (desde backend/): npx tsx scripts/ops/fix-dimensions-314902.ts (valida) · APPLY=1 … (envía)
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const SKU = "314902DCI";
const OLD = /45\s*x\s*24\s*x\s*46\s*cm/g;
const NEW = "11 x 9,5 x 14,1 cm";
const DIMS = { length: 11, width: 9.5, height: 14.1 };
const client = new SpApiClient({ credentials: env.spApi });

const fixText = (s: string) =>
  s.replace("la convierten en una pieza de buen tamaño, visible y llamativa sobre", "la convierten en una pieza compacta, fácil de colocar sobre")
    .replace(OLD, NEW);
const fixKeywords = (s: string) => s.replace(/\bgrande\b/, "pequena");
const cm = (value: number) => ({ unit: "centimeters", value });

for (const cc of ["ES", "DE", "FR", "IT"]) {
  const mid = EU_MARKETPLACES[cc].id;
  const r: any = await getListingsItem(client, { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mid], includedData: ["attributes", "summaries"] });
  const a = r.attributes ?? {};
  const mapText = (key: string, fn: (s: string) => string) =>
    a[key] ? [{ op: "replace", path: `/attributes/${key}`, value: a[key].map((v: any) => ({ ...v, value: fn(String(v.value)) })) }] : [];
  const dimPatches = [
    // MONEY_BANK solo acepta item_length_width_height (Amazon ignora item_depth_width_height con aviso 90000900).
    { op: "replace", path: "/attributes/item_length_width_height", value: [{ length: cm(DIMS.length), width: cm(DIMS.width), height: cm(DIMS.height), marketplace_id: mid }] },
  ].filter(Boolean);
  const patches = [
    ...mapText("item_name", fixText), ...mapText("bullet_point", fixText), ...mapText("product_description", fixText),
    ...mapText("size", fixText), ...mapText("generic_keyword", fixKeywords), ...dimPatches,
  ];
  if (cc === "ES") patches.forEach((p: any) => console.log(p.path, JSON.stringify(p.value.map((v: any) => v.value ?? v)).slice(0, 220)));
  const body = { productType: r.summaries?.[0]?.productType ?? "PRODUCT", patches };
  const call = (preview: boolean) => client.request<any>({
    method: "PATCH",
    path: `/listings/2021-08-01/items/${env.sellerId}/${encodeURIComponent(SKU)}`,
    query: { marketplaceIds: mid, issueLocale: "es_ES", ...(preview ? { mode: "VALIDATION_PREVIEW" } : {}) },
    body,
    rateLimitKey: "listingsItems.patchListingsItem",
  });
  const check = await call(true);
  const errs = (check.issues ?? []).filter((i: any) => i.severity === "ERROR");
  console.log(cc, "validación:", check.status, patches.length, "patches", errs.length ? JSON.stringify(errs).slice(0, 400) : "");
  if (!APPLY || check.status !== "VALID") continue;
  const res = await call(false);
  console.log(cc, "envío:", res.status, res.issues?.length ? JSON.stringify(res.issues).slice(0, 300) : "");
}
process.exit(0);

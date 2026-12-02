/**
 * Reparenta los termómetros como hijos de su padre de variación y renombra
 * el atributo color al nombre del diseño (para que el swatch muestre imagen + nombre).
 * Simulación por defecto; APPLY=1 para aplicar.
 *
 *   npx tsx scripts/ops/link-children-termometros.ts
 *   APPLY=1 npx tsx scripts/ops/link-children-termometros.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PRODUCT_TYPE = "SCULPTURE";

const LINKS: Array<{ sku: string; asin: string; parent: string; color: string }> = [
  { sku: "41292SGI", asin: "B0HKG1CD16", parent: "TERMOPARED2-PARENT", color: "Lavanda" },
  { sku: "41309SGI", asin: "B0HKGFNJTL", parent: "TERMOPARED2-PARENT", color: "Tortuga y Faro" },
  { sku: "41269SGI", asin: "B0HKG8YBDF", parent: "TERMOPARED3-PARENT", color: "Cítricos y Olivo" },
  { sku: "36685SGI", asin: "B0HKG91MF6", parent: "TERMOPARED3-PARENT", color: "Limones" },
  { sku: "41283SGI", asin: "B0HKGC6CWH", parent: "TERMOPARED3-PARENT", color: "Perro" },
];

const mp = EU_MARKETPLACES.ES;
const client = new SpApiClient({ credentials: env.spApi });

for (const l of LINKS) {
  const payload = {
    productType: PRODUCT_TYPE,
    patches: [
      { op: "replace" as const, path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: mp.id }] },
      {
        op: "replace" as const,
        path: "/attributes/child_parent_sku_relationship",
        value: [{ child_relationship_type: "variation", parent_sku: l.parent, marketplace_id: mp.id }],
      },
      { op: "replace" as const, path: "/attributes/color", value: [{ value: l.color, language_tag: "es_ES", marketplace_id: mp.id }] },
      { op: "replace" as const, path: "/attributes/power_plug_type", value: [{ value: "no_plug", marketplace_id: mp.id }] },
    ],
  };
  const params = { sellerId: env.sellerId, sku: l.sku, marketplaceIds: [mp.id] };

  const pv = await patchListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, payload);
  const issues = (pv.issues ?? []) as any[];
  const errs = issues.filter((i) => i.severity === "ERROR");
  console.log(`${l.sku} → ${l.parent} (${l.color}): preview ${pv.status} · errores ${errs.length}`);
  for (const i of issues.slice(0, 5)) {
    console.log(`   [${i.severity}] ${i.code} ${(i.attributeNames ?? []).join(",")}: ${String(i.message).slice(0, 140)}`);
  }

  if (APPLY && pv.status !== "INVALID") {
    const r = await patchListingsItem(client, params, payload);
    console.log(`   APLICADO ${r.status}`);
  }
}

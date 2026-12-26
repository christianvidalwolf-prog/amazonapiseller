/**
 * Reenvía el listing 37762SGI en Amazon.de como SCULPTURE (hoy está como PRODUCT, que
 * impide engancharlo al padre de variantes), conservando todos sus atributos y añadiendo
 * precio normal (DE = ES). Valida antes; APPLY=1 para enviar.
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const mid = EU_MARKETPLACES.DE.id;
const PRICE = Number(process.env.PRICE ?? "89.50");
const client = new SpApiClient({ credentials: env.spApi });

const listing: any = await getListingsItem(client, { sellerId: env.sellerId, sku: "37762SGI", marketplaceIds: [mid], includedData: ["attributes", "summaries"] });
const attrs: Record<string, any> = { ...(listing.attributes ?? {}) };

const offers: any[] = Array.isArray(attrs.purchasable_offer) ? attrs.purchasable_offer : [];
const all = offers.find((o) => (o.audience ?? "ALL") === "ALL") ?? { currency: "EUR", audience: "ALL", marketplace_id: mid };
all.our_price = [{ schedule: [{ value_with_tax: PRICE }] }];
const rest = offers.filter((o) => o !== all);
attrs.purchasable_offer = [{ ...all, marketplace_id: mid, currency: "EUR", audience: "ALL" }, ...rest];
attrs.parentage_level = [{ value: "child", marketplace_id: mid }];
attrs.child_parent_sku_relationship = [{ child_relationship_type: "variation", parent_sku: "CUADROS-LIENZO-SGI", marketplace_id: mid }];
attrs.variation_theme = [{ name: "COLOR", marketplace_id: mid }];
attrs.color = [{ value: "Frida Kahlo", language_tag: "de_DE", marketplace_id: mid }];
attrs.power_plug_type = [{ value: "no_plug", marketplace_id: mid }];

const payload = { productType: "SCULPTURE", requirements: "LISTING" as const, attributes: attrs };
const params = { sellerId: env.sellerId, sku: "37762SGI", marketplaceIds: [mid] };
const preview = await putListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, payload);
const errs = (preview.issues ?? []).filter((i: any) => i.severity === "ERROR");
console.log(`preview ${preview.status} · errores ${errs.length}`);
for (const e of errs.slice(0, 8)) console.log(`  ${e.code} ${e.attributeNames?.join(",") ?? ""}: ${String(e.message).slice(0, 160)}`);
if (APPLY && preview.status !== "INVALID") {
  const r = await putListingsItem(client, params, payload);
  console.log(`APLICADO ${r.status}`, JSON.stringify((r.issues ?? []).filter((i: any) => i.severity === "ERROR").slice(0, 5)));
}
process.exit(0);

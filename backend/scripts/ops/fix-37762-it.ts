/**
 * Reenvía el listing 37762SGI en Amazon.it como SCULPTURE (hoy está como PRODUCT, que
 * impide engancharlo al padre de variantes), conservando todos sus atributos y añadiendo
 * precio normal (DE = ES). Valida antes; APPLY=1 para enviar.
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const mid = EU_MARKETPLACES.IT.id;
const PRICE = Number(process.env.PRICE ?? "91.50");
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
attrs.color = [{ value: "Frida Kahlo", language_tag: "it_IT", marketplace_id: mid }];
attrs.power_plug_type = [{ value: "no_plug", marketplace_id: mid }];
attrs.size = [{ value: "100x4x70 cm", language_tag: "it_IT", marketplace_id: mid }];
attrs.item_depth_width_height = [{ depth: { unit: "centimeters", value: 70 }, height: { unit: "centimeters", value: 100 }, width: { unit: "centimeters", value: 4 }, marketplace_id: mid }];
attrs.list_price = [{ currency: "EUR", value_with_tax: PRICE, marketplace_id: mid }];
attrs.country_of_origin = [{ value: "ES", marketplace_id: mid }];

attrs.item_name = [{ value: "Quadro Frida Kahlo su Tela 70x100 cm", language_tag: "it_IT", marketplace_id: mid }];
attrs.bullet_point = [
  "Opera d'arte su tela con ritratto di Frida Kahlo e sfondo di arte pop urbana.",
  "Formato panoramico di 70x100 cm, ideale come punto focale in soggiorni o camere da letto.",
  "Stampa di qualità su tela che esalta i colori vivaci del design.",
  "Facile da appendere grazie alla struttura leggera della tela, pronta per la parete.",
  "Stile estetico contemporaneo che unisce arte classica ed elementi graffiti moderni.",
].map((value) => ({ value, language_tag: "it_IT", marketplace_id: mid }));
attrs.product_description = [{ value: "Decora il tuo spazio con questa straordinaria opera d'arte dedicata al ritratto di una donna messicana, rappresentata con un'estetica vivace e ricca di colore. Il quadro, in grande formato, unisce il ritratto a elementi grafici ispirati alla pop art, creando una composizione in stile collage con influenze urbane e contemporanee. Stampato su tela di qualità, misura 100 cm di larghezza per 70 cm di altezza e aggiunge colore, personalità e carattere a qualsiasi ambiente. La sua estetica moderna e accattivante lo rende un pezzo decorativo ideale per chi cerca una decorazione da parete originale ed espressiva.", language_tag: "it_IT", marketplace_id: mid }];
attrs.brand = [{ value: "ROCKING GIFTS", language_tag: "it_IT", marketplace_id: mid }];
attrs.manufacturer = [{ value: "ROCKING GIFTS", language_tag: "it_IT", marketplace_id: mid }];
attrs.model_number = [{ value: "37762SGI", marketplace_id: mid }];
attrs.part_number = [{ value: "37762", marketplace_id: mid }];
attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mid }];
attrs.batteries_required = [{ value: false, marketplace_id: mid }];
attrs.number_of_items = [{ value: 1, marketplace_id: mid }];
attrs.item_weight = [{ unit: "grams", value: 1000, marketplace_id: mid }];
attrs.material = [{ value: "Tela stampata", language_tag: "it_IT", marketplace_id: mid }];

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

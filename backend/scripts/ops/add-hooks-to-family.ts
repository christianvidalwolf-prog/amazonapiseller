/**
 * Añade a PARENT-PERCHAS-HIERRO-RG las perchas de hierro que quedaron fuera,
 * en ES/DE/FR/IT. Las que están en otra categoría se convierten a STORAGE_HOOK.
 *
 *   npx tsx scripts/ops/add-hooks-to-family.ts           (simulación)
 *   APPLY=1 npx tsx scripts/ops/add-hooks-to-family.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const ONLY = (process.env.ONLY ?? "").split(",").filter(Boolean);
const PARENT = "PARENT-PERCHAS-HIERRO-RG";
const TARGET_TYPE = "STORAGE_HOOK";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };

type Hook = { sku: string; cm: string; style: Record<Lang, string> };

const HOOKS: Hook[] = [
  { sku: "41560SGI", cm: "15 cm", style: { ES: "Caballo", DE: "Pferd", FR: "Cheval", IT: "Cavallo" } },
  { sku: "36711SGI", cm: "17 cm", style: { ES: "Pájaro", DE: "Vogel", FR: "Oiseau", IT: "Uccellino" } },
  { sku: "77766SG", cm: "25 cm", style: { ES: "Llave", DE: "Schlüssel", FR: "Clé", IT: "Chiave" } },
  { sku: "77916SG", cm: "17 cm", style: { ES: "Lagarto", DE: "Eidechse", FR: "Lézard", IT: "Lucertola" } },
  { sku: "16298SG", cm: "27 cm", style: { ES: "Nota musical", DE: "Musiknote", FR: "Note de musique", IT: "Nota musicale" } },
  { sku: "17979SG", cm: "16 cm", style: { ES: "Nota musical", DE: "Musiknote", FR: "Note de musique", IT: "Nota musicale" } },
  { sku: "16302SG", cm: "19 cm", style: { ES: "Elefante", DE: "Elefant", FR: "Éléphant", IT: "Elefante" } },
  { sku: "20605SG", cm: "34 cm", style: { ES: "Espina de pez", DE: "Fischgräte", FR: "Arête de poisson", IT: "Lisca di pesce" } },
];

const DROP = new Set([
  "merchant_shipping_group", "item_name", "style", "size",
  "child_parent_sku_relationship", "parentage_level", "variation_theme", "product_site_launch_date",
  "gpsr_manufacturer_reference", "gpsr_safety_attestation",
]);

function retag<T>(v: T, mpId: string, langTag: string): T {
  if (Array.isArray(v)) return v.map((x) => retag(x, mpId, langTag)) as unknown as T;
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (k === "marketplace_id") out[k] = mpId;
      else if (k === "language_tag") out[k] = langTag;
      else out[k] = retag(val, mpId, langTag);
    }
    return out as T;
  }
  return v;
}

const client = new SpApiClient({ credentials: env.spApi });

for (const cc of ["ES", "DE", "FR", "IT"] as Lang[]) {
  const mp = EU_MARKETPLACES[cc];
  const lang = LANGS[cc];
  const tag = { language_tag: lang, marketplace_id: mp.id };
  console.log(`\n===== ${cc}`);

  for (const h of HOOKS) {
    if (ONLY.length && !ONLY.includes(h.sku)) continue;
    let cur: any;
    try {
      cur = await getListingsItem(client, { sellerId: env.sellerId, sku: h.sku, marketplaceIds: [mp.id], includedData: ["summaries", "attributes"] });
    } catch {
      console.log(`  ${h.sku}: no existe`);
      continue;
    }
    const pt = (cur.summaries ?? [])[0]?.productType;
    const params = { sellerId: env.sellerId, sku: h.sku, marketplaceIds: [mp.id] };
    const common = [
      { op: "replace" as const, path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: mp.id }] },
      { op: "replace" as const, path: "/attributes/child_parent_sku_relationship", value: [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }] },
      { op: "replace" as const, path: "/attributes/style", value: [{ value: h.style[cc], ...tag }] },
      { op: "replace" as const, path: "/attributes/size", value: [{ value: h.cm, ...tag }] },
    ];

    let res: any;
    if (pt === TARGET_TYPE) {
      res = await patchListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, { productType: pt, patches: common });
      var payload: any = { productType: pt, patches: common };
    } else {
      const attrs: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(cur.attributes ?? {})) if (!DROP.has(k)) attrs[k] = retag(v, mp.id, lang);
      attrs.style = [{ value: h.style[cc], ...tag }];
      attrs.size = [{ value: h.cm, ...tag }];
      attrs.parentage_level = [{ value: "child", marketplace_id: mp.id }];
      attrs.child_parent_sku_relationship = [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }];
      if (!attrs.brand) attrs.brand = [{ value: "ROCKING GIFTS", ...tag }];
      if (!attrs.manufacturer) attrs.manufacturer = [{ value: "ROCKING GIFTS", ...tag }];
      if (!attrs.model_name) attrs.model_name = [{ value: h.sku, ...tag }];
      attrs.unit_count = [{ value: 1, marketplace_id: mp.id }];
      attrs.included_components = [{ value: { ES: "1 percha", DE: "1 Wandhaken", FR: "1 patère", IT: "1 appendiabiti" }[cc], ...tag }];
      if (!attrs.supplier_declared_dg_hz_regulation) attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mp.id }];
      if (attrs.list_price === undefined) {
        const po: any = (cur.attributes as any)?.purchasable_offer?.[0];
        const v = po?.our_price?.[0]?.schedule?.[0]?.value_with_tax ?? po?.discounted_price?.[0]?.schedule?.[0]?.value_with_tax;
        if (v !== undefined) attrs.list_price = [{ value_with_tax: v, currency: "EUR", marketplace_id: mp.id }];
      }
      if (!attrs.product_description) {
        attrs.product_description = [{ value: h.style[cc] ? `${h.style[cc]} — ${h.cm}` : String(h.cm), ...tag }];
      }
      if (!attrs.country_of_origin) attrs.country_of_origin = [{ value: "ES", marketplace_id: mp.id }];
      payload = { productType: TARGET_TYPE, requirements: "LISTING", attributes: attrs };
      res = await previewListingsItem(client, params, payload);
    }

    const errs = ((res.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    const conv = pt === TARGET_TYPE ? "" : ` [conversión ${pt}→${TARGET_TYPE}]`;
    console.log(`  ${h.sku} (${h.style[cc]}, ${h.cm}) ${res.status}${conv}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 70)}` : ""}`);

    if (APPLY && res.status !== "INVALID") {
      if (pt === TARGET_TYPE) await patchListingsItem(client, params, payload);
      else await putListingsItem(client, params, payload);
    }
    await new Promise((r) => setTimeout(r, 800));
  }
}

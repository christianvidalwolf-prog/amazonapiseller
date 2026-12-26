/**
 * Crea en DE/FR/IT los listings de sujetalibros que faltan para igualar la familia de ES.
 * Replica la ficha española y se engancha al mismo ASIN con merchant_suggested_asin.
 *
 *   npx tsx scripts/ops/create-missing-sujetalibros.ts           (simulación)
 *   APPLY=1 npx tsx scripts/ops/create-missing-sujetalibros.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, previewListingsItem, putListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const PARENT = "PARENT-SUJETALIBROS-DECORATIVOS";
type Lang = "DE" | "FR" | "IT";

const NAMES: Record<string, Record<Lang, string>> = {
  "299559DCI": {
    DE: "ROCKING GIFTS Buchstützen Fahrrad aus Metall, 2 Stück, Schwarz, 47,5 cm",
    FR: "ROCKING GIFTS Serre-livres Vélo en Métal, 2 pièces, Noir, 47,5 cm",
    IT: "ROCKING GIFTS Fermalibri Bicicletta in Metallo, 2 pezzi, Nero, 47,5 cm",
  },
  "299563DCI": {
    DE: "ROCKING GIFTS Buchstützen aus Metall, Buchstaben, 2 Stück, 47,5 cm",
    FR: "ROCKING GIFTS Serre-livres en Métal, Lettres, 2 pièces, 47,5 cm",
    IT: "ROCKING GIFTS Fermalibri in Metallo, Lettere, 2 pezzi, 47,5 cm",
  },
  "299566DCI": {
    DE: "ROCKING GIFTS Buchstützen Dackel aus Metall, 47,5 x 46 cm",
    FR: "ROCKING GIFTS Serre-livres Teckel en Métal, 47,5 x 46 cm",
    IT: "ROCKING GIFTS Fermalibri Bassotto in Metallo, 47,5 x 46 cm",
  },
  "299570DCI": {
    DE: "ROCKING GIFTS Buchstützen Bär aus Metall, 2 Stück, 57,5 x 26 cm",
    FR: "ROCKING GIFTS Serre-livres Ours en Métal, 2 pièces, 57,5 x 26 cm",
    IT: "ROCKING GIFTS Fermalibri Orso in Metallo, 2 pezzi, 57,5 x 26 cm",
  },
  "299573DCI": {
    DE: "ROCKING GIFTS Buchstützen Rakete aus Metall, Blau, 57,5 x 26 x 38,5 cm",
    FR: "ROCKING GIFTS Serre-livres Fusée en Métal, Bleu, 57,5 x 26 x 38,5 cm",
    IT: "ROCKING GIFTS Fermalibri Razzo in Metallo, Blu, 57,5 x 26 x 38,5 cm",
  },
  "2540346CLM": {
    DE: "ROCKING GIFTS Buchstützen Abstraktes Gesicht aus weißem Holz, 2 Stück, 15 cm",
    FR: "ROCKING GIFTS Serre-livres Visage Abstrait en Bois Blanc, 2 pièces, 15 cm",
    IT: "ROCKING GIFTS Fermalibri Volto Astratto in Legno Bianco, 2 pezzi, 15 cm",
  },
  "300750CLM": {
    DE: "ROCKING GIFTS Buchstützen Goldener Elefant, schwarze Basis, 2 Stück, 16 cm",
    FR: "ROCKING GIFTS Serre-livres Éléphant Doré, Base Noire, 2 pièces, 16 cm",
    IT: "ROCKING GIFTS Fermalibri Elefante Dorato, Base Nera, 2 pezzi, 16 cm",
  },
};

const COLORS: Record<string, Record<Lang, string>> = {
  "299559DCI": { DE: "Fahrrad", FR: "Bicyclette", IT: "Bicicletta" },
  "299563DCI": { DE: "Buchstaben", FR: "Lettres", IT: "Lettere" },
  "299566DCI": { DE: "Dackel", FR: "Teckel", IT: "Bassotto" },
  "299570DCI": { DE: "Bär", FR: "Ours", IT: "Orso" },
  "299573DCI": { DE: "Rakete Blau", FR: "Fusée Bleue", IT: "Razzo Blu" },
  "2540346CLM": { DE: "Abstraktes Gesicht", FR: "Visage Abstrait", IT: "Volto Astratto" },
  "300750CLM": { DE: "Goldener Elefant", FR: "Éléphant Doré", IT: "Elefante Dorato" },
};

/** SKU → países donde falta el listing. */
const TARGETS: Record<string, Lang[]> = {
  "299559DCI": ["DE"],
  "299563DCI": ["DE", "FR", "IT"],
  "299566DCI": ["DE"],
  "299570DCI": ["DE", "FR", "IT"],
  "299573DCI": ["DE"],
  "2540346CLM": ["IT"],
  "300750CLM": ["IT"],
};

const DROP = new Set([
  "externally_assigned_product_identifier", "merchant_shipping_group",
  "item_name", "color", "child_parent_sku_relationship", "parentage_level", "variation_theme",
  "product_site_launch_date", "gpsr_manufacturer_reference", "gpsr_safety_attestation",
]);

/** Reescribe marketplace_id y language_tag de los atributos copiados de ES. */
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
const es = EU_MARKETPLACES.ES;
const log: string[] = [];

for (const [sku, ccs] of Object.entries(TARGETS)) {
  let src: any;
  try {
    src = await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [es.id], includedData: ["summaries", "attributes"] });
  } catch (e: any) {
    log.push(`${sku}: no existe en ES (${String(e?.message).slice(0, 50)})`);
    continue;
  }
  const asin = (src.summaries ?? [])[0]?.asin;
  const productType = (src.summaries ?? [])[0]?.productType;
  if (!asin || !productType) { log.push(`${sku}: sin ASIN/productType en ES`); continue; }

  for (const cc of ccs) {
    const mp = EU_MARKETPLACES[cc];
    const langTag = { DE: "de_DE", FR: "fr_FR", IT: "it_IT" }[cc];
    const tag = { language_tag: langTag, marketplace_id: mp.id };

    const attrs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(src.attributes ?? {})) if (!DROP.has(k)) attrs[k] = retag(v, mp.id, langTag);

    attrs.item_name = [{ value: NAMES[sku][cc], ...tag }];
    attrs.color = [{ value: COLORS[sku][cc], ...tag }];
    attrs.merchant_suggested_asin = [{ value: asin, marketplace_id: mp.id, type: "asin" }];
    attrs.parentage_level = [{ value: "child", marketplace_id: mp.id }];
    attrs.child_parent_sku_relationship = [{ child_relationship_type: "variation", parent_sku: PARENT, marketplace_id: mp.id }];
    if (productType === "SCULPTURE") attrs.power_plug_type = [{ value: "no_plug", marketplace_id: mp.id }];
    // Requisitos que el origen español no trae.
    attrs.number_of_items = [{ value: 2, marketplace_id: mp.id }];
    attrs.is_assembly_required = [{ value: false, marketplace_id: mp.id }];
    if (!attrs.model_number) attrs.model_number = [{ value: sku, marketplace_id: mp.id }];
    if (sku === "2540346CLM") {
      attrs.part_number = [{ value: sku, marketplace_id: mp.id }];
      attrs.size = [{ value: "15 cm", language_tag: langTag, marketplace_id: mp.id }];
      attrs.is_fragile = [{ value: false, marketplace_id: mp.id }];
      attrs.included_components = [{ value: "2 fermalibri", language_tag: langTag, marketplace_id: mp.id }];
      attrs.item_depth_width_height = [{
        depth: { value: 16, unit: "centimeters" },
        width: { value: 10, unit: "centimeters" },
        height: { value: 16, unit: "centimeters" },
        marketplace_id: mp.id,
      }];
    }
    if (sku === "300750CLM") {
      attrs.size = [{ value: "16 cm", language_tag: langTag, marketplace_id: mp.id }];
      attrs.is_fragile = [{ value: false, marketplace_id: mp.id }];
      attrs.included_components = [{ value: "2 fermalibri", language_tag: langTag, marketplace_id: mp.id }];
      attrs.item_depth_width_height = [{
        depth: { value: 16, unit: "centimeters" },
        width: { value: 10, unit: "centimeters" },
        height: { value: 16, unit: "centimeters" },
        marketplace_id: mp.id,
      }];
    }
    if (attrs.list_price === undefined) {
      const po: any = (src.attributes as any)?.purchasable_offer?.[0];
      const v = po?.our_price?.[0]?.schedule?.[0]?.value_with_tax ?? po?.discounted_price?.[0]?.schedule?.[0]?.value_with_tax;
      if (v !== undefined) attrs.list_price = [{ value_with_tax: v, currency: "EUR", marketplace_id: mp.id }];
    }
    attrs.brand = [{ value: "ROCKING GIFTS", ...tag }];
    attrs.country_of_origin = [{ value: "ES", marketplace_id: mp.id }];
    if (!attrs.supplier_declared_dg_hz_regulation) attrs.supplier_declared_dg_hz_regulation = [{ value: "not_applicable", marketplace_id: mp.id }];

    const payload = { productType, requirements: "LISTING" as const, attributes: attrs };
    const params = { sellerId: env.sellerId, sku, marketplaceIds: [mp.id] };

    try {
      const pv = await previewListingsItem(client, params, payload);
      const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
      log.push(`${cc} ${sku} (${asin}): ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 90)}` : ""}`);
      if (APPLY && pv.status !== "INVALID") {
        const r = await putListingsItem(client, params, payload);
        log.push(`   ${cc} ${sku}: ${r.status}`);
      }
    } catch (e: any) {
      log.push(`${cc} ${sku}: ERROR ${String(e?.message).slice(0, 80)}`);
    }
    await new Promise((r) => setTimeout(r, 900));
  }
}
console.log(log.join("\n"));

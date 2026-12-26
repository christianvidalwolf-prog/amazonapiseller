/**
 * 22212051CLMFBA: el título visible en Amazon (summary/catálogo) aún dice que
 * el relleno es arena/sand/sable/sabbia en los 4 marketplaces, aunque los
 * atributos actuales del vendedor ya dicen lastre/Innenlast/lest/zavorra.
 * Sustituye solo esa frase del título por la ya usada en los atributos.
 *
 *   npx tsx scripts/ops/fix-arena-22212051.ts            # preview (VALIDATION_PREVIEW)
 *   APPLY=1 npx tsx scripts/ops/fix-arena-22212051.ts    # escribe solo países con preview OK
 */
import { env } from "../../src/config/env";
import { SpApiClient } from "../../src/spapi/client";
import {
  patchListingsItem,
  searchListingsItems,
  type ListingsItemPatch,
} from "../../src/spapi/endpoints/listingsItems";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";

const SKU = "22212051CLMFBA";
const APPLY = process.env.APPLY === "1";

const REPLACEMENTS: Record<string, [string, string]> = {
  ES: ["Tela Relleno Arena Decorativo", "Tela con Relleno de Lastre, Decorativo"],
  DE: ["mit dekorativer Sandfüllung", "mit dekorativer Innenlast"],
  FR: ["avec remplissage de sable décoratif", "avec lest intérieur décoratif"],
  IT: ["con Riempimento di Sabbia Decorativo", "con Zavorra Interna, Decorativo"],
};

const client = new SpApiClient({ credentials: env.spApi });

async function fetchOne(cc: string) {
  const mid = EU_MARKETPLACES[cc].id;
  const page = await searchListingsItems(client, {
    sellerId: env.sellerId,
    marketplaceId: mid,
    identifiers: [SKU],
    identifiersType: "SKU",
    includedData: ["summaries", "attributes", "issues"],
    pageSize: 20,
  });
  const item = page.items?.find((i) => i.sku === SKU);
  const summary = item?.summaries?.find((s) => s.marketplaceId === mid) ?? item?.summaries?.[0];
  return { item, summary, mid };
}

async function main() {
  console.log(`Modo: ${APPLY ? "APPLY (escribe)" : "PREVIEW (no escribe)"} · SKU ${SKU}`);
  const prepared: Array<{ cc: string; mid: string; title: string; productType: string; preserved: Array<Record<string, unknown>> }> = [];

  for (const cc of ["ES", "DE", "FR", "IT"]) {
    const { summary, item } = await fetchOne(cc);
    const current = summary?.itemName ?? "";
    const [from, to] = REPLACEMENTS[cc];
    if (!current.includes(from)) {
      console.log(`${cc}: el título visible no contiene «${from}»; nada que cambiar. Título: ${current}`);
      continue;
    }
    const title = current.replace(from, to);
    console.log(`\n${cc} actual:  ${current}`);
    console.log(`${cc} propuesto: ${title}`);
    const mid = EU_MARKETPLACES[cc].id;
    // Conservar las entradas de item_name de otros marketplaces: el replace es del atributo entero.
    const allEntries = ((item?.attributes as Record<string, unknown> | undefined)?.item_name as Array<Record<string, unknown>>) ?? [];
    const preserved = allEntries.filter((e) => e.marketplace_id && e.marketplace_id !== mid);
    prepared.push({ cc, mid, title, productType: summary?.productType ?? "PRODUCT", preserved });
  }

  for (const p of prepared) {
    const payload: ListingsItemPatch = {
      productType: p.productType,
      patches: [
        {
          op: "replace",
          path: "/attributes/item_name",
          value: [...p.preserved, { value: p.title, language_tag: `${p.cc.toLowerCase()}_${p.cc}`, marketplace_id: p.mid }],
        },
      ],
    };
    const params = { sellerId: env.sellerId, sku: SKU, marketplaceIds: [p.mid] };
    const preview = await patchListingsItem(client, params, payload, { mode: "VALIDATION_PREVIEW" });
    console.log(`\n${p.cc} preview: ${preview.status} ${preview.issues?.map((i) => `${i.code}: ${i.message.slice(0, 140)}`).join(" | ") ?? ""}`);
    if (!APPLY || preview.status === "INVALID") continue;
    const res = await patchListingsItem(client, params, payload);
    console.log(`${p.cc} patch: ${res.status} ${res.issues?.map((i) => `${i.code}: ${i.message.slice(0, 140)}`).join(" | ") ?? ""}`);
  }

  if (APPLY) {
    console.log("\nReleyendo títulos visibles tras el parche:");
    for (const cc of ["ES", "DE", "FR", "IT"]) {
      const { summary } = await fetchOne(cc);
      console.log(`${cc}: ${summary?.itemName ?? "(sin summary)"} [${summary?.status?.join(",")}]`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

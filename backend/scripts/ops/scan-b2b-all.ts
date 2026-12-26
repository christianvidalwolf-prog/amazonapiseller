/**
 * READ-ONLY. Detecta ofertas B2B con descuento por debajo de 4 unidades.
 * Revisa todas las listings del marketplace paginando la Listings API.
 *
 *   npx tsx scripts/ops/scan-b2b-all.ts            (DE,FR,IT)
 *   CCS=DE npx tsx scripts/ops/scan-b2b-all.ts
 */
import { writeFileSync } from "node:fs";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { searchListingsItems } from "../../src/spapi/endpoints/listingsItems";

const MIN_QTY = 4;
const CCS = (process.env.CCS ?? "DE,FR,IT").split(",");
const client = new SpApiClient({ credentials: env.spApi });

type Row = { cc: string; sku: string; asin: string; motivo: string; allPrice: number | null; b2bPrice: number | null; plan: string };

for (const cc of CCS) {
  const mp = EU_MARKETPLACES[cc];
  if (!mp) continue;
  const bad: Row[] = [];
  let pages = 0, items = 0, b2bTotal = 0;
  let token: string | undefined;

  do {
    const page: any = await searchListingsItems(client, {
      sellerId: env.sellerId, marketplaceId: mp.id, pageSize: 20,
      includedData: ["summaries", "attributes"], pageToken: token,
    });
    token = page.pagination?.nextToken;
    pages++;
    for (const it of page.items ?? page.listings ?? []) {
      items++;
      const po: any[] = it.attributes?.purchasable_offer ?? [];
      const all = po.find((o) => String(o.audience).toUpperCase() === "ALL");
      const b2b = po.find((o) => String(o.audience).toUpperCase() === "B2B");
      if (!b2b) continue;
      b2bTotal++;
      const allPrice = all?.our_price?.[0]?.schedule?.[0]?.value_with_tax ?? null;
      const b2bPrice = b2b?.our_price?.[0]?.schedule?.[0]?.value_with_tax ?? null;
      const levels: any[] = b2b?.quantity_discount_plan?.[0]?.schedule?.[0]?.levels ?? [];
      const lowLevels = levels.filter((l) => Number(l.lower_bound) < MIN_QTY);
      const priceLt = allPrice != null && b2bPrice != null && b2bPrice < allPrice - 0.001;

      const motivos: string[] = [];
      if (lowLevels.length) motivos.push(`tramo<${MIN_QTY}: ${lowLevels.map((l) => `${l.lower_bound}u=${l.value}${l.discount_type === "percent" ? "%" : "€"}`).join(",")}`);
      if (!levels.length && priceLt) motivos.push(`precio B2B ${b2bPrice} < ALL ${allPrice} sin plan`);
      if (levels.length && priceLt) motivos.push(`precio B2B ${b2bPrice} < ALL ${allPrice} con plan`);

      if (motivos.length) {
        bad.push({
          cc, sku: it.sku, asin: (it.summaries ?? [])[0]?.asin ?? "",
          motivo: motivos.join(" | "), allPrice, b2bPrice,
          plan: JSON.stringify(levels),
        });
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  } while (token);

  console.log(`\n===== ${cc}: ${items} listings · ${b2bTotal} con B2B · ${bad.length} con problema (${pages} páginas)`);
  for (const b of bad.slice(0, 10)) console.log(`  ${b.sku} (${b.asin}) ${b.motivo}`);
  writeFileSync(`/tmp/b2b_${cc}.json`, JSON.stringify(bad, null, 1));
}

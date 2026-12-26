/**
 * Auditoría + corrección B2B sobre TODO el catálogo, por lotes de 20 identificadores.
 * Iguala el precio B2B al precio de venta y conserva el plan de cantidad (>=4).
 *
 *   APPLY=1 CCS=DE,FR,IT npx tsx scripts/ops/fix-b2b-full.ts
 */
import { readFileSync, appendFileSync, writeFileSync, existsSync } from "node:fs";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { searchListingsItems, patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const CCS = (process.env.CCS ?? "DE,FR,IT").split(",");
const MIN_QTY = 4;
const client = new SpApiClient({ credentials: env.spApi });

const all = readFileSync(".b2b-state/all_skus.txt", "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const chunks: string[][] = [];
for (let i = 0; i < all.length; i += 20) chunks.push(all.slice(i, i + 20));
console.log(`SKUs: ${all.length} · lotes: ${chunks.length} · países: ${CCS.join(",")}`);

for (const cc of CCS) {
  const mp = EU_MARKETPLACES[cc];
  if (!mp) continue;
  const csv = `.b2b-state/b2b_full_${cc}.csv`;
  if (!existsSync(csv)) writeFileSync(csv, "sku;asin;motivo;antes;despues;estado;error\n");
  const progFile = `.b2b-state/progress_${cc}.txt`;
  const startChunk = existsSync(progFile) ? Number(readFileSync(progFile, "utf8").trim() || 0) : 0;
  if (startChunk > 0) console.log(`${cc}: reanudando desde el lote ${startChunk}`);
  let found = 0, fixed = 0, errors = 0, scanned = 0;

  for (let ci = startChunk; ci < chunks.length; ci++) {
    const chunk = chunks[ci];
    let page: any;
    try {
      page = await searchListingsItems(client, {
        sellerId: env.sellerId, marketplaceId: mp.id, pageSize: 20,
        identifiers: chunk, identifiersType: "SKU",
        includedData: ["summaries", "attributes"],
      });
    } catch (e: any) {
      errors++;
      appendFileSync(csv, `;;;search_error;;${String(e?.message ?? e).replace(/;/g, ",").slice(0, 80)}\n`);
      continue;
    }
    for (const it of page.items ?? page.listings ?? []) {
      scanned++;
      const po: any[] = it.attributes?.purchasable_offer ?? [];
      const allOffer = po.find((o) => String(o.audience).toUpperCase() === "ALL");
      const b2b = po.find((o) => String(o.audience).toUpperCase() === "B2B");
      if (!b2b) continue;
      const allPrice = allOffer?.our_price?.[0]?.schedule?.[0]?.value_with_tax ?? null;
      const b2bPrice = b2b?.our_price?.[0]?.schedule?.[0]?.value_with_tax ?? null;
      const levels: any[] = b2b?.quantity_discount_plan?.[0]?.schedule?.[0]?.levels ?? [];
      const low = levels.filter((l) => Number(l.lower_bound) < MIN_QTY);
      const priceLt = allPrice != null && b2bPrice != null && b2bPrice < allPrice - 0.001;
      if (!low.length && !priceLt) continue;

      found++;
      const motivo = [low.length ? `tramo<${MIN_QTY}` : "", priceLt ? `b2b<all` : ""].filter(Boolean).join("+");
      const asin = (it.summaries ?? [])[0]?.asin ?? "";
      let estado = "detectado", err = "";

      if (APPLY && allPrice != null) {
        try {
          const copy = JSON.parse(JSON.stringify(po));
          const b2bCopy = copy.find((o: any) => String(o.audience).toUpperCase() === "B2B");
          b2bCopy.our_price = [{ schedule: [{ value_with_tax: allPrice }] }];
          const pt = (it.summaries ?? [])[0]?.productType;
          const r = await patchListingsItem(client, { sellerId: env.sellerId, sku: it.sku, marketplaceIds: [mp.id] },
            { productType: pt, patches: [{ op: "replace", path: "/attributes/purchasable_offer", value: copy }] });
          estado = r.status;
          if (r.status === "ACCEPTED") fixed++;
        } catch (e: any) {
          estado = "ERROR"; err = String(e?.message ?? e).replace(/;/g, ",").slice(0, 80); errors++;
        }
      }
      appendFileSync(csv, `${it.sku};${asin};${motivo};${b2bPrice};${allPrice};${estado};${err}\n`);
      await new Promise((r) => setTimeout(r, 120));
    }
    writeFileSync(progFile, String(ci + 1));
    if (ci % 50 === 0) console.log(`${cc}: lote ${ci}/${chunks.length} · escaneados ${scanned} · encontrados ${found} · corregidos ${fixed}`);
    await new Promise((r) => setTimeout(r, 120));
  }
  console.log(`${cc}: FIN · escaneados ${scanned} · encontrados ${found} · corregidos ${fixed} · errores ${errors} → ${csv}`);
}

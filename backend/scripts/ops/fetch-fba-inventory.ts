/**
 * Descarga el inventario FBA actual (FBA Inventory API) a un CSV reutilizable.
 * Uso: npx tsx scripts/ops/fetch-fba-inventory.ts [ES]
 * Salida: scripts/ops/data/fba-inventory-<MP>-<YYYY-MM-DD>.csv
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { env } from "../../src/config/env";
import { SpApiClient } from "../../src/spapi/client";
import { getInventorySummaries } from "../../src/spapi/endpoints/fbaInventory";

const MARKETPLACE_IDS: Record<string, string> = {
  ES: "A1RKKUPIHCS9HS",
  DE: "A1PA6795UKMFR9",
  FR: "A13V1IB3VIYZZH",
  IT: "APJ6JRA9NG5V4",
  UK: "A1F83G8C2ARO7P",
  NL: "A1805IZSGTT6HS",
  PL: "A1C3SOZRARQ6R3",
  SE: "A2NODRKZP88ZB9",
  BE: "AMEN7PMS3EDWL",
};

const client = new SpApiClient({ credentials: env.spApi });

async function main() {
  const code = (process.argv[2] ?? "ES").toUpperCase();
  const marketplaceId = MARKETPLACE_IDS[code];
  if (!marketplaceId) throw new Error(`Marketplace desconocido: ${code}`);

  const all: Awaited<ReturnType<typeof getInventorySummaries>>["payload"]["inventorySummaries"] = [];
  let nextToken: string | undefined;
  do {
    const page = await getInventorySummaries(client, { marketplaceIds: [marketplaceId], nextToken });
    all.push(...page.payload.inventorySummaries);
    nextToken = page.pagination?.nextToken;
  } while (nextToken);

  const rows = all.map((s) => {
    const d = s.inventoryDetails;
    return [
      s.sellerSku,
      s.asin,
      d?.fulfillableQuantity ?? 0,
      d?.reservedQuantity?.totalReservedQuantity ?? 0,
      d?.inboundWorkingQuantity ?? 0,
      d?.inboundShippedQuantity ?? 0,
      d?.inboundReceivingQuantity ?? 0,
    ].join(";");
  });

  const outDir = join(process.cwd(), "scripts", "ops", "data");
  mkdirSync(outDir, { recursive: true });
  const date = new Date().toISOString().slice(0, 10);
  const outPath = join(outDir, `fba-inventory-${code}-${date}.csv`);
  writeFileSync(
    outPath,
    ["SKU;ASIN;Fulfillable;Reserved;InboundWorking;InboundShipped;InboundReceiving", ...rows].join("\n") + "\n"
  );
  console.log(`${code}: ${all.length} SKUs (${all.filter((s) => {
    const d = s.inventoryDetails;
    return (d?.fulfillableQuantity ?? 0) + (d?.reservedQuantity?.totalReservedQuantity ?? 0) +
      (d?.inboundWorkingQuantity ?? 0) + (d?.inboundShippedQuantity ?? 0) + (d?.inboundReceivingQuantity ?? 0) > 0;
  }).length} con stock) → ${outPath}`);
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });

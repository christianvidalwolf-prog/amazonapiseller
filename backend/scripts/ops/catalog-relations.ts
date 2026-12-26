/** READ-ONLY. Relaciones de catálogo (variaciones) de uno o varios ASIN. */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getCatalogItem } from "../../src/spapi/endpoints/catalogItems";

const CC = process.env.MP ?? "ES";
const ASINS = (process.env.ASINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
if (!ASINS.length) throw new Error("Falta ASINS");
const client = new SpApiClient({ credentials: env.spApi });
const mp = EU_MARKETPLACES[CC];

for (const asin of ASINS) {
  try {
    const item: any = await getCatalogItem(client, {
      asin,
      marketplaceIds: [mp.id],
      includedData: ["summaries", "relationships", "images"],
    });
    console.log(`\n${asin} · ${item.summaries?.[0]?.itemName ?? "—"}`);
    for (const rel of item.relationships ?? []) {
      const vars = rel.relationships ?? [];
      for (const v of vars) {
        const theme = v.variationTheme?.attributes?.join("+") ?? "";
        const parent = (v.parentAsins ?? []).join(",");
        const children = (v.childAsins ?? []) as string[];
        console.log(`  relación: tema ${theme || "—"} · padre ${parent || "—"}`);
        if (children.length) console.log(`    hijos (${children.length}): ${children.join(" ")}`);
      }
    }
  } catch (e) {
    console.log(`\n${asin} · error ${String(e).slice(0, 160)}`);
  }
}

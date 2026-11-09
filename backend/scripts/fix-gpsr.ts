/**
 * Rellena `gpsr_safety_attestation` (RGPD/GPSR, error 100632) en los listings que lo tienen vacío.
 *
 * El GPSR (Reglamento (UE) 2023/988, en vigor desde 13/12/2024) exige declarar que el
 * producto cumple; Amazon bloquea la publicación con el error 100632 mientras el atributo
 * no esté a `true`. Es el mismo valor que ya llevan miles de listings de la cuenta.
 *
 * Uso:
 *   npm run listing:gpsr -- --code=100632          (SKU del CSV de auditoría con ese código)
 *   npm run listing:gpsr -- --skus=A,B,C
 *   npm run listing:gpsr -- --code=100632 --apply
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { getListingsItem, patchListingsItem } from "../src/spapi/endpoints/listingsItems";

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const APPLY = process.argv.includes("--apply");
const COUNTRY = arg("country", "ES").toUpperCase();
const CODE = arg("code", "");
const marketplace = EU_MARKETPLACES[COUNTRY];
const repoRoot = [path.resolve(process.cwd(), ".."), process.cwd()].find((dir) =>
  fs.existsSync(path.join(dir, "catalogo_completo.csv"))
) ?? path.resolve(process.cwd(), "..");

function skusFromAudit(code: string): string[] {
  const file = path.join(repoRoot, "auditoria_activos_ES.csv");
  const lines = fs.readFileSync(file, "utf-8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const header = lines[0].split(";");
  const skuIdx = header.indexOf("SKU");
  const errIdx = header.indexOf("Errores");
  return lines
    .slice(1)
    .map((line) => line.split(";"))
    .filter((parts) => (parts[errIdx] ?? "").split(" ").includes(code))
    .map((parts) => parts[skuIdx]);
}

const SKUS = CODE
  ? skusFromAudit(CODE)
  : arg("skus").split(",").map((s) => s.trim()).filter(Boolean);
if (!SKUS.length) throw new Error("Uso: --code=100632  ó  --skus=A,B");

const client = new SpApiClient({ credentials: env.spApi });

async function main() {
  console.log(`GPSR · ${COUNTRY} · ${SKUS.length} SKU · ${APPLY ? "APLICAR" : "PREVIEW"}`);
  let ok = 0;
  let skipped = 0;
  for (const sku of SKUS) {
    try {
      const listing = (await getListingsItem(client, {
        sellerId: env.sellerId,
        sku,
        marketplaceIds: [marketplace.id],
        includedData: ["summaries", "attributes"],
      })) as Record<string, unknown>;
      const summary = ((listing.summaries as Array<Record<string, unknown>>) ?? [])[0] ?? {};
      const attributes = (listing.attributes as Record<string, unknown>) ?? {};
      const current = (attributes.gpsr_safety_attestation as Array<{ value?: boolean }> | undefined)?.[0]?.value;
      if (current === true) {
        skipped += 1;
        console.log(`  ${sku.padEnd(14)} ya declarado`);
        continue;
      }
      const response = (await patchListingsItem(
        client,
        {
          sellerId: env.sellerId,
          sku,
          marketplaceIds: [marketplace.id],
          ...(APPLY ? {} : { mode: "VALIDATION_PREVIEW" as const }),
        },
        {
          productType: String(summary.productType ?? ""),
          patches: [
            {
              op: "replace",
              path: "/attributes/gpsr_safety_attestation",
              value: [{ value: true, marketplace_id: marketplace.id }],
            },
          ],
        }
      )) as { status?: string; issues?: Array<{ severity: string; code: string; message: string }> };
      const errors = (response.issues ?? []).filter((i) => i.severity === "ERROR");
      if (!errors.length) ok += 1;
      console.log(
        `  ${sku.padEnd(14)} ${String(response.status).padEnd(9)} ${errors.map((e) => `${e.code}:${e.message.slice(0, 60)}`).join(" | ") || "sin errores"}`
      );
    } catch (error) {
      console.log(`  ${sku.padEnd(14)} ERROR ${String(error).slice(0, 100)}`);
    }
  }
  console.log(`\n${ok} válidos · ${skipped} ya tenían GPSR · ${SKUS.length - ok - skipped} con problema`);
  if (!APPLY) console.log("Nada enviado. Repite con --apply.");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

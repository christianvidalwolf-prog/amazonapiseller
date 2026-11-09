/**
 * Auditoría (y reparación opcional) de la imagen principal de listings.
 *
 * Los issues `18320` (falta imagen), `20000` (timeout al descargarla) y `300404` (URL 404)
 * suelen ser **obsoletos**: Amazon ya rehospedó la imagen y el listing está bien. Este script
 * separa lo real de lo obsoleto comprobando el atributo `main_product_image_locator` y
 * haciendo una petición HEAD a la URL.
 *
 * Uso:
 *   npm run listing:images -- --skus=A,B,C            (auditoría)
 *   npm run listing:images -- --from-audit            (los SKU del CSV de auditoría con esos códigos)
 *   npm run listing:images -- --from-audit --repair   (rellena solo los que NO tienen imagen)
 *   --country=ES --out=informe.csv
 *
 * La reparación usa, por orden: la imagen MAIN del catálogo (Amazon ya la tiene) o la imagen
 * principal del mismo SKU en otro país. Nunca inventa una URL.
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { getCatalogItem } from "../src/spapi/endpoints/catalogItems";
import { getListingsItem, patchListingsItem } from "../src/spapi/endpoints/listingsItems";

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const COUNTRY = arg("country", "ES").toUpperCase();
const REPAIR = process.argv.includes("--repair");
const APPLY = process.argv.includes("--apply");
const FROM_AUDIT = process.argv.includes("--from-audit");
const OUT = arg("out", "");
const marketplace = EU_MARKETPLACES[COUNTRY];
const repoRoot = [path.resolve(process.cwd(), ".."), process.cwd()].find((dir) =>
  fs.existsSync(path.join(dir, "catalogo_completo.csv"))
) ?? path.resolve(process.cwd(), "..");

const client = new SpApiClient({ credentials: env.spApi });
const CODES = new Set(["18320", "20000", "300404"]);

function skusFromAudit(): string[] {
  const file = path.join(repoRoot, "auditoria_activos_ES.csv");
  const lines = fs.readFileSync(file, "utf-8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const header = lines[0].split(";");
  const skuIdx = header.indexOf("SKU");
  const errIdx = header.indexOf("Errores");
  const out: string[] = [];
  for (const line of lines.slice(1)) {
    const parts = line.split(";");
    const codes = (parts[errIdx] ?? "").split(" ").filter(Boolean);
    if (codes.some((c) => CODES.has(c))) out.push(parts[skuIdx]);
  }
  return [...new Set(out)];
}

const SKUS = FROM_AUDIT
  ? skusFromAudit()
  : arg("skus").split(",").map((s) => s.trim()).filter(Boolean);
if (!SKUS.length) throw new Error("Uso: --skus=A,B  ó  --from-audit");

async function head(url: string): Promise<string> {
  try {
    const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(8000) });
    return String(response.status);
  } catch (error) {
    return `ERR ${String((error as Error).message).slice(0, 30)}`;
  }
}

interface ImageStatus {
  sku: string;
  asin: string;
  productType: string;
  main: string;
  http: string;
  locators: number;
  errors: string[];
  replacement: string;
  repaired: string;
}

async function catalogMainImage(asin: string): Promise<string> {
  try {
    const item = (await getCatalogItem(client, {
      asin,
      marketplaceIds: [marketplace.id],
      includedData: ["images"],
    })) as { images?: Array<{ marketplaceId: string; images?: Array<{ variant?: string; link?: string }> }> };
    const group = item.images?.find((i) => i.marketplaceId === marketplace.id) ?? item.images?.[0];
    const main = group?.images?.find((i) => i.variant === "MAIN") ?? group?.images?.[0];
    return main?.link ?? "";
  } catch {
    return "";
  }
}

/** Imagen principal del mismo SKU en otro país (mismo ASIN, distinto marketplace). */
async function siblingMainImage(sku: string): Promise<string> {
  for (const [code, info] of Object.entries(EU_MARKETPLACES)) {
    if (code === COUNTRY) continue;
    try {
      const listing = (await getListingsItem(client, {
        sellerId: env.sellerId,
        sku,
        marketplaceIds: [info.id],
        includedData: ["attributes"],
      })) as { attributes?: Record<string, Array<{ media_location?: string }>> };
      const url = listing.attributes?.main_product_image_locator?.[0]?.media_location;
      if (url && (await head(url)) === "200") return url;
    } catch {
      /* no existe en ese país */
    }
  }
  return "";
}

async function inspect(sku: string): Promise<ImageStatus> {
  try {
    const listing = (await getListingsItem(client, {
      sellerId: env.sellerId,
      sku,
      marketplaceIds: [marketplace.id],
      includedData: ["summaries", "attributes", "issues"],
      issueLocale: `${COUNTRY.toLowerCase()}_${COUNTRY}`,
    })) as Record<string, unknown>;
    const attributes = (listing.attributes as Record<string, unknown>) ?? {};
    const summary = ((listing.summaries as Array<Record<string, unknown>>) ?? [])[0] ?? {};
    const main = ((attributes.main_product_image_locator as Array<{ media_location?: string }>) ?? [])[0]?.media_location ?? "";
    const locators = Object.keys(attributes).filter((k) => k.includes("image_locator")).length;
    const errors = ((listing.issues as Array<{ severity: string; code: string }>) ?? [])
      .filter((i) => i.severity === "ERROR")
      .map((i) => i.code);
    return {
      sku,
      asin: String(summary.asin ?? ""),
      productType: String(summary.productType ?? ""),
      main,
      http: main ? await head(main) : "-",
      locators,
      errors,
      replacement: "",
      repaired: "",
    };
  } catch (error) {
    return { sku, asin: "", productType: "", main: "", http: "-", locators: 0, errors: [String(error).slice(0, 40)], replacement: "", repaired: "" };
  }
}

async function main() {
  console.log(`Imágenes · ${COUNTRY} · ${SKUS.length} SKU · ${REPAIR ? (APPLY ? "REPARAR" : "buscar sustitutas (sin escribir)") : "auditar"}`);
  const rows: ImageStatus[] = [];
  let index = 0;
  const worker = async () => {
    for (;;) {
      const i = index++;
      if (i >= SKUS.length) return;
      rows.push(await inspect(SKUS[i]));
      if (i % 25 === 0) process.stderr.write(`  ${i}/${SKUS.length}…\n`);
    }
  };
  await Promise.all([worker(), worker(), worker()]);

  const withoutImage = rows.filter((r) => !r.main);
  const broken = rows.filter((r) => r.main && r.http !== "200");
  const ok = rows.filter((r) => r.main && r.http === "200");

  console.log(`\nCon imagen que responde: ${ok.length}`);
  console.log(`Con imagen que NO responde: ${broken.length}`);
  console.log(`Sin imagen principal: ${withoutImage.length}`);

  if (REPAIR && withoutImage.length) {
    console.log("\nBuscando imagen para los que no tienen:");
    for (const row of withoutImage) {
      const fromCatalog = row.asin ? await catalogMainImage(row.asin) : "";
      const candidate = fromCatalog || (await siblingMainImage(row.sku));
      row.replacement = candidate;
      if (!candidate) continue;
      if (!APPLY) {
        console.log(`  ${row.sku.padEnd(14)} ${"(preview)".padEnd(10)} ${candidate.slice(0, 70)}`);
        continue;
      }
      try {
        const response = (await patchListingsItem(
          client,
          { sellerId: env.sellerId, sku: row.sku, marketplaceIds: [marketplace.id] },
          {
            productType: row.productType,
            patches: [
              {
                op: "replace",
                path: "/attributes/main_product_image_locator",
                value: [{ media_location: candidate, marketplace_id: marketplace.id }],
              },
            ],
          }
        )) as { status?: string };
        row.repaired = String(response.status ?? "?");
      } catch (error) {
        row.repaired = `ERROR ${String(error).slice(0, 60)}`;
      }
      console.log(`  ${row.sku.padEnd(14)} ${row.repaired.padEnd(10)} ${candidate.slice(0, 70)}`);
    }
  }

  if (OUT) {
    const outFile = path.isAbsolute(OUT) ? OUT : path.join(repoRoot, OUT);
    const lines = ["SKU;ASIN;Imagen;HTTP;Locators;Errores;Sustituta;Resultado"];
    for (const row of rows) {
      lines.push([row.sku, row.asin, row.main, row.http, row.locators, row.errors.join(" "), row.replacement, row.repaired].join(";"));
    }
    fs.writeFileSync(outFile, `\uFEFF${lines.join("\n")}\n`, "utf-8");
    console.log(`\nCSV: ${outFile}`);
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

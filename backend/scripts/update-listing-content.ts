/**
 * Reescribe título, viñetas y descripción de un SKU en varios países desde un spec.
 *
 * Solo toca `item_name`, `bullet_point` y `product_description`: nunca precio, stock,
 * imágenes ni variantes. Por defecto VALIDATION_PREVIEW; con `--apply` publica.
 *
 * Uso:
 *   npm run listing:content -- --spec=backend/scripts/contenido/36258SGI.json
 *   npm run listing:content -- --spec=... --countries=ES,DE
 *   npm run listing:content -- --spec=... --apply
 *
 * Spec:
 *   {
 *     "sku": "36258SGI",
 *     "countries": {
 *       "ES": { "title": "...", "bullets": ["...", "..."], "description": "..." }
 *     }
 *   }
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { getListingsItem, patchListingsItem } from "../src/spapi/endpoints/listingsItems";

interface CountryCopy {
  title: string;
  bullets: string[];
  description: string;
}
interface Spec {
  sku: string;
  countries: Record<string, CountryCopy>;
}

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const APPLY = process.argv.includes("--apply");
const repoRoot = [path.resolve(process.cwd(), ".."), process.cwd()].find((dir) =>
  fs.existsSync(path.join(dir, "catalogo_completo.csv"))
) ?? path.resolve(process.cwd(), "..");
const specFile = path.isAbsolute(arg("spec"))
  ? arg("spec")
  : path.join(repoRoot, arg("spec", "backend/scripts/contenido/36258SGI.json"));
const spec = JSON.parse(fs.readFileSync(specFile, "utf-8")) as Spec;
const countries = arg("countries", Object.keys(spec.countries).join(",")).split(",").map((c) => c.trim().toUpperCase());

const LANG: Record<string, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT", NL: "nl_NL", BE: "fr_BE", PL: "pl_PL", SE: "sv_SE", UK: "en_GB" };
/** Amazon rechaza títulos de más de 75 caracteres en DE cuando el listing lleva viñetas (100476). */
const TITLE_LIMIT: Record<string, number> = { DE: 75, ES: 200, FR: 200, IT: 200, NL: 200, BE: 200, PL: 200, SE: 200, UK: 200 };

const client = new SpApiClient({ credentials: env.spApi });

async function main() {
  console.log(`Contenido · ${spec.sku} · ${countries.join("/")} · ${APPLY ? "APLICAR" : "PREVIEW"}\n`);
  let failures = 0;

  for (const country of countries) {
    const copy = spec.countries[country];
    if (!copy) {
      console.log(`${country}: sin contenido en el spec`);
      continue;
    }
    const marketplaceId = EU_MARKETPLACES[country].id;
    const limit = TITLE_LIMIT[country] ?? 200;
    const titleBytes = Buffer.byteLength(copy.title, "utf-8");
    if (copy.title.length > limit || titleBytes > 200) {
      console.log(`${country}: ✗ título de ${copy.title.length} caracteres / ${titleBytes} bytes (límite ${limit}). Revisa el spec.`);
      failures += 1;
      continue;
    }

    let listing: Record<string, unknown>;
    try {
      listing = (await getListingsItem(client, {
        sellerId: env.sellerId,
        sku: spec.sku,
        marketplaceIds: [marketplaceId],
        includedData: ["summaries", "attributes"],
      })) as Record<string, unknown>;
    } catch {
      console.log(`${country}: el SKU no existe en este marketplace`);
      continue;
    }

    const summary = ((listing.summaries as Array<Record<string, unknown>>) ?? [])[0] ?? {};
    const patches = [
      { op: "replace" as const, path: "/attributes/item_name", value: [{ value: copy.title, language_tag: LANG[country], marketplace_id: marketplaceId }] },
      {
        op: "replace" as const,
        path: "/attributes/bullet_point",
        value: copy.bullets.map((value) => ({ value, language_tag: LANG[country], marketplace_id: marketplaceId })),
      },
      {
        op: "replace" as const,
        path: "/attributes/product_description",
        value: [{ value: copy.description, language_tag: LANG[country], marketplace_id: marketplaceId }],
      },
    ];

    try {
      const response = (await patchListingsItem(
        client,
        {
          sellerId: env.sellerId,
          sku: spec.sku,
          marketplaceIds: [marketplaceId],
          ...(APPLY ? {} : { mode: "VALIDATION_PREVIEW" as const }),
        },
        { productType: String(summary.productType ?? ""), patches }
      )) as { status?: string; issues?: Array<{ severity: string; code: string; message: string }> };

      const errors = (response.issues ?? []).filter((i) => i.severity === "ERROR");
      if (errors.length) failures += 1;
      console.log(
        `${country}: ${String(response.status).padEnd(9)} título ${copy.title.length} car · ${copy.bullets.length} viñetas · ${copy.description.length} car` +
          (errors.length ? `\n     ${errors.map((e) => `${e.code}: ${e.message.slice(0, 110)}`).join("\n     ")}` : "")
      );
    } catch (error) {
      failures += 1;
      console.log(`${country}: ERROR ${String(error).slice(0, 140)}`);
    }
  }

  console.log(failures ? `\n${failures} país(es) con problema.` : "\nTodo validado.");
  if (!APPLY) console.log("Nada enviado. Repite con --apply.");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

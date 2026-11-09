/**
 * Inspecciona el estado de variación (padre/hijo) de una lista de SKU en ES/DE/FR/IT.
 * Solo lectura: Listings Items API, includedData=summaries,attributes,relationships.
 *
 * Uso:
 *   npm run listing:variations -- --skus=299542DCI,299505DCI
 *   npm run listing:variations -- --match="paragüero|paraguero"
 *   npm run listing:variations -- --skus=... --countries=ES,DE
 *   npm run listing:variations -- --json=variaciones.json
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../src/config/env";
import { EU_MARKETPLACES } from "../src/modules/account-health/account-health.service";
import { SpApiClient } from "../src/spapi/client";
import { getListingsItem } from "../src/spapi/endpoints/listingsItems";

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const COUNTRIES = arg("countries", "ES,DE,FR,IT").split(",").map((c) => c.trim().toUpperCase());
const MATCH = arg("match", "");
const JSON_OUT = arg("json", "");
const repoRoot = [path.resolve(process.cwd(), ".."), process.cwd()].find((dir) =>
  fs.existsSync(path.join(dir, "catalogo_completo.csv"))
) ?? path.resolve(process.cwd(), "..");

function skusFromCatalog(): string[] {
  const file = path.join(repoRoot, "catalogo_completo.csv");
  const lines = fs.readFileSync(file, "utf-8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const header = lines[0].split(";");
  const nameIdx = header.indexOf("item-name");
  const skuIdx = header.indexOf("seller-sku");
  const statusIdx = header.indexOf("status");
  const regex = new RegExp(MATCH, "i");
  const out: string[] = [];
  for (const line of lines.slice(1)) {
    // El CSV de catálogo se parte por ';' sin comillas internas en las columnas que usamos.
    const parts = line.split(";");
    if (!regex.test(parts[nameIdx] ?? "")) continue;
    if ((parts[statusIdx] ?? "") !== "Active") continue;
    const sku = (parts[skuIdx] ?? "").trim();
    if (sku && !out.includes(sku)) out.push(sku);
  }
  return out;
}

const explicit = arg("skus")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
if (!explicit.length && !MATCH) throw new Error("Uso: --skus=A,B  ó  --match=regex");
const SKUS = explicit.length ? explicit : skusFromCatalog();

const client = new SpApiClient({ credentials: env.spApi });
const isNotFound = (error: unknown) => /NOT_FOUND|not found/i.test(String(error));

interface Snapshot {
  sku: string;
  country: string;
  exists: boolean;
  asin: string;
  status: string[];
  productType: string;
  brand: string;
  parentage: string;
  parentSku: string;
  theme: string;
  color: string;
  size: string;
  title: string;
}

function firstValue(attributes: Record<string, unknown> | undefined, key: string): string {
  const entries = attributes?.[key] as Array<{ value?: unknown }> | undefined;
  const value = entries?.[0]?.value;
  return value === undefined || value === null ? "" : String(value);
}

async function inspect(sku: string, country: string): Promise<Snapshot> {
  const marketplace = EU_MARKETPLACES[country];
  const base: Snapshot = {
    sku,
    country,
    exists: false,
    asin: "",
    status: [],
    productType: "",
    brand: "",
    parentage: "",
    parentSku: "",
    theme: "",
    color: "",
    size: "",
    title: "",
  };
  try {
    const listing = (await getListingsItem(client, {
      sellerId: env.sellerId,
      sku,
      marketplaceIds: [marketplace.id],
      includedData: ["summaries", "attributes", "relationships", "issues"],
      issueLocale: `${country.toLowerCase()}_${country.toUpperCase()}`,
    })) as Record<string, unknown>;

    const summary = ((listing.summaries as Array<Record<string, unknown>>) ?? [])[0] ?? {};
    const attributes = (listing.attributes as Record<string, unknown>) ?? {};
    const relationships = (listing.relationships as Array<Record<string, unknown>>) ?? [];
    const parentRel = relationships.find((r) => Array.isArray(r.child_parent_sku_relationship));

    const parentEntries = (attributes.child_parent_sku_relationship as Array<Record<string, unknown>>) ?? [];
    const relEntries =
      (parentRel?.child_parent_sku_relationship as Array<Record<string, unknown>>) ?? parentEntries;

    return {
      ...base,
      exists: true,
      asin: String(summary.asin ?? ""),
      status: (summary.status as string[]) ?? [],
      productType: String(summary.productType ?? ""),
      brand: firstValue(attributes, "brand"),
      parentage: firstValue(attributes, "parentage_level"),
      parentSku: String(relEntries[0]?.parent_sku ?? ""),
      theme: firstValue(attributes, "variation_theme"),
      color: firstValue(attributes, "color"),
      size: firstValue(attributes, "size"),
      title: String(summary.itemName ?? firstValue(attributes, "item_name")),
    };
  } catch (error) {
    if (!isNotFound(error)) console.warn(`  aviso ${sku}/${country}: ${String(error).slice(0, 120)}`);
    return base;
  }
}

async function main() {
  console.log(`Inspección de variaciones · ${SKUS.length} SKU × ${COUNTRIES.join("/")}\n`);
  const rows: Snapshot[] = [];
  for (const sku of SKUS) {
    const byCountry = await Promise.all(COUNTRIES.map((country) => inspect(sku, country)));
    rows.push(...byCountry);
    const es = byCountry.find((r) => r.country === "ES") ?? byCountry[0];
    const summary = byCountry
      .map((r) => `${r.country}:${r.exists ? (r.parentage || "sin parentage") : "no existe"}`)
      .join(" ");
    console.log(
      `${sku.padEnd(16)} ${(es.asin || "—").padEnd(11)} ${(es.productType || "—").padEnd(18)} ${(es.color || "—").slice(0, 28).padEnd(28)} ${summary}`
    );
  }

  const parents = rows.filter((r) => r.parentage.toLowerCase() === "parent");
  const children = rows.filter((r) => r.parentSku);
  console.log(`\nPadres detectados: ${parents.length}`);
  for (const parent of parents) {
    const kids = rows.filter((r) => r.country === parent.country && r.parentSku === parent.sku);
    console.log(`  ${parent.country} ${parent.sku} · ${parent.theme || "sin theme"} · ${kids.length} hijos · ${parent.title.slice(0, 60)}`);
  }
  console.log(`Hijos con padre: ${children.length}`);
  const orphans = SKUS.filter((sku) => !children.some((r) => r.sku === sku));
  if (orphans.length) console.log(`SKU sin padre: ${orphans.length} → ${orphans.join(", ")}`);

  if (JSON_OUT) {
    const out = path.isAbsolute(JSON_OUT) ? JSON_OUT : path.join(repoRoot, JSON_OUT);
    fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2), "utf-8");
    console.log(`\nJSON: ${out}`);
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

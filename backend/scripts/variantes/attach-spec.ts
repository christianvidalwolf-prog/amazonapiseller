/**
 * Adjunta varios SKU a una familia de variantes (parent/child) a partir de un spec JSON,
 * con valores localizados por país y temas compuestos (COLOR/SIZE, SIZE/COLOR).
 * Complementa a `variantes:attach` (un SKU por ejecución).
 *
 * Solo toca cuatro atributos del hijo: `parentage_level`, `child_parent_sku_relationship`,
 * `variation_theme` y los valores de la variante (`color` y/o `size`). No reescribe
 * precios, stock, imágenes ni contenido: un PATCH parcial no borra lo que no se envía.
 *
 * Por defecto NO escribe: hace `mode=VALIDATION_PREVIEW` en cada hijo y devuelve
 * VALID/INVALID con los issues de Amazon. Con `--apply` envía el PATCH real.
 * Un hijo que ya pertenece a otro padre se rechaza salvo `allowParentChange: true` en el spec.
 *
 * Uso:
 *   npm run listing:attach -- --spec=backend/scripts/variantes/specs/perros_acostados_b379.json
 *   npm run listing:attach -- --spec=... --countries=ES
 *   npm run listing:attach -- --spec=... --countries=ES --apply
 *
 * Formato del spec:
 *   {
 *     "parent": "paragueros",
 *     "theme": "COLOR",
 *     "children": [{ "sku": "299542DCI", "value": "Rojo Calado" }]
 *   }
 */
import fs from "node:fs";
import path from "node:path";
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem } from "../../src/spapi/endpoints/listingsItems";
import { sleep } from "../../src/spapi/rateLimiter";

interface Spec {
  parent: string;
  theme: "COLOR" | "SIZE" | "SIZE/COLOR" | "COLOR/SIZE";
  /** Reescribe el `variation_theme` del padre si no coincide con `theme` (cambio de eje de la familia). */
  updateParentTheme?: boolean;
  /** Títulos del padre por país (PATCH de `item_name`); útil al cambiar el eje de la familia. */
  parentNames?: Record<string, string>;
  /** Atributo que hace de eje de la variante. Por defecto se deduce del theme. */
  attribute?: "color" | "size";
  children: Array<{
    sku: string;
    value: string;
    /** Etiqueta localizada por país; si falta, se usa `value`. */
    values?: Record<string, string>;
    note?: string;
    /** Atributos extra: texto plano para enums o { text: {ES,DE,…} } para campos de texto. */
    extra?: Record<string, string | { text: Record<string, string> }>;
    /** Restringe a estos países (por defecto, todos). */
    countries?: string[];
    /** Permite mover el SKU desde otro padre (por defecto se rechaza para no romper familias ajenas). */
    allowParentChange?: boolean;
  }>;
  /** Atributos que se añaden a todos los hijos (p. ej. power_plug_type: "no_plug"). */
  defaults?: { extra?: Record<string, string | { text: Record<string, string> }> };
}

function arg(name: string, fallback = ""): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const APPLY = process.argv.includes("--apply");
const COUNTRIES = arg("countries", "ES,DE,FR,IT").split(",").map((c) => c.trim().toUpperCase());
const repoRoot = [path.resolve(process.cwd(), ".."), process.cwd()].find((dir) =>
  fs.existsSync(path.join(dir, "catalogo_completo.csv"))
) ?? path.resolve(process.cwd(), "..");
const specPath = arg("spec", "backend/scripts/variantes/specs/paragueros.json");
const specFile = path.isAbsolute(specPath) ? specPath : path.join(repoRoot, specPath);

const spec = JSON.parse(fs.readFileSync(specFile, "utf-8")) as Spec;
const axis: "color" | "size" = spec.attribute ?? (spec.theme.includes("COLOR") ? "color" : "size");

const client = new SpApiClient({ credentials: env.spApi });
const isNotFound = (error: unknown) => /NOT_FOUND|not found/i.test(String(error));

/** El valor de la variante lleva el idioma del marketplace: "es_ES" en DE devuelve 100720. */
const MARKETPLACE_LANG: Record<string, string> = {
  ES: "es_ES",
  DE: "de_DE",
  FR: "fr_FR",
  IT: "it_IT",
  UK: "en_GB",
  NL: "nl_NL",
  PL: "pl_PL",
  SE: "sv_SE",
  BE: "nl_BE",
};

interface ListingSnapshot {
  exists: boolean;
  asin: string;
  productType: string;
  brand: string;
  parentage: string;
  parentSku: string;
  currentValue: string;
  title: string;
  theme: string;
}

function first(attributes: Record<string, unknown> | undefined, key: string): string {
  const entries = attributes?.[key] as Array<Record<string, unknown>> | undefined;
  const entry = entries?.[0];
  if (!entry) return "";
  const value = entry.value ?? entry.name;
  return value === undefined || value === null ? "" : String(value);
}

async function snapshot(sku: string, marketplaceId: string): Promise<ListingSnapshot> {
  try {
    const listing = (await getListingsItem(client, {
      sellerId: env.sellerId,
      sku,
      marketplaceIds: [marketplaceId],
      includedData: ["summaries", "attributes", "relationships"],
    })) as Record<string, unknown>;
    const summary = ((listing.summaries as Array<Record<string, unknown>>) ?? [])[0] ?? {};
    const attributes = (listing.attributes as Record<string, unknown>) ?? {};
    const parentEntries = (attributes.child_parent_sku_relationship as Array<Record<string, unknown>>) ?? [];
    return {
      exists: true,
      asin: String(summary.asin ?? ""),
      productType: String(summary.productType ?? ""),
      brand: first(attributes, "brand"),
      parentage: first(attributes, "parentage_level"),
      parentSku: String(parentEntries[0]?.parent_sku ?? ""),
      currentValue: first(attributes, axis),
      title: String(summary.itemName ?? ""),
      theme: first(attributes, "variation_theme"),
    };
  } catch (error) {
    if (!isNotFound(error)) console.warn(`  aviso ${sku}: ${String(error).slice(0, 120)}`);
    return { exists: false, asin: "", productType: "", brand: "", parentage: "", parentSku: "", currentValue: "", title: "", theme: "" };
  }
}

interface PatchResult {
  sku: string;
  status: string;
  issues: Array<{ code: string; message: string }>;
}

async function attach(sku: string, marketplaceId: string, productType: string, preview: boolean, country: string): Promise<PatchResult> {
  const patches = [
    { op: "replace" as const, path: "/attributes/parentage_level", value: [{ value: "child", marketplace_id: marketplaceId }] },
    {
      op: "replace" as const,
      path: "/attributes/child_parent_sku_relationship",
      value: [{ child_relationship_type: "variation", parent_sku: spec.parent, marketplace_id: marketplaceId }],
    },
    { op: "replace" as const, path: "/attributes/variation_theme", value: [{ name: spec.theme, marketplace_id: marketplaceId }] },
    {
      op: "replace" as const,
      path: `/attributes/${axis}`,
      value: [
        {
          value: spec.children.find((c) => c.sku === sku)?.values?.[country] ?? spec.children.find((c) => c.sku === sku)?.value,
          language_tag: MARKETPLACE_LANG[country] ?? "es_ES",
          marketplace_id: marketplaceId,
        },
      ],
    },
  ];

  // Algunos product types (SCULPTURE, HOME) exigen `power_plug_type` aunque el artículo no
  // tenga enchufe: Amazon devuelve 90220 y hay que declararlo explícitamente como "no_plug".
  const child = spec.children.find((c) => c.sku === sku);
  const extra = { ...(spec.defaults?.extra ?? {}), ...(child?.extra ?? {}) };
  for (const [key, value] of Object.entries(extra)) {
    patches.push({
      op: "replace",
      path: `/attributes/${key}`,
      value:
        typeof value === "string"
          ? [{ value, marketplace_id: marketplaceId }]
          : (value as any).raw !== undefined
            ? [((value as any).raw && typeof (value as any).raw === "object")
                ? { ...(value as any).raw, marketplace_id: marketplaceId }
                : { value: (value as any).raw, marketplace_id: marketplaceId }]
            : [{ value: (value as any).text?.[country] ?? (value as any).text?.ES, language_tag: MARKETPLACE_LANG[country] ?? "es_ES", marketplace_id: marketplaceId }],
    });
  }

  try {
    const response = (await patchListingsItem(
      client,
      { sellerId: env.sellerId, sku, marketplaceIds: [marketplaceId] },
      { productType, patches },
      preview ? { mode: "VALIDATION_PREVIEW" } : {}
    )) as { status?: string; issues?: Array<{ code: string; message: string; severity: string }> };

    return {
      sku,
      status: String(response.status ?? "?"),
      issues: (response.issues ?? [])
        .filter((i) => i.severity === "ERROR")
        .map((i) => ({ code: i.code, message: i.message.slice(0, 160) })),
    };
  } catch (error) {
    return { sku, status: "ERROR", issues: [{ code: "EXCEPTION", message: String(error).slice(0, 160) }] };
  }
}

async function main() {
  console.log(`Familia "${spec.parent}" · theme ${spec.theme} · eje ${axis} · ${spec.children.length} hijos · ${COUNTRIES.join("/")}`);
  console.log(`Modo: ${APPLY ? "APLICAR (escribe en Amazon)" : "PREVIEW (no escribe)"}\n`);

  // Con temas compuestos (COLOR/SIZE) el color puede repetirse: la combinación es lo que debe ser única,
  // y además cambia por país (p. ej. "Blanco" en ES, "Weiß" en DE). Se valida país a país.
  const sizeText = (child: Spec["children"][number], country: string): string => {
    const extra = child.extra?.size;
    if (!extra || typeof extra === "string") return "";
    return String(extra.text[country] ?? extra.text.ES ?? "").trim().toLowerCase();
  };
  for (const country of COUNTRIES) {
    const seen = new Set<string>();
    for (const child of spec.children) {
      if (child.countries && !child.countries.includes(country)) continue;
      const color = (child.values?.[country] ?? child.value ?? "").trim().toLowerCase();
      const key = `${color}|${spec.theme.includes("SIZE") ? sizeText(child, country) : ""}`;
      if (seen.has(key)) throw new Error(`Valor de variante repetido en ${country}: ${child.sku} → ${key}`);
      seen.add(key);
    }
  }

  const report: Record<string, unknown> = { generatedAt: new Date().toISOString(), parent: spec.parent, theme: spec.theme, apply: APPLY, countries: {} };
  let failures = 0;

  for (const country of COUNTRIES) {
    const marketplaceId = EU_MARKETPLACES[country].id;
    console.log(`== ${country} (${marketplaceId})`);

    const parent = await snapshot(spec.parent, marketplaceId);
    if (!parent.exists) {
      console.log("  el padre no existe en este marketplace: se omite\n");
      continue;
    }
    if (parent.parentage !== "parent") {
      console.log(`  aviso: ${spec.parent} no está marcado como parent (${parent.parentage || "sin parentage"})`);
    }
    console.log(`  padre ${parent.asin} · ${parent.productType} · ${parent.title.slice(0, 60)}`);

    if (spec.parentNames?.[country]) {
      try {
        const response: any = await patchListingsItem(
          client,
          { sellerId: env.sellerId, sku: spec.parent, marketplaceIds: [marketplaceId] },
          {
            productType: parent.productType,
            patches: [
              {
                op: "replace",
                path: "/attributes/item_name",
                value: [
                  {
                    value: spec.parentNames[country],
                    language_tag: MARKETPLACE_LANG[country] ?? "es_ES",
                    marketplace_id: marketplaceId,
                  },
                ],
              },
            ],
          },
          APPLY ? {} : { mode: "VALIDATION_PREVIEW" }
        );
        const errs = (response.issues ?? []).filter((i: any) => i.severity === "ERROR");
        console.log(`  padre: título → "${spec.parentNames[country]}" · ${response.status ?? "?"} · errores ${errs.length}`);
        for (const e of errs.slice(0, 4)) console.log(`     ${e.code}: ${String(e.message).slice(0, 150)}`);
      } catch (error) {
        console.log(`  padre: no se pudo cambiar el título (${String(error).slice(0, 140)})`);
      }
    }

    if (spec.updateParentTheme && parent.theme !== spec.theme) {
      try {
        const response: any = await patchListingsItem(
          client,
          { sellerId: env.sellerId, sku: spec.parent, marketplaceIds: [marketplaceId] },
          {
            productType: parent.productType,
            patches: [
              {
                op: "replace",
                path: "/attributes/variation_theme",
                value: [{ name: spec.theme, marketplace_id: marketplaceId }],
              },
            ],
          },
          APPLY ? {} : { mode: "VALIDATION_PREVIEW" }
        );
        const errs = (response.issues ?? []).filter((i: any) => i.severity === "ERROR");
        console.log(`  padre: tema ${parent.theme || "—"} → ${spec.theme} · ${response.status ?? "?"} · errores ${errs.length}${APPLY ? "" : " (preview)"}`);
        for (const e of errs.slice(0, 4)) console.log(`     ${e.code}: ${String(e.message).slice(0, 150)}`);
      } catch (error) {
        console.log(`  padre: no se pudo cambiar el tema (${String(error).slice(0, 140)})`);
      }
    }

    const results: Array<PatchResult & { asin: string; productType: string; brand: string; current: string; value: string }> = [];
    for (const child of spec.children) {
      if (child.countries && !child.countries.includes(country)) continue;
      const current = await snapshot(child.sku, marketplaceId);
      if (!current.exists) {
        results.push({ sku: child.sku, status: "NO EXISTE", issues: [], asin: "", productType: "", brand: "", current: "", value: child.value });
        continue;
      }
      if (current.parentSku && current.parentSku !== spec.parent) {
        if (!child.allowParentChange) {
          results.push({
            sku: child.sku,
            status: "YA ES HIJO DE OTRO PADRE",
            issues: [{ code: current.parentSku, message: `hijo de ${current.parentSku}` }],
            asin: current.asin,
            productType: current.productType,
            brand: current.brand,
            current: current.currentValue,
            value: child.value,
          });
          continue;
        }
        console.log(`  · ${child.sku}: cambio de padre ${current.parentSku} → ${spec.parent} (autorizado en el spec)`);
      }
      const result = await attach(child.sku, marketplaceId, current.productType, !APPLY, country);
      results.push({ ...result, asin: current.asin, productType: current.productType, brand: current.brand, current: current.currentValue, value: child.value });
      if (APPLY) await sleep(250);
    }

    for (const row of results) {
      const ok = row.status === "VALID" || row.status === "ACCEPTED";
      if (!ok) failures += 1;
      console.log(
        `  ${ok ? "OK " : "!! "} ${row.sku.padEnd(15)} ${row.asin.padEnd(11)} ${row.productType.padEnd(26)} ` +
          `${row.brand.slice(0, 16).padEnd(16)} ${row.value.slice(0, 22).padEnd(22)} ${row.status}` +
          (row.issues.length ? ` → ${row.issues[0].code}: ${row.issues[0].message.slice(0, 90)}` : "")
      );
    }
    (report.countries as Record<string, unknown>)[country] = { marketplaceId, parent, results };
    console.log("");
  }

  const outFile = path.join(repoRoot, "backend", "data", `variaciones_${spec.parent}_${APPLY ? "apply" : "preview"}_${new Date().toISOString().slice(0, 10)}.json`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2), "utf-8");

  console.log(failures ? `${failures} fila(s) con error. Informe: ${outFile}` : `Todo validado. Informe: ${outFile}`);
  if (APPLY) console.log("Enviado. Amazon tarda unos minutos en reflejar la familia en la ficha.");
  else console.log("Nada enviado. Repite con --apply cuando el preview esté limpio.");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

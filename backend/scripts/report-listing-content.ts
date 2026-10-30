/**
 * Informe consolidado de la auditoría de contenido (audit-listing-content.ts).
 *
 * Lee los `<CC>.json` de una carpeta de auditoría y genera:
 *   report.json  datos agregados por país y cruce con ES
 *   report.md    informe legible con el plan de remediación por país
 *
 * Solo lee ficheros locales. Uso:
 *   npm run listing:audit-report                       # carpeta de hoy
 *   AUDIT_DIR=data/listing-content-audit/2026-10-29 npm run listing:audit-report
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

interface FieldInfo {
  count: number;
  languages: string[];
  chars: number;
}

interface AuditRow {
  country: string;
  marketplaceId: string;
  sku: string;
  asin: string | null;
  productType: string | null;
  itemName: string | null;
  status: string[];
  active: boolean;
  bulletPoints: FieldInfo;
  description: FieldInfo;
  missingBullets: boolean;
  missingDescription: boolean;
}

/**
 * Carpeta de auditoría: la de hoy si tiene datos y, si no, la más reciente con
 * datos (evita el fallo de "no hay auditorías" al cruzar la medianoche).
 */
async function resolveAuditDir(): Promise<string> {
  const base = path.resolve(process.cwd(), "data/listing-content-audit");
  const today = new Date().toISOString().slice(0, 10);
  const dirs = (await readdir(base, { withFileTypes: true }).catch(() => []))
    .filter((entry) => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();
  for (const dir of dirs) {
    const files = await readdir(path.join(base, dir)).catch(() => [] as string[]);
    if (files.some((file) => /^[A-Z]{2}\.json$/.test(file))) {
      if (dir !== today) console.log(`Aviso: no hay auditoría con datos de hoy; uso ${dir}`);
      return path.join(base, dir);
    }
  }
  return path.join(base, today);
}

const auditDir = path.resolve(process.cwd(), process.env.AUDIT_DIR ?? (await resolveAuditDir()));

const COUNTRIES = ["ES", "DE", "FR", "IT", "UK", "NL", "PL", "SE", "BE"];

type Bucket = "sin_nada" | "solo_faltan_bullets" | "solo_falta_descripcion" | "completo";

function bucketOf(row: AuditRow): Bucket {
  if (row.missingBullets && row.missingDescription) return "sin_nada";
  if (row.missingBullets) return "solo_faltan_bullets";
  if (row.missingDescription) return "solo_falta_descripcion";
  return "completo";
}

async function loadCountry(country: string): Promise<AuditRow[] | null> {
  try {
    const raw = await readFile(path.join(auditDir, `${country}.json`), "utf8");
    return JSON.parse(raw) as AuditRow[];
  } catch {
    return null;
  }
}

function pct(part: number, total: number): string {
  if (!total) return "0%";
  return `${((part / total) * 100).toFixed(1)}%`;
}

function topN<T extends string>(values: T[], n = 5): Array<[T, number]> {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

async function main() {
  const files = await readdir(auditDir).catch(() => [] as string[]);
  const available = COUNTRIES.filter((c) => files.includes(`${c}.json`));
  if (!available.length) throw new Error(`No hay auditorías en ${auditDir}`);

  const data = new Map<string, AuditRow[]>();
  for (const c of available) {
    const rows = await loadCountry(c);
    if (rows) data.set(c, rows.filter((r) => r.active));
  }

  const esRows = data.get("ES") ?? [];
  const esBySku = new Map(esRows.map((r) => [r.sku, r]));
  const esWithContent = (sku: string) => {
    const r = esBySku.get(sku);
    return !!r && !r.missingBullets && !r.missingDescription;
  };
  const esHasBullets = (sku: string) => !!esBySku.get(sku) && !esBySku.get(sku)!.missingBullets;
  const esHasDescription = (sku: string) => !!esBySku.get(sku) && !esBySku.get(sku)!.missingDescription;

  const perCountry: Record<string, unknown> = {};
  const lines: string[] = [];

  lines.push("# Auditoría de contenido de listings por país");
  lines.push("");
  lines.push(`Carpeta: \`${path.relative(process.cwd(), auditDir)}\` · generado ${new Date().toISOString()}`);
  lines.push("");
  lines.push(
    "Cuenta solo listings **activos** (BUYABLE o DISCOVERABLE). «Sin nada» = ni viñetas ni descripción."
  );
  lines.push("");
  lines.push("## Resumen");
  lines.push("");
  lines.push("| País | Activos | Sin viñetas | Sin descripción | Sin nada | Completo | % con huecos |");
  lines.push("|---|---:|---:|---:|---:|---:|---:|");

  for (const [country, rows] of data) {
    const total = rows.length;
    const sinNada = rows.filter((r) => bucketOf(r) === "sin_nada").length;
    const sinBullets = rows.filter((r) => r.missingBullets).length;
    const sinDesc = rows.filter((r) => r.missingDescription).length;
    const completo = rows.filter((r) => bucketOf(r) === "completo").length;
    const conHuecos = total - completo;

    lines.push(
      `| ${country} | ${total} | ${sinBullets} | ${sinDesc} | ${sinNada} | ${completo} | ${pct(conHuecos, total)} |`
    );

    perCountry[country] = {
      activeListings: total,
      missingBullets: sinBullets,
      missingDescription: sinDesc,
      missingBoth: sinNada,
      complete: completo,
      gapsPct: total ? Number(((conHuecos / total) * 100).toFixed(1)) : 0,
      languages: {
        bullets: [...new Set(rows.flatMap((r) => r.bulletPoints.languages))].sort(),
        description: [...new Set(rows.flatMap((r) => r.description.languages))].sort(),
      },
      topProductTypesWithGaps: topN(
        rows.filter((r) => r.missingBullets || r.missingDescription).map((r) => r.productType ?? "(sin tipo)")
      ),
    };
  }

  lines.push("");
  lines.push("## Qué se puede arreglar y cómo");
  lines.push("");
  lines.push(
    "Para cada país se separa lo que **se puede traducir desde ES** (ES ya tiene ese contenido) de lo que **hay que redactar desde cero** (ES tampoco lo tiene)."
  );
  lines.push("");
  lines.push("| País | Huecos | Traducibles desde ES | Requieren redacción nueva |");
  lines.push("|---|---:|---:|---:|");

  const remediation: Record<string, unknown> = {};
  for (const [country, rows] of data) {
    if (country === "ES") continue;
    const gaps = rows.filter((r) => r.missingBullets || r.missingDescription);
    // Un hueco es traducible si TODO lo que falta existe en ES.
    const fullyTranslatable = gaps.filter(
      (r) =>
        (!r.missingBullets || esHasBullets(r.sku)) && (!r.missingDescription || esHasDescription(r.sku))
    ).length;

    lines.push(`| ${country} | ${gaps.length} | ${fullyTranslatable} | ${gaps.length - fullyTranslatable} |`);

    const isTranslatable = (r: AuditRow) =>
      (!r.missingBullets || esHasBullets(r.sku)) && (!r.missingDescription || esHasDescription(r.sku));

    // Listas de trabajo para `listing:fix-content` (SKUS_FILE=…). Un SKU por línea.
    const skuList = (skus: string[]) => (skus.length ? skus.join("\n") + "\n" : "");
    await writeFile(
      path.join(auditDir, `${country}-traducibles.txt`),
      skuList(gaps.filter(isTranslatable).map((r) => r.sku))
    );
    await writeFile(
      path.join(auditDir, `${country}-redaccion-nueva.txt`),
      skuList(gaps.filter((r) => !isTranslatable(r)).map((r) => r.sku))
    );

    remediation[country] = {
      gaps: gaps.length,
      translatableFromEs: fullyTranslatable,
      needsNewCopy: gaps.length - fullyTranslatable,
      sampleTranslatable: gaps
        .filter((r) => (!r.missingBullets || esHasBullets(r.sku)) && (!r.missingDescription || esHasDescription(r.sku)))
        .slice(0, 10)
        .map((r) => r.sku),
      sampleNeedsCopy: gaps
        .filter((r) => (r.missingBullets && !esHasBullets(r.sku)) || (r.missingDescription && !esHasDescription(r.sku)))
        .slice(0, 10)
        .map((r) => r.sku),
    };
  }

  // ES: cuántos listings propios no tienen contenido.
  const esGaps = esRows.filter((r) => r.missingBullets || r.missingDescription);
  await writeFile(
    path.join(auditDir, "ES-redaccion-nueva.txt"),
    esGaps.length ? esGaps.map((r) => r.sku).join("\n") + "\n" : ""
  );
  lines.push("");
  lines.push("## España (origen)");
  lines.push("");
  lines.push(
    `- Activos: **${esRows.length}** · con huecos: **${esGaps.length}** (${pct(esGaps.length, esRows.length)})`
  );
  lines.push(`- Sin viñetas: **${esRows.filter((r) => r.missingBullets).length}**`);
  lines.push(`- Sin descripción: **${esRows.filter((r) => r.missingDescription).length}**`);
  lines.push(`- Sin nada: **${esRows.filter((r) => r.missingBullets && r.missingDescription).length}**`);
  lines.push("");
  lines.push("SKUs de ES con huecos (primeros 20):");
  lines.push("");
  for (const r of esGaps.slice(0, 20)) {
    lines.push(
      `- \`${r.sku}\` · ${r.productType ?? "?"} · ${r.missingBullets ? "sin viñetas" : ""}${
        r.missingBullets && r.missingDescription ? " + " : ""
      }${r.missingDescription ? "sin descripción" : ""} · ${(r.itemName ?? "").slice(0, 60)}`
    );
  }
  lines.push("");
  lines.push("## Cobertura de la auditoría");
  lines.push("");
  lines.push(
    "`searchListingsItems` sin filtros se corta a 1.000 items por marketplace, así que la auditoría completa se hace por lotes de 20 SKUs (`identifiers`). El universo es el catálogo ES completo más los SKUs detectados en cada país."
  );

  const report = {
    generatedAt: new Date().toISOString(),
    auditDir: path.relative(process.cwd(), auditDir),
    countries: perCountry,
    remediation,
    esGaps: {
      total: esGaps.length,
      skus: esGaps.map((r) => r.sku),
    },
    esWithContent: esRows.length - esGaps.length,
    skusWithEsContent: [...esBySku.values()].filter((r) => esWithContent(r.sku)).length,
  };

  await writeFile(path.join(auditDir, "report.json"), JSON.stringify(report, null, 2));
  await writeFile(path.join(auditDir, "report.md"), lines.join("\n") + "\n");
  console.log(lines.join("\n"));
  console.log(`\nInforme: ${path.join(auditDir, "report.md")}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  }
);

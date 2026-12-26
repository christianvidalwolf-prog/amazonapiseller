/**
 * Descarga el informe GET_FBA_ESTIMATED_FBA_FEES_TXT_DATA (Fee Preview) para uno o varios
 * marketplaces. Ese informe es la fuente autoritativa de las MEDIDAS QUE AMAZON TIENE
 * APLICADAS a cada SKU FBA (longest-side, median-side, shortest-side, weight,
 * product-size-tier y la tarifa de fulfillment estimada).
 *
 * Uso: npx tsx scripts/ops/fetch-fee-preview.ts [ES,DE,FR,IT]
 * Salida: scripts/ops/data/fba-fee-preview-<MP>-<YYYY-MM-DD>.tsv
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { env } from "../../src/config/env";
import { SpApiClient } from "../../src/spapi/client";
import {
  createReport,
  downloadReportDocument,
  getReport,
  getReportDocument,
} from "../../src/spapi/endpoints/reports";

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

const REPORT_TYPE = "GET_FBA_ESTIMATED_FBA_FEES_TXT_DATA";
const client = new SpApiClient({ credentials: env.spApi });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchOne(code: string): Promise<string> {
  const marketplaceId = MARKETPLACE_IDS[code];
  if (!marketplaceId) throw new Error(`Marketplace desconocido: ${code}`);

  const created = await createReport(client, { reportType: REPORT_TYPE, marketplaceIds: [marketplaceId] });
  console.log(`${code}: report ${created.reportId} solicitado`);

  let documentId: string | undefined;
  for (let i = 0; i < 120; i++) {
    await sleep(5000);
    const status = await getReport(client, created.reportId);
    if (status.processingStatus === "DONE") {
      documentId = status.reportDocumentId;
      break;
    }
    if (status.processingStatus === "CANCELLED" || status.processingStatus === "FATAL") {
      throw new Error(`${code}: informe ${status.processingStatus}`);
    }
    if (i % 6 === 0) console.log(`${code}: ${status.processingStatus}…`);
  }
  if (!documentId) throw new Error(`${code}: timeout esperando el informe`);

  const document = await getReportDocument(client, documentId);
  const buffer = await downloadReportDocument(document);
  const outDir = join(process.cwd(), "scripts", "ops", "data");
  mkdirSync(outDir, { recursive: true });
  const date = new Date().toISOString().slice(0, 10);
  const outPath = join(outDir, `fba-fee-preview-${code}-${date}.tsv`);
  writeFileSync(outPath, buffer);
  console.log(`${code}: ${buffer.length} bytes → ${outPath}`);
  return outPath;
}

async function main() {
  const codes = (process.argv[2] ?? "ES").split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);
  for (const code of codes) await fetchOne(code);
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });

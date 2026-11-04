/**
 * Read-only audit: ASINs with FBA stock (fulfillable > 0) that are NOT in any
 * active Sponsored Products campaign of that marketplace.
 *
 * "Active" = the campaign is ENABLED. Two sources:
 *  - `live`:    Ads API v3 (/sp/campaigns/list, /sp/adGroups/list, /sp/productAds/list),
 *               checks ad + ad group + campaign state right now.
 *  - `reports`: the Sponsored Products reports stored in Supabase by
 *               `npm run ads:sync-reports` (used when the local Ads refresh token
 *               has no advertising scope and /v2/profiles answers 401). The
 *               advertised-products report is structural (it also lists product
 *               ads with zero impressions), but campaign state is a snapshot of
 *               the report generation time.
 *
 *   npm run audit:fba-no-ads                          # auto: live, fallback reports
 *   ADS_SOURCE=reports COUNTRY=ES npm run audit:fba-no-ads
 *   COUNTRIES=ES,DE,FR,IT npm run audit:fba-no-ads
 *
 * Writes backend/data/audit-fba-no-ads/<CC>.json, summary.json and informe.md.
 * Nothing is written to Amazon.
 */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { AdsApiClient } from "../src/ads/adsClient";
import { env } from "../src/config/env";
import { getInventorySummaries } from "../src/spapi/endpoints/fbaInventory";
import { SpApiClient } from "../src/spapi/client";

const MARKETPLACES: Record<string, { id: string; name: string }> = {
  ES: { id: "A1RKKUPIHCS9HS", name: "Amazon.es" },
  DE: { id: "A1PA6795UKMFR9", name: "Amazon.de" },
  FR: { id: "A13V1IB3VIYZZH", name: "Amazon.fr" },
  IT: { id: "APJ6JRA9NG5V4", name: "Amazon.it" },
};

/** Known Ads profile ids; only a fallback when the profiles call is unavailable. */
const KNOWN_PROFILES: Record<string, string> = {
  ES: "762549976728574",
  DE: "621908700055600",
  FR: "1704713640776262",
  IT: "3545924684988336",
};

const COUNTRIES = (process.env.COUNTRIES ?? process.env.COUNTRY ?? "ES,DE,FR,IT")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter((c) => c in MARKETPLACES);
const SOURCE = (process.env.ADS_SOURCE ?? "auto").toLowerCase();

const MT = {
  campaigns: "application/vnd.spCampaign.v3+json",
  adGroups: "application/vnd.spAdGroup.v3+json",
  productAds: "application/vnd.spProductAd.v3+json",
} as const;

const PAGE_SIZE = 100;
const MAX_PAGES = 400;

interface SpCampaign {
  campaignId: string | number;
  name?: string;
  state?: string;
  startDate?: string;
  endDate?: string;
}
interface SpAdGroup {
  adGroupId: string | number;
  campaignId: string | number;
  state?: string;
}
interface SpProductAd {
  campaignId: string | number;
  adGroupId: string | number;
  asin?: string;
  sku?: string;
  state?: string;
}
interface StoredReport<T> {
  profileId: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  rows: T[];
}
interface ReportCampaignRow {
  campaignId: string | number;
  campaignName?: string;
  campaignStatus?: string;
}
interface ReportProductRow {
  campaignId: string | number;
  advertisedAsin?: string;
  advertisedSku?: string;
}

interface InventoryRow {
  sku: string;
  asin: string;
  fulfillable: number;
  reserved: number;
  inbound: number;
}

export interface MarketplaceAudit {
  country: string;
  marketplaceId: string;
  generatedAt: string;
  source: "live" | "reports";
  /** When the campaign state was read (report generation time for `reports`). */
  campaignStateAsOf: string;
  reportWindow?: { start: string; end: string };
  fbaAsinsWithStock: number;
  fbaSkusWithStock: number;
  activeCampaigns: number;
  advertisedActiveAsins: number;
  withActiveAds: number;
  withoutActiveAds: number;
  /** Stocked ASINs whose only ads belong to paused/archived campaigns. */
  pausedOnly: number;
  /** FBA units sitting in ASINs without a live campaign. */
  unitsWithoutActiveAds: number;
  /** Hash of the sellable inventory rows: EU pan-EU stock is pooled, so it can repeat across markets. */
  inventorySignature: string;
  missing: Array<{
    asin: string;
    skus: string[];
    names: string[];
    fulfillable: number;
    reserved: number;
    inbound: number;
    /** Units sold in that marketplace in the last 90 days (if the CSV is present). */
    units90: number;
    inPausedCampaign: string[];
  }>;
}

async function listAll<T>(client: AdsApiClient, profileId: string, endpoint: string, mediaType: string, key: string): Promise<T[]> {
  const out: T[] = [];
  let nextToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const body: Record<string, unknown> = { maxResults: PAGE_SIZE, ...(nextToken ? { nextToken } : {}) };
    const data = await client.request<Record<string, T[] | string | undefined>>(endpoint, {
      rateLimitKey: "ads.list",
      method: "POST",
      profileId,
      body,
      headers: { Accept: mediaType, "Content-Type": mediaType },
    });
    out.push(...((data[key] as T[] | undefined) ?? []));
    const next = data.nextToken as string | undefined;
    if (!next) return out;
    nextToken = next;
  }
  throw new Error(`${endpoint} excedió ${MAX_PAGES} páginas`);
}

async function loadInventory(client: SpApiClient, marketplaceId: string): Promise<InventoryRow[]> {
  const rows: InventoryRow[] = [];
  let nextToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const res = await getInventorySummaries(client, { marketplaceIds: [marketplaceId], nextToken });
    for (const item of res.payload?.inventorySummaries ?? []) {
      const d = item.inventoryDetails;
      rows.push({
        sku: item.sellerSku,
        asin: item.asin,
        fulfillable: d?.fulfillableQuantity ?? 0,
        reserved: d?.reservedQuantity?.totalReservedQuantity ?? 0,
        inbound: (d?.inboundWorkingQuantity ?? 0) + (d?.inboundShippedQuantity ?? 0) + (d?.inboundReceivingQuantity ?? 0),
      });
    }
    nextToken = res.pagination?.nextToken;
    if (!nextToken) return rows;
  }
  throw new Error(`Inventario de ${marketplaceId} excedió ${MAX_PAGES} páginas`);
}

const isEnabled = (state?: string) => (state ?? "").toUpperCase() === "ENABLED";
const today = () => new Date().toISOString().slice(0, 10);
const inWindow = (c: SpCampaign) => {
  const d = today();
  if (c.startDate && c.startDate > d) return false;
  if (c.endDate && c.endDate < d) return false;
  return true;
};

/** Supabase `snapshots` reader (same table the nightly workflow and the backend use). */
function supabaseReader(): ((key: string) => Promise<unknown | null>) | null {
  if (!env.supabase.url || !env.supabase.serviceRoleKey) return null;
  const base = `${env.supabase.url.replace(/\/+$/, "")}/rest/v1/snapshots`;
  const headers = { apikey: env.supabase.serviceRoleKey, Authorization: `Bearer ${env.supabase.serviceRoleKey}` };
  return async (key) => {
    const res = await fetch(`${base}?key=eq.${encodeURIComponent(key)}&select=data`, { headers, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`Supabase respondió ${res.status} leyendo '${key}'`);
    const rows = (await res.json()) as Array<{ data: unknown }>;
    return rows[0]?.data ?? null;
  };
}

interface Structure {
  source: "live" | "reports";
  asOf: string;
  reportWindow?: { start: string; end: string };
  activeCampaignIds: Set<string>;
  activeCampaignNames: Map<string, string>;
  allCampaignNames: Map<string, string>;
  /** ASIN -> campaigns where it has at least one live ad. */
  asinCampaigns: Map<string, Set<string>>;
  /** ASIN -> every campaign where it has a product ad, live or not. */
  asinAnyCampaigns: Map<string, Set<string>>;
  totalCampaigns: number;
}

async function structureLive(ads: AdsApiClient, profileId: string): Promise<Structure> {
  const [campaigns, adGroups, productAds] = await Promise.all([
    listAll<SpCampaign>(ads, profileId, "/sp/campaigns/list", MT.campaigns, "campaigns"),
    listAll<SpAdGroup>(ads, profileId, "/sp/adGroups/list", MT.adGroups, "adGroups"),
    listAll<SpProductAd>(ads, profileId, "/sp/productAds/list", MT.productAds, "productAds"),
  ]);
  const activeCampaignIds = new Set(campaigns.filter((c) => isEnabled(c.state) && inWindow(c)).map((c) => String(c.campaignId)));
  const activeAdGroups = adGroups.filter((g) => isEnabled(g.state) && activeCampaignIds.has(String(g.campaignId)));
  const activeAdGroupIds = new Set(activeAdGroups.map((g) => String(g.adGroupId)));
  const asinCampaigns = new Map<string, Set<string>>();
  const asinAnyCampaigns = new Map<string, Set<string>>();
  for (const ad of productAds) {
    const asin = (ad.asin ?? "").trim().toUpperCase();
    if (!asin) continue;
    const any = asinAnyCampaigns.get(asin) ?? new Set<string>();
    any.add(String(ad.campaignId));
    asinAnyCampaigns.set(asin, any);
    const live = isEnabled(ad.state) && activeAdGroupIds.has(String(ad.adGroupId)) && activeCampaignIds.has(String(ad.campaignId));
    if (!live) continue;
    const set = asinCampaigns.get(asin) ?? new Set<string>();
    set.add(String(ad.campaignId));
    asinCampaigns.set(asin, set);
  }
  return {
    source: "live",
    asOf: new Date().toISOString(),
    activeCampaignIds,
    activeCampaignNames: new Map(campaigns.filter((c) => activeCampaignIds.has(String(c.campaignId))).map((c) => [String(c.campaignId), c.name ?? ""])),
    allCampaignNames: new Map(campaigns.map((c) => [String(c.campaignId), c.name ?? ""])),
    asinCampaigns,
    asinAnyCampaigns,
    totalCampaigns: campaigns.length,
  };
}

async function structureReports(profileId: string, read: (key: string) => Promise<unknown | null>): Promise<Structure> {
  const campaigns = (await read(`ads:report:campaigns:${profileId}`)) as StoredReport<ReportCampaignRow> | null;
  const products = (await read(`ads:report:advertisedProducts:${profileId}`)) as StoredReport<ReportProductRow> | null;
  if (!campaigns) throw new Error(`Sin informe de campañas en Supabase para el perfil ${profileId}`);
  if (!products) throw new Error(`Sin informe de productos anunciados en Supabase para el perfil ${profileId}`);

  const allCampaignNames = new Map(campaigns.rows.map((c) => [String(c.campaignId), c.campaignName ?? ""]));
  const activeCampaignIds = new Set(campaigns.rows.filter((c) => isEnabled(c.campaignStatus)).map((c) => String(c.campaignId)));
  const asinCampaigns = new Map<string, Set<string>>();
  const asinAnyCampaigns = new Map<string, Set<string>>();
  for (const row of products.rows) {
    const asin = (row.advertisedAsin ?? "").trim().toUpperCase();
    if (!asin) continue;
    const any = asinAnyCampaigns.get(asin) ?? new Set<string>();
    any.add(String(row.campaignId));
    asinAnyCampaigns.set(asin, any);
    if (!activeCampaignIds.has(String(row.campaignId))) continue;
    const set = asinCampaigns.get(asin) ?? new Set<string>();
    set.add(String(row.campaignId));
    asinCampaigns.set(asin, set);
  }
  return {
    source: "reports",
    asOf: campaigns.generatedAt ?? products.generatedAt ?? "?",
    reportWindow: { start: campaigns.startDate, end: campaigns.endDate },
    activeCampaignIds,
    activeCampaignNames: new Map([...activeCampaignIds].map((id) => [id, allCampaignNames.get(id) ?? ""])),
    allCampaignNames,
    asinCampaigns,
    asinAnyCampaigns,
    totalCampaigns: campaigns.rows.length,
  };
}

/** SKU -> product name and ASIN -> units sold in the channel, from the root CSVs. */
async function rootCsvIndexes(): Promise<{ names: Map<string, string>; sales: Map<string, Map<string, number>> }> {
  const names = new Map<string, string>();
  const sales = new Map<string, Map<string, number>>();
  const root = path.resolve(process.cwd(), "..");
  try {
    const text = await fs.readFile(path.join(root, "catalogo_completo.csv"), "utf8");
    const lines = text.split(/\r?\n/).filter(Boolean);
    const headers = lines[0].replace(/^\uFEFF/, "").split(";");
    const skuIdx = headers.indexOf("seller-sku");
    const nameIdx = headers.indexOf("item-name");
    if (skuIdx >= 0 && nameIdx >= 0) {
      for (const line of lines.slice(1)) {
        const parts = line.split(";");
        const sku = parts[skuIdx];
        if (sku && !names.has(sku)) names.set(sku, parts[nameIdx] ?? "");
      }
    }
  } catch {
    /* catalog optional */
  }
  try {
    const files = (await fs.readdir(root)).filter((f) => /^ventas_90d_.*\.csv$/.test(f)).sort().reverse();
    if (files[0]) {
      const text = await fs.readFile(path.join(root, files[0]), "utf8");
      const lines = text.split(/\r?\n/).filter(Boolean);
      const headers = lines[0].replace(/^\uFEFF/, "").split(";");
      const asinIdx = headers.indexOf("asin");
      const qtyIdx = headers.indexOf("quantity");
      const channelIdx = headers.indexOf("sales-channel");
      for (const line of lines.slice(1)) {
        const p = line.split(";");
        const asin = (p[asinIdx] ?? "").trim().toUpperCase();
        if (!asin) continue;
        const channel = (p[channelIdx] ?? "").trim();
        const qty = Number(p[qtyIdx] ?? 0) || 0;
        const byChannel = sales.get(asin) ?? new Map<string, number>();
        byChannel.set(channel, (byChannel.get(channel) ?? 0) + qty);
        sales.set(asin, byChannel);
      }
    }
  } catch {
    /* sales optional */
  }
  return { names, sales };
}

async function auditCountry(
  country: string,
  structure: Structure,
  sp: SpApiClient,
  csv: { names: Map<string, string>; sales: Map<string, Map<string, number>> }
): Promise<MarketplaceAudit> {
  const marketplaceId = MARKETPLACES[country].id;
  const inventory = await loadInventory(sp, marketplaceId);
  const inventorySignature = createHash("sha1")
    .update(inventory.filter((r) => r.fulfillable > 0).map((r) => `${r.sku}:${r.fulfillable}`).sort().join("|"))
    .digest("hex")
    .slice(0, 12);

  // ASINs with real, sellable FBA stock in this marketplace.
  const stockByAsin = new Map<string, { skus: Set<string>; fulfillable: number; reserved: number; inbound: number }>();
  let fbaSkusWithStock = 0;
  for (const row of inventory) {
    if (row.fulfillable <= 0) continue;
    fbaSkusWithStock += 1;
    const asin = row.asin.toUpperCase();
    const entry = stockByAsin.get(asin) ?? { skus: new Set<string>(), fulfillable: 0, reserved: 0, inbound: 0 };
    entry.skus.add(row.sku);
    entry.fulfillable += row.fulfillable;
    entry.reserved += row.reserved;
    entry.inbound += row.inbound;
    stockByAsin.set(asin, entry);
  }

  const missing: MarketplaceAudit["missing"] = [];
  let withActiveAds = 0;
  let unitsWithoutActiveAds = 0;
  for (const [asin, s] of stockByAsin.entries()) {
    const campaignsForAsin = structure.asinCampaigns.get(asin) ?? new Set<string>();
    if (campaignsForAsin.size > 0) {
      withActiveAds += 1;
      continue;
    }
    unitsWithoutActiveAds += s.fulfillable;
    const pausedNames = [...(structure.asinAnyCampaigns.get(asin) ?? new Set<string>())]
      .filter((id) => !structure.activeCampaignIds.has(id))
      .map((id) => structure.allCampaignNames.get(id) ?? id);
    missing.push({
      asin,
      skus: [...s.skus].sort(),
      names: [...new Set([...s.skus].map((sku) => csv.names.get(sku)).filter((n): n is string => Boolean(n)))].slice(0, 2),
      fulfillable: s.fulfillable,
      reserved: s.reserved,
      inbound: s.inbound,
      units90: csv.sales.get(asin)?.get(MARKETPLACES[country].name) ?? 0,
      inPausedCampaign: pausedNames,
    });
  }

  missing.sort((a, b) => b.units90 - a.units90 || b.fulfillable - a.fulfillable);

  return {
    country,
    marketplaceId,
    generatedAt: new Date().toISOString(),
    source: structure.source,
    campaignStateAsOf: structure.asOf,
    reportWindow: structure.reportWindow,
    fbaAsinsWithStock: stockByAsin.size,
    fbaSkusWithStock,
    activeCampaigns: structure.activeCampaignIds.size,
    advertisedActiveAsins: structure.asinCampaigns.size,
    withActiveAds,
    withoutActiveAds: missing.length,
    pausedOnly: missing.filter((m) => m.inPausedCampaign.length > 0).length,
    unitsWithoutActiveAds,
    inventorySignature,
    missing,
  };
}

function markdown(audits: MarketplaceAudit[]): string {
  const date = new Date().toISOString().slice(0, 10);
  const out: string[] = [
    `# ASIN con stock FBA sin campaña de Ads activa · ${date}`,
    "",
    "Un ASIN cuenta como **con campaña activa** si algún product ad suyo pertenece a una campaña `ENABLED`.",
    "",
    "| Mercado | ASIN con stock FBA | Con campaña activa | **Sin campaña activa** | Unidades FBA paradas | Campañas activas |",
    "|---|---:|---:|---:|---:|---:|",
  ];
  let totalAsins = 0;
  let totalMissing = 0;
  let totalUnits = 0;
  for (const a of audits) {
    totalAsins += a.fbaAsinsWithStock;
    totalMissing += a.withoutActiveAds;
    totalUnits += a.unitsWithoutActiveAds;
    out.push(
      `| ${a.country} | ${a.fbaAsinsWithStock} | ${a.withActiveAds} | **${a.withoutActiveAds}** | ${a.unitsWithoutActiveAds} | ${a.activeCampaigns} |`
    );
  }
  out.push(`| **Suma de los 4 mercados** | ${totalAsins} | ${totalAsins - totalMissing} | **${totalMissing}** | ${totalUnits} | |`, "");
  out.push("");

  // Cross-market view. One ASIN can be unadvertised in 1, 2, 3 or all 4 marketplaces.
  const counts = new Map<string, number>();
  for (const a of audits) for (const m of a.missing) counts.set(m.asin, (counts.get(m.asin) ?? 0) + 1);
  const universe = audits[0]?.fbaAsinsWithStock ?? 0;
  const inAll = [...counts.values()].filter((n) => n === audits.length).length;
  const inAny = counts.size;
  out.push(`- ${universe} ASIN tienen stock FBA (el inventario pan-EU se consulta por mercado, pero Amazon devuelve el mismo pool).`);
  out.push(`- **${inAny}** ASIN no están en campaña activa en al menos un mercado; **${inAll}** no lo están en ninguno de los ${audits.length}.`);
  out.push(`- ${universe - inAny} ASIN están anunciados en los ${audits.length} mercados.`);
  const dist = new Map<number, number>();
  for (const n of counts.values()) dist.set(n, (dist.get(n) ?? 0) + 1);
  out.push(`- Reparto: ${[...dist.entries()].sort((a, b) => a[0] - b[0]).map(([n, k]) => `${k} ASIN en ${n} mercado(s)`).join(", ")}.`);
  const pooled = new Set(audits.map((a) => a.inventorySignature)).size === 1 && audits.length > 1;
  if (pooled) out.push("- ⚠️ El inventario devuelto es idéntico en los 4 mercados (pool EU): no sumes las unidades de las columnas por mercado, es el mismo stock físico.");
  out.push("");

  for (const a of audits) {
    out.push(`## ${a.country} — ${a.withoutActiveAds} ASIN sin campaña activa`);
    out.push("");
    out.push(`- Estado de campañas leído de: ${a.source === "live" ? "Amazon Ads API en vivo" : `informes del ${a.campaignStateAsOf.slice(0, 16).replace("T", " ")} (ventana ${a.reportWindow?.start} → ${a.reportWindow?.end})`}`);
    out.push(`- ${a.fbaSkusWithStock} SKU FBA con unidades disponibles, ${a.fbaAsinsWithStock} ASIN distintos.`);
    out.push("");
    if (a.missing.length === 0) {
      out.push("_Ninguno._", "");
      continue;
    }
    out.push("| # | ASIN | SKU | Unidades FBA | Vendidas 90 d | Producto |");
    out.push("|---:|---|---|---:|---:|---|");
    a.missing.slice(0, 40).forEach((m, i) => {
      const name = (m.names[0] ?? "").replace(/\|/g, "/").slice(0, 70);
      out.push(`| ${i + 1} | ${m.asin} | ${m.skus.join(", ")} | ${m.fulfillable} | ${m.units90} | ${name} |`);
    });
    if (a.missing.length > 40) out.push(`| … | | | | | +${a.missing.length - 40} más |`);
    out.push("");
  }
  return out.join("\n");
}

async function main(): Promise<void> {
  const sp = new SpApiClient({ credentials: env.spApi });
  const read = supabaseReader();
  const csv = await rootCsvIndexes();
  const outDir = path.resolve(process.cwd(), process.env.OUT_DIR ?? "data/audit-fba-no-ads");
  await fs.mkdir(outDir, { recursive: true });

  let ads: AdsApiClient | null = null;
  let profiles: Array<{ profileId: string | number; countryCode: string }> = [];
  let liveAvailable = false;
  if (SOURCE !== "reports") {
    ads = new AdsApiClient(env.adsApi);
    if (ads.isConfigured()) {
      try {
        profiles = await ads.getProfiles();
        liveAvailable = true;
      } catch (err) {
        if (SOURCE === "live") throw err;
        console.warn(`Ads API en vivo no disponible (${(err as Error).message.slice(0, 120)}); uso los informes de Supabase.`);
      }
    }
  }
  if (!liveAvailable && !read) throw new Error("Sin Ads API ni Supabase: no puedo saber qué campañas están activas");

  const audits: MarketplaceAudit[] = [];
  for (const country of COUNTRIES) {
    const profileId = liveAvailable
      ? String(profiles.find((p) => p.countryCode.toUpperCase() === country)?.profileId ?? "")
      : KNOWN_PROFILES[country];
    if (!profileId) {
      console.error(`SIN PERFIL DE ADS para ${country}; se omite.`);
      continue;
    }
    const structure = liveAvailable ? await structureLive(ads as AdsApiClient, profileId) : await structureReports(profileId, read as (k: string) => Promise<unknown | null>);
    const audit = await auditCountry(country, structure, sp, csv);
    await fs.writeFile(path.join(outDir, `${country}.json`), JSON.stringify(audit, null, 2));
    audits.push(audit);
    console.log(
      `${country}: ${audit.withoutActiveAds}/${audit.fbaAsinsWithStock} ASIN con stock FBA sin campaña activa ` +
        `(${audit.withActiveAds} con campaña, ${audit.activeCampaigns} campañas activas, fuente ${audit.source})`
    );
  }

  await fs.writeFile(path.join(outDir, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), audits }, null, 2));
  const md = markdown(audits);
  await fs.writeFile(path.join(outDir, "informe.md"), md);
  console.log(`\n${md}`);
  console.log(`Detalle en ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

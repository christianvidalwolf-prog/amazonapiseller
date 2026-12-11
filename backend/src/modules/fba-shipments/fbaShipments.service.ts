import { getInventorySummaries } from "../../spapi/endpoints/fbaInventory";
import fs from "node:fs";
import path from "node:path";
import { readCatalogCsvLines } from "../../lib/catalogCsv";
import { getSellerboardCostsBatch, type SellerboardCost } from "../../lib/sellerboardCosts";
import type { SpApiClient } from "../../spapi/client";
import {
  getShipmentItems,
  getShipmentItemsByShipmentId,
  getShipments,
  type InboundShipmentInfo,
  type InboundShipmentItem,
} from "../../spapi/endpoints/fulfillmentInbound";
import { downloadReportDocument, getReportDocument, getReports } from "../../spapi/endpoints/reports";
import {
  buildClaimPack,
  computeClaimStatus,
  isActiveInboundStatus,
  matchInboundReimbursements,
  parseShipmentDateFromName,
  round2,
  summarizeShipments,
} from "./fbaShipments.logic";
import type { FbaShipmentClaimsStore } from "./fbaShipments.store";
import type {
  FbaClaimStatus,
  FbaShipmentClaimPatch,
  FbaShipmentClaimRecord,
  FbaShipmentLineItem,
  FbaShipmentRecord,
  FbaShipmentsDashboardResponse,
  RawReimbursementInput,
} from "./fbaShipments.types";

export interface FbaShipmentsQueryOptions {
  days?: number;
  refresh?: boolean;
  status?: string;
  claimStatus?: string;
  onlyDiscrepancies?: boolean;
  search?: string;
}

export interface FbaShipmentsServiceDeps {
  loadCostsBatch?: (skus: string[]) => Promise<Map<string, SellerboardCost>>;
  loadCatalogMap?: () => Map<string, { asin: string | null; title: string | null }>;
  now?: () => Date;
}

interface CacheEntry {
  key: string;
  timestamp: number;
  dashboard: FbaShipmentsDashboardResponse;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 3600 * 1000;
/** FBA Inventory API accepts at most 50 seller SKUs per request. */
const INVENTORY_SKU_BATCH = 50;

type CatalogMap = Map<string, { asin: string | null; title: string | null }>;

function defaultLoadCatalogMap(): Map<string, { asin: string | null; title: string | null }> {
  const map = new Map<string, { asin: string | null; title: string | null }>();
  const candidates = [
    path.resolve(process.cwd(), "catalogo_completo.csv"),
    path.resolve(process.cwd(), "..", "catalogo_completo.csv"),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) return map;

  try {
    const lines = readCatalogCsvLines(filePath);
    if (lines.length < 2) return map;
    const header = lines[0].split("\t").map((h) => h.trim());
    const idxSku = header.indexOf("seller-sku");
    const idxName = header.indexOf("item-name");
    const idxAsin = header.indexOf("asin1");
    if (idxSku < 0) return map;

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split("\t");
      const sku = (cols[idxSku] ?? "").trim().toUpperCase();
      if (!sku) continue;
      map.set(sku, {
        asin: idxAsin >= 0 ? (cols[idxAsin] ?? "").trim() || null : null,
        title: idxName >= 0 ? (cols[idxName] ?? "").trim() || null : null,
      });
    }
  } catch {
    // Catalog enrichment is best-effort
  }
  return map;
}

function parseReimbursementsTsv(text: string): RawReimbursementInput[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const header = lines[0].split("\t").map((h) => h.trim().replace(/^\uFEFF/, ""));
  const rows: RawReimbursementInput[] = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split("\t");
    const row: Record<string, string> = {};
    for (let j = 0; j < header.length; j++) {
      row[header[j]] = (parts[j] ?? "").trim();
    }
    rows.push({
      reimbursementId: row["reimbursement-id"] ?? "",
      approvalDate: row["approval-date"] ?? "",
      caseId: row["case-id"] ?? "",
      amazonOrderId: row["amazon-order-id"] ?? "",
      reason: row["reason"] ?? "",
      sku: row["sku"] ?? "",
      fnsku: row["fnsku"] ?? "",
      currencyUnit: row["currency-unit"] ?? "EUR",
      amountTotal: Number.parseFloat(row["amount-total"] ?? "0") || 0,
      quantityTotal: Number.parseInt(row["quantity-reimbursed-total"] ?? "0", 10) || 0,
    });
  }
  return rows;
}

export class FbaShipmentsService {
  private readonly primaryMarketplaceId: string;
  private readonly loadCostsBatch: (skus: string[]) => Promise<Map<string, SellerboardCost>>;
  private readonly loadCatalogMap: () => Map<string, { asin: string | null; title: string | null }>;
  private readonly now: () => Date;
  private cache: CacheEntry | null = null;

  constructor(
    private readonly client: SpApiClient,
    marketplaceIds: string[],
    private readonly claimsStore: FbaShipmentClaimsStore,
    deps: FbaShipmentsServiceDeps = {}
  ) {
    this.primaryMarketplaceId = marketplaceIds[0] || "A1RKKUPIHCS9HS";
    this.loadCostsBatch = deps.loadCostsBatch ?? getSellerboardCostsBatch;
    this.loadCatalogMap = deps.loadCatalogMap ?? defaultLoadCatalogMap;
    this.now = deps.now ?? (() => new Date());
  }

  /**
   * New SKUs are often missing from Sellerboard and catalogo_completo.csv; the FBA
   * Inventory API always knows their product name, so ask it for those SKUs only.
   */
  private async withInventoryTitles(
    catalogMap: CatalogMap,
    costsMap: Map<string, SellerboardCost>,
    skus: string[]
  ): Promise<CatalogMap> {
    const missing = skus.filter((sku) => {
      const key = sku.trim().toUpperCase();
      return !costsMap.get(key)?.title && !catalogMap.get(key)?.title;
    });
    if (missing.length === 0) return catalogMap;

    const enriched: CatalogMap = new Map(catalogMap);
    for (let i = 0; i < missing.length; i += INVENTORY_SKU_BATCH) {
      const batch = missing.slice(i, i + INVENTORY_SKU_BATCH);
      try {
        const res = await getInventorySummaries(this.client, {
          marketplaceIds: [this.primaryMarketplaceId],
          sellerSkus: batch,
        });
        for (const summary of res.payload?.inventorySummaries ?? []) {
          if (!summary.productName) continue;
          const key = summary.sellerSku.trim().toUpperCase();
          const previous = enriched.get(key);
          enriched.set(key, {
            asin: previous?.asin ?? summary.asin ?? null,
            title: summary.productName,
          });
        }
      } catch {
        // Titles are best-effort: a failed batch leaves those SKUs without a name.
      }
    }
    return enriched;
  }

  private async fetchAllShipments(days: number): Promise<InboundShipmentInfo[]> {
    const now = this.now();
    const after = new Date(now.getTime() - days * DAY_MS);
    const all: InboundShipmentInfo[] = [];
    let nextToken: string | undefined;

    do {
      const res = await getShipments(
        this.client,
        nextToken
          ? { marketplaceId: this.primaryMarketplaceId, nextToken }
          : {
              marketplaceId: this.primaryMarketplaceId,
              queryType: "DATE_RANGE",
              lastUpdatedAfter: after.toISOString(),
              lastUpdatedBefore: now.toISOString(),
            }
      );
      all.push(...(res.payload?.ShipmentData ?? []));
      nextToken = res.payload?.NextToken;
    } while (nextToken);

    return all;
  }

  private async fetchAllShipmentItems(days: number): Promise<Map<string, InboundShipmentItem[]>> {
    const now = this.now();
    const after = new Date(now.getTime() - (days + 30) * DAY_MS);
    const byShipment = new Map<string, InboundShipmentItem[]>();
    let nextToken: string | undefined;

    do {
      const res = await getShipmentItems(
        this.client,
        nextToken
          ? { marketplaceId: this.primaryMarketplaceId, nextToken }
          : {
              marketplaceId: this.primaryMarketplaceId,
              queryType: "DATE_RANGE",
              lastUpdatedAfter: after.toISOString(),
              lastUpdatedBefore: now.toISOString(),
            }
      );
      for (const item of res.payload?.ItemData ?? []) {
        const sid = item.ShipmentId?.trim();
        if (!sid) continue;
        const arr = byShipment.get(sid) ?? [];
        arr.push(item);
        byShipment.set(sid, arr);
      }
      nextToken = res.payload?.NextToken;
    } while (nextToken);

    return byShipment;
  }

  private async fetchItemsForShipment(shipmentId: string): Promise<InboundShipmentItem[]> {
    const items: InboundShipmentItem[] = [];
    let nextToken: string | undefined;
    do {
      const res = await getShipmentItemsByShipmentId(this.client, {
        shipmentId,
        marketplaceId: this.primaryMarketplaceId,
        nextToken,
      });
      items.push(...(res.payload?.ItemData ?? []));
      nextToken = res.payload?.NextToken;
    } while (nextToken);
    return items;
  }

  private async loadReimbursements(): Promise<{
    rows: RawReimbursementInput[];
    source: "supabase" | "spapi_report" | "none";
  }> {
    if (this.claimsStore.readSnapshot) {
      try {
        const snap = await this.claimsStore.readSnapshot<{
          recentReimbursements?: RawReimbursementInput[];
        }>("finance:reimbursements");
        if (snap?.recentReimbursements && Array.isArray(snap.recentReimbursements)) {
          return { rows: snap.recentReimbursements, source: "supabase" };
        }
      } catch {
        // Fallback to DONE SP-API report or local file
      }
    }

    const candidatePaths = [
      path.resolve(process.cwd(), "reembolsos_historico.tsv"),
      path.resolve(process.cwd(), "..", "reembolsos_historico.tsv"),
    ];
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        try {
          const text = fs.readFileSync(p, "utf-8");
          if (text.trim().length > 0) {
            return { rows: parseReimbursementsTsv(text), source: "spapi_report" };
          }
        } catch {
          // continue
        }
      }
    }

    try {
      const existing = await getReports(this.client, {
        reportTypes: ["GET_FBA_REIMBURSEMENTS_DATA"],
        processingStatuses: ["DONE"],
        pageSize: 3,
      });
      const done = existing.reports?.[0];
      if (done?.reportDocumentId) {
        const doc = await getReportDocument(this.client, done.reportDocumentId);
        const buf = await downloadReportDocument(doc);
        return { rows: parseReimbursementsTsv(buf.toString("utf-8")), source: "spapi_report" };
      }
    } catch {
      // Non-fatal: shipments still load even if reimbursements report is unavailable
    }

    return { rows: [], source: "none" };
  }

  private buildDashboardFromRaw(params: {
    rawShipments: InboundShipmentInfo[];
    itemsByShipment: Map<string, InboundShipmentItem[]>;
    claimsMap: Record<string, FbaShipmentClaimRecord>;
    reimbursements: RawReimbursementInput[];
    reimbursementsSource: "supabase" | "spapi_report" | "none";
    costsMap: Map<string, SellerboardCost>;
    catalogMap: Map<string, { asin: string | null; title: string | null }>;
    windowDays: number;
  }): FbaShipmentsDashboardResponse {
    const now = this.now();

    const prebuilt = params.rawShipments.map((s) => {
      // ShipFromAddress is intentionally never read or forwarded (Amazon DPP).
      const shipmentId = s.ShipmentId;
      const shipmentName = s.ShipmentName ?? shipmentId;
      const createdAt = parseShipmentDateFromName(shipmentName);
      const rawItems = params.itemsByShipment.get(shipmentId) ?? [];

      const items: FbaShipmentLineItem[] = rawItems.map((it) => {
        const skuUpper = it.SellerSKU.trim().toUpperCase();
        const costInfo = params.costsMap.get(skuUpper);
        const catInfo = params.catalogMap.get(skuUpper);
        const shipped = it.QuantityShipped ?? 0;
        const received = it.QuantityReceived ?? 0;
        const discrepancyUnits = received - shipped;
        const missingUnits = Math.max(0, shipped - received);
        const overageUnits = Math.max(0, received - shipped);
        const unitCost = costInfo?.unitCost ?? null;
        const cogsMissing = unitCost === null;
        const estimatedLossEur =
          missingUnits > 0 && unitCost !== null ? round2(missingUnits * unitCost) : null;

        return {
          sellerSku: it.SellerSKU,
          fnsku: it.FulfillmentNetworkSKU ?? "",
          asin: costInfo?.asin ?? catInfo?.asin ?? null,
          productName: costInfo?.title ?? catInfo?.title ?? null,
          quantityShipped: shipped,
          quantityReceived: received,
          quantityInCase: it.QuantityInCase ?? 0,
          discrepancyUnits,
          missingUnits,
          overageUnits,
          unitCost,
          cogsMissing,
          estimatedLossEur,
          prepInstructions: (it.PrepDetailsList ?? [])
            .map((p) => p.PrepInstruction)
            .filter((v): v is string => Boolean(v)),
        };
      });

      return {
        raw: s,
        shipmentId,
        shipmentName,
        destinationFc: s.DestinationFulfillmentCenterId ?? "",
        shipmentStatus: s.ShipmentStatus ?? "UNKNOWN",
        createdAt,
        items,
      };
    });

    const matchesByShipment = matchInboundReimbursements(
      prebuilt.map((p) => ({
        shipmentId: p.shipmentId,
        createdAt: p.createdAt,
        items: p.items,
      })),
      params.claimsMap,
      params.reimbursements
    );

    const records: FbaShipmentRecord[] = prebuilt.map((p) => {
      const manualClaim = params.claimsMap[p.shipmentId] ?? null;
      const matchedReimbursements = matchesByShipment.get(p.shipmentId) ?? [];

      const totalUnitsShipped = p.items.reduce((sum, it) => sum + it.quantityShipped, 0);
      const totalUnitsReceived = p.items.reduce((sum, it) => sum + it.quantityReceived, 0);
      const totalMissingUnits = p.items.reduce((sum, it) => sum + it.missingUnits, 0);
      const totalOverageUnits = p.items.reduce((sum, it) => sum + it.overageUnits, 0);
      const estimatedClaimableEur = round2(
        p.items.reduce((sum, it) => sum + (it.estimatedLossEur ?? 0), 0)
      );
      const cogsMissingSkus = p.items.filter((it) => it.missingUnits > 0 && it.cogsMissing).length;

      const statusInfo = computeClaimStatus({
        shipmentStatus: p.shipmentStatus,
        createdAt: p.createdAt,
        totalMissingUnits,
        manualClaim,
        matchedReimbursements,
        now,
      });

      const autoReimbursedEur = matchedReimbursements.reduce((sum, r) => sum + (r.amountTotal || 0), 0);
      const reimbursedUnits = matchedReimbursements.reduce((sum, r) => sum + (r.quantityTotal || 0), 0);
      const reimbursedAmountEur = round2(
        manualClaim?.reimbursedAmountManual !== null && manualClaim?.reimbursedAmountManual !== undefined
          ? manualClaim.reimbursedAmountManual
          : autoReimbursedEur
      );

      const missingItems = p.items.filter((it) => it.missingUnits > 0);
      const claimPack =
        missingItems.length > 0
          ? buildClaimPack(
              {
                shipmentId: p.shipmentId,
                shipmentName: p.shipmentName,
                destinationFc: p.destinationFc,
                createdAt: p.createdAt,
              },
              missingItems
            )
          : null;

      return {
        shipmentId: p.shipmentId,
        shipmentName: p.shipmentName,
        destinationFc: p.destinationFc,
        shipmentStatus: p.shipmentStatus,
        labelPrepType: p.raw.LabelPrepType ?? null,
        boxContentsSource: p.raw.BoxContentsSource ?? null,
        areCasesRequired: Boolean(p.raw.AreCasesRequired),
        createdAt: p.createdAt,
        daysSinceCreated: statusInfo.daysSinceCreated,
        claimDeadlineAt: statusInfo.claimDeadlineAt,
        daysUntilDeadline: statusInfo.daysUntilDeadline,
        totalUnitsShipped,
        totalUnitsReceived,
        totalMissingUnits,
        totalOverageUnits,
        estimatedClaimableEur,
        cogsMissingSkus,
        reimbursedUnits,
        reimbursedAmountEur,
        claimStatus: statusInfo.claimStatus,
        autoReconciledReimbursement: statusInfo.autoReconciledReimbursement,
        manualClaim,
        matchedReimbursements,
        items: p.items,
        claimPack,
      };
    });

    // Sort: active shipments or newest createdAt first, then shipmentId desc
    records.sort((a, b) => {
      const aActive = isActiveInboundStatus(a.shipmentStatus) ? 1 : 0;
      const bActive = isActiveInboundStatus(b.shipmentStatus) ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
      if (ta !== tb) return tb - ta;
      return b.shipmentId.localeCompare(a.shipmentId);
    });

    return {
      updatedAt: now.toISOString(),
      windowDays: params.windowDays,
      marketplaceId: this.primaryMarketplaceId,
      reimbursementsSource: params.reimbursementsSource,
      kpis: summarizeShipments(records),
      shipments: records,
    };
  }

  private applyFilters(
    dashboard: FbaShipmentsDashboardResponse,
    opts: FbaShipmentsQueryOptions
  ): FbaShipmentsDashboardResponse {
    const filtered = dashboard.shipments.filter((s) => {
      if (opts.status && opts.status !== "ALL" && s.shipmentStatus.toUpperCase() !== opts.status.toUpperCase()) {
        return false;
      }
      if (
        opts.claimStatus &&
        opts.claimStatus !== "ALL" &&
        s.claimStatus !== (opts.claimStatus as FbaClaimStatus)
      ) {
        return false;
      }
      if (opts.onlyDiscrepancies && s.totalMissingUnits === 0 && s.totalOverageUnits === 0) {
        return false;
      }
      if (opts.search?.trim()) {
        const q = opts.search.trim().toLowerCase();
        const matchesHeader =
          s.shipmentId.toLowerCase().includes(q) ||
          s.shipmentName.toLowerCase().includes(q) ||
          s.destinationFc.toLowerCase().includes(q) ||
          (s.manualClaim?.caseId.toLowerCase().includes(q) ?? false);
        if (matchesHeader) return true;
        return s.items.some(
          (it) =>
            it.sellerSku.toLowerCase().includes(q) ||
            it.fnsku.toLowerCase().includes(q) ||
            (it.asin?.toLowerCase().includes(q) ?? false) ||
            (it.productName?.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });

    return {
      ...dashboard,
      shipments: filtered,
    };
  }

  async getShipmentsDashboard(opts: FbaShipmentsQueryOptions = {}): Promise<FbaShipmentsDashboardResponse> {
    const days = Math.min(730, Math.max(1, Number(opts.days) || 365));
    const cacheKey = `days:${days}`;
    const nowMs = this.now().getTime();

    if (!opts.refresh && this.cache && this.cache.key === cacheKey && nowMs - this.cache.timestamp < CACHE_TTL_MS) {
      return this.applyFilters(this.cache.dashboard, opts);
    }

    const [rawShipments, itemsByShipment, claimsMap, reimbResult] = await Promise.all([
      this.fetchAllShipments(days),
      this.fetchAllShipmentItems(days),
      this.claimsStore.loadAll(),
      this.loadReimbursements(),
    ]);

    // Fallback to per-shipment items for non-cancelled shipments missing from the bulk items pull
    for (const s of rawShipments) {
      if ((s.ShipmentStatus ?? "").toUpperCase() === "CANCELLED") continue;
      if ((itemsByShipment.get(s.ShipmentId)?.length ?? 0) === 0) {
        const items = await this.fetchItemsForShipment(s.ShipmentId);
        itemsByShipment.set(s.ShipmentId, items);
      }
    }

    const allSkus = new Set<string>();
    for (const itemList of itemsByShipment.values()) {
      for (const it of itemList) {
        if (it.SellerSKU) allSkus.add(it.SellerSKU);
      }
    }

    let costsMap = new Map<string, SellerboardCost>();
    try {
      costsMap = await this.loadCostsBatch(Array.from(allSkus));
    } catch {
      // Non-fatal: SKUs remain marked with cogsMissing = true
    }

    const catalogMap = await this.withInventoryTitles(this.loadCatalogMap(), costsMap, Array.from(allSkus));
    const dashboard = this.buildDashboardFromRaw({
      rawShipments,
      itemsByShipment,
      claimsMap,
      reimbursements: reimbResult.rows,
      reimbursementsSource: reimbResult.source,
      costsMap,
      catalogMap,
      windowDays: days,
    });

    this.cache = { key: cacheKey, timestamp: nowMs, dashboard };
    return this.applyFilters(dashboard, opts);
  }

  async getShipmentDetail(shipmentId: string): Promise<FbaShipmentRecord | null> {
    const dashboard = await this.getShipmentsDashboard({ days: 365 });
    const existing = dashboard.shipments.find((s) => s.shipmentId === shipmentId);
    if (existing) return existing;

    const res = await getShipments(this.client, {
      marketplaceId: this.primaryMarketplaceId,
      queryType: "SHIPMENT",
      shipmentIdList: [shipmentId],
    });
    const rawShipment = res.payload?.ShipmentData?.[0];
    if (!rawShipment) return null;

    const items = await this.fetchItemsForShipment(shipmentId);
    const itemsMap = new Map<string, InboundShipmentItem[]>([[shipmentId, items]]);
    const skus = items.map((i) => i.SellerSKU).filter(Boolean);
    const [claimsMap, reimbResult, costsMap] = await Promise.all([
      this.claimsStore.loadAll(),
      this.loadReimbursements(),
      this.loadCostsBatch(skus).catch(() => new Map<string, SellerboardCost>()),
    ]);
    const built = this.buildDashboardFromRaw({
      rawShipments: [rawShipment],
      itemsByShipment: itemsMap,
      claimsMap,
      reimbursements: reimbResult.rows,
      reimbursementsSource: reimbResult.source,
      costsMap,
      catalogMap: await this.withInventoryTitles(this.loadCatalogMap(), costsMap, skus),
      windowDays: 365,
    });
    return built.shipments[0] ?? null;
  }

  async updateClaim(shipmentId: string, patch: FbaShipmentClaimPatch): Promise<FbaShipmentClaimRecord> {
    const updated = await this.claimsStore.upsert(shipmentId, patch);
    this.cache = null;
    return updated;
  }
}

export type FbaClaimStatus =
  | "NO_DISCREPANCY"
  | "PENDING_RECEIVING"
  | "DETECTED"
  | "ELIGIBLE"
  | "EXPIRED"
  | "CASE_OPENED"
  | "REIMBURSED"
  | "REJECTED"
  | "CLOSED_NO_ACTION";

export type FbaManualClaimStatus =
  | "DETECTED"
  | "ELIGIBLE"
  | "CASE_OPENED"
  | "REIMBURSED"
  | "REJECTED"
  | "CLOSED_NO_ACTION";

export const ALLOWED_MANUAL_CLAIM_STATUSES: readonly FbaManualClaimStatus[] = [
  "DETECTED",
  "ELIGIBLE",
  "CASE_OPENED",
  "REIMBURSED",
  "REJECTED",
  "CLOSED_NO_ACTION",
];

export interface FbaClaimChecklist {
  invoice: boolean;
  pod: boolean;
  boxLabels: boolean;
}

export interface FbaShipmentClaimRecord {
  shipmentId: string;
  status: FbaManualClaimStatus;
  caseId: string;
  notes: string;
  checklist: FbaClaimChecklist;
  reimbursedAmountManual: number | null;
  openedAt: string | null;
  updatedAt: string;
}

export interface FbaShipmentClaimPatch {
  status?: FbaManualClaimStatus;
  caseId?: string;
  notes?: string;
  checklist?: Partial<FbaClaimChecklist>;
  reimbursedAmountManual?: number | null;
}

export interface FbaShipmentReimbursementMatch {
  reimbursementId: string;
  approvalDate: string;
  caseId: string;
  reason: string;
  sku: string;
  fnsku: string;
  quantityTotal: number;
  amountTotal: number;
  currencyUnit: string;
  matchType: "CASE_ID" | "SKU_DATE";
}

export interface FbaShipmentLineItem {
  sellerSku: string;
  fnsku: string;
  asin: string | null;
  productName: string | null;
  quantityShipped: number;
  quantityReceived: number;
  quantityInCase: number;
  discrepancyUnits: number;
  missingUnits: number;
  overageUnits: number;
  unitCost: number | null;
  cogsMissing: boolean;
  estimatedLossEur: number | null;
  prepInstructions: string[];
}

export interface FbaClaimPackLanguage {
  subject: string;
  body: string;
}

export interface FbaClaimPack {
  reconcileUrl: string;
  es: FbaClaimPackLanguage;
  en: FbaClaimPackLanguage;
}

export interface FbaShipmentRecord {
  shipmentId: string;
  shipmentName: string;
  destinationFc: string;
  shipmentStatus: string;
  labelPrepType: string | null;
  boxContentsSource: string | null;
  areCasesRequired: boolean;
  createdAt: string | null;
  daysSinceCreated: number | null;
  claimDeadlineAt: string | null;
  daysUntilDeadline: number | null;
  totalUnitsShipped: number;
  totalUnitsReceived: number;
  totalMissingUnits: number;
  totalOverageUnits: number;
  estimatedClaimableEur: number;
  cogsMissingSkus: number;
  reimbursedUnits: number;
  reimbursedAmountEur: number;
  claimStatus: FbaClaimStatus;
  autoReconciledReimbursement: boolean;
  manualClaim: FbaShipmentClaimRecord | null;
  matchedReimbursements: FbaShipmentReimbursementMatch[];
  items: FbaShipmentLineItem[];
  claimPack: FbaClaimPack | null;
}

export interface FbaShipmentsKpis {
  totalShipments: number;
  activeShipments: number;
  closedShipments: number;
  shipmentsWithDiscrepancies: number;
  eligibleShipments: number;
  openCasesCount: number;
  reimbursedShipmentsCount: number;
  totalUnitsShipped: number;
  totalUnitsReceived: number;
  totalMissingUnits: number;
  totalOverageUnits: number;
  estimatedClaimableEur: number;
  cogsMissingSkus: number;
  totalReimbursedEur: number;
}

export interface FbaShipmentsDashboardResponse {
  updatedAt: string;
  windowDays: number;
  marketplaceId: string;
  reimbursementsSource: "supabase" | "spapi_report" | "none";
  kpis: FbaShipmentsKpis;
  shipments: FbaShipmentRecord[];
}

const ACTIVE_INBOUND_STATUSES = new Set([
  "WORKING",
  "READY_TO_SHIP",
  "SHIPPED",
  "IN_TRANSIT",
  "DELIVERED",
  "CHECKED_IN",
  "RECEIVING",
]);

const DAY_MS = 24 * 3600 * 1000;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function buildReconcileUrl(shipmentId: string): string {
  return `https://sellercentral.amazon.es/fba/inbound-shipment/summary/${encodeURIComponent(shipmentId)}/reconcile`;
}

export function isActiveInboundStatus(status: string): boolean {
  return ACTIVE_INBOUND_STATUSES.has(status.toUpperCase());
}

export function resolveClaimStatusForMerge(
  s: FbaShipmentRecord,
  manual: FbaShipmentClaimRecord | null
): { claimStatus: FbaClaimStatus; autoReconciledReimbursement: boolean } {
  const matchedEur = s.matchedReimbursements.reduce((sum, r) => sum + (r.amountTotal || 0), 0);

  if (manual?.status === "REIMBURSED") {
    return { claimStatus: "REIMBURSED", autoReconciledReimbursement: matchedEur > 0 };
  }
  if (matchedEur > 0 && manual?.status !== "REJECTED" && manual?.status !== "CLOSED_NO_ACTION") {
    return { claimStatus: "REIMBURSED", autoReconciledReimbursement: true };
  }
  if (
    manual &&
    (manual.status === "CASE_OPENED" || manual.status === "REJECTED" || manual.status === "CLOSED_NO_ACTION")
  ) {
    return { claimStatus: manual.status, autoReconciledReimbursement: false };
  }
  if (s.totalMissingUnits <= 0) {
    return { claimStatus: "NO_DISCREPANCY", autoReconciledReimbursement: false };
  }
  if (isActiveInboundStatus(s.shipmentStatus)) {
    return { claimStatus: "PENDING_RECEIVING", autoReconciledReimbursement: false };
  }
  const days = s.daysSinceCreated;
  if (days === null || days < 14) {
    return { claimStatus: "DETECTED", autoReconciledReimbursement: false };
  }
  if (days > 270) {
    return { claimStatus: "EXPIRED", autoReconciledReimbursement: false };
  }
  return { claimStatus: "ELIGIBLE", autoReconciledReimbursement: false };
}

export function summarizeShipmentsClient(shipments: FbaShipmentRecord[]): FbaShipmentsKpis {
  let activeShipments = 0;
  let closedShipments = 0;
  let shipmentsWithDiscrepancies = 0;
  let eligibleShipments = 0;
  let openCasesCount = 0;
  let reimbursedShipmentsCount = 0;
  let totalUnitsShipped = 0;
  let totalUnitsReceived = 0;
  let totalMissingUnits = 0;
  let totalOverageUnits = 0;
  let estimatedClaimableEur = 0;
  let cogsMissingSkus = 0;
  let totalReimbursedEur = 0;

  for (const s of shipments) {
    if (isActiveInboundStatus(s.shipmentStatus)) activeShipments += 1;
    if (s.shipmentStatus.toUpperCase() === "CLOSED") closedShipments += 1;
    if (s.totalMissingUnits > 0 || s.totalOverageUnits > 0) shipmentsWithDiscrepancies += 1;
    if (s.claimStatus === "ELIGIBLE") eligibleShipments += 1;
    if (s.claimStatus === "CASE_OPENED") openCasesCount += 1;
    if (s.claimStatus === "REIMBURSED") reimbursedShipmentsCount += 1;

    totalUnitsShipped += s.totalUnitsShipped;
    totalUnitsReceived += s.totalUnitsReceived;
    totalMissingUnits += s.totalMissingUnits;
    totalOverageUnits += s.totalOverageUnits;

    if (
      s.claimStatus !== "REIMBURSED" &&
      s.claimStatus !== "REJECTED" &&
      s.claimStatus !== "CLOSED_NO_ACTION" &&
      s.claimStatus !== "EXPIRED"
    ) {
      estimatedClaimableEur += s.estimatedClaimableEur;
    }
    cogsMissingSkus += s.cogsMissingSkus;
    totalReimbursedEur += s.reimbursedAmountEur;
  }

  return {
    totalShipments: shipments.length,
    activeShipments,
    closedShipments,
    shipmentsWithDiscrepancies,
    eligibleShipments,
    openCasesCount,
    reimbursedShipmentsCount,
    totalUnitsShipped,
    totalUnitsReceived,
    totalMissingUnits,
    totalOverageUnits,
    estimatedClaimableEur: round2(estimatedClaimableEur),
    cogsMissingSkus,
    totalReimbursedEur: round2(totalReimbursedEur),
  };
}

export function mergeClaimsIntoDashboard(
  dashboard: FbaShipmentsDashboardResponse,
  claimsMap: Record<string, FbaShipmentClaimRecord>
): FbaShipmentsDashboardResponse {
  const nowMs = Date.now();
  const updatedShipments = dashboard.shipments.map((s) => {
    const manualClaim = claimsMap[s.shipmentId] ?? s.manualClaim ?? null;
    const createdMs = s.createdAt ? Date.parse(s.createdAt) : Number.NaN;
    const daysSinceCreated = Number.isFinite(createdMs) ? Math.max(0, Math.floor((nowMs - createdMs) / DAY_MS)) : s.daysSinceCreated;
    const daysUntilDeadline = Number.isFinite(createdMs)
      ? Math.floor((createdMs + 270 * DAY_MS - nowMs) / DAY_MS)
      : s.daysUntilDeadline;

    const candidate: FbaShipmentRecord = {
      ...s,
      daysSinceCreated,
      daysUntilDeadline,
    };
    const resolved = resolveClaimStatusForMerge(candidate, manualClaim);
    const autoEur = s.matchedReimbursements.reduce((sum, r) => sum + (r.amountTotal || 0), 0);
    const reimbursedAmountEur = round2(
      manualClaim?.reimbursedAmountManual !== null && manualClaim?.reimbursedAmountManual !== undefined
        ? manualClaim.reimbursedAmountManual
        : autoEur
    );

    return {
      ...candidate,
      manualClaim,
      claimStatus: resolved.claimStatus,
      autoReconciledReimbursement: resolved.autoReconciledReimbursement,
      reimbursedAmountEur,
    };
  });

  return {
    ...dashboard,
    kpis: summarizeShipmentsClient(updatedShipments),
    shipments: updatedShipments,
  };
}

export function exportDiscrepanciesCsv(shipments: FbaShipmentRecord[]): string {
  const headers = [
    "ShipmentId",
    "ShipmentName",
    "Fecha",
    "DestinoFC",
    "EstadoEnvio",
    "EstadoReclamacion",
    "CaseId",
    "SKU",
    "FNSKU",
    "ASIN",
    "Enviado",
    "Recibido",
    "Diferencia",
    "COGS_Unit_EUR",
    "Impacto_EUR",
    "ReconcileURL",
  ];

  const csvCell = (val: unknown) => {
    const str = val === null || val === undefined ? "" : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const rows: string[] = [headers.join(";")];
  for (const s of shipments) {
    for (const it of s.items) {
      if (it.discrepancyUnits === 0) continue;
      rows.push(
        [
          s.shipmentId,
          s.shipmentName,
          s.createdAt ? s.createdAt.slice(0, 10) : "",
          s.destinationFc,
          s.shipmentStatus,
          s.claimStatus,
          s.manualClaim?.caseId ?? "",
          it.sellerSku,
          it.fnsku,
          it.asin ?? "",
          it.quantityShipped,
          it.quantityReceived,
          it.discrepancyUnits,
          it.unitCost !== null ? it.unitCost.toFixed(2) : "",
          it.estimatedLossEur !== null ? it.estimatedLossEur.toFixed(2) : "",
          s.claimPack?.reconcileUrl ?? buildReconcileUrl(s.shipmentId),
        ]
          .map(csvCell)
          .join(";")
      );
    }
  }

  return `\uFEFF${rows.join("\n")}`;
}

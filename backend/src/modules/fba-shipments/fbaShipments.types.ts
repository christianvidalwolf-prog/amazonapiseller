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

export interface RawReimbursementInput {
  reimbursementId: string;
  approvalDate: string;
  caseId: string;
  amazonOrderId: string;
  reason: string;
  sku: string;
  fnsku: string;
  currencyUnit: string;
  amountTotal: number;
  quantityTotal: number;
}

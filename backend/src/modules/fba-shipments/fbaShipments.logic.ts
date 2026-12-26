import type {
  FbaClaimPack,
  FbaClaimStatus,
  FbaShipmentClaimRecord,
  FbaShipmentLineItem,
  FbaShipmentRecord,
  FbaShipmentReimbursementMatch,
  FbaShipmentsKpis,
  RawReimbursementInput,
} from "./fbaShipments.types";

const ACTIVE_INBOUND_STATUSES = new Set([
  "WORKING",
  "READY_TO_SHIP",
  "SHIPPED",
  "IN_TRANSIT",
  "DELIVERED",
  "CHECKED_IN",
  "RECEIVING",
]);

const ELIGIBILITY_MIN_DAYS = 14;
const CLAIM_DEADLINE_DAYS = 270;
const DAY_MS = 24 * 3600 * 1000;

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * SP-API Fulfillment Inbound v0 does not return CreatedDate on ShipmentData.
 * Real names look like "FBA STA (24/12/2025 10:21)-MAD6" or "FBA (17/06/2011 11:35)".
 */
export function parseShipmentDateFromName(name: string): string | null {
  const match = name.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const hour = match[4] ? Number(match[4]) : 0;
  const minute = match[5] ? Number(match[5]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return null;
  }

  const ts = Date.UTC(year, month - 1, day, hour, minute, 0);
  const d = new Date(ts);
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d.toISOString();
}

export function isActiveInboundStatus(status: string): boolean {
  return ACTIVE_INBOUND_STATUSES.has(status.toUpperCase());
}

export function buildReconcileUrl(shipmentId: string): string {
  return `https://sellercentral.amazon.es/fba/inbound-shipment/summary/${encodeURIComponent(shipmentId)}/reconcile`;
}

export function isInboundReimbursementReason(reason: string, amazonOrderId: string): boolean {
  if (amazonOrderId.trim() !== "") return false;
  const r = reason.trim();
  if (!r) return false;
  const lower = r.toLowerCase();
  if (lower.includes("customerreturn") || lower.includes("reversal")) return false;
  return /inbound|lost|damaged|missing/i.test(r);
}

interface ShipmentForMatch {
  shipmentId: string;
  createdAt: string | null;
  items: FbaShipmentLineItem[];
}

export function matchInboundReimbursements(
  shipments: ShipmentForMatch[],
  manualClaims: Record<string, FbaShipmentClaimRecord>,
  reimbursements: RawReimbursementInput[]
): Map<string, FbaShipmentReimbursementMatch[]> {
  const result = new Map<string, FbaShipmentReimbursementMatch[]>();
  const eligible = reimbursements.filter(
    (r) => r.reimbursementId && isInboundReimbursementReason(r.reason, r.amazonOrderId)
  );
  if (eligible.length === 0) return result;

  const assignedIds = new Set<string>();
  const caseIdToShipment = new Map<string, ShipmentForMatch>();

  for (const s of shipments) {
    const cId = manualClaims[s.shipmentId]?.caseId?.trim();
    if (cId) {
      caseIdToShipment.set(cId.toUpperCase(), s);
    }
  }

  // Pass 1: exact CASE_ID match
  for (const r of eligible) {
    const cId = r.caseId.trim().toUpperCase();
    if (!cId) continue;
    const shipment = caseIdToShipment.get(cId);
    if (!shipment) continue;
    assignedIds.add(r.reimbursementId);
    const list = result.get(shipment.shipmentId) ?? [];
    list.push({
      reimbursementId: r.reimbursementId,
      approvalDate: r.approvalDate,
      caseId: r.caseId,
      reason: r.reason,
      sku: r.sku,
      fnsku: r.fnsku,
      quantityTotal: r.quantityTotal,
      amountTotal: r.amountTotal,
      currencyUnit: r.currencyUnit || "EUR",
      matchType: "CASE_ID",
    });
    result.set(shipment.shipmentId, list);
  }

  // Sort shipments newest-first so SKU_DATE matches go to the closest eligible missing shipment
  const missingShipmentsSorted = shipments
    .filter((s) => s.items.some((it) => it.missingUnits > 0))
    .sort((a, b) => {
      const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
      return tb - ta;
    });

  // Pass 2: SKU / FNSKU + approvalDate >= shipment.createdAt (-24h timezone buffer)
  for (const r of eligible) {
    if (assignedIds.has(r.reimbursementId)) continue;
    const rSku = r.sku.trim().toUpperCase();
    const rFnsku = r.fnsku.trim().toUpperCase();
    const approvalTs = r.approvalDate ? Date.parse(r.approvalDate) : Number.NaN;

    const target = missingShipmentsSorted.find((s) => {
      const hasMissingSku = s.items.some(
        (it) =>
          it.missingUnits > 0 &&
          ((rSku && it.sellerSku.trim().toUpperCase() === rSku) ||
            (rFnsku && it.fnsku.trim().toUpperCase() === rFnsku))
      );
      if (!hasMissingSku) return false;
      if (s.createdAt && Number.isFinite(approvalTs)) {
        const createdTs = Date.parse(s.createdAt);
        if (Number.isFinite(createdTs) && approvalTs < createdTs - DAY_MS) return false;
      }
      return true;
    });

    if (!target) continue;
    assignedIds.add(r.reimbursementId);
    const list = result.get(target.shipmentId) ?? [];
    list.push({
      reimbursementId: r.reimbursementId,
      approvalDate: r.approvalDate,
      caseId: r.caseId,
      reason: r.reason,
      sku: r.sku,
      fnsku: r.fnsku,
      quantityTotal: r.quantityTotal,
      amountTotal: r.amountTotal,
      currencyUnit: r.currencyUnit || "EUR",
      matchType: "SKU_DATE",
    });
    result.set(target.shipmentId, list);
  }

  return result;
}

export function computeClaimStatus(params: {
  shipmentStatus: string;
  createdAt: string | null;
  totalMissingUnits: number;
  manualClaim: FbaShipmentClaimRecord | null;
  matchedReimbursements: FbaShipmentReimbursementMatch[];
  now?: Date;
}): {
  claimStatus: FbaClaimStatus;
  daysSinceCreated: number | null;
  claimDeadlineAt: string | null;
  daysUntilDeadline: number | null;
  autoReconciledReimbursement: boolean;
} {
  const nowMs = (params.now ?? new Date()).getTime();
  const createdMs = params.createdAt ? Date.parse(params.createdAt) : Number.NaN;
  const hasCreated = Number.isFinite(createdMs);
  const daysSinceCreated = hasCreated ? Math.max(0, Math.floor((nowMs - createdMs) / DAY_MS)) : null;
  const claimDeadlineAt = hasCreated ? new Date(createdMs + CLAIM_DEADLINE_DAYS * DAY_MS).toISOString() : null;
  const daysUntilDeadline = hasCreated
    ? Math.floor((createdMs + CLAIM_DEADLINE_DAYS * DAY_MS - nowMs) / DAY_MS)
    : null;

  const matchedAmount = params.matchedReimbursements.reduce((sum, r) => sum + (r.amountTotal || 0), 0);
  const manual = params.manualClaim;

  if (manual?.status === "REIMBURSED") {
    return {
      claimStatus: "REIMBURSED",
      daysSinceCreated,
      claimDeadlineAt,
      daysUntilDeadline,
      autoReconciledReimbursement: matchedAmount > 0,
    };
  }

  if (matchedAmount > 0 && manual?.status !== "REJECTED" && manual?.status !== "CLOSED_NO_ACTION") {
    return {
      claimStatus: "REIMBURSED",
      daysSinceCreated,
      claimDeadlineAt,
      daysUntilDeadline,
      autoReconciledReimbursement: true,
    };
  }

  if (
    manual &&
    (manual.status === "CASE_OPENED" || manual.status === "REJECTED" || manual.status === "CLOSED_NO_ACTION")
  ) {
    return {
      claimStatus: manual.status,
      daysSinceCreated,
      claimDeadlineAt,
      daysUntilDeadline,
      autoReconciledReimbursement: false,
    };
  }

  if (params.totalMissingUnits <= 0) {
    return {
      claimStatus: "NO_DISCREPANCY",
      daysSinceCreated,
      claimDeadlineAt,
      daysUntilDeadline,
      autoReconciledReimbursement: false,
    };
  }

  if (isActiveInboundStatus(params.shipmentStatus)) {
    return {
      claimStatus: "PENDING_RECEIVING",
      daysSinceCreated,
      claimDeadlineAt,
      daysUntilDeadline,
      autoReconciledReimbursement: false,
    };
  }

  if (daysSinceCreated === null || daysSinceCreated < ELIGIBILITY_MIN_DAYS) {
    return {
      claimStatus: "DETECTED",
      daysSinceCreated,
      claimDeadlineAt,
      daysUntilDeadline,
      autoReconciledReimbursement: false,
    };
  }

  if (daysSinceCreated > CLAIM_DEADLINE_DAYS) {
    return {
      claimStatus: "EXPIRED",
      daysSinceCreated,
      claimDeadlineAt,
      daysUntilDeadline,
      autoReconciledReimbursement: false,
    };
  }

  return {
    claimStatus: "ELIGIBLE",
    daysSinceCreated,
    claimDeadlineAt,
    daysUntilDeadline,
    autoReconciledReimbursement: false,
  };
}

export function buildClaimPack(
  shipment: {
    shipmentId: string;
    shipmentName: string;
    destinationFc: string;
    createdAt: string | null;
  },
  missingItems: FbaShipmentLineItem[]
): FbaClaimPack {
  const reconcileUrl = buildReconcileUrl(shipment.shipmentId);
  const dateLabel = shipment.createdAt ? shipment.createdAt.slice(0, 10) : "N/D";
  const totalMissing = missingItems.reduce((sum, it) => sum + it.missingUnits, 0);

  const linesEs = missingItems.map((it) => {
    const costNote =
      it.estimatedLossEur !== null ? ` | Coste est.: ${it.estimatedLossEur.toFixed(2)} EUR` : "";
    return `- SKU: ${it.sellerSku} | FNSKU: ${it.fnsku || "-"} | ASIN: ${it.asin || "-"} | Enviado: ${it.quantityShipped} | Recibido: ${it.quantityReceived} | Faltante: ${it.missingUnits}${costNote}`;
  });

  const linesEn = missingItems.map((it) => {
    const costNote =
      it.estimatedLossEur !== null ? ` | Est. cost: ${it.estimatedLossEur.toFixed(2)} EUR` : "";
    return `- SKU: ${it.sellerSku} | FNSKU: ${it.fnsku || "-"} | ASIN: ${it.asin || "-"} | Shipped: ${it.quantityShipped} | Received: ${it.quantityReceived} | Missing: ${it.missingUnits}${costNote}`;
  });

  const esSubject = `Reclamación de discrepancia en recepción FBA - Envío ${shipment.shipmentId} (${totalMissing} uds faltantes)`;
  const esBody = [
    "Estimado equipo de soporte de Amazon Seller Central,",
    "",
    `Solicitamos una investigación de conciliación y el correspondiente reembolso por unidades faltantes en el envío entrante FBA ${shipment.shipmentId} ("${shipment.shipmentName}"), con destino al centro logístico ${shipment.destinationFc || "FBA"} (fecha de creación: ${dateLabel}).`,
    "",
    `Resumen de discrepancias detectadas (Total faltante: ${totalMissing} unidades):`,
    ...linesEs,
    "",
    "Adjuntamos la factura comercial de compra/propiedad del inventario y el justificante de entrega (POD / seguimiento del transportista) con el sello/registro de entrega en el centro logístico.",
    "",
    "Por favor, revisen la recepción de estas unidades y procedan a su localización en inventario o al reembolso correspondiente según la política de reembolso de inventario extraviado de FBA.",
    "",
    "Muchas gracias por su ayuda.",
  ].join("\n");

  const enSubject = `FBA Inbound Shipment Discrepancy Investigation & Reimbursement - ${shipment.shipmentId} (${totalMissing} missing units)`;
  const enBody = [
    "Dear Amazon Seller Support Team,",
    "",
    `We kindly request a reconciliation investigation and reimbursement for missing inventory units on FBA inbound shipment ${shipment.shipmentId} ("${shipment.shipmentName}") sent to fulfillment center ${shipment.destinationFc || "FBA"} (created: ${dateLabel}).`,
    "",
    `Discrepancy summary (Total missing: ${totalMissing} units):`,
    ...linesEn,
    "",
    "Please find attached the commercial invoice proving inventory ownership and the carrier Proof of Delivery (POD) confirming delivery to the fulfillment center.",
    "",
    "Please investigate the receiving count and either locate the missing units or issue a reimbursement in accordance with the FBA Lost and Damaged Inventory Reimbursement Policy.",
    "",
    "Thank you for your assistance.",
  ].join("\n");

  return {
    reconcileUrl,
    es: { subject: esSubject, body: esBody },
    en: { subject: enSubject, body: enBody },
  };
}

export function summarizeShipments(shipments: FbaShipmentRecord[]): FbaShipmentsKpis {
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

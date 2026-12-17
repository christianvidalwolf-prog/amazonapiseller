import { describe, expect, it } from "vitest";
import {
  buildClaimPack,
  buildReconcileUrl,
  computeClaimStatus,
  isActiveInboundStatus,
  isInboundReimbursementReason,
  matchInboundReimbursements,
  parseShipmentDateFromName,
  summarizeShipments,
} from "./fbaShipments.logic";
import type {
  FbaShipmentClaimRecord,
  FbaShipmentLineItem,
  FbaShipmentRecord,
  RawReimbursementInput,
} from "./fbaShipments.types";

const NOW = new Date("2026-12-11T12:00:00.000Z");

function makeLine(overrides: Partial<FbaShipmentLineItem> = {}): FbaShipmentLineItem {
  const shipped = overrides.quantityShipped ?? 12;
  const received = overrides.quantityReceived ?? 10;
  const disc = received - shipped;
  const missing = Math.max(0, shipped - received);
  const overage = Math.max(0, received - shipped);
  const unitCost = overrides.unitCost !== undefined ? overrides.unitCost : 8.5;
  return {
    sellerSku: "257468CLMFBA",
    fnsku: "X002B5XWO1",
    asin: "B0ABCDEF12",
    productName: "Figura Decorativa Prueba",
    quantityShipped: shipped,
    quantityReceived: received,
    quantityInCase: 0,
    discrepancyUnits: disc,
    missingUnits: missing,
    overageUnits: overage,
    unitCost,
    cogsMissing: unitCost === null,
    estimatedLossEur: unitCost !== null && missing > 0 ? Math.round(unitCost * missing * 100) / 100 : null,
    prepInstructions: ["Labeling"],
    ...overrides,
  };
}

describe("parseShipmentDateFromName", () => {
  it("parses STA format with DD/MM/YYYY HH:MM", () => {
    expect(parseShipmentDateFromName("FBA STA (24/12/2025 10:21)-MAD6")).toBe("2025-12-24T10:21:00.000Z");
  });

  it("parses legacy format and date-only strings", () => {
    expect(parseShipmentDateFromName("FBA (17/06/2011 11:35)")).toBe("2011-06-17T11:35:00.000Z");
    expect(parseShipmentDateFromName("Envío 05/03/2026")).toBe("2026-03-05T00:00:00.000Z");
  });

  it("returns null for unparseable or invalid dates", () => {
    expect(parseShipmentDateFromName("Custom Shipment")).toBeNull();
    expect(parseShipmentDateFromName("FBA (32/13/2026 10:00)")).toBeNull();
  });
});

describe("isActiveInboundStatus & buildReconcileUrl", () => {
  it("identifies active vs closed/cancelled statuses", () => {
    expect(isActiveInboundStatus("WORKING")).toBe(true);
    expect(isActiveInboundStatus("SHIPPED")).toBe(true);
    expect(isActiveInboundStatus("RECEIVING")).toBe(true);
    expect(isActiveInboundStatus("CLOSED")).toBe(false);
    expect(isActiveInboundStatus("CANCELLED")).toBe(false);
    expect(isActiveInboundStatus("ERROR")).toBe(false);
  });

  it("builds Seller Central ES reconcile deep-link", () => {
    expect(buildReconcileUrl("FBA15L899JP5")).toBe(
      "https://sellercentral.amazon.es/fba/inbound-shipment/summary/FBA15L899JP5/reconcile"
    );
  });
});

describe("computeClaimStatus", () => {
  it("returns NO_DISCREPANCY when missingUnits is 0", () => {
    const res = computeClaimStatus({
      shipmentStatus: "CLOSED",
      createdAt: "2026-10-01T10:00:00.000Z",
      totalMissingUnits: 0,
      manualClaim: null,
      matchedReimbursements: [],
      now: NOW,
    });
    expect(res.claimStatus).toBe("NO_DISCREPANCY");
  });

  it("returns PENDING_RECEIVING while shipment is still active", () => {
    const res = computeClaimStatus({
      shipmentStatus: "RECEIVING",
      createdAt: "2026-11-01T10:00:00.000Z",
      totalMissingUnits: 5,
      manualClaim: null,
      matchedReimbursements: [],
      now: NOW,
    });
    expect(res.claimStatus).toBe("PENDING_RECEIVING");
  });

  it("returns DETECTED when closed < 14 days ago, ELIGIBLE between 14 and 270 days, EXPIRED > 270 days", () => {
    const detected = computeClaimStatus({
      shipmentStatus: "CLOSED",
      createdAt: "2026-12-05T10:00:00.000Z",
      totalMissingUnits: 3,
      manualClaim: null,
      matchedReimbursements: [],
      now: NOW,
    });
    expect(detected.claimStatus).toBe("DETECTED");

    const eligible = computeClaimStatus({
      shipmentStatus: "CLOSED",
      createdAt: "2026-11-10T10:00:00.000Z",
      totalMissingUnits: 3,
      manualClaim: null,
      matchedReimbursements: [],
      now: NOW,
    });
    expect(eligible.claimStatus).toBe("ELIGIBLE");
    expect(eligible.daysUntilDeadline).toBeGreaterThan(200);

    const expired = computeClaimStatus({
      shipmentStatus: "CLOSED",
      createdAt: "2026-01-01T10:00:00.000Z",
      totalMissingUnits: 3,
      manualClaim: null,
      matchedReimbursements: [],
      now: NOW,
    });
    expect(expired.claimStatus).toBe("EXPIRED");
  });

  it("prioritizes REIMBURSED from auto-reconciled reimbursement or manual CASE_OPENED/REJECTED", () => {
    const manualOpen: FbaShipmentClaimRecord = {
      shipmentId: "FBA1",
      status: "CASE_OPENED",
      caseId: "1234567890",
      notes: "Abierto",
      checklist: { invoice: true, pod: true, boxLabels: false },
      reimbursedAmountManual: null,
      openedAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    };
    const open = computeClaimStatus({
      shipmentStatus: "CLOSED",
      createdAt: "2026-11-10T10:00:00.000Z",
      totalMissingUnits: 3,
      manualClaim: manualOpen,
      matchedReimbursements: [],
      now: NOW,
    });
    expect(open.claimStatus).toBe("CASE_OPENED");
    expect(open.autoReconciledReimbursement).toBe(false);

    const autoReimbursed = computeClaimStatus({
      shipmentStatus: "CLOSED",
      createdAt: "2026-11-10T10:00:00.000Z",
      totalMissingUnits: 3,
      manualClaim: manualOpen,
      matchedReimbursements: [
        {
          reimbursementId: "R1",
          approvalDate: "2026-12-08T00:00:00Z",
          caseId: "1234567890",
          reason: "Lost_Inbound",
          sku: "257468CLMFBA",
          fnsku: "X002B5XWO1",
          quantityTotal: 3,
          amountTotal: 30,
          currencyUnit: "EUR",
          matchType: "CASE_ID",
        },
      ],
      now: NOW,
    });
    expect(autoReimbursed.claimStatus).toBe("REIMBURSED");
    expect(autoReimbursed.autoReconciledReimbursement).toBe(true);
  });
});

describe("isInboundReimbursementReason & matchInboundReimbursements", () => {
  it("ignores CustomerReturn, Reimbursement_Reversal and order-linked reimbursements", () => {
    expect(isInboundReimbursementReason("CustomerReturn", "")).toBe(false);
    expect(isInboundReimbursementReason("Reimbursement_Reversal", "")).toBe(false);
    expect(isInboundReimbursementReason("Lost_Warehouse", "404-1234567-1234567")).toBe(false);
    expect(isInboundReimbursementReason("Lost_Inbound", "")).toBe(true);
    expect(isInboundReimbursementReason("Damaged_Inbound", "")).toBe(true);
    expect(isInboundReimbursementReason("Lost_Warehouse", "")).toBe(true);
  });

  it("matches reimbursements once by CASE_ID first and SKU_DATE second without double counting", () => {
    const shipments = [
      {
        shipmentId: "FBA_NEW",
        createdAt: "2026-11-01T10:00:00.000Z",
        items: [makeLine({ sellerSku: "SKU1", fnsku: "FN1", quantityShipped: 10, quantityReceived: 8, missingUnits: 2 })],
      },
      {
        shipmentId: "FBA_WITH_CASE",
        createdAt: "2026-10-01T10:00:00.000Z",
        items: [makeLine({ sellerSku: "SKU1", fnsku: "FN1", quantityShipped: 10, quantityReceived: 9, missingUnits: 1 })],
      },
    ];
    const claims: Record<string, FbaShipmentClaimRecord> = {
      FBA_WITH_CASE: {
        shipmentId: "FBA_WITH_CASE",
        status: "CASE_OPENED",
        caseId: "CASE-999",
        notes: "",
        checklist: { invoice: true, pod: true, boxLabels: true },
        reimbursedAmountManual: null,
        openedAt: "2026-10-20T00:00:00Z",
        updatedAt: "2026-10-20T00:00:00Z",
      },
    };
    const reimbursements: RawReimbursementInput[] = [
      {
        reimbursementId: "REIMB-CASE",
        approvalDate: "2026-11-15T00:00:00Z",
        caseId: "CASE-999",
        amazonOrderId: "",
        reason: "Lost_Inbound",
        sku: "SKU1",
        fnsku: "FN1",
        currencyUnit: "EUR",
        amountTotal: 15,
        quantityTotal: 1,
      },
      {
        reimbursementId: "REIMB-SKU",
        approvalDate: "2026-11-10T00:00:00Z",
        caseId: "",
        amazonOrderId: "",
        reason: "Lost_Inbound",
        sku: "SKU1",
        fnsku: "FN1",
        currencyUnit: "EUR",
        amountTotal: 25,
        quantityTotal: 2,
      },
      {
        reimbursementId: "REIMB-RETURN",
        approvalDate: "2026-11-10T00:00:00Z",
        caseId: "",
        amazonOrderId: "123-456",
        reason: "CustomerReturn",
        sku: "SKU1",
        fnsku: "FN1",
        currencyUnit: "EUR",
        amountTotal: 10,
        quantityTotal: 1,
      },
    ];

    const matched = matchInboundReimbursements(shipments, claims, reimbursements);
    expect(matched.get("FBA_WITH_CASE")).toHaveLength(1);
    expect(matched.get("FBA_WITH_CASE")?.[0]).toMatchObject({
      reimbursementId: "REIMB-CASE",
      matchType: "CASE_ID",
    });
    expect(matched.get("FBA_NEW")).toHaveLength(1);
    expect(matched.get("FBA_NEW")?.[0]).toMatchObject({
      reimbursementId: "REIMB-SKU",
      matchType: "SKU_DATE",
    });
  });
});

describe("buildClaimPack & summarizeShipments", () => {
  it("generates ES and EN templates including missing items and omitting PII", () => {
    const missingLine = makeLine({
      sellerSku: "278438CLMFBA",
      fnsku: "X0017XO4LD",
      asin: "B0789XYZ",
      quantityShipped: 6,
      quantityReceived: 0,
      missingUnits: 6,
      discrepancyUnits: -6,
      unitCost: null,
      cogsMissing: true,
      estimatedLossEur: null,
    });
    const pack = buildClaimPack(
      {
        shipmentId: "FBA15L89QLTJ",
        shipmentName: "FBA STA (24/12/2025 10:21)-MAD6",
        destinationFc: "MAD6",
        createdAt: "2025-12-24T10:21:00.000Z",
      },
      [missingLine]
    );
    expect(pack.reconcileUrl).toContain("FBA15L89QLTJ/reconcile");
    expect(pack.es.subject).toContain("FBA15L89QLTJ");
    expect(pack.es.body).toContain("278438CLMFBA");
    expect(pack.es.body).toContain("X0017XO4LD");
    expect(pack.en.body).toContain("FBA15L89QLTJ");
    expect(pack.en.body).toContain("Shipped: 6 | Received: 0 | Missing: 6");
  });

  it("summarizes KPIs accurately including manual vs auto reimbursed amounts", () => {
    const s1: FbaShipmentRecord = {
      shipmentId: "FBA1",
      shipmentName: "S1",
      destinationFc: "MAD6",
      shipmentStatus: "CLOSED",
      labelPrepType: null,
      boxContentsSource: null,
      areCasesRequired: false,
      createdAt: "2026-11-01T00:00:00.000Z",
      daysSinceCreated: 40,
      claimDeadlineAt: null,
      daysUntilDeadline: 230,
      totalUnitsShipped: 20,
      totalUnitsReceived: 18,
      totalMissingUnits: 2,
      totalOverageUnits: 0,
      estimatedClaimableEur: 17,
      cogsMissingSkus: 0,
      reimbursedUnits: 0,
      reimbursedAmountEur: 0,
      claimStatus: "ELIGIBLE",
      autoReconciledReimbursement: false,
      manualClaim: null,
      matchedReimbursements: [],
      items: [],
      claimPack: null,
    };
    const s2: FbaShipmentRecord = {
      ...s1,
      shipmentId: "FBA2",
      shipmentStatus: "RECEIVING",
      totalUnitsShipped: 10,
      totalUnitsReceived: 11,
      totalMissingUnits: 0,
      totalOverageUnits: 1,
      estimatedClaimableEur: 0,
      reimbursedAmountEur: 22.5,
      claimStatus: "REIMBURSED",
    };

    const kpis = summarizeShipments([s1, s2]);
    expect(kpis).toEqual({
      totalShipments: 2,
      activeShipments: 1,
      closedShipments: 1,
      shipmentsWithDiscrepancies: 2,
      eligibleShipments: 1,
      openCasesCount: 0,
      reimbursedShipmentsCount: 1,
      totalUnitsShipped: 30,
      totalUnitsReceived: 29,
      totalMissingUnits: 2,
      totalOverageUnits: 1,
      estimatedClaimableEur: 17,
      cogsMissingSkus: 0,
      totalReimbursedEur: 22.5,
    });
  });
});

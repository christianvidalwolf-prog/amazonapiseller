import { describe, expect, it } from "vitest";
import type { SellerboardCost } from "../../lib/sellerboardCosts";
import type { SpApiClient } from "../../spapi/client";
import { SpApiError } from "../../spapi/types";
import { FbaShipmentsService } from "./fbaShipments.service";
import { applyClaimPatch, type FbaShipmentClaimsStore } from "./fbaShipments.store";
import type { FbaShipmentClaimRecord } from "./fbaShipments.types";

const ES = "A1RKKUPIHCS9HS";
const NOW = new Date("2026-12-11T12:00:00.000Z");

function makeInMemoryClaimsStore(
  initial: Record<string, FbaShipmentClaimRecord> = {},
  reimbursementsSnapshot?: unknown
): FbaShipmentClaimsStore {
  const store: Record<string, FbaShipmentClaimRecord> = { ...initial };
  return {
    async loadAll() {
      return { ...store };
    },
    async upsert(shipmentId, patch) {
      const updated = applyClaimPatch(shipmentId, store[shipmentId], patch, NOW.toISOString());
      store[shipmentId] = updated;
      return updated;
    },
    async readSnapshot<T>(key: string) {
      if (key === "finance:reimbursements" && reimbursementsSnapshot) {
        return reimbursementsSnapshot as T;
      }
      return null;
    },
  };
}

describe("FbaShipmentsService", () => {
  it("paginates shipments & bulk items, falls back for missing items, strips ShipFromAddress (DPP), and evaluates COGS", async () => {
    const fallbackCalls: string[] = [];
    const client = {
      request: async ({ path, query }: { path: string; query?: Record<string, unknown> }) => {
        if (path === "/fba/inbound/v0/shipments") {
          if (query?.NextToken === "page2") {
            return {
              payload: {
                ShipmentData: [
                  {
                    ShipmentId: "FBA_FALLBACK",
                    ShipmentName: "FBA STA (01/11/2026 09:00)-ZAZ1",
                    DestinationFulfillmentCenterId: "ZAZ1",
                    ShipmentStatus: "CLOSED",
                    ShipFromAddress: { Name: "Secret PII", AddressLine1: "Calle Falsa 123" },
                  },
                ],
              },
            };
          }
          expect(query?.ShipmentStatusList).toBeTruthy();
          return {
            payload: {
              ShipmentData: [
                {
                  ShipmentId: "FBA_BULK",
                  ShipmentName: "FBA STA (10/11/2026 10:00)-MAD6",
                  DestinationFulfillmentCenterId: "MAD6",
                  ShipmentStatus: "CLOSED",
                  ShipFromAddress: { Name: "Secret PII", AddressLine1: "Calle Falsa 123" },
                },
              ],
              NextToken: "page2",
            },
          };
        }

        if (path === "/fba/inbound/v0/shipmentItems") {
          return {
            payload: {
              ItemData: [
                {
                  ShipmentId: "FBA_BULK",
                  SellerSKU: "SKU_A",
                  FulfillmentNetworkSKU: "X001",
                  QuantityShipped: 10,
                  QuantityReceived: 8,
                  QuantityInCase: 0,
                },
              ],
            },
          };
        }

        if (path === "/fba/inbound/v0/shipments/FBA_FALLBACK/items") {
          fallbackCalls.push("FBA_FALLBACK");
          return {
            payload: {
              ItemData: [
                {
                  ShipmentId: "FBA_FALLBACK",
                  SellerSKU: "SKU_NOCOGS",
                  FulfillmentNetworkSKU: "X002",
                  QuantityShipped: 5,
                  QuantityReceived: 4,
                  QuantityInCase: 0,
                },
              ],
            },
          };
        }

        throw new Error(`Unexpected path: ${path}`);
      },
    } as unknown as SpApiClient;

    const costs = new Map<string, SellerboardCost>([
      [
        "SKU_A",
        {
          sku: "SKU_A",
          unitCost: 12.5,
          vatRate: 21,
          asin: "B000000001",
          title: "Producto A",
          marketplace: "Amazon.es",
          costPeriodStartDate: null,
          domesticShippingCost: null,
          restOfWorldShippingCost: null,
          sourceFile: "sb.csv",
        },
      ],
    ]);

    const service = new FbaShipmentsService(client, [ES], makeInMemoryClaimsStore(), {
      loadCostsBatch: async () => costs,
      loadCatalogMap: () => new Map([["SKU_NOCOGS", { asin: "B000000002", title: "Producto Sin COGS" }]]),
      now: () => NOW,
    });

    const res = await service.getShipmentsDashboard({ days: 365 });
    expect(fallbackCalls).toEqual(["FBA_FALLBACK"]);
    expect(res.shipments).toHaveLength(2);

    const jsonStr = JSON.stringify(res);
    expect(jsonStr).not.toContain("Secret PII");
    expect(jsonStr).not.toContain("Calle Falsa 123");

    const bulk = res.shipments.find((s) => s.shipmentId === "FBA_BULK");
    expect(bulk).toMatchObject({
      claimStatus: "ELIGIBLE",
      totalMissingUnits: 2,
      estimatedClaimableEur: 25,
      cogsMissingSkus: 0,
    });

    const fb = res.shipments.find((s) => s.shipmentId === "FBA_FALLBACK");
    expect(fb).toMatchObject({
      claimStatus: "ELIGIBLE",
      totalMissingUnits: 1,
      estimatedClaimableEur: 0,
      cogsMissingSkus: 1,
    });
    expect(fb?.items[0].cogsMissing).toBe(true);
    expect(fb?.items[0].estimatedLossEur).toBeNull();
  });

  it("persists claim updates via updateClaim and invalidates cache", async () => {
    let shipmentFetches = 0;
    const client = {
      request: async ({ path }: { path: string }) => {
        if (path === "/fba/inbound/v0/shipments") {
          shipmentFetches += 1;
          return {
            payload: {
              ShipmentData: [
                {
                  ShipmentId: "FBA_TRACK",
                  ShipmentName: "FBA STA (01/11/2026 09:00)-MAD6",
                  DestinationFulfillmentCenterId: "MAD6",
                  ShipmentStatus: "CLOSED",
                },
              ],
            },
          };
        }
        return {
          payload: {
            ItemData: [
              {
                ShipmentId: "FBA_TRACK",
                SellerSKU: "SKU_1",
                FulfillmentNetworkSKU: "X001",
                QuantityShipped: 10,
                QuantityReceived: 7,
              },
            ],
          },
        };
      },
    } as unknown as SpApiClient;

    const service = new FbaShipmentsService(client, [ES], makeInMemoryClaimsStore(), {
      loadCostsBatch: async () => new Map(),
      loadCatalogMap: () => new Map(),
      now: () => NOW,
    });

    const first = await service.getShipmentsDashboard({ days: 365 });
    expect(first.shipments[0].claimStatus).toBe("ELIGIBLE");
    expect(shipmentFetches).toBe(1);

    await service.updateClaim("FBA_TRACK", {
      status: "CASE_OPENED",
      caseId: "CASE-777",
      checklist: { invoice: true, pod: true },
    });

    const second = await service.getShipmentsDashboard({ days: 365 });
    expect(shipmentFetches).toBe(2);
    expect(second.shipments[0].claimStatus).toBe("CASE_OPENED");
    expect(second.shipments[0].manualClaim?.caseId).toBe("CASE-777");
    expect(second.shipments[0].manualClaim?.checklist).toEqual({
      invoice: true,
      pod: true,
      boxLabels: false,
    });
  });

  it("propagates SpApiError cleanly instead of returning demo data", async () => {
    const client = {
      request: async () => {
        throw new SpApiError(429, [{ code: "QuotaExceeded", message: "Too many requests" }], "req-429");
      },
    } as unknown as SpApiClient;

    const service = new FbaShipmentsService(client, [ES], makeInMemoryClaimsStore());
    await expect(service.getShipmentsDashboard()).rejects.toBeInstanceOf(SpApiError);
  });
});

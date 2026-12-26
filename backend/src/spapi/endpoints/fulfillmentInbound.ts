import type { SpApiClient } from "../client";

export type InboundShipmentStatus =
  | "WORKING"
  | "READY_TO_SHIP"
  | "SHIPPED"
  | "RECEIVING"
  | "CANCELLED"
  | "DELETED"
  | "CLOSED"
  | "ERROR"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "CHECKED_IN";

export const ALL_INBOUND_SHIPMENT_STATUSES: readonly InboundShipmentStatus[] = [
  "WORKING",
  "READY_TO_SHIP",
  "SHIPPED",
  "RECEIVING",
  "CANCELLED",
  "CLOSED",
  "ERROR",
  "IN_TRANSIT",
  "DELIVERED",
  "CHECKED_IN",
];

export interface InboundShipmentInfo {
  ShipmentId: string;
  ShipmentName?: string;
  DestinationFulfillmentCenterId?: string;
  ShipmentStatus?: InboundShipmentStatus | string;
  LabelPrepType?: string;
  AreCasesRequired?: boolean;
  BoxContentsSource?: string;
  EstimatedBoxContentsFee?: {
    TotalUnits?: number;
    FeePerUnit?: { CurrencyCode?: string; Value?: number };
    TotalFee?: { CurrencyCode?: string; Value?: number };
  };
  /** ShipFromAddress is intentionally omitted from domain outputs per Amazon DPP. */
  ShipFromAddress?: unknown;
}

export interface InboundPrepDetail {
  PrepInstruction?: string;
  PrepOwner?: string;
}

export interface InboundShipmentItem {
  ShipmentId?: string;
  SellerSKU: string;
  FulfillmentNetworkSKU?: string;
  QuantityShipped?: number;
  QuantityReceived?: number;
  QuantityInCase?: number;
  PrepDetailsList?: InboundPrepDetail[];
  ReleaseDate?: string;
}

export interface GetShipmentsResponse {
  payload?: {
    ShipmentData?: InboundShipmentInfo[];
    NextToken?: string;
  };
}

export interface GetShipmentItemsResponse {
  payload?: {
    ItemData?: InboundShipmentItem[];
    NextToken?: string;
  };
}

export interface GetShipmentsParams {
  marketplaceId: string;
  queryType?: "SHIPMENT" | "DATE_RANGE" | "NEXT_TOKEN";
  statusList?: readonly string[];
  shipmentIdList?: readonly string[];
  lastUpdatedAfter?: string;
  lastUpdatedBefore?: string;
  nextToken?: string;
}

export interface GetShipmentItemsParams {
  marketplaceId: string;
  queryType?: "DATE_RANGE" | "NEXT_TOKEN";
  lastUpdatedAfter?: string;
  lastUpdatedBefore?: string;
  nextToken?: string;
}

/**
 * GET /fba/inbound/v0/shipments (Fulfillment Inbound API v0).
 * Note: DATE_RANGE requires ShipmentStatusList; NEXT_TOKEN only accepts QueryType, NextToken and MarketplaceId.
 */
export async function getShipments(
  client: SpApiClient,
  params: GetShipmentsParams
): Promise<GetShipmentsResponse> {
  if (params.nextToken) {
    return client.request<GetShipmentsResponse>({
      method: "GET",
      path: "/fba/inbound/v0/shipments",
      query: {
        QueryType: "NEXT_TOKEN",
        NextToken: params.nextToken,
        MarketplaceId: params.marketplaceId,
      },
      rateLimitKey: "fulfillmentInbound.getShipments",
    });
  }

  const queryType = params.queryType ?? (params.shipmentIdList?.length ? "SHIPMENT" : "DATE_RANGE");
  const statusList =
    params.statusList && params.statusList.length > 0
      ? params.statusList
      : params.shipmentIdList?.length
        ? undefined
        : ALL_INBOUND_SHIPMENT_STATUSES;

  return client.request<GetShipmentsResponse>({
    method: "GET",
    path: "/fba/inbound/v0/shipments",
    query: {
      QueryType: queryType,
      MarketplaceId: params.marketplaceId,
      ShipmentStatusList: statusList?.join(","),
      ShipmentIdList: params.shipmentIdList?.join(","),
      LastUpdatedAfter: params.lastUpdatedAfter,
      LastUpdatedBefore: params.lastUpdatedBefore,
    },
    rateLimitKey: "fulfillmentInbound.getShipments",
  });
}

/**
 * GET /fba/inbound/v0/shipmentItems (bulk DATE_RANGE or NEXT_TOKEN).
 */
export async function getShipmentItems(
  client: SpApiClient,
  params: GetShipmentItemsParams
): Promise<GetShipmentItemsResponse> {
  if (params.nextToken) {
    return client.request<GetShipmentItemsResponse>({
      method: "GET",
      path: "/fba/inbound/v0/shipmentItems",
      query: {
        QueryType: "NEXT_TOKEN",
        NextToken: params.nextToken,
        MarketplaceId: params.marketplaceId,
      },
      rateLimitKey: "fulfillmentInbound.getShipmentItems",
    });
  }

  return client.request<GetShipmentItemsResponse>({
    method: "GET",
    path: "/fba/inbound/v0/shipmentItems",
    query: {
      QueryType: params.queryType ?? "DATE_RANGE",
      MarketplaceId: params.marketplaceId,
      LastUpdatedAfter: params.lastUpdatedAfter,
      LastUpdatedBefore: params.lastUpdatedBefore,
    },
    rateLimitKey: "fulfillmentInbound.getShipmentItems",
  });
}

/**
 * GET /fba/inbound/v0/shipments/{shipmentId}/items.
 */
export async function getShipmentItemsByShipmentId(
  client: SpApiClient,
  params: { shipmentId: string; marketplaceId: string; nextToken?: string }
): Promise<GetShipmentItemsResponse> {
  return client.request<GetShipmentItemsResponse>({
    method: "GET",
    path: `/fba/inbound/v0/shipments/${encodeURIComponent(params.shipmentId)}/items`,
    query: {
      MarketplaceId: params.marketplaceId,
      NextToken: params.nextToken,
    },
    rateLimitKey: "fulfillmentInbound.getShipmentItemsByShipmentId",
  });
}

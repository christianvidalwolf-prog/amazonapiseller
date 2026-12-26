import type { SpApiClient } from "../client";

export interface OrdersResponse {
  payload: {
    Orders: Array<Record<string, unknown>>;
    NextToken?: string;
  };
}

/** GET /orders/v0/orders — recent-orders quick lookup (Orders API). */
export async function getOrders(
  client: SpApiClient,
  params: { marketplaceIds: string[]; createdAfter: string; nextToken?: string }
): Promise<OrdersResponse> {
  return client.request<OrdersResponse>({
    method: "GET",
    path: "/orders/v0/orders",
    query: {
      MarketplaceIds: params.marketplaceIds.join(","),
      CreatedAfter: params.createdAfter,
      NextToken: params.nextToken,
    },
    rateLimitKey: "orders.getOrders",
  });
}

export interface OrderSummary {
  OrderStatus: string;
  FulfillmentChannel?: "AFN" | "MFN";
  PurchaseDate?: string;
  LatestShipDate?: string;
  EarliestDeliveryDate?: string;
  LatestDeliveryDate?: string;
  OrderTotal?: { CurrencyCode: string; Amount: string };
}

export interface OrderItem {
  ASIN: string;
  SellerSKU?: string;
  Title?: string;
  QuantityOrdered: number;
  QuantityShipped?: number;
}

/** GET /orders/v0/orders/{orderId} — the response also carries buyer data; callers must not store or forward it. */
export async function getOrder(client: SpApiClient, orderId: string): Promise<{ payload: OrderSummary }> {
  return client.request({ method: "GET", path: `/orders/v0/orders/${encodeURIComponent(orderId)}`, rateLimitKey: "orders.getOrder" });
}

/** GET /orders/v0/orders/{orderId}/orderItems */
export async function getOrderItems(client: SpApiClient, orderId: string): Promise<{ payload: { OrderItems: OrderItem[] } }> {
  return client.request({ method: "GET", path: `/orders/v0/orders/${encodeURIComponent(orderId)}/orderItems`, rateLimitKey: "orders.getOrderItems" });
}

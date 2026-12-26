// Server-side only. Order facts from Amazon, leaving out everything about the buyer.
import { SpApiClient } from "../../../backend/src/spapi/client";
import { getOrder, getOrderItems } from "../../../backend/src/spapi/endpoints/orders";

export interface OrderFacts {
  orderId: string;
  status: string;
  /** Amazon ships it (and handles its customer service) or we do. */
  fulfilledBy: "amazon" | "seller";
  purchasedAt: string | null;
  shipBy: string | null;
  deliverFrom: string | null;
  deliverBy: string | null;
  total: { amount: number; currency: string } | null;
  items: { sku: string; asin: string; title: string; ordered: number; shipped: number }[];
}

let client: SpApiClient | null = null;

function spApi(): SpApiClient {
  client ??= new SpApiClient({
    credentials: {
      region: "EU",
      lwaClientId: process.env.LWA_CLIENT_ID ?? "",
      lwaClientSecret: process.env.LWA_CLIENT_SECRET ?? "",
      refreshToken: process.env.SP_API_REFRESH_TOKEN ?? "",
    },
    maxRetries: 2,
    baseRetryDelayMs: 500,
  });
  return client;
}

export async function readOrder(orderId: string): Promise<OrderFacts> {
  const [{ payload: order }, { payload: lines }] = await Promise.all([getOrder(spApi(), orderId), getOrderItems(spApi(), orderId)]);
  return {
    orderId,
    status: order.OrderStatus,
    fulfilledBy: order.FulfillmentChannel === "AFN" ? "amazon" : "seller",
    purchasedAt: order.PurchaseDate ?? null,
    shipBy: order.LatestShipDate ?? null,
    deliverFrom: order.EarliestDeliveryDate ?? null,
    deliverBy: order.LatestDeliveryDate ?? null,
    total: order.OrderTotal ? { amount: Number(order.OrderTotal.Amount), currency: order.OrderTotal.CurrencyCode } : null,
    items: lines.OrderItems.map((item) => ({
      sku: item.SellerSKU ?? "",
      asin: item.ASIN,
      title: item.Title ?? "",
      ordered: item.QuantityOrdered,
      shipped: item.QuantityShipped ?? 0,
    })),
  };
}

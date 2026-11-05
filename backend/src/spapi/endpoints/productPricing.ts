import type { SpApiClient } from "../client";
import type { RateLimitConfig } from "../types";

export interface PricingResponse {
  payload: Array<Record<string, unknown>>;
}

/** GET /products/pricing/v0/price (getPricing). */
export async function getPricing(
  client: SpApiClient,
  params: { marketplaceId: string; asins?: string[]; skus?: string[]; itemType: "Asin" | "Sku" }
): Promise<PricingResponse> {
  return client.request<PricingResponse>({
    method: "GET",
    path: "/products/pricing/v0/price",
    query: {
      MarketplaceId: params.marketplaceId,
      ItemType: params.itemType,
      Asins: params.asins?.join(","),
      Skus: params.skus?.join(","),
    },
    rateLimitKey: "productPricing.getPricing",
  });
}

/** GET /products/pricing/v0/competitivePrice (getCompetitivePricing) — Buy Box signal. */
export async function getCompetitivePricing(
  client: SpApiClient,
  params: { marketplaceId: string; asins: string[]; rateLimit?: RateLimitConfig }
): Promise<PricingResponse> {
  return client.request<PricingResponse>({
    method: "GET",
    path: "/products/pricing/v0/competitivePrice",
    query: {
      MarketplaceId: params.marketplaceId,
      ItemType: "Asin",
      Asins: params.asins.join(","),
      CustomerType: "Consumer",
    },
    rateLimitKey: "productPricing.getCompetitivePricing",
    rateLimit: params.rateLimit,
  });
}

export interface ItemOffersBatchRequest {
  asin: string;
  itemCondition?: "New" | "Used" | "Collectible" | "Refurbished" | "Club";
}

export interface ItemOffersBatchResponse {
  responses: Array<{
    status?: { statusCode?: number; reasonPhrase?: string };
    body?: {
      payload?: Record<string, unknown>;
      errors?: Array<{ code: string; message: string }>;
    };
  }>;
}

/**
 * POST /batches/products/pricing/v0/itemOffers — hasta 20 ASINs por llamada.
 * Devuelve las ofertas de cada ASIN (incluidos los vendedores ajenos), que es la
 * única forma barata de saber quién más está colgado de un listing propio.
 */
export async function getItemOffersBatch(
  client: SpApiClient,
  params: { marketplaceId: string; requests: ItemOffersBatchRequest[]; rateLimit?: RateLimitConfig }
): Promise<ItemOffersBatchResponse> {
  if (params.requests.length === 0 || params.requests.length > 20) {
    throw new Error("getItemOffersBatch admite entre 1 y 20 ASINs por llamada");
  }
  return client.request<ItemOffersBatchResponse>({
    method: "POST",
    path: "/batches/products/pricing/v0/itemOffers",
    body: {
      requests: params.requests.map((r) => ({
        uri: `/products/pricing/v0/items/${encodeURIComponent(r.asin)}/offers`,
        method: "GET",
        MarketplaceId: params.marketplaceId,
        ItemCondition: r.itemCondition ?? "New",
        CustomerType: "Consumer",
      })),
    },
    rateLimitKey: "productPricing.getItemOffersBatch",
    rateLimit: params.rateLimit,
  });
}

/** GET /products/pricing/v0/items/{asin}/offers — Desglose de competidores y ofertas. */
export async function getItemOffers(
  client: SpApiClient,
  params: { marketplaceId: string; asin: string; itemCondition?: "New" | "Used" | "Collectible" | "Refurbished" | "Club" }
): Promise<{ payload: Record<string, unknown> }> {
  return client.request<{ payload: Record<string, unknown> }>({
    method: "GET",
    path: `/products/pricing/v0/items/${encodeURIComponent(params.asin)}/offers`,
    query: {
      MarketplaceId: params.marketplaceId,
      ItemCondition: params.itemCondition ?? "New",
      CustomerType: "Consumer",
    },
    rateLimitKey: "productPricing.getItemOffers",
  });
}

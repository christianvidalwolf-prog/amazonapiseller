import type { SpApiClient } from "../client";

export interface ListingsItemIssue {
  code: string;
  message: string;
  severity: "ERROR" | "WARNING" | "INFO";
  attributeNames?: string[];
}

export interface ListingsItemSubmissionResponse {
  sku: string;
  status: "ACCEPTED" | "INVALID" | "VALID";
  submissionId: string;
  issues?: ListingsItemIssue[];
}

export interface ListingsItemPayload {
  productType: string;
  requirements?: "LISTING" | "LISTING_PRODUCT_ONLY" | "LISTING_OFFER_ONLY";
  attributes: Record<string, unknown>;
}

export interface ListingsItemParams {
  sellerId: string;
  sku: string;
  marketplaceIds: string[];
  /**
   * Compatibilidad con llamadores antiguos que pasan el modo dentro de params
   * (`putListingsItem(client, {...params, mode: "VALIDATION_PREVIEW"}, payload)`).
   * Preferir previewListingsItem() o el `options.mode` de patchListingsItem().
   */
  mode?: "VALIDATION_PREVIEW";
}

/**
 * PUT .../listings/2021-08-01/items/{sellerId}/{sku}?mode=VALIDATION_PREVIEW
 * Validates attributes against the product type schema WITHOUT publishing.
 * Always call this before putListingsItem/patchListingsItem in the flow.
 */
export async function previewListingsItem(
  client: SpApiClient,
  params: ListingsItemParams,
  payload: ListingsItemPayload
): Promise<ListingsItemSubmissionResponse> {
  return client.request<ListingsItemSubmissionResponse>({
    method: "PUT",
    path: `/listings/2021-08-01/items/${params.sellerId}/${encodeURIComponent(params.sku)}`,
    query: { marketplaceIds: params.marketplaceIds.join(","), mode: "VALIDATION_PREVIEW" },
    // (previewListingsItem: el modo va fijo; params.mode se ignora aquí)
    body: payload,
    rateLimitKey: "listingsItems.previewListingsItem",
  });
}

/**
 * PUT .../listings/2021-08-01/items/{sellerId}/{sku}
 * Full create/replace of a listing item.
 */
export async function putListingsItem(
  client: SpApiClient,
  params: ListingsItemParams,
  payload: ListingsItemPayload
): Promise<ListingsItemSubmissionResponse> {
  return client.request<ListingsItemSubmissionResponse>({
    method: "PUT",
    path: `/listings/2021-08-01/items/${params.sellerId}/${encodeURIComponent(params.sku)}`,
    query: {
      marketplaceIds: params.marketplaceIds.join(","),
      ...(params.mode ? { mode: params.mode } : {}),
    },
    body: payload,
    rateLimitKey: "listingsItems.putListingsItem",
  });
}

export interface ListingsItemPatch {
  productType: string;
  patches: Array<{
    op: "add" | "replace" | "delete";
    path: string; // JSON Pointer, e.g. "/attributes/list_price"
    value?: unknown[];
  }>;
}

/**
 * PATCH .../listings/2021-08-01/items/{sellerId}/{sku}
 * Partial update (JSON Patch) of a listing item — cheaper than a full put
 * when only a few attributes (price, quantity, images) change.
 */
export async function patchListingsItem(
  client: SpApiClient,
  params: ListingsItemParams,
  payload: ListingsItemPatch,
  options: { mode?: "VALIDATION_PREVIEW" } = {}
): Promise<ListingsItemSubmissionResponse> {
  return client.request<ListingsItemSubmissionResponse>({
    method: "PATCH",
    path: `/listings/2021-08-01/items/${params.sellerId}/${encodeURIComponent(params.sku)}`,
    query: {
      marketplaceIds: params.marketplaceIds.join(","),
      ...((options.mode ?? params.mode) ? { mode: options.mode ?? params.mode } : {}),
    },
    body: payload,
    rateLimitKey: "listingsItems.patchListingsItem",
  });
}

/** GET .../listings/2021-08-01/items/{sellerId}/{sku} */
export async function getListingsItem(
  client: SpApiClient,
  params: ListingsItemParams & { includedData?: string[]; issueLocale?: string }
): Promise<Record<string, unknown>> {
  return client.request<Record<string, unknown>>({
    method: "GET",
    path: `/listings/2021-08-01/items/${params.sellerId}/${encodeURIComponent(params.sku)}`,
    query: {
      marketplaceIds: params.marketplaceIds.join(","),
      includedData: (params.includedData ?? ["summaries", "attributes", "issues"]).join(","),
      issueLocale: params.issueLocale,
    },
    rateLimitKey: "listingsItems.getListingsItem",
  });
}

/**
 * DELETE .../listings/2021-08-01/items/{sellerId}/{sku}
 * Deletes the seller's offer (SKU) in the given marketplace. The ASIN and its
 * detail page stay in the catalog, so the offer can be recreated later.
 */
export async function deleteListingsItem(
  client: SpApiClient,
  params: ListingsItemParams
): Promise<ListingsItemSubmissionResponse> {
  return client.request<ListingsItemSubmissionResponse>({
    method: "DELETE",
    path: `/listings/2021-08-01/items/${params.sellerId}/${encodeURIComponent(params.sku)}`,
    query: { marketplaceIds: params.marketplaceIds.join(",") },
    rateLimitKey: "listingsItems.deleteListingsItem",
  });
}

export interface ListingsSearchSummary {
  marketplaceId?: string;
  asin?: string;
  productType?: string;
  itemName?: string;
  status?: string[];
  mainImage?: { link?: string };
  createdDate?: string;
  lastUpdatedDate?: string;
}

/** One attribute entry of a listing (e.g. bullet_point) as returned by includedData=attributes. */
export interface ListingsSearchAttributeValue {
  marketplace_id?: string;
  language_tag?: string;
  value?: unknown;
  [key: string]: unknown;
}

export interface ListingsSearchItem {
  sku: string;
  summaries?: ListingsSearchSummary[];
  attributes?: Record<string, ListingsSearchAttributeValue[] | unknown>;
  issues?: Array<ListingsItemIssue & { categories?: string[] }>;
  offers?: unknown[];
  fulfillmentAvailability?: unknown[];
}

export interface ListingsSearchPage {
  items?: ListingsSearchItem[];
  numberOfResults?: number;
  pagination?: { nextToken?: string };
}

/**
 * GET .../listings/2021-08-01/items/{sellerId}
 * One page of the seller's listings in a marketplace; withIssueSeverity filters to listings with issues.
 */
export async function searchListingsItems(
  client: SpApiClient,
  params: {
    sellerId: string;
    marketplaceId: string;
    includedData?: string[];
    withIssueSeverity?: string;
    pageToken?: string;
    pageSize?: number;
    /** Filtra por una lista de SKUs/ASINs/EANs (máx. 20 por llamada). Sin esto, la API pagina el catálogo entero. */
    identifiers?: string[];
    identifiersType?: "SKU" | "ASIN" | "UPC" | "EAN";
  }
): Promise<ListingsSearchPage> {
  const pageSize = Math.min(Math.max(params.pageSize ?? 20, 1), 20);
  return client.request<ListingsSearchPage>({
    method: "GET",
    path: `/listings/2021-08-01/items/${params.sellerId}`,
    query: {
      marketplaceIds: params.marketplaceId,
      includedData: (params.includedData ?? ["summaries"]).join(","),
      pageSize: String(pageSize),
      ...(params.withIssueSeverity ? { withIssueSeverity: params.withIssueSeverity } : {}),
      ...(params.pageToken ? { pageToken: params.pageToken } : {}),
      ...(params.identifiers?.length
        ? { identifiers: params.identifiers.join(","), identifiersType: params.identifiersType ?? "SKU" }
        : {}),
    },
    rateLimitKey: "listingsItems.searchListingsItems",
  });
}

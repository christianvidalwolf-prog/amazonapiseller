import path from "node:path";
import * as Sentry from "@sentry/node";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { AdsApiClient } from "./ads/adsClient";
import { env } from "./config/env";
import { prisma } from "./db/client";
import { AccountHealthController } from "./modules/account-health/account-health.controller";
import { buildAccountHealthRouter } from "./modules/account-health/account-health.routes";
import { AccountHealthService } from "./modules/account-health/account-health.service";
import { createFileAdsReportStore, createSupabaseAdsReportStore } from "./modules/advertising/adsReports.store";
import { AdvertisingController } from "./modules/advertising/advertising.controller";
import { buildAdvertisingRouter } from "./modules/advertising/advertising.routes";
import { AdvertisingService } from "./modules/advertising/advertising.service";
import { NegativesService } from "./modules/advertising/negatives.service";
import { buildBrandAnalyticsRouter } from "./modules/brand-analytics/brand-analytics.routes";
import { SearchFunnelController } from "./modules/brand-analytics/searchFunnel.controller";
import { createPrismaSearchQueryMetricsRepository } from "./modules/brand-analytics/searchFunnel.repository";
import { SearchFunnelService } from "./modules/brand-analytics/searchFunnel.service";
import { createSupabaseSearchQueryMetricsRepository } from "./modules/brand-analytics/searchFunnel.supabaseRepository";
import { BsrController } from "./modules/bsr/bsr.controller";
import { buildBsrRouter } from "./modules/bsr/bsr.routes";
import { BsrService } from "./modules/bsr/bsr.service";
import { FbaShipmentsController } from "./modules/fba-shipments/fbaShipments.controller";
import { buildFbaShipmentsRouter } from "./modules/fba-shipments/fbaShipments.routes";
import { FbaShipmentsService } from "./modules/fba-shipments/fbaShipments.service";
import {
  createFileFbaShipmentClaimsStore,
  createSupabaseFbaShipmentClaimsStore,
} from "./modules/fba-shipments/fbaShipments.store";
import { FinanceController } from "./modules/finance/finance.controller";
import { buildFinanceRouter } from "./modules/finance/finance.routes";
import { FinanceService } from "./modules/finance/finance.service";
import { InventoryController } from "./modules/inventory/inventory.controller";
import { buildInventoryRouter } from "./modules/inventory/inventory.routes";
import { InventoryService } from "./modules/inventory/inventory.service";
import { ListingsController } from "./modules/listings/listings.controller";
import { createPrismaListingSubmissionRepository } from "./modules/listings/listings.repository";
import { buildListingsRouter } from "./modules/listings/listings.routes";
import { ListingsService } from "./modules/listings/listings.service";
import { PricingController } from "./modules/pricing/pricing.controller";
import { buildPricingRouter } from "./modules/pricing/pricing.routes";
import { PricingService } from "./modules/pricing/pricing.service";
import { SalesController } from "./modules/sales/sales.controller";
import { buildSalesRouter } from "./modules/sales/sales.routes";
import { SalesService } from "./modules/sales/sales.service";
import { SalesForecastService } from "./modules/sales/salesForecast.service";
import { SyncController } from "./modules/sync/sync.controller";
import { buildSyncRouter } from "./modules/sync/sync.routes";
import { SyncService } from "./modules/sync/sync.service";
import { SpApiClient } from "./spapi/client";

export function buildApp(): Express {
  const app = express();
  app.use(express.json());

  // CORS middleware for frontend (http://localhost:3000)
  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    if (req.method === "OPTIONS") {
      res.sendStatus(200);
      return;
    }
    next();
  });

  const spApiClient = new SpApiClient({ credentials: env.spApi });

  const listingsService = new ListingsService(
    spApiClient,
    { sellerId: env.sellerId, marketplaceIds: env.marketplaceIds },
    createPrismaListingSubmissionRepository(prisma)
  );
  const listingsController = new ListingsController(listingsService);

  app.use("/api/listings", buildListingsRouter(listingsController));

  const inventoryService = new InventoryService(spApiClient, env.marketplaceIds, env.sellerId);
  const inventoryController = new InventoryController(inventoryService);
  app.use("/api/inventory", buildInventoryRouter(inventoryController));

  const fbaClaimsStore =
    env.supabase.url && env.supabase.serviceRoleKey
      ? createSupabaseFbaShipmentClaimsStore(env.supabase.url, env.supabase.serviceRoleKey)
      : createFileFbaShipmentClaimsStore(path.resolve(process.cwd(), "data/fba-shipments-claims.json"));
  const fbaShipmentsService = new FbaShipmentsService(spApiClient, env.marketplaceIds, fbaClaimsStore);
  const fbaShipmentsController = new FbaShipmentsController(fbaShipmentsService);
  app.use("/api/fba-shipments", buildFbaShipmentsRouter(fbaShipmentsController));

  const salesService = new SalesService(spApiClient, env.marketplaceIds);
  const salesController = new SalesController(salesService, new SalesForecastService(salesService));
  app.use("/api/sales", buildSalesRouter(salesController));

  const financeService = new FinanceService(spApiClient, prisma, env.sellerId);
  const financeController = new FinanceController(financeService);
  app.use("/api/finance", buildFinanceRouter(financeController));

  const syncService = new SyncService();
  const syncController = new SyncController(syncService);
  app.use("/api/sync", buildSyncRouter(syncController));

  const pricingService = new PricingService(spApiClient, env.marketplaceIds[0], env.sellerId);
  const pricingController = new PricingController(pricingService);
  app.use("/api/pricing", buildPricingRouter(pricingController));

  const accountHealthService = new AccountHealthService(spApiClient, env.marketplaceIds);
  const accountHealthController = new AccountHealthController(accountHealthService);
  app.use("/api/account-health", buildAccountHealthRouter(accountHealthController));

  const adsApiClient = new AdsApiClient({
    lwaClientId: env.adsApi.lwaClientId,
    lwaClientSecret: env.adsApi.lwaClientSecret,
    refreshToken: env.adsApi.refreshToken,
    profileId: env.adsApi.profileId,
    region: env.adsApi.region,
  });
  const adsReportStore =
    env.supabase.url && env.supabase.serviceRoleKey
      ? createSupabaseAdsReportStore(env.supabase.url, env.supabase.serviceRoleKey)
      : createFileAdsReportStore(path.resolve(process.cwd(), "data/ads-reports"));
  const advertisingService = new AdvertisingService(
    adsApiClient,
    env.marketplaceIds[0],
    env.adsApi.profileId || undefined,
    {
      reports: adsReportStore,
      storeSales: async (start, end, channel) => {
        const summary = await salesService.getSalesSummary(`${start}T00:00:00Z`, `${end}T23:59:59Z`);
        return summary.byChannel.find((c) => c.channel === channel)?.revenue ?? null;
      },
    }
  );
  const advertisingController = new AdvertisingController(advertisingService, new NegativesService(advertisingService, adsReportStore));
  app.use("/api/advertising", buildAdvertisingRouter(advertisingController));

  const bsrService = new BsrService(spApiClient, env.marketplaceIds[0]);
  const bsrController = new BsrController(bsrService);
  app.use("/api/bsr", buildBsrRouter(bsrController));

  // Supabase is the store every environment reaches (nightly workflow, local, hosted); Prisma is the fallback without it.
  const searchFunnelService = new SearchFunnelService(
    spApiClient,
    { marketplaceId: env.marketplaceIds[0], ...env.brandAnalytics },
    env.supabase.url && env.supabase.serviceRoleKey
      ? createSupabaseSearchQueryMetricsRepository(env.supabase.url, env.supabase.serviceRoleKey)
      : createPrismaSearchQueryMetricsRepository(prisma, env.sellerId)
  );
  app.use("/api/brand-analytics", buildBrandAnalyticsRouter(new SearchFunnelController(searchFunnelService)));

  app.get("/healthz", (_req, res) => res.json({ status: "ok" }));

  // Other modules (pricing, finance, account-health) mount their routers
  // here once implemented — see src/modules/<name>/README.md.

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    Sentry.captureException(error);
    // eslint-disable-next-line no-console
    console.error(error);
    res.status(500).json({ error: "internal_error" });
  });

  return app;
}

import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import type { FbaShipmentsController } from "./fbaShipments.controller";

export function buildFbaShipmentsRouter(controller: FbaShipmentsController): Router {
  const router = Router();
  router.get("/", asyncHandler(controller.getDashboard));
  router.post("/sync", asyncHandler(controller.sync));
  router.get("/:shipmentId", asyncHandler(controller.getDetail));
  router.patch("/:shipmentId/claim", asyncHandler(controller.updateClaim));
  return router;
}

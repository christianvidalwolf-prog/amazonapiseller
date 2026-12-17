import type { Request, Response } from "express";
import { SpApiError } from "../../spapi/types";
import type { FbaShipmentsService } from "./fbaShipments.service";
import { ALLOWED_MANUAL_CLAIM_STATUSES, type FbaManualClaimStatus, type FbaShipmentClaimPatch } from "./fbaShipments.types";

function sendSpApiOrThrow(res: Response, err: unknown): void {
  if (err instanceof SpApiError) {
    res.status(err.statusCode).json({
      error: "sp_api_error",
      message: err.message,
      requestId: err.requestId,
      isThrottled: err.isThrottled,
    });
    return;
  }
  throw err;
}

export class FbaShipmentsController {
  constructor(private readonly service: FbaShipmentsService) {}

  getDashboard = async (req: Request, res: Response): Promise<void> => {
    try {
      const days = typeof req.query.days === "string" ? Number(req.query.days) : 365;
      const refresh = req.query.refresh === "true";
      const status = typeof req.query.status === "string" ? req.query.status : undefined;
      const claimStatus = typeof req.query.claimStatus === "string" ? req.query.claimStatus : undefined;
      const onlyDiscrepancies = req.query.onlyDiscrepancies === "true";
      const search = typeof req.query.search === "string" ? req.query.search : undefined;

      const data = await this.service.getShipmentsDashboard({
        days,
        refresh,
        status,
        claimStatus,
        onlyDiscrepancies,
        search,
      });
      res.json(data);
    } catch (err) {
      sendSpApiOrThrow(res, err);
    }
  };

  getDetail = async (req: Request, res: Response): Promise<void> => {
    try {
      const shipmentId = req.params.shipmentId?.trim();
      if (!shipmentId) {
        res.status(400).json({ error: "invalid_shipment_id", message: "shipmentId es obligatorio" });
        return;
      }
      const shipment = await this.service.getShipmentDetail(shipmentId);
      if (!shipment) {
        res.status(404).json({ error: "not_found", message: `Envío ${shipmentId} no encontrado` });
        return;
      }
      res.json(shipment);
    } catch (err) {
      sendSpApiOrThrow(res, err);
    }
  };

  sync = async (req: Request, res: Response): Promise<void> => {
    try {
      const days = typeof req.body?.days === "number" ? req.body.days : 365;
      const data = await this.service.getShipmentsDashboard({ days, refresh: true });
      res.json(data);
    } catch (err) {
      sendSpApiOrThrow(res, err);
    }
  };

  updateClaim = async (req: Request, res: Response): Promise<void> => {
    const shipmentId = req.params.shipmentId?.trim();
    if (!shipmentId) {
      res.status(400).json({ error: "invalid_shipment_id", message: "shipmentId es obligatorio" });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const patch: FbaShipmentClaimPatch = {};

    if (body.status !== undefined) {
      if (
        typeof body.status !== "string" ||
        !ALLOWED_MANUAL_CLAIM_STATUSES.includes(body.status as FbaManualClaimStatus)
      ) {
        res.status(400).json({
          error: "invalid_status",
          message: `status debe ser uno de: ${ALLOWED_MANUAL_CLAIM_STATUSES.join(", ")}`,
        });
        return;
      }
      patch.status = body.status as FbaManualClaimStatus;
    }

    if (body.caseId !== undefined) {
      if (typeof body.caseId !== "string") {
        res.status(400).json({ error: "invalid_case_id", message: "caseId debe ser string" });
        return;
      }
      patch.caseId = body.caseId;
    }

    if (body.notes !== undefined) {
      if (typeof body.notes !== "string") {
        res.status(400).json({ error: "invalid_notes", message: "notes debe ser string" });
        return;
      }
      patch.notes = body.notes;
    }

    if (body.reimbursedAmountManual !== undefined) {
      if (body.reimbursedAmountManual !== null && typeof body.reimbursedAmountManual !== "number") {
        res.status(400).json({
          error: "invalid_reimbursed_amount",
          message: "reimbursedAmountManual debe ser número o null",
        });
        return;
      }
      patch.reimbursedAmountManual = body.reimbursedAmountManual;
    }

    if (body.checklist !== undefined) {
      if (typeof body.checklist !== "object" || body.checklist === null) {
        res.status(400).json({ error: "invalid_checklist", message: "checklist debe ser un objeto" });
        return;
      }
      const cl = body.checklist as Record<string, unknown>;
      patch.checklist = {
        ...(typeof cl.invoice === "boolean" ? { invoice: cl.invoice } : {}),
        ...(typeof cl.pod === "boolean" ? { pod: cl.pod } : {}),
        ...(typeof cl.boxLabels === "boolean" ? { boxLabels: cl.boxLabels } : {}),
      };
    }

    const claim = await this.service.updateClaim(shipmentId, patch);
    res.json({ shipmentId, claim });
  };
}

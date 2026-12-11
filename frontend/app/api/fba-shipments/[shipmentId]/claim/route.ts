import { type NextRequest, NextResponse } from "next/server";
import {
  ALLOWED_MANUAL_CLAIM_STATUSES,
  type FbaClaimChecklist,
  type FbaManualClaimStatus,
  type FbaShipmentClaimPatch,
  type FbaShipmentClaimRecord,
} from "@/lib/fbaShipments";
import { isSupabaseConfigured, readSnapshot, writeSnapshot } from "@/lib/snapshots";

export const dynamic = "force-dynamic";

const CLAIMS_KEY = "fba-shipments:claims";

const DEFAULT_CHECKLIST: FbaClaimChecklist = {
  invoice: false,
  pod: false,
  boxLabels: false,
};

function validatePatch(raw: unknown): { patch?: FbaShipmentClaimPatch; error?: string } {
  if (!raw || typeof raw !== "object") {
    return { error: "Cuerpo JSON inválido" };
  }
  const body = raw as Record<string, unknown>;
  const patch: FbaShipmentClaimPatch = {};

  if (body.status !== undefined) {
    if (
      typeof body.status !== "string" ||
      !ALLOWED_MANUAL_CLAIM_STATUSES.includes(body.status as FbaManualClaimStatus)
    ) {
      return {
        error: `status debe ser uno de: ${ALLOWED_MANUAL_CLAIM_STATUSES.join(", ")}`,
      };
    }
    patch.status = body.status as FbaManualClaimStatus;
  }

  if (body.caseId !== undefined) {
    if (typeof body.caseId !== "string") return { error: "caseId debe ser texto" };
    patch.caseId = body.caseId;
  }

  if (body.notes !== undefined) {
    if (typeof body.notes !== "string") return { error: "notes debe ser texto" };
    patch.notes = body.notes;
  }

  if (body.reimbursedAmountManual !== undefined) {
    if (body.reimbursedAmountManual !== null && typeof body.reimbursedAmountManual !== "number") {
      return { error: "reimbursedAmountManual debe ser número o null" };
    }
    patch.reimbursedAmountManual = body.reimbursedAmountManual;
  }

  if (body.checklist !== undefined) {
    if (!body.checklist || typeof body.checklist !== "object") {
      return { error: "checklist debe ser un objeto" };
    }
    const cl = body.checklist as Record<string, unknown>;
    patch.checklist = {
      ...(typeof cl.invoice === "boolean" ? { invoice: cl.invoice } : {}),
      ...(typeof cl.pod === "boolean" ? { pod: cl.pod } : {}),
      ...(typeof cl.boxLabels === "boolean" ? { boxLabels: cl.boxLabels } : {}),
    };
  }

  return { patch };
}

export async function PATCH(
  req: NextRequest,
  context: { params: { shipmentId: string } }
) {
  const shipmentId = context.params.shipmentId?.trim();
  if (!shipmentId) {
    return NextResponse.json({ error: "invalid_shipment_id", message: "shipmentId es obligatorio" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json", message: "JSON inválido" }, { status: 400 });
  }

  const { patch, error } = validatePatch(body);
  if (!patch || error) {
    return NextResponse.json({ error: "validation_error", message: error }, { status: 400 });
  }

  if (isSupabaseConfigured()) {
    try {
      const existingRow = await readSnapshot(CLAIMS_KEY);
      const allClaims: Record<string, FbaShipmentClaimRecord> =
        existingRow?.data && typeof existingRow.data === "object"
          ? { ...(existingRow.data as Record<string, FbaShipmentClaimRecord>) }
          : {};

      const prev = allClaims[shipmentId];
      const nowIso = new Date().toISOString();
      const nextStatus: FbaManualClaimStatus = patch.status ?? prev?.status ?? "DETECTED";
      let openedAt = prev?.openedAt ?? null;
      if (nextStatus === "CASE_OPENED" && !openedAt) {
        openedAt = nowIso;
      }

      const updated: FbaShipmentClaimRecord = {
        shipmentId,
        status: nextStatus,
        caseId: patch.caseId !== undefined ? patch.caseId.trim() : prev?.caseId ?? "",
        notes: patch.notes !== undefined ? patch.notes : prev?.notes ?? "",
        checklist: {
          ...(prev?.checklist ?? DEFAULT_CHECKLIST),
          ...(patch.checklist ?? {}),
        },
        reimbursedAmountManual:
          patch.reimbursedAmountManual !== undefined
            ? patch.reimbursedAmountManual
            : prev?.reimbursedAmountManual ?? null,
        openedAt,
        updatedAt: nowIso,
      };

      allClaims[shipmentId] = updated;
      await writeSnapshot(CLAIMS_KEY, allClaims);
      return NextResponse.json({ shipmentId, claim: updated });
    } catch (err) {
      return NextResponse.json(
        {
          error: "supabase_write_error",
          message: err instanceof Error ? err.message : String(err),
        },
        { status: 503 }
      );
    }
  }

  const backendUrl =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    (process.env.NODE_ENV !== "production" ? "http://localhost:4000" : "");

  if (backendUrl) {
    try {
      const res = await fetch(
        `${backendUrl}/api/fba-shipments/${encodeURIComponent(shipmentId)}/claim`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
          cache: "no-store",
        }
      );
      const data = await res.json().catch(() => ({}));
      return NextResponse.json(data, { status: res.status });
    } catch (err) {
      return NextResponse.json(
        {
          error: "backend_unreachable",
          message: err instanceof Error ? err.message : String(err),
        },
        { status: 503 }
      );
    }
  }

  return NextResponse.json(
    {
      error: "storage_not_configured",
      message: "Ni Supabase ni el backend local están configurados para guardar reclamaciones.",
    },
    { status: 503 }
  );
}

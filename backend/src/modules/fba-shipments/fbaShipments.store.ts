import fs from "node:fs/promises";
import path from "node:path";
import type {
  FbaClaimChecklist,
  FbaManualClaimStatus,
  FbaShipmentClaimPatch,
  FbaShipmentClaimRecord,
} from "./fbaShipments.types";

export const FBA_SHIPMENTS_CLAIMS_KEY = "fba-shipments:claims";
export const FBA_SHIPMENTS_SNAPSHOT_KEY = "fba-shipments:snapshot";

export interface FbaShipmentClaimsStore {
  loadAll(): Promise<Record<string, FbaShipmentClaimRecord>>;
  upsert(shipmentId: string, patch: FbaShipmentClaimPatch): Promise<FbaShipmentClaimRecord>;
  readSnapshot?<T>(key: string): Promise<T | null>;
}

const DEFAULT_CHECKLIST: FbaClaimChecklist = {
  invoice: false,
  pod: false,
  boxLabels: false,
};

export function applyClaimPatch(
  shipmentId: string,
  prev: FbaShipmentClaimRecord | undefined,
  patch: FbaShipmentClaimPatch,
  nowIso = new Date().toISOString()
): FbaShipmentClaimRecord {
  const nextStatus: FbaManualClaimStatus = patch.status ?? prev?.status ?? "DETECTED";
  const nextCaseId = patch.caseId !== undefined ? patch.caseId.trim() : prev?.caseId ?? "";
  const nextNotes = patch.notes !== undefined ? patch.notes : prev?.notes ?? "";
  const nextChecklist: FbaClaimChecklist = {
    ...(prev?.checklist ?? DEFAULT_CHECKLIST),
    ...(patch.checklist ?? {}),
  };
  const nextReimbursedManual =
    patch.reimbursedAmountManual !== undefined
      ? patch.reimbursedAmountManual
      : prev?.reimbursedAmountManual ?? null;

  let openedAt = prev?.openedAt ?? null;
  if (nextStatus === "CASE_OPENED" && !openedAt) {
    openedAt = nowIso;
  }

  return {
    shipmentId,
    status: nextStatus,
    caseId: nextCaseId,
    notes: nextNotes,
    checklist: nextChecklist,
    reimbursedAmountManual: nextReimbursedManual,
    openedAt,
    updatedAt: nowIso,
  };
}

function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim();
  const withProto = trimmed.startsWith("http://") || trimmed.startsWith("https://") ? trimmed : `https://${trimmed}`;
  return withProto.replace(/\/+$/, "");
}

export function createSupabaseFbaShipmentClaimsStore(
  supabaseUrl: string,
  serviceRoleKey: string
): FbaShipmentClaimsStore {
  const base = `${normalizeSupabaseUrl(supabaseUrl)}/rest/v1/snapshots`;
  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` };

  async function readSnapshot<T>(key: string): Promise<T | null> {
    const res = await fetch(`${base}?key=eq.${encodeURIComponent(key)}&select=data`, {
      headers,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      throw new Error(`Supabase respondió ${res.status} leyendo '${key}': ${(await res.text()).slice(0, 200)}`);
    }
    const rows = (await res.json()) as Array<{ data: T }>;
    return rows[0]?.data ?? null;
  }

  async function writeSnapshot(key: string, data: unknown): Promise<void> {
    const res = await fetch(`${base}?on_conflict=key`, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({ key, data, updated_at: new Date().toISOString() }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      throw new Error(`Supabase upsert de '${key}' falló (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }
  }

  return {
    async loadAll() {
      const data = await readSnapshot<Record<string, FbaShipmentClaimRecord>>(FBA_SHIPMENTS_CLAIMS_KEY);
      return data && typeof data === "object" ? data : {};
    },
    async upsert(shipmentId, patch) {
      const all = await this.loadAll();
      const updated = applyClaimPatch(shipmentId, all[shipmentId], patch);
      all[shipmentId] = updated;
      await writeSnapshot(FBA_SHIPMENTS_CLAIMS_KEY, all);
      return updated;
    },
    readSnapshot,
  };
}

export function createFileFbaShipmentClaimsStore(filePath: string): FbaShipmentClaimsStore {
  return {
    async loadAll() {
      try {
        const raw = await fs.readFile(filePath, "utf-8");
        const parsed = JSON.parse(raw) as Record<string, FbaShipmentClaimRecord>;
        return parsed && typeof parsed === "object" ? parsed : {};
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
        throw err;
      }
    },
    async upsert(shipmentId, patch) {
      const all = await this.loadAll();
      const updated = applyClaimPatch(shipmentId, all[shipmentId], patch);
      all[shipmentId] = updated;
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, JSON.stringify(all, null, 2), "utf-8");
      return updated;
    },
  };
}

import { type NextRequest, NextResponse } from "next/server";
import {
  type FbaShipmentClaimRecord,
  type FbaShipmentsDashboardResponse,
  mergeClaimsIntoDashboard,
} from "@/lib/fbaShipments";
import { readSnapshot } from "@/lib/snapshots";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const backendUrl =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    (process.env.NODE_ENV !== "production" ? "http://localhost:4000" : "");
  const queryString = req.nextUrl.searchParams.toString();

  if (backendUrl) {
    try {
      const target = `${backendUrl}/api/fba-shipments${queryString ? `?${queryString}` : ""}`;
      const res = await fetch(target, {
        cache: "no-store",
        signal: AbortSignal.timeout(45_000),
      });
      if (res.ok) {
        return NextResponse.json(await res.json());
      }
    } catch {
      // Fallback to Supabase snapshot when Express backend is not running
    }
  }

  try {
    const [snapshotRow, claimsRow] = await Promise.all([
      readSnapshot("fba-shipments:snapshot"),
      readSnapshot("fba-shipments:claims").catch(() => null),
    ]);

    if (!snapshotRow?.data) {
      return NextResponse.json(
        {
          error: "snapshot_not_ready",
          key: "fba-shipments:snapshot",
          message:
            "La tabla snapshots en Supabase aún no tiene 'fba-shipments:snapshot'. Ejecuta el workflow 'Sync Amazon data → Supabase' o publica el snapshot inicial.",
        },
        { status: 503 }
      );
    }

    const dashboard = snapshotRow.data as FbaShipmentsDashboardResponse;
    const claimsMap =
      claimsRow?.data && typeof claimsRow.data === "object"
        ? (claimsRow.data as Record<string, FbaShipmentClaimRecord>)
        : {};
    const merged = mergeClaimsIntoDashboard(dashboard, claimsMap);

    return NextResponse.json(merged, {
      headers: { "x-snapshot-updated-at": snapshotRow.updated_at },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        error: "supabase_error",
        message: `Error leyendo envíos FBA desde Supabase: ${message}`,
      },
      { status: 503 }
    );
  }
}

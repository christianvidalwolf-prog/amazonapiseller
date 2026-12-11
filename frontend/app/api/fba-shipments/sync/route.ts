import { type NextRequest, NextResponse } from "next/server";
import { notAvailableInProduction } from "@/lib/snapshots";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const backendUrl =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    (process.env.NODE_ENV !== "production" ? "http://localhost:4000" : "");

  if (backendUrl) {
    try {
      const body = await req.json().catch(() => ({}));
      const res = await fetch(`${backendUrl}/api/fba-shipments/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(90_000),
      });
      const data = await res.json().catch(() => ({}));
      return NextResponse.json(data, { status: res.status });
    } catch {
      // Backend not reachable; return standard production notice below
    }
  }

  return notAvailableInProduction("Sincronización en vivo con Amazon SP-API");
}

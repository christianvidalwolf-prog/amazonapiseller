import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface SnapshotMetaRow {
  key: string;
  updated_at: string;
}

interface ModuleDef {
  id: string;
  label: string;
  href: string | null;
  prefixes: string[];
  description: string;
}

const MODULES: ModuleDef[] = [
  {
    id: "sales",
    label: "Ventas y Rendimiento Multicanal",
    href: "/dashboard/sales",
    prefixes: ["sales:"],
    description: "Amazon EU, PrestaShop, Cdiscount y Temu (año, mes actual, 30d y meses)",
  },
  {
    id: "inventory",
    label: "Inventario FBA",
    href: "/dashboard/inventory",
    prefixes: ["inventory:"],
    description: "Stock disponible, reservado y en tránsito en centros FBA",
  },
  {
    id: "fba-shipments",
    label: "Envíos FBA y Discrepancias",
    href: "/dashboard/fba-shipments",
    prefixes: ["fba-shipments:"],
    description: "Envíos entrantes FBA, enviado vs. recibido y seguimiento de casos",
  },
  {
    id: "listings",
    label: "Catálogo de Productos",
    href: "/listings",
    prefixes: ["listings:"],
    description: "Listado completo de SKUs, ASINs y estados de oferta",
  },
  {
    id: "finance",
    label: "Finanzas y Reembolsos FBA",
    href: "/dashboard/finance",
    prefixes: ["finance:"],
    description: "P&L mensual/anual, gastos e incidencias de reembolsos FBA",
  },
  {
    id: "pricing",
    label: "Precios y Márgenes",
    href: "/dashboard/pricing",
    prefixes: ["pricing:", "margins:"],
    description: "Ofertas activas, Buy Box y márgenes unitarios",
  },
  {
    id: "advertising",
    label: "Publicidad (Amazon Ads)",
    href: "/dashboard/advertising",
    prefixes: ["advertising:", "ads:"],
    description: "Campañas Sponsored Products, rentabilidad y cosecha de keywords",
  },
  {
    id: "bsr",
    label: "BSR (Best Sellers Rank)",
    href: "/dashboard/bsr",
    prefixes: ["bsr:"],
    description: "Ranking por categoría e históricos diarios por ASIN",
  },
  {
    id: "brand-analytics",
    label: "Funnels de Búsqueda (SQP)",
    href: "/dashboard/search-funnel",
    prefixes: ["brand-analytics:", "sqp:"],
    description: "Search Query Performance semanal y mensual por marketplace",
  },
  {
    id: "account-health",
    label: "Salud de Cuenta",
    href: "/dashboard/account-health",
    prefixes: ["account-health:"],
    description: "ODR, ratios de rendimiento y valoraciones negativas EU",
  },
  {
    id: "rules",
    label: "Reglas Automáticas y Stock Diario",
    href: null,
    prefixes: ["rules:", "stock:", "alerts:", "costs:"],
    description: "Precios fijos, suelo FBM, réplica FBA, límites de precio y costes Sellerboard",
  },
];

function getSupabaseConfig(): { url: string; key: string } | null {
  let rawUrl = (process.env.SUPABASE_URL ?? "").trim();
  if (rawUrl && !rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
    rawUrl = `https://${rawUrl}`;
  }
  const url = rawUrl.replace(/\/+$/, "");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url || !key) return null;
  return { url, key };
}

/**
 * Newest rows and exact count of one key prefix (null = whole table). One query per prefix: Supabase returns
 * at most 1000 rows, and a BSR publish alone writes more than that, which hid every other module.
 */
async function readLatest(supabase: { url: string; key: string }, prefix: string | null): Promise<{ rows: SnapshotMetaRow[]; count: number }> {
  const filter = prefix ? `&key=like.${encodeURIComponent(`${prefix}*`)}` : "";
  const res = await fetch(`${supabase.url}/rest/v1/snapshots?select=key,updated_at&order=updated_at.desc&limit=4${filter}`, {
    headers: { apikey: supabase.key, Authorization: `Bearer ${supabase.key}`, Prefer: "count=exact" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Supabase respondió ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
  const count = Number(res.headers.get("content-range")?.split("/")[1]) || 0;
  return { rows: (await res.json()) as SnapshotMetaRow[], count };
}

export async function GET() {
  // In local dev, prefer the local Express sync worker if it is actually running.
  if (process.env.NODE_ENV !== "production") {
    const backendUrl = process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
    try {
      const res = await fetch(`${backendUrl}/api/sync/status`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      });
      if (res.ok) {
        return NextResponse.json(await res.json());
      }
    } catch {
      // Express not running locally: fall through to Supabase snapshot status
    }
  }

  const supabase = getSupabaseConfig();
  if (!supabase) {
    return NextResponse.json(
      {
        error: "not_configured",
        message: "Supabase no está configurado (faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).",
      },
      { status: 503 }
    );
  }

  try {
    const nowMs = Date.now();
    const [total, ...groups] = await Promise.all([
      readLatest(supabase, null),
      ...MODULES.map((mod) => Promise.all(mod.prefixes.map((prefix) => readLatest(supabase, prefix)))),
    ]);
    const lastSyncAt = total.rows[0]?.updated_at ?? null;

    const modules = MODULES.map((mod, index) => {
      const matched = groups[index].flatMap((group) => group.rows).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
      const latest = matched[0]?.updated_at ?? null;
      const ageHours = latest ? Math.max(0, (nowMs - Date.parse(latest)) / 3_600_000) : null;
      const health: "fresh" | "stale" | "old" | "missing" =
        ageHours === null ? "missing" : ageHours <= 24 ? "fresh" : ageHours <= 48 ? "stale" : "old";

      return {
        id: mod.id,
        label: mod.label,
        href: mod.href,
        description: mod.description,
        snapshotCount: groups[index].reduce((sum, group) => sum + group.count, 0),
        lastUpdatedAt: latest,
        ageHours: ageHours !== null ? Math.round(ageHours * 10) / 10 : null,
        health,
        sampleKeys: matched.slice(0, 4).map((r) => r.key),
      };
    });

    const freshModules = modules.filter((m) => m.health === "fresh").length;

    return NextResponse.json({
      mode: "supabase",
      checkedAt: new Date().toISOString(),
      lastSyncAt,
      totalSnapshots: total.count,
      freshModules,
      totalModules: modules.length,
      scheduleLabel: "4 ejecuciones/noche vía GitHub Actions (00:00, 02:00, 04:00 y 06:00 CET)",
      workflowsUrl: "https://github.com/christianvidalwolf-prog/amazonapiseller/actions/workflows/sync-snapshots.yml",
      modules,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "supabase_error",
        message: err instanceof Error ? err.message : String(err),
      },
      { status: 503 }
    );
  }
}

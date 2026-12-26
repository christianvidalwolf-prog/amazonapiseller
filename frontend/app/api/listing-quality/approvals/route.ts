import { isSupabaseConfigured, writeSnapshot } from "@/lib/snapshots";

export const dynamic = "force-dynamic";

const PREFIX = "rules:quality-fix:";

interface ApprovalBody {
  sku?: unknown;
  pais?: unknown;
  codigo?: unknown;
  status?: unknown;
}

function supabaseConfig(): { url: string; key: string } | null {
  const rawUrl = (process.env.SUPABASE_URL ?? "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!rawUrl || !key) return null;
  const url = (rawUrl.startsWith("http://") || rawUrl.startsWith("https://") ? rawUrl : `https://${rawUrl}`).replace(/\/+$/, "");
  return { url, key };
}

/** GET: claves aprobadas vigentes (status=approved) para pintar los botones del panel. */
export async function GET() {
  if (!isSupabaseConfigured()) return Response.json([]);
  const cfg = supabaseConfig();
  if (!cfg) return Response.json([]);
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/snapshots?key=like.${encodeURIComponent(PREFIX)}*&select=key,data&limit=1000`,
      { headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` }, cache: "no-store" },
    );
    if (!res.ok) return Response.json([], { status: 502 });
    const rows = (await res.json()) as Array<{ key: string; data: { status?: string } }>;
    return Response.json(rows.filter((r) => r.data?.status === "approved").map((r) => r.key));
  } catch {
    return Response.json([], { status: 502 });
  }
}

/** POST: aprueba o retira un arreglo. El agente lo aplica en su corrida de arreglos. */
export async function POST(req: Request) {
  let body: ApprovalBody;
  try {
    body = (await req.json()) as ApprovalBody;
  } catch {
    return Response.json({ error: "JSON inválido" }, { status: 400 });
  }
  const sku = typeof body.sku === "string" ? body.sku.trim() : "";
  const pais = typeof body.pais === "string" ? body.pais.trim().toUpperCase() : "";
  const codigo = typeof body.codigo === "string" ? body.codigo.trim() : "";
  const status = body.status === "cancelled" ? "cancelled" : body.status === "approved" ? "approved" : null;
  if (!sku || !pais || !codigo || !status) {
    return Response.json({ error: "sku, pais, codigo y status (approved|cancelled) son obligatorios" }, { status: 400 });
  }
  try {
    await writeSnapshot(`${PREFIX}${sku}:${pais}:${codigo}`, {
      sku,
      pais,
      codigo,
      status,
      at: new Date().toISOString(),
      source: "panel",
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 503 },
    );
  }
  return Response.json({ ok: true });
}

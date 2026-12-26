import { isSupabaseConfigured, writeSnapshot } from "@/lib/snapshots";

export const dynamic = "force-dynamic";

const PREFIX = "rules:quality-fix:";

interface ApprovalBody {
  sku?: unknown;
  pais?: unknown;
  codigo?: unknown;
  status?: unknown;
  items?: unknown;
}

/** Espejo de AUTO_FIXABLE en backend/scripts/lib/listing-quality.ts (guardia en servidor). */
const AUTO_FIXABLE = new Set([
  "LANG_IDENTICAL_ES",
  "LANG_MISMATCH",
  "LANG_TAG_MISMATCH",
  "NO_BULLETS",
  "FEW_BULLETS",
  "NO_DESCRIPTION",
  "SHORT_DESCRIPTION",
  "TITLE_TOO_LONG",
]);
const COUNTRIES = new Set(["ES", "DE", "FR", "IT"]);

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

/** POST: aprueba/retira un arreglo, o masivo con {items:[{sku,pais,codigo}]}. El agente los aplica en su corrida de arreglos. */
export async function POST(req: Request) {
  let body: ApprovalBody;
  try {
    body = (await req.json()) as ApprovalBody;
  } catch {
    return Response.json({ error: "JSON inválido" }, { status: 400 });
  }

  // Aprobación masiva: valida en servidor (solo códigos auto-aprobables), deduplica y escribe por lotes.
  if (Array.isArray(body.items)) {
    if (body.items.length > 2000) {
      return Response.json({ error: "máximo 2000 ítems por petición" }, { status: 400 });
    }
    const valid: Array<{ sku: string; pais: string; codigo: string }> = [];
    const seen = new Set<string>();
    let skipped = 0;
    for (const raw of body.items) {
      const it = (raw ?? {}) as { sku?: unknown; pais?: unknown; codigo?: unknown };
      const sku = typeof it.sku === "string" ? it.sku.trim() : "";
      const pais = typeof it.pais === "string" ? it.pais.trim().toUpperCase() : "";
      const codigo = typeof it.codigo === "string" ? it.codigo.trim() : "";
      if (!sku || !COUNTRIES.has(pais) || !AUTO_FIXABLE.has(codigo)) {
        skipped += 1;
        continue;
      }
      const key = `${sku}:${pais}:${codigo}`;
      if (seen.has(key)) continue;
      seen.add(key);
      valid.push({ sku, pais, codigo });
    }
    const keys: string[] = [];
    try {
      for (let i = 0; i < valid.length; i += 20) {
        const batch = valid.slice(i, i + 20);
        await Promise.all(
          batch.map(async (v) => {
            await writeSnapshot(`${PREFIX}${v.sku}:${v.pais}:${v.codigo}`, {
              ...v,
              status: "approved",
              at: new Date().toISOString(),
              source: "panel-bulk",
            });
            keys.push(`${PREFIX}${v.sku}:${v.pais}:${v.codigo}`);
          }),
        );
      }
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : String(err), count: keys.length, keys },
        { status: 503 },
      );
    }
    return Response.json({ ok: true, count: keys.length, keys, skipped });
  }
  const sku = typeof body.sku === "string" ? body.sku.trim() : "";
  const pais = typeof body.pais === "string" ? body.pais.trim().toUpperCase() : "";
  const codigo = typeof body.codigo === "string" ? body.codigo.trim() : "";
  const status = body.status === "cancelled" ? "cancelled" : body.status === "approved" ? "approved" : null;
  if (!sku || !pais || !codigo || !status) {
    return Response.json({ error: "sku, pais, codigo y status (approved|cancelled) son obligatorios" }, { status: 400 });
  }
  if (!AUTO_FIXABLE.has(codigo)) {
    return Response.json({ error: `código ${codigo} no es auto-aprobable` }, { status: 400 });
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

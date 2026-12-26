// Server-side access to the cs_* tables (service-role key). These tables are closed to the public key.
export class TablesMissingError extends Error {}
export class DuplicateError extends Error {}

type Query = Record<string, string>;

export async function db<T>(method: "GET" | "POST" | "PATCH", table: string, query: Query = {}, body?: unknown, prefer = "return=representation"): Promise<T[]> {
  const host = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!host || !key) throw new Error("Supabase no configurado");
  const base = /^https?:\/\//.test(host) ? host : `https://${host}`;
  const res = await fetch(`${base}/rest/v1/${table}?${new URLSearchParams(query)}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const text = await res.text();
  if (res.ok) return text ? (JSON.parse(text) as T[]) : [];
  if (text.includes("PGRST205") || text.includes("42P01")) throw new TablesMissingError("Faltan las tablas de atención al cliente");
  if (res.status === 409) throw new DuplicateError("Registro duplicado");
  throw new Error(`Supabase respondió ${res.status} en ${table}`);
}

export async function readSetting<T>(key: string): Promise<{ value: T; updated_at: string } | null> {
  const rows = await db<{ value: T; updated_at: string }>("GET", "cs_settings", { key: `eq.${key}`, select: "value,updated_at" });
  return rows[0] ?? null;
}

export async function writeSetting(key: string, value: unknown): Promise<void> {
  await db("POST", "cs_settings", { on_conflict: "key" }, { key, value, updated_at: new Date().toISOString() }, "resolution=merge-duplicates,return=minimal");
}

export interface EventInput {
  user: { id: string; displayName: string };
  action: string;
  caseId?: string;
  orderId?: string | null;
  requestId?: string;
  result?: string;
}

/** Throws DuplicateError when requestId was already used. */
export async function logEvent(event: EventInput): Promise<number> {
  const rows = await db<{ id: number }>("POST", "cs_events", { select: "id" }, {
    user_id: event.user.id,
    user_name: event.user.displayName,
    action: event.action,
    case_id: event.caseId ?? null,
    order_id: event.orderId ?? null,
    request_id: event.requestId ?? null,
    result: event.result ?? null,
  });
  return rows[0].id;
}

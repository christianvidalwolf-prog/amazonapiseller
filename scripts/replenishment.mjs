import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { parseEnv } from "node:util";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const read = (path) => readFileSync(path, "utf8");
export function prepare({ summary, products }, blocked) {
  const stamp = summary.last_update;
  if (
    !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(stamp) ||
    !products.length ||
    products.length !== summary.total_skus
  )
    throw Error("Informe incompleto");
  const time = new Date(stamp.replace(" ", "T"));
  if (!Number.isFinite(+time) || +time > Date.now() + 300000)
    throw Error("Fecha inválida");
  const rows = new Map(),
    counts = new Map();
  for (const p of products) {
    const row = {};
    for (const field of ["sku", "asin", "title", "provider"]) {
      if (typeof p[field] !== "string") throw Error(field);
      row[field] = p[field].trim();
    }
    if (!row.sku) throw Error("Falta SKU");
    for (const field of [
      "sales_7",
      "sales_30",
      "sales_60",
      "sales_365",
      "stock_amz",
      "supp_stock",
      "sent_to_fba",
      "reserved",
      "days_left",
      "final_rec",
    ]) {
      if (!Number.isFinite(p[field])) throw Error(field);
      row[field] = Math.max(0, p[field]);
    }
    for (const field of ["is_slow_moving", "is_back_in_stock"]) {
      if (typeof p[field] !== "boolean") throw Error(field);
      row[field] = p[field];
    }
    row.blocked =
      blocked.has(row.sku) || blocked.has(row.sku.replace(/FBA$/i, ""));
    const id = JSON.stringify(row);
    if (rows.has(id)) continue;
    rows.set(id, row);
    counts.set(row.sku, (counts.get(row.sku) || 0) + 1);
  }
  for (const row of rows.values()) {
    row.review = counts.get(row.sku) > 1;
    row.final_rec =
      row.review || row.blocked ? 0 : Math.min(row.final_rec, row.supp_stock);
  }
  return { asOf: time.toISOString(), products: [...rows.values()] };
}

async function publish() {
  process.env.TZ = "Europe/Madrid";
  const root = resolve(process.argv[2] || ".");
  const data = prepare(
    JSON.parse(read(homedir() + "/Stock/fba-replenishment/public/data.json")),
    new Set(read(root + "/blocked_skus.txt").split(/\s+/)),
  );
  console.log(
    data.asOf,
    data.products.length,
    "filas",
    data.products.filter((p) => p.final_rec > 0).length,
    "para reponer",
  );
  if (!process.argv.includes("--publish")) return;
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: token } = parseEnv(
    read(root + "/.env"),
  );
  if (!url?.startsWith("https://") || !token)
    throw Error("Configuración Supabase");
  const key = "replenishment:v1";
  async function request(query, body) {
    const res = await fetch(
      url.replace(/\/$/, "") + "/rest/v1/snapshots?" + query,
      {
        method: body ? "POST" : "GET",
        signal: AbortSignal.timeout(30000),
        headers: {
          apikey: token,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: body && JSON.stringify(body),
      },
    );
    if (!res.ok) throw Error("Supabase " + res.status);
    if (!body) return (await res.json())[0]?.data;
  }
  const get = () =>
    request("key=eq." + encodeURIComponent(key) + "&select=data");
  const old = await get();
  if (old?.asOf > data.asOf) throw Error("Informe anterior al publicado");
  const { isDeepStrictEqual } = await import("node:util");
  if (!isDeepStrictEqual(old, data))
    await request("on_conflict=key", {
      key,
      data,
      updated_at: new Date().toISOString(),
    });
  if (!isDeepStrictEqual(await get(), data))
    throw Error("Diferencia en Supabase");
  console.log("Verificado en Supabase");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  publish().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });

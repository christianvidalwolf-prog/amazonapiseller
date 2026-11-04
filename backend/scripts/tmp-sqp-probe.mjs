import "dotenv/config";

const base = `${process.env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/snapshots`;
const headers = {
  apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
};

const keys = process.argv.slice(2);

for (const key of keys) {
  const res = await fetch(`${base}?key=eq.${encodeURIComponent(key)}&select=key,data,updated_at`, { headers });
  if (!res.ok) {
    console.log(key, "ERR", res.status, (await res.text()).slice(0, 160));
    continue;
  }
  const rows = await res.json();
  if (!rows.length) {
    console.log(key, "MISSING");
    continue;
  }
  const row = rows[0];
  const data = row.data;
  const arr = Array.isArray(data) ? data : Array.isArray(data?.products) ? data.products : Array.isArray(data?.rows) ? data.rows : Array.isArray(data?.metrics) ? data.metrics : Array.isArray(data?.items) ? data.items : null;
  console.log("==", key, "updated", row.updated_at);
  console.log("  type:", Array.isArray(data) ? "array" : typeof data, "topKeys:", Array.isArray(data) ? `len=${data.length}` : Object.keys(data ?? {}).join(","));
  if (arr) {
    console.log("  rows:", arr.length);
    console.log("  sample:", JSON.stringify(arr[0]).slice(0, 900));
  } else {
    console.log("  sample:", JSON.stringify(data).slice(0, 900));
  }
}

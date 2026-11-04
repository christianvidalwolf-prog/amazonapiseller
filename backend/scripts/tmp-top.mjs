import "dotenv/config";
const base = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const k = process.argv[2];
const r = await fetch(`${base}/rest/v1/snapshots?key=eq.${encodeURIComponent(k)}&select=key,data,updated_at`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
const [row] = await r.json();
if (!row) { console.log("MISSING"); process.exit(0); }
const d = row.data;
console.log("key:", row.key, "updated:", row.updated_at);
for (const [f, v] of Object.entries(d)) {
  if (Array.isArray(v)) console.log(` ${f}: array[${v.length}]`, JSON.stringify(v[0]).slice(0, 400));
  else if (v && typeof v === "object") console.log(` ${f}: object`, JSON.stringify(v).slice(0, 400));
  else console.log(` ${f}:`, v);
}

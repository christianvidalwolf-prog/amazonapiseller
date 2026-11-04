import "dotenv/config";
const base = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
async function q(params) {
  const r = await fetch(`${base}/rest/v1/snapshots?${params}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: "count=exact" },
  });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json();
}
const like = process.argv[2];
const rows = await q(`select=key,updated_at&key=like.${encodeURIComponent(like)}&order=key.asc&limit=300`);
console.log(`pattern ${like} -> ${rows.length}`);
for (const r of rows) console.log(`${r.key}  ${r.updated_at}`);

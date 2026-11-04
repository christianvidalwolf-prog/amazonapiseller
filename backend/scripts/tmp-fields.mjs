import "dotenv/config";
const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const k = process.argv[2];
const r = await fetch(`${base}/rest/v1/snapshots?key=eq.${encodeURIComponent(k)}&select=data`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
const [row] = await r.json(); const d = row.data;
const arr = Array.isArray(d) ? d : (d.items || d.rows || d.products || d.asins || d.skus || null);
console.log(k, "container:", Array.isArray(d) ? "array" : "object", "n:", arr?.length);
if (arr?.length) console.log("fields:", Object.keys(arr[0]).join(", "));
console.log("rec:", JSON.stringify(arr?.[0]).slice(0, 700));

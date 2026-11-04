import "dotenv/config";
const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
async function snap(k){const r=await fetch(`${base}/rest/v1/snapshots?key=eq.${encodeURIComponent(k)}&select=data`,{headers:{apikey:key,Authorization:`Bearer ${key}`}});const [row]=await r.json();return row?.data??null;}
const sqp = await snap("brand-analytics:search-funnel:MONTH");
console.log("top keys:", Object.keys(sqp));
console.log("row keys:", Object.keys(sqp.rows[0]));
const r = sqp.rows.find(x=>x.asin==="B0FX2ZVG3F");
console.log(JSON.stringify(r,null,1));

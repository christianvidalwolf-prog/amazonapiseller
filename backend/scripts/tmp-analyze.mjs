import "dotenv/config";
const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
async function snap(k) {
  const r = await fetch(`${base}/rest/v1/snapshots?key=eq.${encodeURIComponent(k)}&select=data`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  const [row] = await r.json();
  return row?.data ?? null;
}
const [sqpM, sqp3, margins, pricing, bsr, inv] = await Promise.all([
  snap("brand-analytics:search-funnel:MONTH"),
  snap("brand-analytics:search-funnel:LAST_3_MONTHS"),
  snap("margins:products"),
  snap("pricing:summary"),
  snap("bsr:catalog"),
  snap("inventory:snapshot"),
]);
console.log("coverage:", { sqpAsins: sqp3?.asins?.length, margins: margins?.items?.length, pricing: pricing?.products?.length, bsr: bsr?.length, inv: inv?.rows?.length });

function agg(s) {
  const m = new Map();
  for (const r of s.rows) {
    let a = m.get(r.asin);
    if (!a) { a = { asin: r.asin, imps: 0, clicks: 0, carts: 0, buys: 0, queries: 0, statuses: {}, lostUnits: 0, impact: 0, price: r.asinMedianPrice, gapSum: 0, gapW: 0 }; m.set(r.asin, a); }
    a.imps += r.asinImpressions || 0; a.clicks += r.asinClicks || 0; a.carts += r.asinCartAdds || 0; a.buys += r.asinPurchases || 0;
    a.queries += 1; a.statuses[r.status] = (a.statuses[r.status] || 0) + 1;
    a.lostUnits += r.lostUnits || 0; a.impact += r.impactScore || 0;
    if (r.asinMedianPrice) a.price = r.asinMedianPrice;
    if (r.medianPrice && r.asinMedianPrice) { a.gapSum += (r.asinMedianPrice - r.medianPrice) * (r.asinImpressions || 0); a.gapW += (r.asinImpressions || 0); }
  }
  for (const a of m.values()) {
    a.ctr = a.imps ? a.clicks / a.imps : 0;
    a.cartRate = a.clicks ? a.carts / a.clicks : 0;
    a.purchaseRate = a.carts ? a.buys / a.carts : 0;
    a.gap = a.gapW ? a.gapSum / a.gapW : null;
    a.status = Object.entries(a.statuses).sort((x, y) => y[1] - x[1])[0]?.[0];
  }
  return m;
}
const M = agg(sqpM), T3 = agg(sqp3);
const marginBy = new Map(margins.items.map(i => [i.asin, i]));
const priceBy = new Map(pricing.products.map(p => [p.asin, p]));
const bsrBy = new Map(bsr.map(b => [b.asin, b]));
const invBy = new Map();
for (const r of inv.rows) { const cur = invBy.get(r.asin); if (!cur || (r.fulfillable || 0) > (cur.fulfillable || 0)) invBy.set(r.asin, r); }
const names = new Map(sqp3.asins.map(a => [a.asin, a.name]));

const rows = [...M.values()].map(a => {
  const mg = marginBy.get(a.asin), pr = priceBy.get(a.asin), bs = bsrBy.get(a.asin), iv = invBy.get(a.asin), t3 = T3.get(a.asin);
  return { ...a, marginPct: mg?.marginPct ?? null, unitMargin: mg?.margin ?? null, listPrice: pr?.buyBoxPrice ?? mg?.price ?? null, bb: pr?.buyBoxStatus ?? null, offers: pr?.totalOffers ?? null, rank: bs?.rootCategory?.rank ?? pr?.salesRank ?? null, sales30: bs?.totalSales30d ?? null, stock: iv?.fulfillable ?? pr?.stock ?? null, ctr3: t3?.ctr ?? null, imps3: t3?.imps ?? 0, name: names.get(a.asin) ?? pr?.name ?? bs?.name ?? "" };
});
console.log("\nASINs en SQP MONTH:", rows.length, "| con margen:", rows.filter(r => r.marginPct != null).length, "| con precio:", rows.filter(r => r.listPrice != null).length);

const cand = rows.filter(r => r.imps >= 1000 && r.listPrice != null && r.stock > 0 && (r.marginPct == null || r.marginPct >= 20));
cand.sort((x, y) => (y.imps * (1 - Math.min(1, x.ctr))) - (x.imps * (1 - Math.min(1, y.ctr))));
console.log("\nTOP por impresiones con CTR bajo / margen sano (imps>=1000, stock>0, margen>=20%):");
const hdr = ["asin","name","price","gap%","imps","ctr%","cart%","buy%","status","margin%","stock","bb","offers","rank","s30"];
const fmt = r => [r.asin, (r.name||"").slice(0,42), r.listPrice?.toFixed(2), r.gap==null?"-":(100*r.gap/r.listPrice).toFixed(1), r.imps, (100*r.ctr).toFixed(2), (100*r.cartRate).toFixed(1), (100*r.purchaseRate).toFixed(1), r.status, r.marginPct==null?"-":r.marginPct.toFixed(0), r.stock, r.bb, r.offers, r.rank, r.sales30];
console.log(hdr.join("\t"));
for (const r of cand.slice(0, 25)) console.log(fmt(r).join("\t"));
console.log("\nTODOS los ASINs SQP (resumen):");
console.log(hdr.join("\t"));
for (const r of rows.sort((a,b)=>b.imps-a.imps)) console.log(fmt(r).join("\t"));

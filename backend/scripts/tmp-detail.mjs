import "dotenv/config";
const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
async function snap(k){const r=await fetch(`${base}/rest/v1/snapshots?key=eq.${encodeURIComponent(k)}&select=data`,{headers:{apikey:key,Authorization:`Bearer ${key}`}});const[j]=await r.json();return j?.data??null;}
const [sqpM,margins,pricing]=await Promise.all([snap("brand-analytics:search-funnel:MONTH"),snap("margins:products"),snap("pricing:summary")]);
const mBy=new Map(margins.items.map(i=>[i.asin,i]));
for(const a of ["B0FX2ZVG3F","B0D4R7724M","B07THDFDM8"]){
  const m=mBy.get(a); console.log(`\n${a} margin item:`,JSON.stringify({price:m?.price,margin:m?.margin,marginPct:m?.marginPct,landedCost:m?.landedCost,unitCost:m?.cost?.unitCost,ship:m?.cost?.domesticShippingCost,fees:m?.fees,vat:m?.cost?.vatRate}));
  const rows=sqpM.rows.filter(r=>r.asin===a).sort((x,y)=>y.asinImpressions-x.asinImpressions);
  console.log(" query\timps\tshareImpr\tshareClic\tclk\tshareClicShare\teff(clkshare/imprshare)\tmedPrice\tasinMed\tgap%");
  for(const r of rows.slice(0,8)){const eff=r.asinImpressionShare?r.asinClickShare/r.asinImpressionShare:null;
    console.log(` ${r.queryText}\t${r.asinImpressions}\t${(100*(r.asinImpressionShare||0)).toFixed(3)}\t${(100*(r.asinClickShare||0)).toFixed(3)}\t${r.asinClicks}\t${(100*(r.asinCartAddShare||0)).toFixed(3)}\t${eff==null?"-":eff.toFixed(2)}\t${r.medianPrice}\t${r.asinMedianPrice}\t${r.medianPrice?((100*(r.asinMedianPrice-r.medianPrice)/r.medianPrice).toFixed(1)):"-"}`);}
}
const pr=new Map(pricing.products.map(p=>[p.asin,p]));
for(const a of ["B0FX2ZVG3F","B0D4R7724M","B07THDFDM8","B0CL3BJQRG"]){
 const p=pr.get(a); console.log(`\n${a} pricing:`,JSON.stringify({name:p?.name?.slice(0,50),buyBoxPrice:p?.buyBoxPrice,stock:p?.stock,bb:p?.buyBoxStatus,offers:p?.totalOffers,competing:p?.competingOffersCount,rank:p?.salesRank,cat:p?.salesCategory,hasOther:p?.hasOtherSellers}));
}

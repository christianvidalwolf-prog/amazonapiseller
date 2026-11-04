import "dotenv/config";
const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
async function snap(k){const r=await fetch(`${base}/rest/v1/snapshots?key=eq.${encodeURIComponent(k)}&select=data`,{headers:{apikey:key,Authorization:`Bearer ${key}`}});const [row]=await r.json();return row?.data??null;}
const [sqpM, sqp3, margins, pricing, bsr, inv] = await Promise.all([
  snap("brand-analytics:search-funnel:MONTH"), snap("brand-analytics:search-funnel:LAST_3_MONTHS"),
  snap("margins:products"), snap("pricing:summary"), snap("bsr:catalog"), snap("inventory:snapshot"),
]);
const statusTotals = {};
for (const r of sqpM.rows) statusTotals[r.status]=(statusTotals[r.status]||0)+1;
console.log("Estados a nivel de FILA (SQP MONTH):", statusTotals);
const impactRows = sqpM.rows.filter(r=>r.impactScore>0).sort((a,b)=>b.impactScore-a.impactScore);
console.log("\nFilas con impactScore>0:", impactRows.length);
for (const r of impactRows.slice(0,12)) console.log(`  ${r.asin} "${r.queryText}" ${r.status} imp=${r.asinImpressions} clk=${r.asinClicks} impact=${r.impactScore.toFixed(0)} lostUnits=${r.lostUnits}`);

function agg(s){const m=new Map();for(const r of s.rows){let a=m.get(r.asin);if(!a){a={asin:r.asin,imps:0,clicks:0,carts:0,buys:0,queries:0,statuses:{},lostUnits:0,impact:0,gapSum:0,gapW:0,ishare:0,cshare:0,bestShare:0};m.set(r.asin,a);}
 a.imps+=r.asinImpressions||0;a.clicks+=r.asinClicks||0;a.carts+=r.asinCartAdds||0;a.buys+=r.asinPurchases||0;a.queries++;
 a.statuses[r.status]=(a.statuses[r.status]||0)+1;a.lostUnits+=r.lostUnits||0;a.impact+=r.impactScore||0;
 a.ishare=Math.max(a.ishare,r.asinImpressionShare||0);a.cshare=Math.max(a.cshare,r.asinClickShare||0);
 if(r.medianPrice&&r.asinMedianPrice){a.gapSum+=(r.asinMedianPrice-r.medianPrice)*(r.asinImpressions||0);a.gapW+=(r.asinImpressions||0);}}
 for(const a of m.values()){a.ctr=a.imps?a.clicks/a.imps:0;a.cartRate=a.clicks?a.carts/a.clicks:0;a.purchaseRate=a.carts?a.buys/a.carts:0;a.gap=a.gapW?a.gapSum/a.gapW:null;a.status=Object.entries(a.statuses).sort((x,y)=>y[1]-x[1])[0]?.[0];}
 return m;}
const M=agg(sqpM),T3=agg(sqp3);
const marginBy=new Map(margins.items.map(i=>[i.asin,i]));
const priceBy=new Map(pricing.products.map(p=>[p.asin,p]));
const bsrBy=new Map(bsr.map(b=>[b.asin,b]));
const invBy=new Map();for(const r of inv.rows){const c=invBy.get(r.asin);if(!c||(r.fulfillable||0)>(c.fulfillable||0))invBy.set(r.asin,r);}
const names=new Map(sqp3.asins.map(a=>[a.asin,a.name]));

const rows=[...M.values()].map(a=>{const mg=marginBy.get(a.asin),pr=priceBy.get(a.asin),bs=bsrBy.get(a.asin),iv=invBy.get(a.asin),t3=T3.get(a.asin);
 return {...a,marginPct:mg?.marginPct??null,unitMargin:mg?.margin??null,listPrice:pr?.buyBoxPrice??mg?.price??a.price??null,bb:pr?.buyBoxStatus??null,offers:pr?.totalOffers??null,
 rank:bs?.rootCategory?.rank??pr?.salesRank??null,sales30:bs?.totalSales30d??null,stock:iv?.fulfillable??pr?.stock??null,
 ctr3:t3?.ctr??null,imps3:t3?.imps??0,statuses3:t3?.statuses??{},name:names.get(a.asin)??pr?.name??bs?.name??""};});

function sim(r,d){const p=r.listPrice,newP=p*(1-d);const um=(r.marginPct/100)*p;const newM=um-p*d;const newPct=newP?newM/newP:null;
 const gapPct=r.gap==null?null:r.gap/p;const newGapPct=gapPct==null?null:(r.gap-p*d)/newP;
 // elasticidad explicita: cada 1 punto de acercamiento al precio mediano => +1.2% clics (supuesto declarado)
 const closure=gapPct==null?0:Math.max(0,(gapPct-newGapPct));
 const uplift=1+closure*1.2;const breakEven=um/newM;return {newP,newM,newPct,newGapPct,uplift,breakEven};}

const cand=rows.filter(r=>r.imps>=800&&r.listPrice&&r.stock>0&&r.marginPct!=null&&r.marginPct>=20).sort((a,b)=>b.imps-a.imps);
console.log("\n=== CANDIDATOS (imps>=800, stock>0, margen>=20%) ===");
console.log(["asin","name","price","gap%","imps","ctr%","cart%","buy%","margin%","stock","bb","offers","rank","s30","status fila"].join("\t"));
for(const r of cand) console.log([r.asin,(r.name||"").slice(0,40),r.listPrice.toFixed(2),r.gap==null?"-":(100*r.gap/r.listPrice).toFixed(1),r.imps,(100*r.ctr).toFixed(2),(100*r.cartRate).toFixed(1),(100*r.purchaseRate).toFixed(1),r.marginPct.toFixed(0),r.stock,r.bb,r.offers,r.rank,r.sales30,r.status].join("\t"));

console.log("\n=== SIMULACION DE BAJADA ===");
for(const r of cand){const out=[];
 for(const d of [0.03,0.05,0.07]){const s=sim(r,d);out.push(`-${(d*100).toFixed(0)}%: ${s.newP.toFixed(2)}€ margen ${(s.newPct*100).toFixed(1)}% gap ${s.newGapPct==null?"-":(s.newGapPct*100).toFixed(1)}% clics x${s.uplift.toFixed(2)}`);}
 const maxD=r.marginPct<=0?0:(r.marginPct-20)/100; // bajada maxima que deja 20% margen
 console.log(`${r.asin} ${r.listPrice.toFixed(2)}€ margen ${r.marginPct.toFixed(0)}% -> ${out.join(" | ")} | bajada max (suelo 20%): ${(maxD*100).toFixed(1)}%`);}

console.log("\n=== SIN STOCK / SIN BUY BOX (reponer antes de tocar precio) ===");
for(const r of rows.filter(r=>r.stock===0||r.bb==="NONE").sort((a,b)=>b.imps-a.imps))
 console.log([r.asin,(r.name||"").slice(0,40),r.listPrice?.toFixed(2),r.gap==null?"-":(100*r.gap/r.listPrice).toFixed(1),r.imps,(100*r.ctr).toFixed(2),r.marginPct==null?"-":r.marginPct.toFixed(0),r.stock,r.bb,r.offers,r.rank].join("\t"));

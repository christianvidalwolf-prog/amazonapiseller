import "dotenv/config";
const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
async function snap(k){const r=await fetch(`${base}/rest/v1/snapshots?key=eq.${encodeURIComponent(k)}&select=data`,{headers:{apikey:key,Authorization:`Bearer ${key}`}});const[j]=await r.json();return j?.data??null;}
const [sqp,margins,pricing,inv]=await Promise.all(["brand-analytics:search-funnel:MONTH","margins:products","pricing:summary","inventory:snapshot"].map(snap));
const mBy=new Map(margins.items.map(i=>[i.asin,i])),pBy=new Map(pricing.products.map(p=>[p.asin,p]));
const iBy=new Map();for(const r of inv.rows){const c=iBy.get(r.asin);if(!c||(r.fulfillable||0)>(c.fulfillable||0))iBy.set(r.asin,r);}
const g=new Map();
for(const r of sqp.rows){let a=g.get(r.asin);if(!a){a={asin:r.asin,imps:0,clicks:0,carts:0,buys:0,effW:0,effD:0,gapW:0,gapD:0,prices:new Set()};g.set(r.asin,a);}
 a.imps+=r.asinImpressions||0;a.clicks+=r.asinClicks||0;a.carts+=r.asinCartAdds||0;a.buys+=r.asinPurchases||0;
 const eff=r.asinImpressionShare>0?r.asinClickShare/r.asinImpressionShare:null;
 if(eff!=null){a.effW+=eff*(r.asinImpressions||0);a.effD+=r.asinImpressions||0;}
 if(r.medianPrice&&r.asinMedianPrice){a.gapW+=(r.asinMedianPrice-r.medianPrice)*(r.asinImpressions||0);a.gapD+=r.asinImpressions||0;a.prices.add(r.asinMedianPrice);}}
const out=[...g.values()].map(a=>{const mg=mBy.get(a.asin),pr=pBy.get(a.asin),iv=iBy.get(a.asin);
 return {asin:a.asin,imps:a.imps,clicks:a.clicks,ctr:a.imps?a.clicks/a.imps:0,carts:a.carts,buys:a.buys,eff:a.effD?a.effW/a.effD:null,
 gap:a.gapD?a.gapW/a.gapD:null,price:pr?.buyBoxPrice??mg?.price??null,marginPct:mg?.marginPct??null,stock:iv?.fulfillable??null,bb:pr?.buyBoxStatus??null,offers:pr?.totalOffers??null,name:(pr?.name||mg?.title||"").slice(0,45)};});
console.log("Total ASINs:",out.length,"| con stock>0 y BB WON:",out.filter(o=>o.stock>0&&o.bb==="WON").length);
console.log("\n=== A: ARRIBA DEL MERCADO y CTR relativo bajo (candidatos a bajar precio) ===");
console.log(["asin","name","price","gap%","eff","imps","ctr%","margin%","stock","offers"].join("\t"));
const A=out.filter(o=>o.gap>0&&o.eff!=null&&o.eff<0.9&&o.imps>=300&&o.stock>0&&o.bb==="WON").sort((a,b)=>(b.imps*(0.9-b.eff))-(a.imps*(0.9-a.eff)));
for(const o of A) console.log([o.asin,o.name,(o.price??0).toFixed(2),(100*o.gap/o.price).toFixed(1),o.eff.toFixed(2),o.imps,(100*o.ctr).toFixed(2),o.marginPct==null?"-":o.marginPct.toFixed(0),o.stock,o.offers].join("\t"));
console.log("\n=== B: ARRIBA DEL MERCADO pero CTR relativo sano (eff>=0.9) -> NO tocar precio ===");
for(const o of out.filter(o=>o.gap>0&&o.eff>=0.9&&o.imps>=300).sort((a,b)=>b.imps-a.imps)) console.log([o.asin,o.name,(o.price??0).toFixed(2),(100*o.gap/o.price).toFixed(1),o.eff.toFixed(2),o.imps,(100*o.ctr).toFixed(2),o.marginPct==null?"-":o.marginPct.toFixed(0),o.stock,o.bb].join("\t"));
console.log("\n=== C: POR DEBAJO DEL MERCADO (no bajar; posible subida) ===");
for(const o of out.filter(o=>o.gap<0&&o.imps>=300).sort((a,b)=>b.imps-a.imps)) console.log([o.asin,o.name,(o.price??0).toFixed(2),(100*o.gap/o.price).toFixed(1),o.eff==null?"-":o.eff.toFixed(2),o.imps,(100*o.ctr).toFixed(2),o.marginPct==null?"-":o.marginPct.toFixed(0),o.stock,o.bb].join("\t"));
console.log("\n=== D: SIN STOCK o SIN BUY BOX ===");
for(const o of out.filter(o=>o.stock===0||o.bb!=="WON").sort((a,b)=>b.imps-a.imps)) console.log([o.asin,o.name,(o.price??0).toFixed(2),o.gap==null?"-":(100*o.gap/(o.price||1)).toFixed(1),o.imps,(100*o.ctr).toFixed(2),o.stock,o.bb].join("\t"));

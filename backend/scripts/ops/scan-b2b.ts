/** READ-ONLY. Busca ofertas con audience B2B en una lista de SKUs. */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const SKUS=(process.env.SKUS??"").split(",").map(s=>s.trim()).filter(Boolean);
const CCS=(process.env.CCS??"DE,FR,IT").split(",");
const c=new SpApiClient({credentials: env.spApi});
let hits=0, checked=0;
for(const cc of CCS){
  const mp=EU_MARKETPLACES[cc]; if(!mp) continue;
  for(const sku of SKUS){
    try{
      const r:any=await getListingsItem(c,{sellerId:env.sellerId,sku,marketplaceIds:[mp.id],includedData:["attributes"]});
      const po=(r.attributes?.purchasable_offer??[]) as any[];
      checked++;
      const b2b=po.filter(o=>String(o.audience).toUpperCase()==="B2B");
      if(b2b.length){
        hits++;
        const q=b2b[0]?.quantity_discount_plan ?? b2b[0]?.volume_discount ?? null;
        console.log(`${cc} ${sku} B2B → ${JSON.stringify(b2b[0]).slice(0,260)}`);
      }
    }catch{}
  }
}
console.log(`\nrevisados ${checked} · con B2B ${hits}`);

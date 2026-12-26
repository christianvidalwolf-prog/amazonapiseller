#!/usr/bin/env python3
"""Fill Temu SKU/product identifiers from the Amazon/PrestaShop source."""
from __future__ import annotations
import json, re, time, requests
from temu_api import TemuApi, load_env
from auth import get_access_token, get_base_url
from create_temu_resolved_batch import PS
from sync_temu_images_from_amazon import GOODS_MAP, NAME_MAP, EXTRA_GOODS_MAP

MP='A1RKKUPIHCS9HS'

def amazon_ids(asin, session):
    for attempt in range(5):
        r=session.get(f'{get_base_url()}/catalog/2022-04-01/items/{asin}',headers={'x-amz-access-token':get_access_token()},params={'marketplaceIds':MP,'includedData':'identifiers'},timeout=45)
        if r.status_code != 429: break
        time.sleep(1.5*(attempt+1))
    if r.status_code != 200: return []
    return [i['identifier'] for b in r.json().get('identifiers',[]) for i in b.get('identifiers',[]) if i.get('identifierType') in ('EAN','GTIN','UPC')]

def main():
    c=load_env(); api=TemuApi(c); ps=PS(c); session=requests.Session(); rows=json.load(open('data/temu_top_sales_50.json'))
    bysku={r['sku']:r for r in rows}; result=[]; goods={}
    for status in range(1,6):
        try:
            for g in api.call('bg.local.goods.list.query',goodsStatusFilterType=status,pageSize=100,pageNo=1).get('result',{}).get('goodsList') or []: goods[g['goodsId']]=g
        except Exception: pass
    for gid,g in goods.items():
        ref=(g.get('outSkuSnList') or [''])[0] or g.get('outGoodsSn','')
        sku=ref if ref in bysku else GOODS_MAP.get(gid) or EXTRA_GOODS_MAP.get(gid)
        if not sku:
            for label,candidate in NAME_MAP.items():
                if label.lower() in g.get('goodsName','').lower(): sku=candidate; break
        if not sku or sku not in bysku: result.append({'goodsId':gid,'status':'unmatched'}); continue
        row=bysku[sku]; product=row.get('prestashop',{}).get('product',{}); ean=str(product.get('ean13') or '').strip()
        if not (ean.isdigit() and len(ean) in (12,13)): ean=''
        if not ean:
            ids=amazon_ids(row['asin'],session); ean=ids[0] if ids else row['asin']
        try:
            d=api.call('bg.local.goods.detail.query',goodsId=gid).get('result',{}); sl=d.get('skuList') or []; sid=sl[0].get('skuId') if sl else None
            if not sid: raise RuntimeError('missing skuId')
            # The dedicated SKU endpoint remains writable while the listing is
            # still processing; partial.update is used for the EAN/ASIN field.
            api.call('bg.local.goods.sku.out.sn.set',modifyList=[{'goodsId':gid,'skuId':sid,'outSkuSn':sku}])
            api.call('bg.local.goods.out.sn.set',modifyList=[{'goodsId':gid,'outGoodsSn':sku}])
            payload={'goodsId':gid,'goodsBasic':{'outGoodsSn':sku},'skuList':[{'skuId':sid,'outSkuSn':sku,'externalProductId':ean,'externalProductIdList':[ean]}]}
            api.call('bg.local.goods.partial.update',**payload)
            check=api.call('bg.local.goods.detail.query',goodsId=gid).get('result',{}); cs=(check.get('skuList') or [{}])[0]
            result.append({'goodsId':gid,'sku':sku,'identifier':ean,'outSkuSn':cs.get('outSkuSn'),'externalProductId':cs.get('externalProductId'),'status':'updated'})
        except Exception as exc: result.append({'goodsId':gid,'sku':sku,'status':'error','error':str(exc)[:180]})
        time.sleep(.2)
    print(json.dumps(result,ensure_ascii=False,indent=2))

if __name__=='__main__': main()

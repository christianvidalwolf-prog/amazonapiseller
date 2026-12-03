#!/usr/bin/env python3
"""Complete editable Temu listings from Amazon ES Catalog data."""
import html, json, re, time, requests
from temu_api import TemuApi, load_env
from auth import get_access_token, get_base_url
from sync_temu_images_from_amazon import GOODS_MAP, EXTRA_GOODS_MAP

MP='A1RKKUPIHCS9HS'

def amazon_item(asin, session):
    params={'marketplaceIds':MP,'includedData':'attributes,images'}
    for attempt in range(5):
        r=session.get(f'{get_base_url()}/catalog/2022-04-01/items/{asin}',headers={'x-amz-access-token':get_access_token()},params=params,timeout=45)
        if r.status_code != 429: break
        time.sleep(1.5*(attempt+1))
    if r.status_code != 200: return {}
    return r.json()

def text_value(attrs, key):
    vals=attrs.get(key) or []
    for v in vals:
        if v.get('language_tag') in ('es_ES','es-ES') or 'language_tag' not in v:
            return str(v.get('value') or '').strip()
    return str(vals[0].get('value') or '').strip() if vals else ''

def clean(s, limit):
    s=html.unescape(re.sub(r'<[^>]+>',' ',s or ''))
    s=re.sub(r'\s+',' ',s).strip()
    return s[:limit]

def main():
    api=TemuApi(load_env()); session=requests.Session(); rows=json.load(open('data/temu_top_sales_50.json')); bysku={r['sku']:r for r in rows}
    goods={}
    for status in (1,4,5):
        z=api.call('bg.local.goods.list.query',goodsStatusFilterType=status,pageSize=100,pageNo=1).get('result') or {}
        for g in z.get('goodsList') or []: goods[g['goodsId']]=g
    out=[]
    for gid,g in goods.items():
        ref=(g.get('outSkuSnList') or [''])[0] or g.get('outGoodsSn','')
        sku=ref if ref in bysku else GOODS_MAP.get(gid) or EXTRA_GOODS_MAP.get(gid)
        if not sku or sku not in bysku:
            out.append({'goodsId':gid,'status':'unmatched'}); continue
        item=amazon_item(bysku[sku]['asin'],session); attrs=item.get('attributes') or {}
        desc=clean(text_value(attrs,'product_description'),2000)
        bullets=[]
        for b in attrs.get('bullet_point') or []:
            v=clean(str(b.get('value') or ''),200)
            if v and v not in bullets: bullets.append(v)
        ident=''
        for x in attrs.get('externally_assigned_product_identifier') or []:
            if x.get('type') in ('ean','gtin','upc') and str(x.get('value','')).isdigit(): ident=str(x['value']); break
        if not ident:
            ident=bysku[sku].get('asin','')
        d=api.call('bg.local.goods.detail.query',goodsId=gid).get('result') or {}; sl=d.get('skuList') or []
        if not sl: out.append({'goodsId':gid,'sku':sku,'status':'missing_sku'}); continue
        sid=sl[0].get('skuId')
        payload={'goodsId':gid}
        if desc: payload['goodsDesc']=desc
        if bullets: payload['bulletPoints']=bullets[:5]
        payload['skuList']=[{'skuId':sid,'outSkuSn':sku,'externalProductId':ident,'externalProductIdList':[ident]}]
        try:
            api.call('bg.local.goods.partial.update',**payload)
            out.append({'goodsId':gid,'sku':sku,'status':'updated','bullets':len(bullets),'description':bool(desc),'identifier':ident})
        except Exception as e:
            out.append({'goodsId':gid,'sku':sku,'status':'blocked','error':str(e)[:180]})
        time.sleep(.2)
    print(json.dumps(out,ensure_ascii=False,indent=2))

if __name__=='__main__': main()

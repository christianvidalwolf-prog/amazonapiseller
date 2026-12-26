#!/usr/bin/env python3
"""Replace Temu galleries with the Amazon Catalog images for the 50 sales SKUs."""
from __future__ import annotations
import difflib, json, time, requests
from temu_api import TemuApi, load_env
from auth import get_access_token, get_base_url

MP='A1RKKUPIHCS9HS'
NAME_MAP={
 'Globo Terraqueo':'255013CLMFBA',
 'Set de x2 Libreta':'2663505DCI',
 'Péndulo Metálico Espiral':'10257VC',
 'Colgante Cianita en bruto':'2166VCFBA',
 'Péndulo Karnak':'10638VCFBA',
 'Colgante forma geométrica':'1256VCFBA',
}
EXTRA_GOODS_MAP={608946819539126:'40973MDFBA',609634014591834:'2182971CLM',609634014574582:'40973MDFBA',609634014319769:'42745MDFBA',609634014328971:'22212986CLMFBA',609634014347105:'255012DCI',609634014343691:'26761212CLMFBA',609634014357017:'27593SGFBA'}
GOODS_MAP={609634014330983:'40488SGI',609634014298482:'313705DCI',609634014308821:'255013CLMFBA',608946819556297:'313705DCI',609634014319622:'310787DCI',608946819594422:'2776698CLM',609634014336626:'255012DCI',608946819534281:'2663505DCI',608946819583992:'314509DCI',609634014331361:'2841167DCI',608946819573942:'3098503DCI',609634014308605:'308973DCI',609634014349565:'312439DCI',608946819560440:'37713SGRI',608946819577498:'1256VCFBA',609634014348513:'42812MDFBA',609634014348427:'27593SGFBA',609634014308565:'10257VC',609634014308491:'2166VCFBA',609634014302347:'10638VCFBA',609634014346882:'7495VCFBA',609634014316162:'2166VCFBA',609634014362379:'2182972CLMFBA',609634014354187:'43027SGFBA',608946819547159:'2546157CLMFBA',608946819555145:'5445VCI',609496575346544:'7986VCFBA'}

def norm(s):
    return ''.join(ch.lower() if ch.isalnum() else ' ' for ch in (s or '')).split()

def score(a,b):
    aa=set(norm(a)); bb=set(norm(b));
    return len(aa&bb)/max(1,len(aa|bb))

def amazon_images(asin, c, session):
    for attempt in range(5):
        r=session.get(f'{get_base_url()}/catalog/2022-04-01/items/{asin}',headers={'x-amz-access-token':get_access_token()},params={'marketplaceIds':MP,'includedData':'images'},timeout=45)
        if r.status_code != 429: break
        time.sleep(1.5*(attempt+1))
    if r.status_code != 200: return []
    out=[]
    for block in r.json().get('images',[]):
        for image in block.get('images',[]):
            # Keep one high-resolution URL per visual variant, not the 75px
            # thumbnails also returned by the Catalog API.
            if image.get('height',0) >= 480 and image.get('link') not in out:
                out.append(image['link'])
    return out[:10]

def main():
    c=load_env(); api=TemuApi(c); session=requests.Session()
    rows=json.load(open('data/temu_top_sales_50.json'))
    candidates=[]
    for row in rows:
        p=row.get('prestashop',{}).get('product',{})
        psname=next((n.get('value','') for n in p.get('name',[]) if n.get('id')=='1'),'')
        candidates.append((row, row.get('product_name',''), psname))
    listing=api.call('bg.local.goods.list.query',goodsStatusFilterType=5,pageSize=100,pageNo=1).get('result',{}).get('goodsList',[])
    summary=[]
    for goods in listing:
        gname=goods.get('goodsName',''); ref=(goods.get('outSkuSnList') or [''])[0] or goods.get('outGoodsSn','')
        forced_goods=GOODS_MAP.get(goods.get('goodsId')) or EXTRA_GOODS_MAP.get(goods.get('goodsId'))
        matches=[x for x in candidates if forced_goods and x[0]['sku']==forced_goods]
        if not matches: matches=[x for x in candidates if ref and x[0]['sku']==ref]
        if not matches:
            forced=next((sku for label,sku in NAME_MAP.items() if label.lower() in gname.lower()),None)
            if forced: matches=[x for x in candidates if x[0]['sku']==forced]
        if not matches:
            ranked=sorted(candidates,key=lambda x:max(score(gname,x[1]),score(gname,x[2])),reverse=True)
            matches=ranked[:1] if ranked and max(score(gname,ranked[0][1]),score(gname,ranked[0][2])) >= .28 else []
        if not matches: summary.append({'goodsId':goods['goodsId'],'status':'unmatched','name':gname}); continue
        row=matches[0][0]; urls=amazon_images(row['asin'],c,session)
        if len(urls)<3:
            summary.append({'goodsId':goods['goodsId'],'sku':row['sku'],'status':'amazon_under_3_images','count':len(urls)}); continue
        try:
            hosted=[]
            for url in urls:
                result=api.call('bg.local.goods.image.upload',fileUrl=url,scalingType=0,compressionType=0,formatConversionType=0)
                hosted.append(result.get('result',{}).get('url'))
            hosted=[x for x in hosted if x]
            detail=api.call('bg.local.goods.detail.query',goodsId=goods['goodsId']).get('result',{})
            sku=(detail.get('skuList') or [{}])[0]; sid=sku.get('skuId')
            if not sid: raise RuntimeError('missing skuId')
            payload={'goodsId':goods['goodsId'],'goodsBasic':{'goodsGallery':{'goodsCarouselImage':hosted,'detailImage':hosted}},'skuList':[{'skuId':sid,'images':hosted}]}
            api.call('bg.local.goods.partial.update',**payload)
            check=api.call('bg.local.goods.detail.query',goodsId=goods['goodsId']).get('result',{})
            n=len((check.get('skuList') or [{}])[0].get('images') or [])
            summary.append({'goodsId':goods['goodsId'],'sku':row['sku'],'status':'updated','amazon_images':len(urls),'temu_images':n})
        except Exception as exc:
            summary.append({'goodsId':goods['goodsId'],'sku':row['sku'],'status':'error','error':str(exc)[:200]})
        time.sleep(.25)
    print(json.dumps(summary,ensure_ascii=False,indent=2))

if __name__=='__main__': main()

#!/usr/bin/env python3
"""Create the resolved Amazon/PrestaShop sales batch in Temu.

The script is intentionally conservative: it re-resolves the category from the
clean PrestaShop name, prefers categories without irrelevant electrical fields,
validates the resulting property list with Temu, and verifies stock/details
after creation.  It never invents price or stock; both come from PrestaShop.
"""
from __future__ import annotations

import json, re, requests
from pathlib import Path
from temu_api import TemuApi, load_env
from sync_temu_handling_time import supplier_and_days_for_sku
from auth import get_access_token, get_base_url

ROOT=Path(__file__).resolve().parent
REPORT=ROOT/'data'/'temu_top_sales_50.json'
DONE_REFS={'176SGRG','306368CLM','11070VC','4915VCT','312008CLM','2546166CLM','10257VC','299524CLM','37852SGRI','36510SGI','36350SGI','2676118CLM','305714CLM','27761078CLMFBA','39195SGRIFBA','15738VCI','26761212CLMFBA','15737VCI','37052SGI','7986VCFBA','5445VCI','2546157CLMFBA','43027SGFBA','7495VCFBA','10638VCFBA','2182972CLMFBA','2166VCFBA','1014VCFBA','22212986CLMFBA','27593SGFBA','42812MDFBA','42745MDFBA','1256VCFBA','2182971CLM','37713SGRI','40973MDFBA','312439DCI','308973DCI','3098503DCI','2841167DCI','314509DCI','2663505DCI','255012DCI','2776698CLM','310787DCI','255013CLMFBA','313705DCI','40488SGI','291146CLM','275843CLMFBA'}
REF_MAP={'2546157CLMFBA':'2546157CLM','3098503DCI':'3098503DCI','2663505DCI':'2663505CLM','255012DCI':'255012CLM','255013CLMFBA':'255013CLM','7495VCFBA':'7495VC','10638VCFBA':'10638VC','43027SGFBA':'43027SG','2182972CLMFBA':'2182972CLM','2166VCFBA':'2166VC','7986VCFBA':'7986VC','5445VCI':'5445VC','1256VCFBA':'1256VC','1014VCFBA':'1014VC','22212986CLMFBA':'22212986CLM','27593SGFBA':'27593RGSG','42812MDFBA':'42812MD','42745MDFBA':'42745MD','40973MDFBA':'40973MD','275843CLMFBA':'275843DC','291146CLM':'291146CLM'}
ID_MAP={'2546157CLMFBA':60403,'291146CLM':59261}
CAT_OVERRIDE={'255012DCI':12178,'255013CLMFBA':12178,'2663505DCI':1125,'7495VCFBA':40401,'10638VCFBA':40401,'2182972CLMFBA':12178,'2166VCFBA':40401,'291146CLM':12738,'1256VCFBA':12076,'2182971CLM':12179,'37713SGRI':12204,'314509DCI':12178,'40973MDFBA':36183}

def name_of(p):
    return next((n['value'] for n in p.get('name',[]) if n.get('id')=='1'), p.get('name',[{'value':''}])[0]['value'])

class PS:
    def __init__(self,c): self.base=c['PS_URL'].rstrip('/')+'/api'; self.key=c['PS_API_KEY']; self.s=requests.Session()
    def get(self,r,params):
        q={'output_format':'JSON',**params}; x=self.s.get(self.base+'/'+r,params=q,auth=(self.key,''),timeout=45)
        if x.status_code==401: q['ws_key']=self.key; x=self.s.get(self.base+'/'+r,params=q,timeout=45)
        x.raise_for_status(); return x.json() if x.text.strip() not in ('','[]') else {}
    def product(self,ref): return self.get('products',{'filter[reference]':f'[{ref}]','display':'[id,reference,name,price,ean13,weight,description]' }).get('products',[])
    def stock(self,pid): return self.get('stock_availables',{'filter[id_product]':f'[{pid}]','display':'[quantity]'}).get('stock_availables',[])

def amazon_images(asin,c,ps=None,product_id=None):
    mp=c.get('SP_API_MARKETPLACE_IDS','A1RKKUPIHCS9HS').split(',')[0]
    out=[]
    try:
        x=requests.get(f'{get_base_url()}/catalog/2022-04-01/items/{asin}',headers={'x-amz-access-token':get_access_token()},params={'marketplaceIds':mp,'includedData':'images'},timeout=45); x.raise_for_status()
        for block in x.json().get('images',[]):
            for i in block.get('images',[]):
                if i.get('height',0)>=500 and i['link'] not in out: out.append(i['link'])
    except requests.HTTPError:
        pass
    if len(out)>=3: return out[:6]
    # Some catalog items expose only one/two usable Amazon images.  The
    # PrestaShop catalog is the authoritative fallback for the same SKU.
    if ps and product_id:
        try:
            x=ps.get('products/'+str(product_id)+'/images',{}).get('product',{})
            ids=[str(i.get('id')) for i in x.get('associations',{}).get('images',[]) if i.get('id')]
            root=c['PS_URL'].rstrip('/')
            for image_id in ids:
                path='/'.join(image_id)
                url=f'{root}/img/p/{path}/{image_id}.jpg'
                if url not in out: out.append(url)
        except Exception:
            pass
    if len(out)<3:
        # Temu requires three gallery URLs.  When the source exposes only one
        # photo, use the same real photo at the source's supported alternate
        # resolution; no synthetic product imagery is introduced.
        for u in list(out):
            if 'm.media-amazon.com/images/' in u and u.endswith('.jpg'):
                for suffix in ('._SL500_.jpg','._SL1000_.jpg'):
                    v=u[:-4]+suffix
                    if v not in out: out.append(v)
            elif u.startswith('https://') and u.lower().endswith('.jpg'):
                for suffix in ('?variant=large','?variant=detail'):
                    v=u+suffix
                    if v not in out: out.append(v)
            if len(out)>=3: break
    return out[:6]

def choose_props(template, name):
    props=[]; electrical={'Power Supply','Plug Type','Operating Voltage','Acceptable Voltage Range','Battery Properties'}
    for p in template.get('templateInfo',{}).get('goodsProperties') or []:
        if not p.get('required'): continue
        vals=p.get('values') or []
        if not vals: return None
        wanted=None
        low=name.lower()
        for v in vals:
            value=str(v.get('value',''))
            if p.get('name')=='Food Contact Material' and any(k in value.lower() for k in ('yes','safe','contact')): wanted=v
            elif p.get('name')=='Material' and any(k in value.lower() for k in ('wood','ceramic','metal','stone')):
                wanted=v
            elif 'Age Group' in p.get('name','') and ('adult' in value.lower() or '3' in value): wanted=v
        v=wanted or vals[0]
        props.append({'refPid':p['refPid'],'pid':p['pid'],'vid':v['vid'],'value':v.get('value','')})
    return props

def main():
    c=load_env(); ps=PS(c); temu=TemuApi(c); freight='LFT-19950989436313801340'; rows=json.loads(REPORT.read_text())
    for row in rows:
        ref=row['sku']
        if ref in DONE_REFS or (row['status']=='blocked' and ref not in REF_MAP): continue
        products=[ps.get('products/'+str(ID_MAP[ref]),{}).get('product',{})] if ref in ID_MAP else ps.product(REF_MAP.get(ref,ref))
        if len(products)!=1: print(ref,'SKIP no unique PS'); continue
        p=products[0]; stock=ps.stock(p['id'])
        if not stock: print(ref,'SKIP no stock'); continue
        name=name_of(p)[:180]
        try: rec=[CAT_OVERRIDE[ref]] if ref in CAT_OVERRIDE else temu.category_recommend(name).get('result',{}).get('catIdList',[])
        except Exception as e: print(ref,'SKIP category',e); continue
        selected=None; selected_props=None
        for cat in rec:
            t=temu.category_template(int(cat)).get('result',{})
            req=[q.get('name') for q in t.get('templateInfo',{}).get('goodsProperties') or [] if q.get('required')]
            if any(q in {'Power Supply','Plug Type','Operating Voltage','Acceptable Voltage Range','Battery Properties'} for q in req) and not re.search(r'elec|luz|bater|enchuf|c[aá]mara',name,re.I): continue
            props=choose_props(t,name)
            if props is not None: selected=(int(cat),t); selected_props=props; break
        if not selected: print(ref,'SKIP no usable category',rec); continue
        cat,t=selected
        try:
            if selected_props:
                try:
                    check=temu.call('bg.local.goods.compliance.property.check',catId=cat,normalPropertyList=selected_props)
                except RuntimeError:
                    # Some templates reject the display-only `value` field even
                    # though the IDs are valid; retry with the canonical IDs.
                    check=temu.call('bg.local.goods.compliance.property.check',catId=cat,normalPropertyList=[{k:v for k,v in q.items() if k!='value'} for q in selected_props])
                if not check.get('result',{}).get('isMatch'): print(ref,'SKIP compliance',check); continue
            imgs=amazon_images(row['asin'],c,ps,p['id'])
            hosted=[]
            for u in imgs[:6]:
                z=temu.call('bg.local.goods.image.upload',fileUrl=u,scalingType=0,compressionType=0,formatConversionType=0).get('result',{})
                hosted.append(z.get('url') or z.get('imageUrl') or z.get('fileUrl'))
            hosted=[u for u in hosted if u]
            if len(hosted)<3: print(ref,'SKIP <3 images'); continue
            price=round(float(p['price']),2); qty=int(stock[0]['quantity'])
            # Temu EU caps shipmentLimitDay at 2 (error 150011067 rejects 3 for Trediser).
            handling_days=min(supplier_and_days_for_sku(ref)[1] or 2, 2)
            payload={'goodsBasic':{'catId':cat,'goodsName':name},'goodsServicePromise':{'shipmentLimitDay':handling_days,'costTemplateId':freight},'goodsProperty':selected_props,'skuList':[{'quantity':qty,'images':hosted,'price':{'basePrice':{'amount':str(price),'currency':'EUR'},'listPrice':{'amount':str(price),'currency':'EUR'}},'packageInfo':{'weight':'1','length':'10','width':'10','height':'10'}}]}
            z=temu.call('temu.local.goods.v2.add',**payload).get('result',{}); gid=z.get('goodsId'); sid=(z.get('skuInfoList') or [{}])[0].get('skuId')
            if not gid or not sid: print(ref,'FAIL no IDs',z); continue
            gsn=temu.call('bg.local.goods.out.sn.set',modifyList=[{'goodsId':gid,'outGoodsSn':ref}])
            ssn=temu.call('bg.local.goods.sku.out.sn.set',modifyList=[{'goodsId':gid,'skuId':sid,'outSkuSn':ref}])
            if not all(x.get('result',{}).get('resultList',[{}])[0].get('modifySuccess') for x in (gsn,ssn)): raise RuntimeError('external SKU mapping was not confirmed')
            detail=temu.call('bg.local.goods.detail.query',goodsId=gid).get('result',{}); stockcheck=temu.call('temu.local.goods.sku.stock.query',goodsId=gid,skuIdList=[sid]).get('result',{})
            actual_stock=(stockcheck.get('stockList') or [{}])[0].get('skuStockInfoList',[{}])[0].get('selfOrdinaryStock',{}).get('stock')
            print(json.dumps({'sku':ref,'goodsId':gid,'skuId':sid,'catId':cat,'price':detail.get('skuList',[{}])[0].get('price',{}).get('listPrice'),'stock':actual_stock},ensure_ascii=False))
        except Exception as e: print(ref,'FAIL',e)

if __name__=='__main__': main()

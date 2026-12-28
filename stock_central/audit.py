"""Private, read-only simulation. The only remote writes go to private Storage."""
import csv
import datetime as dt
import fcntl
import gzip
import json
import os
import re
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path
from zipfile import ZipFile

import openpyxl
import requests
from dotenv import load_dotenv
from layout import ROOT, STATE

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
sys.path.insert(0, str(PROJECT))
load_dotenv(PROJECT / '.env')
import sync_daily_stock_amz as amazon
from import_settings import read_settings
from controller import version

COUNTRIES = ['ES','DE','FR','IT']
FILES = {'Amazon':'STOCK AMZ {}.xlsm','PrestaShop':'Stock Web {}.csv','Cdiscount':'cdisc precio {}.xlsx'}

def rows(path, channel):
    if channel == 'PrestaShop':
        with path.open(encoding='utf-8-sig') as f:
            for r in csv.reader(f, delimiter=';'):
                if r and r[0]:
                    yield (r[0], float(r[1]) if r[1].strip() else None)
        return
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        if channel=='Amazon':
            sheet=book['Plantilla']
            keys=[x.value for x in sheet[5]]
            ix=[keys.index('contribution_sku#1.value'),keys.index('fulfillment_availability#1.quantity')]
            for field in ('our_price','minimum_seller_allowed_price','maximum_seller_allowed_price'):
                ix.append(next(i for i,k in enumerate(keys) if field in str(k) and 'audience=ALL' in str(k)))
            ix.extend([keys.index('fulfillment_availability#1.fulfillment_channel_code'),keys.index('fulfillment_availability#1.lead_time_to_ship_max_days')])
            for row in sheet.iter_rows(min_row=7,values_only=True):
                if row[ix[0]]:
                    yield tuple(row[i] for i in ix)
        else:
            for r in book.worksheets[0].iter_rows(min_row=5,values_only=True):
                if r[0] is not None:
                    yield (str(r[0]),r[2],r[3],r[1])
    finally:
        book.close()

def index(records):
    # Compare every occurrence, even if a template contains the same SKU twice.
    counts=Counter()
    out={}
    for sku,*data in records:
        counts[sku]+=1
        out[sku,counts[sku]]=data
    return out

def compare(left,right):
    return [[sku,n,left.get((sku,n)),right.get((sku,n))] for sku,n in sorted(left.keys()|right.keys())
            if left.get((sku,n))!=right.get((sku,n))]

def macro(path):
    with ZipFile(path) as book:
        return {k:book.read(k) for k in book.namelist() if 'vba' in k.lower()}

def log_summary(day):
    failed=[]
    correction=[]
    path=ROOT/'logs/daily_upload_amz.log'
    if path.exists():
        with path.open(errors='replace') as f:
            for line in f:
                if not line.startswith('['+day.isoformat()+' '):
                    continue
                m=re.search(r'Error al enviar lote (\d+) para ([A-Z]+)',line)
                if m: failed.append(f'{m[2]} · lote {m[1]}')
                m=re.search(r'Error en SKU ([\w.-]+):',line)
                if m: failed.append('Precio · '+m[1])
                m=re.search(r'Conciliación terminada: (\{.*\})',line)
                if m:
                    correction=json.loads(m[1])
    return {'errors':failed,'reconciliation':correction}

def streak(history,day):
    n=0
    build=history.get(day.isoformat(),{}).get('build')
    while history.get(day.isoformat(),{}).get('equal') and history[day.isoformat()].get('build')==build:
        n+=1
        day-=dt.timedelta(days=1)
    return n

def projection(file):
    amazon.load_price_overrides()
    amazon.load_fbm_floors()
    if not amazon.PRICE_OVERRIDES_LOADED or not amazon.FBM_FLOORS:
        raise RuntimeError('No se pudieron leer las reglas de precios')
    items=amazon.parse_stock_file(str(file))
    prices={}
    for c in COUNTRIES:
        for i in range(0,len(items),amazon.BATCH_SIZE):
            payload=amazon.build_feed_payload('simulation',items[i:i+amazon.BATCH_SIZE],c)
            for msg in payload['messages']:
                sku=msg['sku']
                a=msg['attributes']
                q=a['fulfillment_availability'][0]['quantity']
                offer=a.get('purchasable_offer',[{}])[0]
                fixed=amazon.FIXED_PRICES.get(sku,{}).get(c)
                def price(field):
                    return offer[field][0]['schedule'][0]['value_with_tax'] if field in offer else None
                prices.setdefault(sku,[q]).append([price('our_price'),price('discounted_price'),fixed,
                                                    price('minimum_seller_allowed_price'),price('maximum_seller_allowed_price')])
    return prices

def evaluate(folder,day):
    sources,counts,dc=json.loads((folder/'sources.json').read_text())
    feeds={'DC':dc,'SG':'signes_stock.csv','VC':'minerales_feed.xml','MD':'STOCK TREDISER.xls'}
    warnings=[]
    suppliers=[]
    for code,name in feeds.items():
        updated=dt.datetime.fromtimestamp((folder/name).stat().st_mtime)
        count=counts.get(code,0)
        suppliers.append([code,name,count,updated.isoformat(timespec='minutes')])
        if count<{'DC':1000,'VC':4000,'SG':2500,'MD':400}[code]:
            warnings.append(f'{code} · número de referencias anormalmente bajo')
        if (day-updated.date()).days> (14 if code=='MD' else 1):
            warnings.append(f'{code} · fichero antiguo del {updated:%d/%m/%Y}')
    marker=STATE/'morning.json'
    run=json.loads(marker.read_text()) if marker.exists() else {}
    central=run.get('day')==day.isoformat() and run.get('mode')=='central'
    if run.get('day')==day.isoformat() and run.get('exit')!=0:
        warnings.append('Ejecución de la mañana incompleta')
    if not central and json.loads((STATE/'settings.json').read_text())!=read_settings():
        warnings.append('Han cambiado las reglas o los orígenes del generador anterior')
    details={}
    channels={}
    for channel,pattern in FILES.items():
        filename=pattern.format(day.strftime('%Y%m%d'))
        old=index(rows(ROOT/filename,channel))
        new=index(rows(folder/filename,channel))
        delta=compare(old,new)
        if not new: raise ValueError(channel+' sin filas')
        channels[channel]={'rows':len(new),'distinct':len({s for s,n in new}),
            'positive':sum(float(v[0] or 0)>0 for v in new.values()),'diff':delta}
        if channel=='Amazon':
            if macro(ROOT/filename)!=macro(folder/filename): warnings.append('Las macros no coinciden')
            prices=projection(folder/filename)
            if len(new)!=channels[channel]['distinct']: warnings.append('SKU Amazon repetidos')
        details[channel]=[[sku,n,*values[:4],*(sources.get(sku,['',''])+prices.get(sku,[None]*5) if channel=='Amazon' else [])]
                          for (sku,n),values in new.items()]
    historyfile=STATE/'history.json'
    history=json.loads(historyfile.read_text()) if historyfile.exists() else {}
    differences=sum(len(v['diff']) for v in channels.values())
    baseline=history.get((day-dt.timedelta(days=1)).isoformat(),{})
    if baseline and channels['Amazon']['positive'] < .8*baseline['positive']:
        warnings.append('Caída superior al 20 % de referencias disponibles en Amazon')
    history[day.isoformat()]={'build':None if central else version(),'equal':not central and not differences and not warnings,'differences':differences,
        'positive':channels['Amazon']['positive'],'warnings':warnings}
    history=dict(sorted(history.items())[-31:])
    report={'central':central,'day':day.isoformat(),'time':dt.datetime.now().astimezone().isoformat(timespec='seconds'),
        'channels':channels,'suppliers':suppliers,'warnings':warnings,'history':history,
        'streak':streak(history,day),'log':log_summary(day),'details':details,'eligible':len(prices)}
    return report

def upload(report):
    url=amazon.SUPABASE_URL+'/storage/v1'
    h={'apikey':amazon.SUPABASE_SERVICE_ROLE_KEY,'Authorization':'Bearer '+amazon.SUPABASE_SERVICE_ROLE_KEY}
    bucket='stock-central'
    info=requests.get(url+'/bucket/'+bucket,headers=h,timeout=20)
    info.raise_for_status()
    if info.json().get('public') is not False: raise RuntimeError('Se requiere Storage privado')
    raw=gzip.compress(json.dumps(report,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode())
    if len(raw)>4000000:raise ValueError('Informe demasiado grande')
    for file in [f"{report['day']}.json.gz",'latest.json.gz']:
        response=requests.post(url+'/object/'+bucket+'/'+file,headers={**h,'x-upsert':'true','Content-Type':'application/gzip','Cache-Control':'0'},data=raw,timeout=60)
        response.raise_for_status()
    print('Storage privado verificado',len(raw))

def main():
    os.umask(0o077)
    lock=(STATE/'audit.lock').open('a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    day=dt.date.today()
    with tempfile.TemporaryDirectory(dir=STATE) as tmp:
        target=Path(tmp)/'replay'
        subprocess.run([sys.executable,str(HERE/'replay.py'),str(ROOT),str(target)],check=True,timeout=900)
        report=evaluate(target,day)
    print({k:(v['rows'],len(v['diff'])) for k,v in report['channels'].items()},report['warnings'])
    if '--publish' in sys.argv:
        upload(report)
        tmp=STATE/'history.tmp'
        tmp.write_text(json.dumps(report['history']))
        tmp.replace(STATE/'history.json')

if __name__=='__main__':main()

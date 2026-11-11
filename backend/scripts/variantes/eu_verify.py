# Verifica padres enviados en FR/IT/DE: ASIN, estado, hijos vinculados, errores -> eu_verify.json
# uso: eu_verify.py <dir> [PARENT-SKU ...]
import sys,json,collections
S=sys.argv[1]; sys.path.insert(0,S)
from eu_sp import *
from concurrent.futures import ThreadPoolExecutor
L=[json.loads(l) for l in open(f"{S}/eu_write_log.jsonl")]
sent=collections.defaultdict(set)
for x in L:
    if x['op']=='PATCH child' and x.get('resp',{}).get('status')=='ACCEPTED': sent[(x['mp'],x['parent'])].add(x['sku'])
keys=[k for k in sent if not sys.argv[2:] or k[1] in sys.argv[2:]]
def chk(k):
    code,p=k; st,j=get_full(p,MPS[code][0]); s=(j.get('summaries') or [{}])[0]
    kids={c for m in (j.get('relationships') or []) for r in m['relationships'] for c in r.get('childSkus',[])}
    errs=[(i['code'],i['message'][:100]) for i in j.get('issues',[]) if i['severity']=='ERROR']
    return {"mp":code,"parent":p,"asin":s.get('asin'),"status":s.get('status'),"linked":len(kids&sent[k]),"sent":len(sent[k]),"missing":sorted(sent[k]-kids),"errors":errs}
with ThreadPoolExecutor(4) as ex: R=list(ex.map(chk,keys))
for r in R: print(r['mp'],r['parent'],r['asin'],r['status'],f"{r['linked']}/{r['sent']}",r['errors'][:2])
json.dump(R,open(f"{S}/eu_verify.json","w"),ensure_ascii=False,indent=1)
t=collections.Counter(r['mp'] for r in R if r['asin']); print('con ASIN',dict(t),'| hijos vinculados',sum(r['linked'] for r in R),'/',sum(r['sent'] for r in R))

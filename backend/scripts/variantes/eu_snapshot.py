# Snapshot: familias vivas en ES (padres del write_log) + estado de cada SKU en FR/IT/DE -> eu_state.json
import sys,json
S=sys.argv[1]; sys.path.insert(0,S)
from eu_sp import *
from concurrent.futures import ThreadPoolExecutor
L=[json.loads(l) for l in open(f"{S}/write_log.jsonl")]
parents=sorted({x['sku'] for x in L if x['op']=='PUT parent' and x.get('resp',{}).get('status')=='ACCEPTED'})
def slim(st,j):
    return {"st":st,"summaries":j.get('summaries'),"attributes":j.get('attributes'),"relationships":j.get('relationships'),
            "issues":[i for i in j.get('issues',[]) if i.get('severity')=='ERROR']}
with ThreadPoolExecutor(6) as ex:
    P=dict(zip(parents,ex.map(lambda s:slim(*get_full(s,ES)),parents)))
fam={}
for p,d in P.items():
    kids=[c for m in (d['relationships'] or []) for r in m['relationships'] for c in r.get('childSkus',[])]
    if kids: fam[p]=kids
kids=sorted({c for v in fam.values() for c in v})
print(len(P),'padres',len(fam),'con hijos',len(kids),'hijos',flush=True)
with ThreadPoolExecutor(6) as ex:
    C={k:{"ES":slim(*get_full(k,ES))} for k in kids}
    for code,(mp,_,_) in MPS.items():
        for k,r in zip(kids,ex.map(lambda s:slim(*get_full(s,mp)),kids)): C[k][code]=r
        print(code,'ok',flush=True)
    for code,(mp,_,_) in MPS.items():
        for p,r in zip(fam,ex.map(lambda s:slim(*get_full(s,mp)),list(fam))): P[p][code]=r
json.dump({"parents":P,"families":fam,"children":C},open(f"{S}/eu_state.json","w"),ensure_ascii=False)
print('guardado eu_state.json')

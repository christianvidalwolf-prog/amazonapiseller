# Replica familias ES en FR/IT/DE: PUT padre (textos traducidos) + PATCH hijos (relación + talla/color traducidos)
# uso: eu_run.py <dir> <FR|IT|DE> preview|submit [PARENT-SKU ...]
import sys,json,copy,re,collections,html
S=sys.argv[1]; sys.path.insert(0,S)
from eu_sp import *
import types; sys.modules.setdefault('pandas',types.ModuleType('pandas'))  # create_listings_eu lo importa, no se usa aquí
from translate_listings_eu import translate_text,save_cache
code,mode=sys.argv[2],sys.argv[3]; only=set(sys.argv[4:])
MP,LOC,LANG=MPS[code]
D=json.load(open(f"{S}/eu_state.json")); P,FAM,C=D['parents'],D['families'],D['children']
wl=[json.loads(l) for l in open(f"{S}/write_log.jsonl")]
THEME={}  # tema enviado en ES por grupo -> padre
for x in wl:
    if x['op']=='PUT parent' and x.get('resp',{}).get('status')=='ACCEPTED': THEME[x['sku']]=x['group']
TXT={'item_name','bullet_point','product_description','generic_keyword','material'}
DROP={'merchant_shipping_group','recommended_browse_nodes','variation_theme','child_parent_sku_relationship','parentage_level'}
def log(o): open(f"{S}/eu_write_log.jsonl","a").write(json.dumps({"t":time.time(),"mp":code,**o},ensure_ascii=False)+"\n")
def tr(s):
    if not s or not re.search(r'[A-Za-zÁÉÍÓÚáéíóúñÑ]{2}',s) or LANG=='es': return s
    t=html.unescape(re.sub(r'<[^>]+>','',translate_text(s,LANG) or '')).strip()  # MyMemory a veces devuelve <g id=..>
    if not t: return s
    return t[0].upper()+t[1:] if s[0].isupper() else t
def v(x): return [{"value":x,"marketplace_id":MP}]
def vl(x): return [{"value":x,"language_tag":LOC,"marketplace_id":MP}]
def remap(vals,translate):
    out=[]
    for x in vals:
        x=copy.deepcopy(x); x['marketplace_id']=MP
        if 'language_tag' in x:
            x['language_tag']=LOC
            if translate and isinstance(x.get('value'),str): x['value']=tr(x['value'])
        out.append(x)
    return out
def es_theme(p):
    t=P[p]['attributes'].get('variation_theme',[{}])[0].get('name','')
    return {'COLOR/SIZE':'SIZE_NAME/COLOR_NAME','SIZE/COLOR':'SIZE_NAME/COLOR_NAME','COLOR':'COLOR_NAME','SIZE':'SIZE_NAME'}.get(t,t)
def es_val(a,k): return ((a.get(k) or [{}])[0]).get('value')
def mp_ok(r): return r and r['st']==200 and r.get('summaries')
bad_total=collections.Counter(); done=[]
# reanudar: padres/hijos ya aceptados en este marketplace
DONE_P=set(); DONE_K=collections.defaultdict(set)
try:
    for l in open(f"{S}/eu_write_log.jsonl"):
        x=json.loads(l)
        if x['mp']!=code or x.get('resp',{}).get('status')!='ACCEPTED': continue
        if x['op']=='PUT parent': DONE_P.add(x['sku'])
        if x['op']=='PATCH child': DONE_K[x['parent']].add(x['sku'])
except FileNotFoundError: pass
# browse node por productType sacado de cualquier listing propio en este marketplace
NODE={}
for k,d in C.items():
    r=d.get(code)
    if mp_ok(r) and (r.get('attributes') or {}).get('recommended_browse_nodes'):
        NODE.setdefault(r['summaries'][0]['productType'],r['attributes']['recommended_browse_nodes'][0]['value'])
for p,kids in FAM.items():
    if only and p not in only: continue
    theme=es_theme(p)
    other=lambda k:[r for r in (C[k][code].get('attributes') or {}).get('child_parent_sku_relationship',[]) if r.get('parent_sku') not in (None,p)]
    ks=[k for k in kids if mp_ok(C[k].get(code)) and not other(k)]
    if len(ks)<2: print(p,'solo',len(ks),'hijos en',code,'- omito'); continue
    if p in DONE_P and set(ks)<=DONE_K[p]: continue
    # talla/color traducidos, sin duplicar combinaciones
    sc={}
    for k in ks:
        a=C[k]['ES']['attributes'] or {}
        sc[k]=(es_val(a,'size'),es_val(a,'color'))
    tsc={k:(tr(s) if s else s,tr(c) if c else c) for k,(s,c) in sc.items()}
    if len(set(tsc.values()))==len(tsc): sc=tsc
    pts={C[k][code]['summaries'][0]['productType'] for k in ks}
    ppt=P[p]['summaries'][0]['productType']
    pa={k:remap(val,k in TXT) for k,val in P[p]['attributes'].items() if k not in DROP}
    pa['brand']=vl('ROCKING GIFTS'); pa['manufacturer']=vl('ROCKING GIFTS')
    pa['parentage_level']=v('parent'); pa['variation_theme']=[{"name":theme,"marketplace_id":MP}]
    node=next((es_val(C[k][code]['attributes'] or {},'recommended_browse_nodes') for k in ks if (C[k][code]['attributes'] or {}).get('recommended_browse_nodes')),None)
    if node: pa['recommended_browse_nodes']=v(node)
    pbody={"productType":ppt,"requirements":"LISTING_PRODUCT_ONLY","attributes":pa}
    def patch(k,q):
        a=C[k][code]['attributes'] or {}; pt=C[k][code]['summaries'][0]['productType']
        s,c=sc[k]
        ps=[{"op":"replace","path":"/attributes/parentage_level","value":v('child')},
            {"op":"replace","path":"/attributes/child_parent_sku_relationship","value":[{"child_relationship_type":"variation","parent_sku":p,"marketplace_id":MP}]},
            {"op":"replace","path":"/attributes/variation_theme","value":[{"name":theme,"marketplace_id":MP}]},
            {"op":"replace","path":"/attributes/brand","value":vl('ROCKING GIFTS')}]
        if s: ps.append({"op":"replace","path":"/attributes/size","value":vl(s)})
        if c: ps.append({"op":"replace","path":"/attributes/color","value":vl(c)})
        if pt in ('SCULPTURE','LAMP'):
            pp=a.get('power_plug_type') or (C[k]['ES']['attributes'] or {}).get('power_plug_type')
            ps.append({"op":"replace","path":"/attributes/power_plug_type","value":remap(pp,False) if pp else v('no_plug')})
        for at,val in cextra.get(k,{}).items(): ps.append({"op":"replace","path":f"/attributes/{at}","value":val})
        return call("PATCH",k,MP,{"productType":pt,"patches":ps},q)
    def errs(st,r): return [(i['code'],i['message'][:110],i.get('attributeNames')) for i in r.get('issues',[]) if i['severity']=='ERROR'] or [(st,str(r)[:200])]
    def missing(e): return [a for c,_,an in e if c=='90220' for a in (an or [])]
    def fill(attrs,sources):
        out={}
        for at in attrs:
            if at=='recommended_browse_nodes' and NODE.get(ppt): out[at]=v(NODE[ppt]); continue
            src=next((x[at] for x in sources if x and x.get(at)),None)
            if not src and at=='fabric_type': src=next((x['material'] for x in sources if x and x.get('material')),None)
            if src: out[at]=remap(src,at in TXT)
        return out
    bad={}; cextra={}
    pdone=p in DONE_P; kdone=DONE_K.get(p,set())
    if not pdone:
        for _ in range(3):
            st,r=call("PUT",p,MP,pbody,{"mode":"VALIDATION_PREVIEW"})
            if r.get('status')=='VALID': bad.pop('PARENT',None); break
            bad['PARENT']=errs(st,r); add=fill(missing(bad['PARENT']),[C[k][code]['attributes'] for k in ks]+[C[k]['ES']['attributes'] for k in ks]+[P[p]['attributes']])
            if st!=400 and not (add.keys()-pa.keys()): break
            pa.update(add)
    for k in ks:
        if k in kdone: continue
        for _ in range(2):
            st,r=patch(k,{"mode":"VALIDATION_PREVIEW"})
            if r.get('status')=='VALID': bad.pop(k,None); break
            bad[k]=errs(st,r); add=fill(missing(bad[k]),[C[k]['ES']['attributes']]+[C[o][code]['attributes'] for o in ks if C[o][code]['summaries'][0]['productType']==C[k][code]['summaries'][0]['productType']])
            if not (add.keys()-cextra.get(k,{}).keys()): break
            cextra.setdefault(k,{}).update(add)
    for k,e in bad.items():
        for x in e: bad_total[(k=='PARENT',x[0])]+=1
    print(p,code,ppt,pts,theme,len(ks),'/',len(kids),'hijos','(padre ya creado)' if pdone else '','OK' if not bad else f'FALLOS {len(bad)}: {list(bad.items())[:2]}',flush=True)
    if mode=='submit' and 'PARENT' not in bad:
        if not pdone:
            st,r=call("PUT",p,MP,pbody); log({"op":"PUT parent","sku":p,"status":st,"resp":r})
            if r.get('status')!='ACCEPTED': print('  padre rechazado',r.get('issues')); continue
            time.sleep(2)
        n=0
        for k in ks:
            if k in kdone: continue
            if k in bad: log({"op":"SKIP child","sku":k,"parent":p,"errors":bad[k]}); continue
            st,r=patch(k,None); log({"op":"PATCH child","sku":k,"parent":p,"size_color":sc[k],"status":st,"resp":r}); n+=r.get('status')=='ACCEPTED'
        print('  enviado:',n,'hijos aceptados, omitidos',len(bad),flush=True); done.append(p)
save_cache()
print('RESUMEN errores (es_padre,código):',bad_total.most_common(15)); print('enviados',len(done))

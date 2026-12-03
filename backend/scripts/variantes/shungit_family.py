# Colgantes Shungit -> padre colganteshungit (ES). uso: shungit_family.py <variantes_dir> preview|submit [theme]
import sys,json,time
V=sys.argv[1]; sys.path.insert(0,V)
import sp
MP=sp.MP; PARENT='colganteshungit'; mode=sys.argv[2]; THEME=sys.argv[3] if len(sys.argv)>3 else 'STYLE_NAME'
ADD={'17385VCI':'Punta 3,5 cm','17259VCI':'Punta 4 cm','17262VCI':'Ojo de Horus','17276VCI':'Nudo Infinito','17277VCI':'Árbol de la Vida Latón',
'17279VCI':'Triqueta','17660VCI':'Gota','17661VCI':'Rombo','17662VCI':'Karelian Pearl','17663VCI':'Lente','17669VCI':'Metatrón','17704VCI':'Aleatorio',
'10224VCI':'Flor de la Vida Latón','4727VCI':'Ovalado Grande','5121VCI':'Ovalado Pequeño','7917VC':'Círculo Plata 925','8426VC':'Biterminado Horizontal',
'10223VC':'Cho Ku Rei','10225VC':'Semilla de la Vida','1886VC':'Rodado'}
REMOVE=['1886RGVC','10233RGVC','10253RGVC','10617RGVC','10208RGVC']
def vl(x): return [{"value":x,"language_tag":"es_ES","marketplace_id":MP}]
def log(o): open(f"{V}/write_log.jsonl","a").write(json.dumps({"t":time.time(),"group":"shungit-colgantes",**o},ensure_ascii=False)+"\n")
def errs(r): return [(i['code'],i['message'][:150]) for i in r.get('issues',[]) if i.get('severity')=='ERROR']
def add_patches(style):
    return [{"op":"replace","path":"/attributes/parentage_level","value":[{"value":"child","marketplace_id":MP}]},
     {"op":"replace","path":"/attributes/child_parent_sku_relationship","value":[{"child_relationship_type":"variation","parent_sku":PARENT,"marketplace_id":MP}]},
     {"op":"replace","path":"/attributes/variation_theme","value":[{"name":THEME,"marketplace_id":MP}]},
     {"op":"replace","path":"/attributes/style","value":vl(style)},
     {"op":"replace","path":"/attributes/color","value":vl(style)}]
def rm_patches(a):
    return [{"op":"delete","path":"/attributes/"+k,"value":a[k]} for k in ('child_parent_sku_relationship','parentage_level','variation_theme') if k in a]
q={"mode":"VALIDATION_PREVIEW"} if mode=='preview' else None
for sku in REMOVE:
    j=sp.get_full(sku); pt=j['summaries'][0]['productType']
    st,r=sp.call("PATCH",sku,{"productType":pt,"patches":rm_patches(j['attributes'])},q)
    print('REMOVE',sku,pt,st,r.get('status'),errs(r)); 
    if mode=='submit': log({"op":"PATCH unlink","sku":sku,"status":st,"resp":r})
    time.sleep(0.3)
if mode=='submit': time.sleep(5)
for sku,style in ADD.items():
    j=sp.get_full(sku); pt=j['summaries'][0]['productType']
    ps=add_patches(style)
    if pt=='HOME': ps.append({"op":"replace","path":"/attributes/power_plug_type","value":j['attributes'].get('power_plug_type') or [{"value":"no_plug","marketplace_id":MP}]})
    st,r=sp.call("PATCH",sku,{"productType":pt,"patches":ps},q)
    print('ADD',sku,pt,style,st,r.get('status'),errs(r))
    if mode=='submit': log({"op":"PATCH child","sku":sku,"style":style,"status":st,"resp":r})
    time.sleep(0.3)

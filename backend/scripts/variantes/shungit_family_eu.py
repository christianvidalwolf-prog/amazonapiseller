# Colgantes Shungit -> padre colganteshungitvarios (DE/FR/IT, tema COLOR). uso: shungit_family_eu.py <variantes_dir> <state.json> preview|submit [DE,FR,IT]
import sys,json,time,os
sys.argv[1:3]=[os.path.abspath(x) for x in sys.argv[1:3]]  # sp hace chdir a la raíz del repo al importarse
V=sys.argv[1]; sys.path.insert(0,V)
import sp
d=json.load(open(sys.argv[2])); fam=d['fam']; ST=d['state']; mode=sys.argv[3]; only=(sys.argv[4].split(',') if len(sys.argv)>4 else ['DE','FR','IT'])
PARENT='colganteshungitvarios'; THEME='COLOR'
MPS={'DE':('A1PA6795UKMFR9','de_DE'),'FR':('A13V1IB3VIYZZH','fr_FR'),'IT':('APJ6JRA9NG5V4','it_IT')}
REMOVE=['1886RGVC','10233RGVC','10253RGVC','10617RGVC','10208RGVC']
T={ # sku: (DE, FR, IT) valor de color cuando el SKU aún no tiene uno
'17385VCI':('Spitze 3,5 cm','Pointe 3,5 cm','Punta 3,5 cm'),'17259VCI':('Spitze 4 cm','Pointe 4 cm','Punta 4 cm'),
'17262VCI':('Auge des Horus',"Œil d'Horus",'Occhio di Horus'),'17276VCI':('Unendlichkeitsknoten','Nœud infini','Nodo infinito'),
'17277VCI':('Lebensbaum Messing','Arbre de vie laiton','Albero della vita ottone'),'17279VCI':('Triquetra','Triquetra','Triquetra'),
'17660VCI':('Tropfen','Goutte','Goccia'),'17661VCI':('Rhombus','Losange','Rombo'),'17662VCI':('Karelische Perle','Perle de Carélie','Perla di Carelia'),
'17663VCI':('Linse','Lentille','Lente'),'17669VCI':('Metatron','Metatron','Metatron'),'17704VCI':('Zufällig','Aléatoire','Casuale'),
'10224VCI':('Blume des Lebens Messing','Fleur de vie laiton','Fiore della vita ottone'),'4727VCI':('Großes Oval','Grand ovale','Ovale grande'),
'5121VCI':('Kleines Oval','Petit ovale','Ovale piccolo'),'7917VC':('Kreis Silber 925','Cercle argent 925','Cerchio argento 925'),
'8426VC':('Doppelender horizontal','Biterminé horizontal','Biterminato orizzontale'),'10223VC':('Cho Ku Rei','Cho Ku Rei','Cho Ku Rei'),
'10225VC':('Saat des Lebens','Graine de vie','Seme della vita'),'1886VC':('Trommelstein','Pierre roulée','Burattato'),
'1884VCFBA':('Großer Kreis','Grand cercle','Cerchio grande'),'7277VCFBA':('Kleiner Donut','Petit beignet','Ciambella piccola'),
'2184RGVC':('Donut','Donut','Ciambella'),'7097RGVC':('Blume des Lebens','Fleur de vie','Fiore della vita'),'7495RGVC':('Halbmond','Demi-lune','Mezzaluna'),
'10226RGVC':('Om','Om','Om'),'10229RGVC':('Lotusblume','Fleur de lotus','Fiore di loto'),'11207RGVC':('Geometrische Form','Forme géométrique','Forma geometrica'),
'11214RGVC':('Geometrische Form II','Forme géométrique II','Forma geometrica II'),'11217RGVC':('Geometrische Form III','Forme géométrique III','Forma geometrica III'),
'11218RGVC':('Geometrische Form IV','Forme géométrique IV','Forma geometrica IV')}
def log(o): open(f"{V}/eu_write_log.jsonl","a").write(json.dumps({"t":time.time(),"group":"shungit-colgantes",**o},ensure_ascii=False)+"\n")
def errs(r): return [(i['code'],i['message'][:130]) for i in r.get('issues',[]) if i.get('severity')=='ERROR']
q={"mode":"VALIDATION_PREVIEW"} if mode=='preview' else None
for ci,c in enumerate(['DE','FR','IT']):
    if c not in only: continue
    mp,lang=MPS[c]; sp.set_marketplace(mp)
    cur=lambda s: ST[f'{c}|{s}']
    par=lambda r: r['par'][0].get('parent_sku') if r.get('par') else None
    used={(cur(s)['color'] or [{}])[0].get('value','').lower() for s in fam if cur(s)['http']==200 and par(cur(s))==PARENT and cur(s).get('color')}
    for sku in REMOVE:
        r0=cur(sku)
        if r0['http']!=200 or not par(r0): print(c,'REMOVE',sku,'skip (no enlazado)'); continue
        ps=[{"op":"delete","path":"/attributes/"+k,"value":r0[a]} for k,a in (('child_parent_sku_relationship','par'),('parentage_level','pl'),('variation_theme','vt')) if r0.get(a)]
        st,r=sp.call("PATCH",sku,{"productType":r0['pt'],"patches":ps},q); print(c,'REMOVE',sku,r0['pt'],st,r.get('status'),errs(r))
        if mode=='submit': log({"mp":c,"op":"PATCH unlink","sku":sku,"status":st,"resp":r})
        time.sleep(0.3)
    if mode=='submit': time.sleep(5)
    for sku in fam:
        r0=cur(sku)
        if r0['http']!=200: print(c,'SKIP',sku,'no existe en',c); continue
        if par(r0)==PARENT: continue
        if not r0.get('asin'): print(c,'SKIP',sku,'sin ASIN',r0['issues'][:2]); continue
        b=(r0.get('brand') or [{}])[0].get('value') or ''
        if b and b.upper()!='ROCKING GIFTS': print(c,'SKIP',sku,'marca:',b); continue
        color=(r0['color'][0]['value'] if r0.get('color') else None) or (T[sku][ci] if sku in T else None)
        if not color: print(c,'SKIP',sku,'sin traducción'); continue
        if color.lower() in used: print(c,'SKIP',sku,'color duplicado',color); continue
        used.add(color.lower())
        ps=[{"op":"replace","path":"/attributes/parentage_level","value":[{"value":"child","marketplace_id":mp}]},
            {"op":"replace","path":"/attributes/child_parent_sku_relationship","value":[{"child_relationship_type":"variation","parent_sku":PARENT,"marketplace_id":mp}]},
            {"op":"replace","path":"/attributes/variation_theme","value":[{"name":THEME,"marketplace_id":mp}]},
            {"op":"replace","path":"/attributes/color","value":[{"value":color,"language_tag":lang,"marketplace_id":mp}]}]
        if not b: ps.append({"op":"replace","path":"/attributes/brand","value":[{"value":"ROCKING GIFTS","language_tag":lang,"marketplace_id":mp}]})
        if r0['pt']=='HOME': ps.append({"op":"replace","path":"/attributes/power_plug_type","value":r0.get('plug') or [{"value":"no_plug","marketplace_id":mp}]})
        st,r=sp.call("PATCH",sku,{"productType":r0['pt'],"patches":ps},q); print(c,'ADD',sku,r0['pt'],'|',color,'|',par(r0) or '-',st,r.get('status'),errs(r))
        if mode=='submit': log({"mp":c,"op":"PATCH child","sku":sku,"color":color,"status":st,"resp":r})
        time.sleep(0.3)

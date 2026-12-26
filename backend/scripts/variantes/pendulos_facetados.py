# Péndulos de mineral facetados ROCKING GIFTS -> padre pendulosfacetados (tema COLOR), ES/DE/FR/IT.
# uso: pendulos_facetados.py <variantes_dir> preview|submit [ES,DE,FR,IT]
import sys,json,time
V=sys.argv[1]; sys.path.insert(0,V)
import sp
mode=sys.argv[2]; only=(sys.argv[3].split(',') if len(sys.argv)>3 else ['ES','DE','FR','IT'])
PARENT='pendulosfacetados'; THEME='COLOR'
FORCE_BRAND=set()
MPS={'ES':('A1RKKUPIHCS9HS','es_ES'),'DE':('A1PA6795UKMFR9','de_DE'),'FR':('A13V1IB3VIYZZH','fr_FR'),'IT':('APJ6JRA9NG5V4','it_IT')}
IDX={'ES':0,'DE':1,'FR':2,'IT':3}
PBULL={'DE':['Facettiertes Pendel aus echtem Mineralstein mit Metallkette','Verschiedene Mineralien zur Auswahl','Geeignet für Radiästhesie, Meditation und Reiki'],
'FR':['Pendule facetté en pierre minérale naturelle avec chaîne en métal','Plusieurs minéraux au choix','Adapté à la radiesthésie, la méditation et le reiki'],
'IT':['Pendolo sfaccettato in pietra minerale naturale con catenella in metallo','Diversi minerali tra cui scegliere','Adatto a radiestesia, meditazione e reiki']}
PDESC={'DE':'Facettierte Pendel aus natürlichem Mineralstein mit Metallkette. Jeder Stein ist ein Naturprodukt, Farbe und Maserung können leicht variieren.',
'FR':'Pendules facettés en pierre minérale naturelle avec chaîne en métal. Chaque pierre est un produit naturel : la couleur et le veinage peuvent varier légèrement.',
'IT':'Pendoli sfaccettati in pietra minerale naturale con catenella in metallo. Ogni pietra è un prodotto naturale: colore e venature possono variare leggermente.'}
PTITLE={'DE':'ROCKING GIFTS Facettierte Pendel aus Mineralstein','FR':'ROCKING GIFTS Pendules Facettés en Pierre Minérale','IT':'ROCKING GIFTS Pendoli Sfaccettati in Pietra Minerale'}
# sku: (ES, DE, FR, IT) — valor de color si el SKU aún no está enlazado al padre
T={
# nuevos (sin padre o en pendulosreiki)
'13496VCT':('Angelita','Angelit','Angélite','Angelite'),'13352VCT':('Aragonito Azul','Blauer Aragonit','Aragonite bleue','Aragonite blu'),
'13493VCT':('Fluorita Arco Iris','Regenbogenfluorit','Fluorite arc-en-ciel','Fluorite arcobaleno'),'13353VCT':('Fluorita Verde','Grüner Fluorit','Fluorite verte','Fluorite verde'),
'1239VCI':('Hematita','Hämatit','Hématite','Ematite'),'13489VCT':('Jade Verde','Grüne Jade','Jade vert','Giada verde'),
'13351VCT':('Jaspe Mokaita','Mookait-Jaspis','Jaspe mokaïte','Diaspro mookaite'),'13494VCT':('Labradorita','Labradorit','Labradorite','Labradorite'),
'13495VCT':('Lapislázuli','Lapislazuli','Lapis-lazuli','Lapislazzuli'),'4905VCT':('Obsidiana Negra','Schwarzer Obsidian','Obsidienne noire','Ossidiana nera'),
'13497VCT':('Opalina','Opalit','Opaline','Opalite'),'13354VCT':('Prehnita','Prehnit','Préhnite','Prehnite'),
'13487VCT':('Rubí con Zoisita','Rubin-Zoisit','Rubis zoïsite','Rubino zoisite'),'13488VCT':('Sangre de Dragón','Drachenblut-Jaspis','Sang de dragon','Sangue di drago'),
'13371VCT':('Sodalita','Sodalith','Sodalite','Sodalite'),
'11558VC':('Cuarzo Verde','Grüner Quarz','Quartz vert','Quarzo verde'),'11559VC':('Amazonita','Amazonit','Amazonite','Amazzonite'),'11560VC':('Amazonita A','Amazonit A','Amazonite A','Amazzonite A'),
# clásicos antiguos (348VC Amatista, 347VC Cuarzo Rosa, 1981VC Piedra Luna, 1984VC0 Ágata, 1982VCO Cuarzo Lechoso): fuera,
# Amazon rechaza el cambio de marca (5995 / 8541) en los cuatro países (preview 2026-10-04)
# ya hijos en ES (para enlazarlos donde falten)
'17721VCI':('Adularia','Adular','Adulaire','Adularia'),'17253VCI':('Cuarzo Blanco','Bergkristall','Cristal de roche','Quarzo ialino'),
'15983VCI':('Cuarzo Limón','Zitronenquarz','Quartz citron','Quarzo limone'),'13846VCI':('Cuarzo Naranja','Orangenquarz','Quartz orange','Quarzo arancione'),
'15984VCI':('Ágata Musgo 3,5 cm','Moosachat 3,5 cm','Agate mousse 3,5 cm','Agata muschiata 3,5 cm'),'13490VCT':('Ágata Musgosa','Moosachat','Agate mousse','Agata muschiata'),
'14300VCI':('Ágata Negra','Schwarzer Achat','Agate noire','Agata nera'),'15982VCI':('Aragonito Marrón','Brauner Aragonit','Aragonite brune','Aragonite marrone'),
'4222VCI':('Cuarzo Azul','Blauquarz','Quartz bleu','Quarzo blu'),'13853VCI':('Cuarzo Fresa','Erdbeerquarz','Quartz fraise','Quarzo fragola'),
'13844VCI':('Howlita','Howlith','Howlite','Howlite'),'13845VCI':('Jaspe Dálmata','Dalmatiner-Jaspis','Jaspe dalmatien','Diaspro dalmata'),
'14299VCI':('Jaspe Rojo','Roter Jaspis','Jaspe rouge','Diaspro rosso'),'9118VC':('Jaspe Unakita','Unakit','Unakite','Unakite'),
'13491VCT':('Kambaba','Kambaba-Jaspis','Jaspe kambaba','Diaspro kambaba'),'17254VCI':('Lepidolita','Lepidolith','Lépidolite','Lepidolite'),
'13849VCI':('Obsidiana Caoba','Mahagoni-Obsidian','Obsidienne acajou','Ossidiana mogano'),'1237VCI':('Ojo de Tigre','Tigerauge','Œil de tigre','Occhio di tigre'),
'13848VCI':('Rodonita','Rhodonit','Rhodonite','Rodonite'),'13486VCT':('Serpentina','Serpentin','Serpentine','Serpentino'),
'4168VCI':('Shungit','Schungit','Shungite','Shungite'),'17224VCI':('Jaspe Brechado','Brekzien-Jaspis','Jaspe bréchique','Diaspro brecciato'),
'13850VCI':('Jaspe Fósil','Fossiler Jaspis','Jaspe fossile','Diaspro fossile')}
def log(o): open(f"{V}/{'write_log' if o['mp']=='ES' else 'eu_write_log'}.jsonl","a").write(json.dumps({"t":time.time(),"group":"pendulos-facetados",**o},ensure_ascii=False)+"\n")
def errs(r): return [(i['code'],i['message'][:130]) for i in r.get('issues',[]) if i.get('severity')=='ERROR']
q={"mode":"VALIDATION_PREVIEW"} if mode=='preview' else None
for c in only:
    mp,lang=MPS[c]; sp.set_marketplace(mp)
    st,p=sp.call("GET",PARENT,params={"includedData":"summaries,relationships"})
    if st!=200:
        # el padre no existe en este país: se crea (solo producto, sin oferta)
        body={"productType":"HOME","requirements":"LISTING_PRODUCT_ONLY","attributes":{
            "item_name":[{"value":PTITLE[c],"language_tag":lang,"marketplace_id":mp}],"brand":[{"value":"ROCKING GIFTS","language_tag":lang,"marketplace_id":mp}],
            "parentage_level":[{"value":"parent","marketplace_id":mp}],"child_parent_sku_relationship":[{"child_relationship_type":"variation","marketplace_id":mp}],
            "variation_theme":[{"name":THEME,"marketplace_id":mp}],"country_of_origin":[{"value":"ES","marketplace_id":mp}],
            "batteries_required":[{"value":False,"marketplace_id":mp}],"condition_type":[{"value":"new_new","marketplace_id":mp}],
            "supplier_declared_dg_hz_regulation":[{"value":"not_applicable","marketplace_id":mp}],
            "supplier_declared_has_product_identifier_exemption":[{"value":True,"marketplace_id":mp}],
            "bullet_point":[{"value":x,"language_tag":lang,"marketplace_id":mp} for x in PBULL[c]],
            "product_description":[{"value":PDESC[c],"language_tag":lang,"marketplace_id":mp}]}}
        st,r=sp.call("PUT",PARENT,body,{"mode":"VALIDATION_PREVIEW"}); print(c,'CREAR PADRE preview',st,r.get('status'),errs(r))
        if r.get('status')!='VALID': continue
        if mode=='submit':
            st,r=sp.call("PUT",PARENT,body); print(c,'CREAR PADRE',st,r.get('status'),errs(r)); log({"mp":c,"op":"PUT parent","sku":PARENT,"status":st,"resp":r})
            if r.get('status')!='ACCEPTED': continue
            time.sleep(10)
        p={"summaries":[{}]}
    kids=set(((p.get('relationships') or [{}])[0].get('relationships') or [{}])[0].get('childSkus',[]))
    print(c,'PADRE',p['summaries'][0].get('asin'),p['summaries'][0].get('productType'),'hijos actuales',len(kids))
    for sku,names in T.items():
        if sku in kids: continue
        st,j=sp.call("GET",sku,params={"includedData":"summaries,attributes"}); time.sleep(0.2)
        if st!=200: print(c,'SKIP',sku,'no existe'); continue
        s=(j.get('summaries') or [{}])[0]; a=j.get('attributes',{})
        if not s.get('asin'): print(c,'SKIP',sku,'sin ASIN'); continue
        b=(a.get('brand') or [{}])[0].get('value') or ''
        if b and b.upper()!='ROCKING GIFTS' and sku not in FORCE_BRAND: print(c,'SKIP',sku,'marca:',b); continue
        pt=s['productType']; color=names[IDX[c]]; old=(a.get('child_parent_sku_relationship') or [{}])[0].get('parent_sku') or '-'
        ps=[{"op":"replace","path":"/attributes/parentage_level","value":[{"value":"child","marketplace_id":mp}]},
            {"op":"replace","path":"/attributes/child_parent_sku_relationship","value":[{"child_relationship_type":"variation","parent_sku":PARENT,"marketplace_id":mp}]},
            {"op":"replace","path":"/attributes/variation_theme","value":[{"name":THEME,"marketplace_id":mp}]},
            {"op":"replace","path":"/attributes/color","value":[{"value":color,"language_tag":lang,"marketplace_id":mp}]}]
        if not b or b.upper()!='ROCKING GIFTS': ps.append({"op":"replace","path":"/attributes/brand","value":[{"value":"ROCKING GIFTS","language_tag":lang,"marketplace_id":mp}]})
        if pt=='HOME': ps.append({"op":"replace","path":"/attributes/power_plug_type","value":a.get('power_plug_type') or [{"value":"no_plug","marketplace_id":mp}]})
        st,r=sp.call("PATCH",sku,{"productType":pt,"patches":ps},{"mode":"VALIDATION_PREVIEW"})
        if mode=='submit' and r.get('status')=='VALID': st,r=sp.call("PATCH",sku,{"productType":pt,"patches":ps})
        print(c,'ADD',sku,pt,'|',color,'| antes:',old,st,r.get('status'),errs(r))
        if mode=='submit': log({"mp":c,"op":"PATCH child","sku":sku,"color":color,"status":st,"resp":r})
        time.sleep(0.3)

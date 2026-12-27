"""Ejecutar desde la raíz con python3 scripts/catalogo_local.py (openpyxl, xlrd)."""
import csv, json, re, unicodedata
from datetime import datetime
from pathlib import Path
from decimal import Decimal
import openpyxl, xlrd

out = Path.home() / 'Downloads'
stock = Path.home() / 'Stock'
def book(path):
    return openpyxl.load_workbook(path, read_only=True, data_only=True)

def cents(x):
    return round(Decimal(str(x or 0).replace(',', '.')) * 100)

base = book(out / 'Catalogo_ES_2026-12-27.xlsx')['Catálogo'].values
next(base)
items = {r[0]: [r[1], r[2], r[3], r[5], r[6], r[7], r[8] or '', r[9] or ''] for r in base}
tred = {str(int(n)) for n in xlrd.open_workbook(str(stock/'STOCK TREDISER.xls')).sheet_by_index(0).col_values(0) if isinstance(n,float)}
rules = {
 'Hogar/Iluminación':'lampara|lavalampe|lava-lampe|lampada lavica|lampe de bureau',
 'Bisutería/Pulseras':'pulsera|brazalete',
 'Bisutería/Componentes':'hilo|donut|cuentas',
 'Minerales/Piedras':'piedras moqui|shungit',
 'Aromas y velas/Rituales':'defumar|sahumo',
 'Cocina y mesa/Menaje':'servilletero|pinchero',
 'Accesorios de fumador/Accesorios':'filtros|cortapuros',
 'Regalo y ocio/Envoltorios':'papel de regalo|papel craft',
 'Regalo y ocio/Juegos de mesa':'amarracos',
 'Regalo y ocio/Música':'bola musical|vinilo',
 'Regalo y ocio/Escritorio':'atril|calendario',
 'Hogar/Costura':'agujas de coser',

 'Cocina y mesa/Accesorios de fregadero':'estropajero|escurreplatos',
 'Cocina y mesa/Vajilla':'quesera|juego de cafe|cafetera|azucarero|teteras?|sopera|frutero|huevera|vajilla',
 'Minerales/Tallas':'monolito|selenita|orgonite|obelisco',
 'Bisutería/Colgantes':'colgante (barra|de plata|de mineral|de cuarzo)',
 'Regalo y ocio/Juegos':'poker|dados|baraja|ajedrez|domino|naipes|parchis|tapete',
 'Decoración/Instrumentos':'termometro|esfera armilar|lupa|catalejo|barometro|reloj de arena',
 'Decoración/Pared':'cartel|placa|mural|letrero|chapa decorativa|colgador|adorno|atrapasuenos',
 'Decoración/Adornos':'movil|globo|bola de cristal|barco|campana|caracola|concha|peana',
 'Hogar/Muebles':'vitrina|repisa|banqueta|mesilla|sillon|estante|revistero',
 'Complementos/Accesorios':'calzador|funda|paraguas|panuelo|gafas|sombrero|gorra|bolsa|bolsita|abanico',
 'Aromas y velas/Inciensos':'atado|sahumerio|sahumador|salvia|incienso|resina de',
 'Regalo y ocio/Papelería':'libro|postal|pegatina|tarjeta|iman|marcapaginas|lapices',
 'Accesorios de fumador/Tabaco y accesorios':'tabaco|cigarro|cigarrillo|clipper|cachimba|purero|pipa',
 'Jardín/Accesorios':'regadera|jardin|viento|macetero|sombrilla',
 'Hogar/Organización':'cajita|contenedor|organizador|papelera|bote|cofre|baul|cajonera',
}
vc = {x[1]:x[2] for x in csv.reader((stock/'minerales_stock_20261227.csv').open(encoding='utf-8-sig'),delimiter=';') if len(x)>2}
def classify(s, r):
    s=re.sub(r'(VC|CLM)(?:FBAsl|FBS|FB)$',r'\1',s)
    if s.startswith('amzn.gr.'):
        s=s[8:].split('-')[0]
    m = re.fullmatch(r'(\d+)(?:RG)?(MD|SG|VC|CLM|DC)(?:RG|CAR|R|RI|I|T|O|AS)?\d*(?:FBA)?',s.upper())
    if re.fullmatch(r'\d+(?:[A-Z]{2}-[A-Z]+SG(?:RG)?|SG[A-Z]{2}-[A-Z]+)(?:FBA)?',s):
        r[2],r[4]='Signes Grimalt','Solo sufijo'
    if m:
        if r[2]=='Pendiente':
            r[2]={'MD':'Trediser','SG':'Signes Grimalt','VC':'Vives de la Cortada','CLM':'DC Casa','DC':'DC Casa'}[m[2]]
            r[4]='Solo sufijo'
        if m[2]=='MD' and m[1] in tred:
            r[4]='Código + sufijo'
        if m[2]=='VC' and m[1] in vc:
            r[4]='Código + sufijo'
            cat=vc[m[1]]
            if r[5]=='Revisar':
                for family,pattern in [
                    ('Aromas y velas','Incienso|Quemadores|Posavelas'),
                    ('Minerales','Rodados|Chips|Meteoritos|Fósiles'),
                    ('Bisutería','Pendientes|Colgantes|Brazaletes|Anillos'),
                    ('Esoterismo','Péndulos'),('Bienestar','Masajeadores'),
                    ('Decoración','Madera grabada')]:
                    if re.match(pattern,cat):
                        r[:2]=[family,cat]
                        r[5]='Ficha proveedor'
                        break
    if r[5]=='Revisar':
        title=unicodedata.normalize('NFKD',r[6]).encode('ascii','ignore').decode().lower()
        matches=[(hit.start(),key) for key,pat in rules.items() if (hit:=re.search(r'\b(?:'+pat+r')\b',title[:95]))]
        if matches:
            r[:2]=min(matches)[1].split('/')
            r[5]='Título'
for x in csv.DictReader(Path("catalogo_amazon_es.csv").open(encoding="utf-8-sig"),delimiter="\t"):
    row=items.setdefault(x["seller-sku"],["Pendiente"]*3+["","Pendiente","Revisar","",""])
    row[3],row[6],row[7]=x["status"],x["item-name"],x["asin1"]
for s,r in items.items():
    classify(s,r)
def register(s,title,asin):
    if s in items: return
    other=items.get(s.removesuffix('FBA')) if s.endswith('FBA') else items.get(s+'FBA')
    if s.startswith('amzn.gr.'): other=items.get(s[8:].split('-')[0])
    r=['Pendiente']*3+['Sin ficha','Pendiente','Revisar',title or '',asin or '']
    if other and asin and other[7]==asin:
        r[:3]=other[:3]
        r[4]=r[5]='SKU + ASIN'
    classify(s,r)
    items[s]=r

events=[]
for f in sorted(Path('.').glob('ventas*202[56].csv')):
    for x in csv.DictReader(f.open(encoding='utf-8-sig'),delimiter=';'):
        ch=x['sales-channel']
        if x['item-status']!='Shipped' or x['currency']!='EUR' or ch.startswith('Non-Amazon'): continue
        s=x['sku'] or '(sin SKU)'
        register(s,x['product-name'],x['asin'])
        events.append([s,x['purchase-date'][:10],ch,int(x['quantity']),cents(x['item-price'])+cents(x['shipping-price']),None])
for x in list(book(stock/'Ventas 365.xlsx').worksheets[0].values)[1:]:
    if not any(x[5:17]): continue
    date=datetime.strptime(x[1],'%d.%m.%Y').date().isoformat()
    if not '2025-05-01'<=date<='2026-04-30':continue
    s=str(x[4])
    register(s,x[2],x[3])
    events.append([s,date,'Histórico de beneficio',int(x[5] or 0),cents(x[7]),cents(x[16]) if x[16]!=None else None])
data=json.dumps(dict(items=items,events=events),ensure_ascii=False,separators=(',',':'))
template=Path('frontend/public/catalogo.html').read_text()
(out/'Inteligencia-producto.json').write_text(data)
(out/'Inteligencia-producto.html').write_text(template.replace('"__LOCAL_DATA__"',data.replace('<',r'\u003c')))
print(len(items),len(events))

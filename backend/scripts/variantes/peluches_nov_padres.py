#!/usr/bin/env python3
# Fase 1: crea los padres de variante que faltan (4 familias nuevas en ES/DE/FR/IT + C550 en DE).
# Padre construido desde el hijo representativo en ES (o del padre ES para C550-DE), textos traducidos.
# uso: peluches_nov_padres.py preview | submit
import sys, json, copy, re, time, html

S = '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes'
sys.path.insert(0, S)
from eu_sp import call, MPS
import types as _t
sys.modules.setdefault('pandas', _t.ModuleType('pandas'))
sys.path.insert(0, '/Users/christianvidalwolf/AMAZON AWS SP-API')
from translate_listings_eu import translate_text, save_cache

ES_MP = 'A1RKKUPIHCS9HS'
MODE = sys.argv[1] if len(sys.argv) > 1 else 'preview'
LOG = f'{S}/peluches_nov_padres_log.jsonl'

NEW_FAMILIES = [
    # (psku, rep_hijo_ES, titulo_ES, países)
    ('PARENT-PELUCHE-CROISSANT-DCI',  '308995DCI', 'ROCKING GIFTS Peluche Croissant - Varios Tamaños y Diseños',
     ['ES', 'DE', 'FR', 'IT']),
    ('PARENT-PELUCHE-UNICORNIO-DCI',  '212574DCI', 'ROCKING GIFTS Peluche Unicornio - Varios Tamaños y Diseños',
     ['ES', 'DE', 'FR', 'IT']),
    ('PARENT-PELUCHE-DINOSAURIO-DCI', '307159DCI', 'ROCKING GIFTS Peluche Dinosaurio - Varios Tamaños y Colores',
     ['ES', 'DE', 'FR', 'IT']),
    ('PARENT-PELUCHE-NAVIDAD-DCI',    '308922DCI', 'ROCKING GIFTS Peluche Navidad - Varios Diseños',
     ['ES', 'DE', 'FR', 'IT']),
    # C550 no existe en DE: clonar del padre ES
    ('PARENT-C550-LLAVEROPELUC',      'PADRE_ES',  None, ['DE']),
]

TXT = {'item_name', 'bullet_point', 'product_description', 'generic_keyword', 'material'}
DROP = {'merchant_shipping_group', 'recommended_browse_nodes', 'variation_theme', 'child_parent_sku_relationship',
        'parentage_level', 'purchasable_offer', 'fulfillment_availability', 'externally_assigned_product_identifier'}
LANG = {'ES': 'es', 'DE': 'de', 'FR': 'fr', 'IT': 'it'}
LOC = {'ES': 'es_ES', 'DE': 'de_DE', 'FR': 'fr_FR', 'IT': 'it_IT'}

def log(o):
    open(LOG, 'a').write(json.dumps({"t": time.time(), **o}, ensure_ascii=False) + "\n")

def is_measure(s):
    return bool(re.fullmatch(r'[\d.,xX ×\-]+ ?(cm|CM)?', s or ''))

def tr(s, lang):
    if not s or lang == 'es' or not re.search(r'[A-Za-zÁÉÍÓÚáéíóúñÑÜü]{2}', s) or is_measure(s):
        return s
    t = html.unescape(re.sub(r'<[^>]+>', '', translate_text(s, lang) or '')).strip()
    if not t:
        return s
    return t[0].upper() + t[1:] if s[0].isupper() else t

def remap(vals, mp, loc, lang, translate):
    out = []
    for x in vals:
        x = copy.deepcopy(x); x['marketplace_id'] = mp
        if 'language_tag' in x:
            x['language_tag'] = loc
            if translate and isinstance(x.get('value'), str):
                x['value'] = tr(x['value'], lang)
        out.append(x)
    return out

def main():
    print(f'--- peluches nov padres ({MODE}) ---', flush=True)
    fallos = 0
    for psku, rep, titulo, countries in NEW_FAMILIES:
        # fuente de atributos en ES
        src_sku = rep if rep != 'PADRE_ES' else psku
        st, r = call('GET', src_sku, ES_MP, params={'includedData': 'summaries,attributes'})
        if st != 200:
            print(f'{psku}: fuente {src_sku} no disponible ({st})'); fallos += 1; continue
        ca = r.get('attributes') or {}
        pt = (r.get('summaries') or [{}])[0].get('productType', 'SCULPTURE')
        base_title = titulo or ((ca.get('item_name') or [{}])[0].get('value', ''))
        img = (ca.get('main_product_image_locator') or [{}])[0].get('media_location')
        for code in countries:
            mp = ES_MP if code == 'ES' else MPS[code][0]
            loc, lang = (LOC[code], LANG[code])
            st, r = call('GET', psku, mp, params={'includedData': 'summaries'})
            if st == 200:
                print(f'{psku} {code}: ya existe, omito', flush=True); continue
            pa = {}
            for k, val in ca.items():
                if k in DROP: continue
                pa[k] = remap(val, mp, loc, lang, k in TXT)
            pa['item_name'] = [{"value": tr(base_title, lang), "language_tag": loc, "marketplace_id": mp}]
            pa['brand'] = [{"value": 'ROCKING GIFTS', "language_tag": loc, "marketplace_id": mp}]
            pa['manufacturer'] = [{"value": 'ROCKING GIFTS', "language_tag": loc, "marketplace_id": mp}]
            pa['parentage_level'] = [{"value": 'parent', "marketplace_id": mp}]
            pa['variation_theme'] = [{"name": 'SIZE', "marketplace_id": mp}]
            pa['supplier_declared_has_product_identifier_exemption'] = [{"value": True, "marketplace_id": mp}]
            if img: pa['main_product_image_locator'] = [{"media_location": img, "marketplace_id": mp}]
            if pt in ('SCULPTURE', 'LAMP'): pa.setdefault('power_plug_type', [{"value": 'no_plug', "marketplace_id": mp}])
            # nodo de navegación del hijo en este mercado
            if rep != 'PADRE_ES':
                st2, r2 = call('GET', rep, mp, params={'includedData': 'attributes'})
                node = ((r2.get('attributes') or {}).get('recommended_browse_nodes') if st2 == 200 else None)
                if node: pa['recommended_browse_nodes'] = remap(node[:1], mp, loc, lang, False)
            body = {"productType": pt, "requirements": "LISTING_PRODUCT_ONLY", "attributes": pa}
            st, r = call('PUT', psku, mp, body, {"mode": "VALIDATION_PREVIEW"})
            errs = [(i['code'], i['message'][:110], i.get('attributeNames')) for i in r.get('issues', []) if i['severity'] == 'ERROR']
            if r.get('status') != 'VALID':
                print(f'{psku} {code}: preview {r.get("status")} {errs[:2]}', flush=True); fallos += 1; continue
            if MODE == 'submit':
                st, r = call('PUT', psku, mp, body)
                log({"mp": code, "sku": psku, "status": st, "resp": r})
                ok = r.get('status') == 'ACCEPTED'
                print(f'{psku} {code}: enviado {r.get("status")}', flush=True)
                if not ok: fallos += 1
                time.sleep(2)
            else:
                print(f'{psku} {code}: preview OK', flush=True)
    save_cache()
    print(f'RESUMEN ({MODE}): fallos={fallos}', flush=True)

if __name__ == '__main__':
    main()

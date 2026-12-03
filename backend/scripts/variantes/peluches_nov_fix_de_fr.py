#!/usr/bin/env python3
# Fase 1b:
#  A) Rellena los padres stub de FR (existen como listing vacío sin ASIN/parentage).
#  B) Reconstruye los listings huérfanos de DE (sin summaries/productType) directamente como hijos.
# uso: peluches_nov_fix_de_fr.py preview | submit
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
LOG = f'{S}/peluches_nov_fix_log.jsonl'

# A) stubs FR a rellenar: psku -> rep hijo ES para browse node/imagen
FR_STUBS = {
    'PARENT-PELUCHE-PELUCHE_RATONCITO_PÉREZ': '308990DCI',
    'PARENT-PELUCHE-PELUCHE_PERRO': '308930DCI',
    'PARENT-PELUCHE-REYES-MAGOS-DCI': '314326DCI',
}

# B) huérfanos DE: sku -> (padre_destino, size)
DE_ORPHANS = [
    ('308990DCI', 'PARENT-PELUCHE-PELUCHE_RATONCITO_PÉREZ', '30 cm'),
    ('308905DCI', 'PARENT-PELUCHE-PELUCHE_OSO', '45x35x55 cm'),
    ('22212300DCI', 'PARENT-PELUCHE-PELUCHE_PERRO', '45x25x40 cm'),
    ('309243DCI', 'PARENT-C550-LLAVEROPELUC', '45x35x45 cm'),
    ('314326DCI', 'PARENT-PELUCHE-REYES-MAGOS-DCI', '34x34x24 cm'),
    ('212574DCI', 'PARENT-PELUCHE-UNICORNIO-DCI', '57x50x57 cm'),
    ('308914DCI', 'PARENT-PELUCHE-UNICORNIO-DCI', '62x42x54 cm'),
    ('308916DCI', 'PARENT-PELUCHE-UNICORNIO-DCI', '60x40x53 cm'),
    ('308913DCI', 'PARENT-PELUCHE-DINOSAURIO-DCI', '60x50x50 cm'),
    ('308981DCI', 'PARENT-PELUCHE-NAVIDAD-DCI', '66x49x55 cm'),
]

TXT = {'item_name', 'bullet_point', 'product_description', 'generic_keyword', 'material'}
DROP = {'merchant_shipping_group', 'recommended_browse_nodes', 'variation_theme', 'child_parent_sku_relationship',
        'parentage_level', 'purchasable_offer', 'fulfillment_availability', 'externally_assigned_product_identifier'}

def log(o):
    open(LOG, 'a').write(json.dumps({"t": time.time(), **o}, ensure_ascii=False) + "\n")

def tr(s, lang):
    if not s or lang == 'es' or not re.search(r'[A-Za-zÁÉÍÓÚáéíóúñÑÜü]{2}', s):
        return s
    t = html.unescape(re.sub(r'<[^>]+>', '', translate_text(s, lang) or '')).strip()
    if not t: return s
    return t[0].upper() + t[1:] if s[0].isupper() else t

def remap(vals, mp, loc, lang, translate):
    out = []
    for x in vals:
        x = copy.deepcopy(x); x['marketplace_id'] = mp
        if 'language_tag' in x:
            x['language_tag'] = loc
            if translate and isinstance(x.get('value'), str): x['value'] = tr(x['value'], lang)
        out.append(x)
    return out

def main():
    print(f'--- fix DE/FR ({MODE}) ---', flush=True)
    fallos = 0
    mp_fr, loc_fr, lang_fr = MPS['FR']
    for psku, rep in FR_STUBS.items():
        st, r = call('GET', psku, mp_fr, params={'includedData': 'summaries,attributes'})
        s = (r.get('summaries') or [{}])[0]
        if st == 200 and s.get('asin'):
            print(f'FR {psku}: padre real ({s.get("asin")}), omito', flush=True); continue
        st, r = call('GET', rep, mp_fr, params={'includedData': 'attributes'})
        node = ((r.get('attributes') or {}).get('recommended_browse_nodes') if st == 200 else None)
        st, r = call('GET', psku, ES_MP, params={'includedData': 'attributes'})
        if st != 200:
            print(f'FR {psku}: padre ES no disponible'); fallos += 1; continue
        ca = r.get('attributes') or {}
        pa = {}
        for k, val in ca.items():
            if k in DROP: continue
            pa[k] = remap(val, mp_fr, loc_fr, lang_fr, k in TXT)
        base_title = (ca.get('item_name') or [{}])[0].get('value', '')
        pa['item_name'] = [{"value": tr(base_title, 'fr'), "language_tag": loc_fr, "marketplace_id": mp_fr}]
        pa['brand'] = [{"value": 'ROCKING GIFTS', "language_tag": loc_fr, "marketplace_id": mp_fr}]
        pa['manufacturer'] = [{"value": 'ROCKING GIFTS', "language_tag": loc_fr, "marketplace_id": mp_fr}]
        pa['parentage_level'] = [{"value": 'parent', "marketplace_id": mp_fr}]
        pa['variation_theme'] = [{"name": 'SIZE', "marketplace_id": mp_fr}]
        pa['supplier_declared_has_product_identifier_exemption'] = [{"value": True, "marketplace_id": mp_fr}]
        if node: pa['recommended_browse_nodes'] = remap(node[:1], mp_fr, loc_fr, lang_fr, False)
        body = {"productType": 'SCULPTURE', "requirements": "LISTING_PRODUCT_ONLY", "attributes": pa}
        st, r = call('PUT', psku, mp_fr, body, {"mode": "VALIDATION_PREVIEW"})
        errs = [(i['code'], i['message'][:110]) for i in r.get('issues', []) if i['severity'] == 'ERROR']
        if r.get('status') != 'VALID':
            print(f'FR {psku}: preview {r.get("status")} {errs[:2]}', flush=True); fallos += 1; continue
        if MODE == 'submit':
            st, r = call('PUT', psku, mp_fr, body)
            log({"mp": "FR", "sku": psku, "status": st, "resp": r})
            print(f'FR {psku}: enviado {r.get("status")}', flush=True)
            if r.get('status') != 'ACCEPTED': fallos += 1
            time.sleep(2)
        else:
            print(f'FR {psku}: preview OK', flush=True)

    mp_de, loc_de, lang_de = MPS['DE']
    for sku, psku, size in DE_ORPHANS:
        st, r = call('GET', sku, mp_de, params={'includedData': 'summaries,attributes'})
        if st == 200 and (r.get('summaries') or [{}])[0].get('productType'):
            print(f'DE {sku}: ya es listing real, omito', flush=True); continue
        a = r.get('attributes') or {}
        pt = 'SCULPTURE'
        pa = copy.deepcopy(a)
        # quitar campos de gestión que un PUT no debe llevar
        for k in ('purchasable_offer', 'fulfillment_availability'):
            pa.pop(k, None)
        pa['parentage_level'] = [{"value": 'child', "marketplace_id": mp_de}]
        pa['child_parent_sku_relationship'] = [{"child_relationship_type": "variation", "parent_sku": psku, "marketplace_id": mp_de}]
        pa['variation_theme'] = [{"name": 'SIZE', "marketplace_id": mp_de}]
        if size: pa['size'] = [{"value": size, "language_tag": loc_de, "marketplace_id": mp_de}]
        pa['brand'] = [{"value": 'ROCKING GIFTS', "language_tag": loc_de, "marketplace_id": mp_de}]
        pa.setdefault('power_plug_type', [{"value": 'no_plug', "marketplace_id": mp_de}])
        # el título debe coincidir con el catálogo DE (8541): usar el del propio ASIN en DE
        st2, r2 = call('GET', sku, ES_MP, params={'includedData': 'summaries'})
        asin = ((r2.get('summaries') or [{}])[0]).get('asin')
        if asin:
            import requests as _rq
            from auth import get_access_token, get_base_url as _gbu
            _r = _rq.get(f"{_gbu()}/catalog/2022-04-01/items/{asin}",
                         params={"marketplaceIds": mp_de, "includedData": "summaries"},
                         headers={"x-amz-access-token": get_access_token()}, timeout=30)
            de_title = ((_r.json().get('summaries') or [{}])[0]).get('itemName')
            if de_title:
                pa['item_name'] = [{"value": de_title, "language_tag": loc_de, "marketplace_id": mp_de}]
        # el PUT completo exige dimensiones/peso de paquete: derivarlos del producto
        dwh = (pa.get('item_depth_width_height') or [{}])[0]
        iw = (pa.get('item_weight') or [{}])[0]
        if dwh.get('height'):
            pa['item_package_dimensions'] = [{
                'height': copy.deepcopy(dwh.get('height', {})), 'width': copy.deepcopy(dwh.get('width', {})),
                'length': copy.deepcopy(dwh.get('depth', {})), 'marketplace_id': mp_de}]
        if iw.get('value') is not None:
            pa['item_package_weight'] = [copy.deepcopy(iw) | {"marketplace_id": mp_de}]
        body = {"productType": pt, "requirements": "LISTING_PRODUCT_ONLY", "attributes": pa}
        st, r = call('PUT', sku, mp_de, body, {"mode": "VALIDATION_PREVIEW"})
        errs = [(i['code'], i['message'][:110]) for i in r.get('issues', []) if i['severity'] == 'ERROR']
        if r.get('status') != 'VALID':
            print(f'DE {sku}: preview {r.get("status")} {errs[:2]}', flush=True); fallos += 1; continue
        if MODE == 'submit':
            st, r = call('PUT', sku, mp_de, body)
            log({"mp": "DE", "sku": sku, "parent": psku, "status": st, "resp": r})
            print(f'DE {sku}: enviado {r.get("status")}', flush=True)
            if r.get('status') != 'ACCEPTED': fallos += 1
            time.sleep(2)
        else:
            print(f'DE {sku}: preview OK -> hijo de {psku}', flush=True)
    save_cache()
    print(f'RESUMEN ({MODE}): fallos={fallos}', flush=True)

if __name__ == '__main__':
    main()

#!/usr/bin/env python3
# Agrupa los peluches DCI creados en nov-2026 en familias de variantes (ES/FR/IT/DE).
# ES: PATCH de los nuevos en las familias que ya existen + PUT padre para las 4 familias nuevas.
# FR/IT/DE: PUT padre traducido + PATCH de los hijos (las familias peluche de nov no existen ahí,
# salvo B201 gatos y C522 oso corazón en FR/IT, donde solo se añaden los nuevos).
# uso: peluches_nov_group.py preview|submit [FILTRO_PADRE ...]
import sys, json, copy, re, time, html

S = '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes'
sys.path.insert(0, S)
from eu_sp import call, MPS  # ojo: eu_sp hace os.chdir al raíz del repo al importarse
import types as _t
sys.modules.setdefault('pandas', _t.ModuleType('pandas'))
sys.path.insert(0, '/Users/christianvidalwolf/AMAZON AWS SP-API')
from translate_listings_eu import translate_text, save_cache

ES_MP = 'A1RKKUPIHCS9HS'
ES_LOC, ES_LANG = 'es_ES', 'es'
MODE = sys.argv[1] if len(sys.argv) > 1 else 'preview'
ONLY = set(sys.argv[2:])
LOG = f'{S}/peluches_nov_log.jsonl'

PLAN = {
    # --- familias ES existentes -> PATCH de los hijos nuevos ---
    'PARENT-PELUCHE-PELUCHE_RATONCITO_PÉREZ': {
        'nuevos': [('313222DCI', '70 cm', 'Marrón'), ('313226DCI', '63x45x57 cm', 'Marrón'), ('308994DCI', '26x19x23 cm', 'Rosa')],
        'eu': 'full',  # FR/IT/DE: no existe -> PUT padre + PATCH familia completa (10 hermanos + 3 nuevos)
    },
    'PARENT-PELUCHE-PELUCHE_GATO': {
        'nuevos': [('313201DCI', '25 cm', 'Multicolor'), ('313202DCI', '35 cm', 'Multicolor')],
        'eu': {'FR': ('PARENT-B201-PELUCHEGATOS', []), 'IT': ('PARENT-B201-PELUCHEGATOS', []),
               'DE': ('PARENT-B201-PELUCHEGATOS', ['313203DCI', '313207DCI', '313213DCI'])},
    },
    'PARENT-PELUCHE-PELUCHE_OSO': {
        'nuevos': [('308905DCI', '55 cm', 'Marrón')],
        'eu': {'FR': ('PARENT-C522-PELUCHEOSOCO', []), 'IT': ('PARENT-C522-PELUCHEOSOCO', []),
               'DE': ('PARENT-C522-PELUCHEOSOCO', ['308936DCI', '308937DCI'])},
    },
    'PARENT-PELUCHE-PELUCHE_PERRO': {
        'nuevos': [('22212300DCI', '45x25x40 cm', 'Marrón'), ('308930DCI', '20 cm', 'Multicolor')],
        'eu': 'full',
    },
    'PARENT-C550-LLAVEROPELUC': {
        'nuevos': [('309243DCI', '45x35x45 cm', 'Marrón'), ('308980DCI', '9 cm', 'Verde')],
        'eu': 'full',
    },
    'PARENT-PELUCHE-REYES-MAGOS-DCI': {
        'nuevos': [('314326DCI', '34x34x24 cm', 'Beige')],
        'eu': 'full',
    },
    # --- familias nuevas (no hay padre en ningún país) ---
    'PARENT-PELUCHE-CROISSANT-DCI': {
        'nuevos': [('308995DCI', '20 cm', 'Beige'), ('314331DCI', '50 cm', 'Marrón'),
                   ('314333DCI', '70x40x35 cm', 'Beige'), ('314334DCI', '32x22,5 cm', 'Marrón')],
        'title': 'ROCKING GIFTS Peluche Croissant - Varios Tamaños y Diseños',
        'eu': 'new',
    },
    'PARENT-PELUCHE-UNICORNIO-DCI': {
        'nuevos': [('212574DCI', '57x50x57 cm', 'Multicolor'), ('212576DCI', '42x38x57 cm', 'Blanco'),
                   ('212578DCI', '50 cm', 'Blanco'), ('308914DCI', '62 cm', 'Multicolor'),
                   ('308916DCI', '60x40x53 cm', 'Multicolor')],
        'title': 'ROCKING GIFTS Peluche Unicornio - Varios Tamaños y Diseños',
        'eu': 'new',
    },
    'PARENT-PELUCHE-DINOSAURIO-DCI': {
        'nuevos': [('307159DCI', '30 cm', 'Multicolor'), ('307160DCI', '40 cm', 'Multicolor'),
                   ('308911DCI', '60 cm', 'Verde'), ('308912DCI', '60 cm', 'Azul'),
                   ('308913DCI', '60 cm', 'Naranja'), ('308941DCI', '40 cm', 'Verde')],
        'title': 'ROCKING GIFTS Peluche Dinosaurio - Varios Tamaños y Colores',
        'eu': 'new',
    },
    'PARENT-PELUCHE-NAVIDAD-DCI': {
        'nuevos': [('308922DCI', '20 cm', 'Rojo'), ('308981DCI', '66x49x55 cm', 'Marrón')],
        'title': 'ROCKING GIFTS Peluche Navidad - Varios Diseños',
        'eu': 'new',
    },
}

TXT = {'item_name', 'bullet_point', 'product_description', 'generic_keyword', 'material'}
DROP = {'merchant_shipping_group', 'recommended_browse_nodes', 'variation_theme', 'child_parent_sku_relationship',
        'parentage_level', 'purchasable_offer', 'fulfillment_availability', 'externally_assigned_product_identifier'}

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

def v(x, mp): return [{"value": x, "marketplace_id": mp}]
def vl(x, mp, loc): return [{"value": x, "language_tag": loc, "marketplace_id": mp}]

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

def es_val(a, k):
    return ((a.get(k) or [{}])[0]).get('value')

def theme_of(attrs):
    return (attrs.get('variation_theme') or [{}])[0].get('name', '')

def child_skus_of(st, r):
    kids = []
    for x in (r.get('relationships') or []):
        for y in (x.get('relationships') or []):
            if y.get('childSkus'): kids = y['childSkus']
    return kids

def parent_sku_of(r):
    for x in (r.get('relationships') or []):
        for y in (x.get('relationships') or []):
            if y.get('parentSku'): return y['parentSku']
    return None

_cache = {}
def listing(sku, mp):
    key = (sku, mp)
    if key not in _cache:
        st, r = call('GET', sku, mp, params={'includedData': 'summaries,attributes,relationships'})
        _cache[key] = (st, r)
    return _cache[key]

def errs_of(r, n=2):
    return [(i['code'], i['message'][:n], i.get('attributeNames')) for i in r.get('issues', []) if i['severity'] == 'ERROR']

def build_eu_parent(psku, fam, mp, loc, lang):
    """Cuerpo PUT del padre para un mercado EU a partir del padre ES (o del hijo representativo)."""
    src = {}
    st, r = call('GET', psku, ES_MP, params={'includedData': 'attributes'})
    if st == 200 and r.get('attributes'):
        src = r['attributes']
    rep_sku = fam['nuevos'][0][0]
    st2, r2 = listing(rep_sku, ES_MP)
    ca = (r2.get('attributes') or {}) if st2 == 200 else {}
    pt = (r2.get('summaries') or [{}])[0].get('productType', 'SCULPTURE')
    if not src:
        src = {k: copy.deepcopy(val) for k, val in ca.items() if k not in DROP}
        src['item_name'] = vl(fam['title'], ES_MP, ES_LOC)
    pa = {}
    for k, val in src.items():
        if k in DROP: continue
        pa[k] = remap(val, mp, loc, lang, k in TXT)
    pa['brand'] = vl('ROCKING GIFTS', mp, loc)
    pa['manufacturer'] = vl('ROCKING GIFTS', mp, loc)
    pa['parentage_level'] = v('parent', mp)
    pa['variation_theme'] = [{"name": 'SIZE_NAME/COLOR_NAME', "marketplace_id": mp}]
    pa['supplier_declared_has_product_identifier_exemption'] = v(True, mp)
    if pt in ('SCULPTURE', 'LAMP'):
        pa.setdefault('power_plug_type', v('no_plug', mp))
    # nodo de navegación del propio hijo en este mercado
    st3, r3 = listing(rep_sku, mp)
    if st3 == 200:
        pt = (r3.get('summaries') or [{}])[0].get('productType', pt)
        node = (r3.get('attributes') or {}).get('recommended_browse_nodes')
        if node:
            pa['recommended_browse_nodes'] = remap(node[:1], mp, loc, lang, False)
        img = ((r3.get('attributes') or {}).get('main_product_image_locator') or [{}])[0].get('media_location')
        if img and 'main_product_image_locator' not in pa:
            pa['main_product_image_locator'] = [{"media_location": img, "marketplace_id": mp}]
    return pt, {"productType": pt, "requirements": "LISTING_PRODUCT_ONLY", "attributes": pa}

def main():
    print(f'--- peluches nov group ({MODE}) ---', flush=True)
    bad_total = {}
    def bad(key, msg=''):
        bad_total[key] = bad_total.get(key, 0) + 1
        print(f'    ✗ {key} {msg}', flush=True)

    es_parents_attrs = {}
    for psku, fam in PLAN.items():
        if ONLY and psku not in ONLY: continue
        new_kids = fam['nuevos']
        is_new = 'title' in fam
        print(f'== FAMILIA {psku} ==', flush=True)

        # ---------- ES ----------
        parent_es_exists = False
        if not is_new:
            st, r = listing(psku, ES_MP)
            if st != 200:
                bad((psku, 'ES'), f'padre no existe {st}'); continue
            parent_es_exists = True
            combos = set()
            for k in child_skus_of(st, r):
                st2, r2 = listing(k, ES_MP)
                a2 = (r2.get('attributes') or {}) if st2 == 200 else {}
                combos.add((es_val(a2, 'size'), es_val(a2, 'color')))
            live_theme = theme_of(r.get('attributes') or {}) or 'SIZE_NAME/COLOR_NAME'
        else:
            st, r = call('GET', psku, ES_MP, params={'includedData': 'summaries'})
            parent_es_exists = st == 200
            combos = set()
            live_theme = 'SIZE_NAME/COLOR_NAME'
            if parent_es_exists:
                st, r = listing(psku, ES_MP)
                live_theme = theme_of(r.get('attributes') or {}) or live_theme
                for k in child_skus_of(st, r):
                    st2, r2 = listing(k, ES_MP)
                    a2 = (r2.get('attributes') or {}) if st2 == 200 else {}
                    combos.add((es_val(a2, 'size'), es_val(a2, 'color')))
            else:
                rep = new_kids[0][0]
                st, r = listing(rep, ES_MP)
                ca = r.get('attributes') or {}
                pt = (r.get('summaries') or [{}])[0].get('productType', 'SCULPTURE')
                pa = {k: copy.deepcopy(val) for k, val in ca.items() if k not in DROP}
                img = (ca.get('main_product_image_locator') or [{}])[0].get('media_location')
                pa['item_name'] = vl(fam['title'], ES_MP, ES_LOC)
                pa['brand'] = vl('ROCKING GIFTS', ES_MP, ES_LOC)
                pa['parentage_level'] = v('parent', ES_MP)
                pa['variation_theme'] = [{"name": live_theme, "marketplace_id": ES_MP}]
                pa['supplier_declared_has_product_identifier_exemption'] = v(True, ES_MP)
                if img: pa['main_product_image_locator'] = [{"media_location": img, "marketplace_id": ES_MP}]
                if pt in ('SCULPTURE', 'LAMP'): pa.setdefault('power_plug_type', v('no_plug', ES_MP))
                body = {"productType": pt, "requirements": "LISTING_PRODUCT_ONLY", "attributes": pa}
                st, r = call('PUT', psku, ES_MP, body, {"mode": "VALIDATION_PREVIEW"})
                print(f'  ES {psku}: PUT padre preview={r.get("status")} {errs_of(r)}', flush=True)
                if r.get('status') == 'VALID' and MODE == 'submit':
                    st, r = call('PUT', psku, ES_MP, body)
                    log({"mp": "ES", "op": "PUT parent", "sku": psku, "status": st, "resp": r})
                    print(f'  ES {psku}: padre enviado {r.get("status")}', flush=True)
                    if r.get('status') != 'ACCEPTED':
                        bad((psku, 'ES'), 'padre rechazado'); continue
                    time.sleep(2); parent_es_exists = True
                elif r.get('status') != 'VALID':
                    bad((psku, 'ES'), 'preview padre'); continue
        if parent_es_exists:
            st, r = listing(psku, ES_MP)
            es_parents_attrs[psku] = r.get('attributes') or {}

        # PATCH hijos nuevos en ES
        for sku, size, color in new_kids:
            st, r = listing(sku, ES_MP)
            if st != 200:
                bad((sku, 'ES'), f'no existe {st}'); continue
            if parent_sku_of(r):
                print(f'  ES {sku}: ya tiene padre ({parent_sku_of(r)}), no toco', flush=True); continue
            if (size, color) in combos:
                bad((sku, 'ES'), f'combo {size}/{color} ocupado (8801)'); continue
            a = r.get('attributes') or {}
            pt = (r.get('summaries') or [{}])[0].get('productType')
            patches = [
                {"op": "replace", "path": "/attributes/parentage_level", "value": v('child', ES_MP)},
                {"op": "replace", "path": "/attributes/child_parent_sku_relationship",
                 "value": [{"child_relationship_type": "variation", "parent_sku": psku, "marketplace_id": ES_MP}]},
                {"op": "replace", "path": "/attributes/variation_theme", "value": [{"name": live_theme, "marketplace_id": ES_MP}]},
                {"op": "replace", "path": "/attributes/brand", "value": vl('ROCKING GIFTS', ES_MP, ES_LOC)},
                {"op": "replace", "path": "/attributes/size", "value": vl(size, ES_MP, ES_LOC)},
                {"op": "replace", "path": "/attributes/color", "value": [{"value": color, "language_tag": ES_LOC, "marketplace_id": ES_MP}]},
            ]
            if pt in ('SCULPTURE', 'LAMP'):
                patches.append({"op": "replace", "path": "/attributes/power_plug_type",
                                "value": a.get('power_plug_type') or v('no_plug', ES_MP)})
            body = {"productType": pt, "patches": patches}
            if MODE == 'preview':
                st, r = call('PATCH', sku, ES_MP, body, {"mode": "VALIDATION_PREVIEW"})
                if r.get('status') == 'VALID':
                    print(f'  ES {sku}: PATCH preview OK ({size}/{color})', flush=True)
                else:
                    print(f'  ES {sku}: PATCH preview={r.get("status")} {errs_of(r)}', flush=True)
                    bad((sku, 'ES'), 'preview')
            else:
                st, r = call('PATCH', sku, ES_MP, body)
                ok = r.get('status') == 'ACCEPTED'
                log({"mp": "ES", "op": "PATCH child", "sku": sku, "parent": psku, "size_color": (size, color), "status": st, "resp": r})
                print(f'  ES {sku}: PATCH {r.get("status")}', flush=True)
                if ok: combos.add((size, color))
                else: bad((sku, 'ES'), 'patch')

    save_cache()

    # ---------- FR / IT / DE ----------
    for code, (mp, loc, lang) in MPS.items():
        for psku, fam in PLAN.items():
            if ONLY and psku not in ONLY: continue
            eu = fam['eu']
            new_kids = fam['nuevos']
            if eu == 'full':
                target_parent, extra_sibs = psku, []
            elif eu == 'new':
                target_parent, extra_sibs = psku, []
            else:
                target_parent, extra_sibs = eu.get(code, (None, None))
                if target_parent is None: continue
            # hijos a parchear en este mercado
            kids = list(new_kids)
            for k in extra_sibs:
                st2, r2 = listing(k, ES_MP)
                a2 = (r2.get('attributes') or {}) if st2 == 200 else {}
                kids.append((k, es_val(a2, 'size') or 'N/A', es_val(a2, 'color') or 'Multicolor'))
            if eu == 'full':
                st, r = listing(psku, ES_MP)
                for k in child_skus_of(st, r):
                    if k in {x[0] for x in kids}: continue
                    st2, r2 = listing(k, ES_MP)
                    a2 = (r2.get('attributes') or {}) if st2 == 200 else {}
                    kids.append((k, es_val(a2, 'size') or 'N/A', es_val(a2, 'color') or 'Multicolor'))
            # estado del padre en este mercado
            st, r = call('GET', target_parent, mp, params={'includedData': 'summaries,attributes,relationships'})
            parent_exists = st == 200
            combos = set()
            if parent_exists:
                for k in child_skus_of(st, r):
                    st2, r2 = listing(k, mp)
                    a2 = (r2.get('attributes') or {}) if st2 == 200 else {}
                    combos.add((es_val(a2, 'size'), es_val(a2, 'color')))
                theme_eu = theme_of(r.get('attributes') or {}) or 'SIZE_NAME/COLOR_NAME'
            else:
                # crear padre
                pt, body = build_eu_parent(psku, fam, mp, loc, lang)
                for _ in range(3):
                    st, r = call('PUT', target_parent, mp, body, {"mode": "VALIDATION_PREVIEW"})
                    if r.get('status') == 'VALID': break
                    print(f'  {target_parent} {code}: PUT padre preview={r.get("status")} {errs_of(r)}', flush=True)
                    miss = [a2 for c2, _m, an in errs_of(r, 200) if c2 == '90220' for a2 in (an or [])]
                    if not miss: break
                    rep_sku = new_kids[0][0]
                    st2, r2 = listing(rep_sku, mp)
                    ca = (r2.get('attributes') or {}) if st2 == 200 else {}
                    added = False
                    for a2 in miss:
                        if a2 in ca and a2 not in body['attributes'] and a2 not in DROP:
                            body['attributes'][a2] = remap(ca[a2], mp, loc, lang, a2 in TXT); added = True
                    if not added: break
                if r.get('status') != 'VALID':
                    bad((target_parent, code), 'preview padre'); continue
                print(f'  {target_parent} {code}: PUT padre preview OK', flush=True)
                if MODE == 'submit':
                    st, r = call('PUT', target_parent, mp, body)
                    log({"mp": code, "op": "PUT parent", "sku": target_parent, "status": st, "resp": r})
                    print(f'  {target_parent} {code}: padre enviado {r.get("status")}', flush=True)
                    if r.get('status') != 'ACCEPTED':
                        bad((target_parent, code), 'padre rechazado'); continue
                    time.sleep(2)
                theme_eu = 'SIZE_NAME/COLOR_NAME'
            # PATCH hijos
            for sku, size, color in kids:
                st, r = listing(sku, mp)
                if st != 200:
                    bad((sku, code), f'no existe {st}'); continue
                cur = parent_sku_of(r)
                if cur == target_parent:
                    print(f'  {code} {sku}: ya es hijo', flush=True); continue
                if cur:
                    print(f'  {code} {sku}: otro padre ({cur}), no toco', flush=True); continue
                a = r.get('attributes') or {}
                pt = (r.get('summaries') or [{}])[0].get('productType')
                c_size = size if is_measure(size) else tr(size, lang)
                c_color = tr(color, lang)
                combo = (c_size, c_color)
                if combo in combos:
                    combo = (c_size, color)
                    if combo in combos:
                        bad((sku, code), f'combo {combo} ocupado (8801)'); continue
                patches = [
                    {"op": "replace", "path": "/attributes/parentage_level", "value": v('child', mp)},
                    {"op": "replace", "path": "/attributes/child_parent_sku_relationship",
                     "value": [{"child_relationship_type": "variation", "parent_sku": target_parent, "marketplace_id": mp}]},
                    {"op": "replace", "path": "/attributes/variation_theme", "value": [{"name": theme_eu, "marketplace_id": mp}]},
                    {"op": "replace", "path": "/attributes/brand", "value": vl('ROCKING GIFTS', mp, loc)},
                    {"op": "replace", "path": "/attributes/size", "value": [{"value": combo[0], "language_tag": loc, "marketplace_id": mp}]},
                    {"op": "replace", "path": "/attributes/color", "value": [{"value": combo[1], "language_tag": loc, "marketplace_id": mp}]},
                ]
                if pt in ('SCULPTURE', 'LAMP'):
                    pp = a.get('power_plug_type')
                    patches.append({"op": "replace", "path": "/attributes/power_plug_type",
                                    "value": remap(pp, mp, loc, lang, False) if pp else v('no_plug', mp)})
                body = {"productType": pt, "patches": patches}
                st, r = call('PATCH', sku, mp, body, {"mode": "VALIDATION_PREVIEW"})
                if r.get('status') != 'VALID':
                    print(f'  {code} {sku}: PATCH preview={r.get("status")} {errs_of(r)}', flush=True)
                    miss = [a2 for c2, _m, an in errs_of(r, 200) if c2 == '90220' for a2 in (an or [])]
                    if miss:
                        st2, r2 = listing(sku, ES_MP)
                        ca_es = (r2.get('attributes') or {}) if st2 == 200 else {}
                        for a2 in miss:
                            if a2 in ca_es and all(p['path'] != f'/attributes/{a2}' for p in patches):
                                patches.append({"op": "replace", "path": f"/attributes/{a2}",
                                                "value": remap(ca_es[a2], mp, loc, lang, a2 in TXT)})
                        body = {"productType": pt, "patches": patches}
                        st, r = call('PATCH', sku, mp, body, {"mode": "VALIDATION_PREVIEW"})
                    if r.get('status') != 'VALID':
                        bad((sku, code), 'preview'); log({"mp": code, "op": "SKIP child", "sku": sku, "parent": target_parent}); continue
                if MODE == 'submit':
                    st, r = call('PATCH', sku, mp, body)
                    ok = r.get('status') == 'ACCEPTED'
                    log({"mp": code, "op": "PATCH child", "sku": sku, "parent": target_parent, "size_color": combo, "status": st, "resp": r})
                    print(f'  {code} {sku}: PATCH {r.get("status")}', flush=True)
                    if ok: combos.add(combo)
                    else: bad((sku, code), 'patch')
                else:
                    print(f'  {code} {sku}: PATCH preview OK ({combo[0]}/{combo[1]})', flush=True)
                    combos.add(combo)

    save_cache()
    print(flush=True)
    print(f'RESUMEN ({MODE}): fallos={bad_total if bad_total else "NINGUNO"}', flush=True)

if __name__ == '__main__':
    main()

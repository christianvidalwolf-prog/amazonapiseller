#!/usr/bin/env python3
"""
Script para crear familias de variantes para productos DCI de Casa.
Este script maneja productos que ya existen en Amazon y evita errores de validación.
"""
import sys, json, copy, re, time
sys.path.insert(0, '.')
from build import *
from sp import *

# Cargar spec
S = '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes'
spec = json.load(open(f'{S}/pilot_spec_dci.json'))

# Familias a procesar (prioridad alta)
familias_prioridad_alta = [
    'peluche_reyes_magos_dci',
    'decoracion_reyes_magos_dci',
    'calcetin_reyes_magos_dci',
    'peluche_sant_jordi_dci',
    'calcetin_navideno_dci'
]

def log(o):
    open(f"{S}/write_log_dci.jsonl", "a").write(json.dumps({"t": time.time(), **o}, ensure_ascii=False) + "\n")

def process_family(family_name, mode='preview'):
    """Procesar una familia de variantes"""
    if family_name not in spec:
        print(f"⚠️  Familia '{family_name}' no encontrada en spec")
        return False
    
    g = spec[family_name]
    pt = g['productType_target']
    theme = g['theme']
    psku = g.get('parent_sku') or 'PARENT-' + family_name.upper()
    title = g.get('title') or f"ROCKING GIFTS {family_name.replace('_', ' ').title()}"
    
    if 'children' in g:
        children = {k: tuple(v) for k, v in g['children'].items()}
    else:
        print(f"⚠️  Familia '{family_name}' no tiene children definidos")
        return False
    
    print(f"\n{'='*80}")
    print(f"📦 Familia: {family_name}")
    print(f"{'='*80}")
    print(f"  Parent SKU: {psku}")
    print(f"  Product Type: {pt}")
    print(f"  Theme: {theme}")
    print(f"  Title: {title}")
    print(f"  Children: {len(children)}")
    
    # Obtener información de los hijos
    full = {}
    for s in children:
        result = get_full(s)
        # get_full devuelve (status_code, dict) o dict directamente
        if isinstance(result, tuple) and len(result) == 2:
            full[s] = result[1]
        else:
            full[s] = result
    
    # Filtrar hijos que no existen
    valid_children = {}
    for s, size_color in children.items():
        if s in full and full[s].get('sku'):
            valid_children[s] = size_color
        else:
            print(f"⚠️  SKU {s} no encontrado en Amazon, se omitirá")
    
    if not valid_children:
        print(f"❌ No hay hijos válidos para {family_name}")
        return False
    
    # Extra attributes para el parent
    extras = {}
    if pt == 'TEAPOT':
        extras = {'number_of_sets': v(1)}
    elif pt == 'LAMP':
        extras = {
            'power_source_type': vl('Eléctrico con cable'),
            'is_fragile': v(True),
            'included_components': vl('Lámpara de mosaico con cable'),
            'power_plug_type': v('type_c_2pin_eu'),
            'accepted_voltage_frequency': v('220v_240v_50hz')
        }
    elif pt == 'WIND_CHIME':
        extras = {'is_fragile': v(True)}
    elif pt == 'STORAGE_RACK':
        extras = {
            'unit_count': [{"value": 1, "type": {"language_tag": "es_ES", "value": "unidad"}, "marketplace_id": MP}],
            'included_components': vl('Especiero de madera con cajones de cerámica')
        }
    elif pt == 'SCULPTURE':
        extras = {'power_plug_type': v('no_plug')}
    elif pt == 'SOCKS':
        extras = {'fabric_type': vl('Polyester')}
    
    # Crear payload del parent
    rep = next(iter(valid_children))
    
    # Para el parent, usamos los atributos de un hijo representativo
    child_attrs = full[rep].get('attributes', {})
    pbody = parent_payload(child_attrs, pt, title, theme, extra=copy.deepcopy(extras) or None)
    
    # Validar parent
    st, r = call("PUT", psku, pbody, {"mode": "VALIDATION_PREVIEW"})
    errs = [(i['code'], i['message'][:140], i.get('attributeNames')) for i in r.get('issues', []) if i['severity'] == 'ERROR']
    if st != 200 or r.get('status') not in ('VALID', 'ACCEPTED') or errs:
        print(f' ✗ PARENT {st} {r.get("status")} {errs[:3]}')
        return False
    else:
        print(f' ✓ PARENT {st} {r.get("status")}')
    
    # Procesar hijos
    ok = True
    for s in valid_children:
        size, color = valid_children[s]
        cur_pt = full[s].get('summaries', [{}])[0].get('productType', '')
        
        # Si el producto ya existe y tiene un productType diferente, usamos PATCH
        # y solo agregamos los campos de variantes sin cambiar el productType
        if cur_pt and cur_pt != pt:
            # Usar PATCH y solo modificar los campos de variantes
            patches = [
                {"op": "replace", "path": "/attributes/parentage_level", "value": v('child')},
                {"op": "replace", "path": "/attributes/child_parent_sku_relationship", 
                 "value": [{"child_relationship_type": "variation", "parent_sku": psku, "marketplace_id": MP}]},
                {"op": "replace", "path": "/attributes/variation_theme", 
                 "value": [{"name": theme, "marketplace_id": MP}]}
            ]
            
            # Solo agregar brand si no existe
            existing_brand = full[s].get('attributes', {}).get('brand', [])
            if not existing_brand:
                patches.append({"op": "replace", "path": "/attributes/brand", "value": vl('ROCKING GIFTS')})
            
            # NO modificar size, color, item_name u otros atributos del catálogo
            # Solo agregar power_plug_type para SCULPTURE si no existe
            if pt == 'SCULPTURE':
                existing_pp = full[s].get('attributes', {}).get('power_plug_type', [])
                if not existing_pp:
                    patches.append({"op": "add", "path": "/attributes/power_plug_type", "value": v('no_plug')})
            
            q = {"mode": "VALIDATION_PREVIEW"} if mode == 'preview' else None
            # El producto ya existe con otro productType, usar el actual
            current_pt = full[s].get('summaries', [{}])[0].get('productType', cur_pt)
            st, r = call("PATCH", s, {"productType": current_pt, "patches": patches}, q)
        else:
            # El producto no existe o tiene el mismo productType, usar PUT
            a = copy.deepcopy(full[s].get('attributes', {}))
            a.update(copy.deepcopy(extras))
            
            if pt == 'TRIVET':
                sib = next((full[o]['attributes'] for o in valid_children if full[o]['summaries'][0]['productType'] == pt), {})
                for k in ('is_fragile', 'item_length_width_thickness'):
                    if k not in a and k in sib:
                        a[k] = copy.deepcopy(sib[k])
                if 'is_fragile' not in a:
                    a['is_fragile'] = v('cerámica' in (full[s]['summaries'][0].get('itemName') or '').lower() or 'ceramica' in (full[s]['summaries'][0].get('itemName') or '').lower())
                if 'item_length_width_thickness' not in a and a.get('item_depth_width_height'):
                    d = a['item_depth_width_height'][0]
                    dd = sorted([d['depth'], d['width'], d['height']], key=lambda x: x['value'])
                    a['item_length_width_thickness'] = [{"length": dd[2], "width": dd[1], "thickness": dd[0], "marketplace_id": MP}]
            
            if pt == 'WIND_CHIME' and 'item_length_width_height' not in a and a.get('item_depth_width_height'):
                d = a['item_depth_width_height'][0]
                a['item_length_width_height'] = [{"length": d['depth'], "width": d['width'], "height": d['height'], "marketplace_id": MP}]
            
            if pt == 'STORAGE_RACK':
                a['model_name'] = vl('Especiero ' + size + ' ' + color)
            
            if pt == 'SCULPTURE':
                if 'power_plug_type' not in a:
                    a['power_plug_type'] = v('no_plug')
            
            a['parentage_level'] = v('child')
            a['child_parent_sku_relationship'] = [{"child_relationship_type": "variation", "parent_sku": psku, "marketplace_id": MP}]
            a['variation_theme'] = [{"name": theme, "marketplace_id": MP}]
            a['brand'] = vl('ROCKING GIFTS')
            a['size'] = vl(size)
            a['color'] = vl(color)
            
            q = {"mode": "VALIDATION_PREVIEW"} if mode == 'preview' else None
            st, r = call("PUT", s, {"productType": pt, "requirements": "LISTING", "attributes": a}, q)
        
        errs = [(i['code'], i['message'][:140], i.get('attributeNames')) for i in r.get('issues', []) if i['severity'] == 'ERROR']
        if st != 200 or r.get('status') not in ('VALID', 'ACCEPTED') or errs:
            ok = False
            print(f' ✗ {s} {st} {r.get("status")} {errs[:2]}')
        else:
            print(f' ✓ {s} {st} {r.get("status")}')
    
    print(f"\n{family_name} preview {'OK' if ok else 'FALLOS'} {len(valid_children)} hijos {pt} {theme} | {title}")
    return ok

# Ejecutar todas las familias en modo preview
print("="*80)
print("VALIDACIÓN DE FAMILIAS DCI - MODO PREVIEW")
print("="*80)

all_ok = True
for familia in familias_prioridad_alta:
    if familia in spec:
        ok = process_family(familia, 'preview')
        if not ok:
            all_ok = False

print("\n" + "="*80)
if all_ok:
    print("✅ TODAS LAS FAMILIAS VALIDADAS CORRECTAMENTE")
    print("Para enviar a Amazon, ejecuta: python3 run_dci_families.py submit")
else:
    print("❌ HAY ERRORES DE VALIDACIÓN")
    print("Revisa los errores arriba y corrige el spec antes de enviar")
print("="*80)

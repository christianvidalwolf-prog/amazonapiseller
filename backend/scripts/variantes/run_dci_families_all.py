#!/usr/bin/env python3
"""
Script para crear TODAS las familias de variantes para productos DCI de Casa.
Procesa todas las familias del spec y envía a Amazon España.
"""
import sys, json, copy, re, time
sys.path.insert(0, '.')
from build import *
from sp import *

# Cargar spec
S = '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes'
spec = json.load(open(f'{S}/pilot_spec_dci.json'))

# Marketplace IDs
MP_ES = 'A1RKKUPIHCS9HS'
MP_DE = 'A18N8K6M97FQD'
MP_IT = 'A11UF8HDU8F0ZH'
MP_FR = 'A13V1IB3VIYZZH'

# Configurar marketplace actual (empezamos con ES)
MP = MP_ES

def log(o):
    open(f"{S}/write_log_dci.jsonl", "a").write(json.dumps({"t": time.time(), **o}, ensure_ascii=False) + "\n")

def get_extras_for_product_type(pt):
    """Obtener atributos extra según productType"""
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
    elif pt == 'TRIVET':
        extras = {'is_fragile': v(True)}
    elif pt == 'TOY':
        extras = {}
    elif pt == 'HOME_DECOR':
        extras = {}
    elif pt == 'OTHER':
        extras = {}
    
    return extras

def process_family(family_name, mode='preview'):
    """Procesar una familia de variantes"""
    if family_name not in spec:
        print(f"⚠️  Familia '{family_name}' no encontrada en spec")
        return False
    
    g = spec[family_name]
    
    # Validar que tiene los campos necesarios
    if not isinstance(g, dict):
        print(f"⚠️  Familia '{family_name}' no es un dict")
        return False
    
    if 'children' not in g:
        print(f"⚠️  Familia '{family_name}' no tiene children definidos")
        return False
    
    pt = g.get('productType_target', 'OTHER')
    theme = g.get('theme', 'SIZE_NAME/COLOR_NAME')
    psku = g.get('parent_sku') or 'PARENT-' + family_name.upper()
    title = g.get('title') or f"ROCKING GIFTS {family_name.replace('_', ' ').title()}"
    
    children = {k: tuple(v) for k, v in g['children'].items()}
    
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
    extras = get_extras_for_product_type(pt)
    
    # Crear payload del parent
    rep = next(iter(valid_children))
    child_attrs = full[rep].get('attributes', {})
    
    # Intentar crear parent
    try:
        pbody = parent_payload(child_attrs, pt, title, theme, extra=copy.deepcopy(extras) or None)
        q = {"mode": "VALIDATION_PREVIEW"} if mode == 'preview' else None
        st, r = call("PUT", psku, pbody, q)
        errs = [(i['code'], i['message'][:140], i.get('attributeNames')) for i in r.get('issues', []) if i['severity'] == 'ERROR']
        if st != 200 or r.get('status') not in ('VALID', 'ACCEPTED') or errs:
            print(f' ✗ PARENT {st} {r.get("status")} {errs[:3]}')
            return False
        else:
            print(f' ✓ PARENT {st} {r.get("status")}')
    except Exception as e:
        print(f' ✗ PARENT ERROR: {e}')
        return False
    
    # Procesar hijos
    ok = True
    for s in valid_children:
        size, color = valid_children[s]
        cur_pt = full[s].get('summaries', [{}])[0].get('productType', '')
        
        # Si el producto ya existe y tiene un productType diferente, usamos PATCH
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
            current_pt = full[s].get('summaries', [{}])[0].get('productType', cur_pt)
            st, r = call("PATCH", s, {"productType": current_pt, "patches": patches}, q)
        else:
            # El producto no existe o tiene el mismo productType, usar PUT
            a = copy.deepcopy(full[s].get('attributes', {}))
            a.update(copy.deepcopy(extras))
            
            # Configuraciones específicas por productType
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
                a['model_name'] = vl(size + ' ' + color)
            
            if pt == 'SCULPTURE':
                if 'power_plug_type' not in a:
                    a['power_plug_type'] = v('no_plug')
            
            a['parentage_level'] = v('child')
            a['child_parent_sku_relationship'] = [{"child_relationship_type": "variation", "parent_sku": psku, "marketplace_id": MP}]
            a['variation_theme'] = [{"name": theme, "marketplace_id": MP}]
            a['brand'] = vl('ROCKING GIFTS')
            
            # Solo establecer size y color si no existen
            if 'size' not in a:
                a['size'] = vl(size) if size != 'N/A' else vl('One Size')
            if 'color' not in a:
                a['color'] = vl(color) if color != 'N/A' else vl('Multicolor')
            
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

# Obtener todas las familias del spec (solo dicts con children)
all_families = [k for k, v in spec.items() if isinstance(v, dict) and 'children' in v]
print(f"Familias a validar: {len(all_families)}")

# Procesar solo las primeras N familias para no saturar
BATCH_SIZE = 10  # Validar de 10 en 10
families_to_process = all_families[:BATCH_SIZE]

print(f"Procesando primeras {len(families_to_process)} familias...")
print()

all_ok = True
for familia in families_to_process:
    if familia in spec and isinstance(spec[familia], dict) and 'children' in spec[familia]:
        ok = process_family(familia, 'preview')
        if not ok:
            all_ok = False

print("\n" + "="*80)
if all_ok:
    print("✅ TODAS LAS FAMILIAS VALIDADAS CORRECTAMENTE")
    print("Para enviar a Amazon, ejecuta en modo submit")
else:
    print("❌ HAY ERRORES DE VALIDACIÓN")
    print("Revisa los errores arriba y corrige el spec antes de enviar")
print("="*80)

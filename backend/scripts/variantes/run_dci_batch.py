#!/usr/bin/env python3
"""
Script para procesar familias DCI en lotes.
Procesa familias del spec y envía a Amazon por marketplace.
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

# Configurar marketplace actual (se pasa como argumento)
MP = sys.argv[1] if len(sys.argv) > 1 else MP_ES
MARKETPLACE_NAME = {MP_ES: 'ES', MP_DE: 'DE', MP_IT: 'IT', MP_FR: 'FR'}.get(MP, 'ES')

def log(o):
    open(f"{S}/write_log_dci_{MARKETPLACE_NAME}.jsonl", "a").write(json.dumps({"t": time.time(), "mp": MARKETPLACE_NAME, **o}, ensure_ascii=False) + "\n")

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
    
    return extras

def process_family(family_name, mode='preview'):
    """Procesar una familia de variantes"""
    if family_name not in spec:
        print(f"⚠️  Familia '{family_name}' no encontrada en spec")
        return False
    
    g = spec[family_name]
    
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
        
        if cur_pt and cur_pt != pt:
            # Usar PATCH
            patches = [
                {"op": "replace", "path": "/attributes/parentage_level", "value": v('child')},
                {"op": "replace", "path": "/attributes/child_parent_sku_relationship", 
                 "value": [{"child_relationship_type": "variation", "parent_sku": psku, "marketplace_id": MP}]},
                {"op": "replace", "path": "/attributes/variation_theme", 
                 "value": [{"name": theme, "marketplace_id": MP}]}
            ]
            
            existing_brand = full[s].get('attributes', {}).get('brand', [])
            if not existing_brand:
                patches.append({"op": "replace", "path": "/attributes/brand", "value": vl('ROCKING GIFTS')})
            
            if pt == 'SCULPTURE':
                existing_pp = full[s].get('attributes', {}).get('power_plug_type', [])
                if not existing_pp:
                    patches.append({"op": "add", "path": "/attributes/power_plug_type", "value": v('no_plug')})
            
            q = {"mode": "VALIDATION_PREVIEW"} if mode == 'preview' else None
            current_pt = full[s].get('summaries', [{}])[0].get('productType', cur_pt)
            st, r = call("PATCH", s, {"productType": current_pt, "patches": patches}, q)
        else:
            # Usar PUT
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
                a['model_name'] = vl(size + ' ' + color)
            
            if pt == 'SCULPTURE':
                if 'power_plug_type' not in a:
                    a['power_plug_type'] = v('no_plug')
            
            a['parentage_level'] = v('child')
            a['child_parent_sku_relationship'] = [{"child_relationship_type": "variation", "parent_sku": psku, "marketplace_id": MP}]
            a['variation_theme'] = [{"name": theme, "marketplace_id": MP}]
            a['brand'] = vl('ROCKING GIFTS')
            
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
    
    log({"family": family_name, "ok": ok, "children_count": len(valid_children), "pt": pt})
    return ok

# Modo de ejecución
mode = sys.argv[2] if len(sys.argv) > 2 else 'preview'

print("="*80)
print(f"PROCESAMIENTO DE FAMILIAS DCI - {MARKETPLACE_NAME} - MODO {mode.upper()}")
print("="*80)

# Obtener todas las familias del spec (solo dicts con children)
all_families = [k for k, v in spec.items() if isinstance(v, dict) and 'children' in v]
print(f"Familias totales en spec: {len(all_families)}")

# Cargar progreso
progress_file = f"{S}/progress_dci_{MARKETPLACE_NAME}.json"
try:
    with open(progress_file, 'r') as f:
        progress = json.load(f)
except:
    progress = {"processed": [], "success": [], "failed": []}

already_processed = progress.get('processed', [])
families_to_process = [f for f in all_families if f not in already_processed]

print(f"Familias ya procesadas: {len(already_processed)}")
print(f"Familias pendientes: {len(families_to_process)}")

# Procesar TODAS las familias

all_ok = True
for i, familia in enumerate(families_to_process):
    print(f"\n--- Procesando {i+1}/{len(families_to_process)}: {familia} ---")
    
    try:
        ok = process_family(familia, mode)
        progress['processed'].append(familia)
        if ok:
            progress['success'].append(familia)
            print(f"✅ {familia} PROCESADA")
        else:
            progress['failed'].append(familia)
            all_ok = False
            print(f"❌ {familia} FALLIDA")
    except Exception as e:
        progress['failed'].append(familia)
        all_ok = False
        print(f"❌ {familia} ERROR: {e}")
    
    # Guardar progreso después de cada familia
    with open(progress_file, 'w') as f:
        json.dump(progress, f, indent=2)
    
    if mode != 'preview':
        time.sleep(1)  # Esperar 1 segundo entre familias para no saturar

# Guardar progreso final
with open(progress_file, 'w') as f:
    json.dump(progress, f, indent=2)

print("\n" + "="*80)
print(f"PROGRESO: {len(progress['success'])} éxitos, {len(progress['failed'])} fallos")
if all_ok:
    print("✅ TODAS LAS FAMILIAS PROCESADAS CORRECTAMENTE")
else:
    print("❌ HAY ERRORES")
    print(f"Para reanudar: python3 run_dci_batch.py {MP} {mode}")
print("="*80)

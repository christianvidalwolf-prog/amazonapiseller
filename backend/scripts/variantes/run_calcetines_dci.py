#!/usr/bin/env python3
"""
Script para crear familias de variantes para calcetines DCI.
Maneja productos con diferentes productTypes usando PATCH.
"""
import sys, json, copy, re, time
sys.path.insert(0, '.')
from build import *
from sp import *

S = '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes'
spec = json.load(open(f'{S}/pilot_spec_dci.json'))

familias = ['calcetin_reyes_magos_dci', 'calcetin_navideno_dci']

def process_socks_family(family_name, mode='preview'):
    """Procesar familia de calcetines con manejo especial"""
    if family_name not in spec:
        print(f"⚠️  Familia '{family_name}' no encontrada en spec")
        return False
    
    g = spec[family_name]
    pt = g['productType_target']  # SOCKS
    theme = g['theme']
    psku = g.get('parent_sku') or 'PARENT-' + family_name.upper()
    title = g.get('title')
    
    if 'children' in g:
        children = {k: tuple(v) for k, v in g['children'].items()}
    else:
        print(f"⚠️  Familia '{family_name}' no tiene children definidos")
        return False
    
    print(f"\n{'='*80}")
    print(f"🧦 Familia: {family_name}")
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
    
    # Para calcetines, usamos SOCKS como target
    # Pero algunos productos pueden tener SCULPTURE o FIGURINE
    # Usamos PATCH para todos con su productType actual
    
    # Crear payload del parent con SOCKS
    rep = next(iter(valid_children))
    child_attrs = full[rep].get('attributes', {})
    
    # Agregar fabric_type para SOCKS
    if 'fabric_type' not in child_attrs:
        child_attrs['fabric_type'] = vl('Polyester')
    
    pbody = parent_payload(child_attrs, 'SOCKS', title, theme, extra={'fabric_type': vl('Polyester')})
    
    # Validar parent
    st, r = call("PUT", psku, pbody, {"mode": "VALIDATION_PREVIEW"})
    errs = [(i['code'], i['message'][:140], i.get('attributeNames')) for i in r.get('issues', []) if i['severity'] == 'ERROR']
    if st != 200 or r.get('status') not in ('VALID', 'ACCEPTED') or errs:
        print(f' ✗ PARENT {st} {r.get("status")} {errs[:3]}')
        return False
    else:
        print(f' ✓ PARENT {st} {r.get("status")}')
    
    # Procesar hijos - TODOS usan PATCH con su productType actual
    ok = True
    for s in valid_children:
        size, color = valid_children[s]
        cur_pt = full[s].get('summaries', [{}])[0].get('productType', '')
        
        # Para SOCKS, necesitamos agregar campos obligatorios
        patches = [
            {"op": "replace", "path": "/attributes/parentage_level", "value": v('child')},
            {"op": "replace", "path": "/attributes/child_parent_sku_relationship", 
             "value": [{"child_relationship_type": "variation", "parent_sku": psku, "marketplace_id": MP}]},
            {"op": "replace", "path": "/attributes/variation_theme", 
             "value": [{"name": theme, "marketplace_id": MP}]}
        ]
        
        # Si el producto no tiene brand, agregarlo
        existing_brand = full[s].get('attributes', {}).get('brand', [])
        if not existing_brand:
            patches.append({"op": "replace", "path": "/attributes/brand", "value": vl('ROCKING GIFTS')})
        
        # Para productos con productType SOCKS, agregar campos obligatorios que falten
        if cur_pt == 'SOCKS':
            required_fields = [
                ('fabric_type', 'Polyester'),
                ('style', 'Solid'),
                ('apparel_size', 'One Size'),
                ('care_instructions', 'Machine Wash'),
                ('item_type_name', 'Socks'),
                ('outer', 'Polyester'),
                ('weave_type', 'Knitted')
            ]
            for field, default_value in required_fields:
                if not full[s].get('attributes', {}).get(field):
                    patches.append({"op": "add", "path": f"/attributes/{field}", "value": vl(default_value)})
        
        # Para productos con productType SCULPTURE, agregar power_plug_type
        if cur_pt == 'SCULPTURE':
            existing_pp = full[s].get('attributes', {}).get('power_plug_type', [])
            if not existing_pp:
                patches.append({"op": "add", "path": "/attributes/power_plug_type", "value": v('no_plug')})
        
        # Para productos con productType FIGURINE, agregar campos que falten
        if cur_pt == 'FIGURINE':
            existing_pp = full[s].get('attributes', {}).get('power_plug_type', [])
            if not existing_pp:
                patches.append({"op": "add", "path": "/attributes/power_plug_type", "value": v('no_plug')})
        
        q = {"mode": "VALIDATION_PREVIEW"} if mode == 'preview' else None
        st, r = call("PATCH", s, {"productType": cur_pt, "patches": patches}, q)
        
        errs = [(i['code'], i['message'][:140], i.get('attributeNames')) for i in r.get('issues', []) if i['severity'] == 'ERROR']
        if st != 200 or r.get('status') not in ('VALID', 'ACCEPTED') or errs:
            ok = False
            print(f' ✗ {s} {st} {r.get("status")} {errs[:2]}')
        else:
            print(f' ✓ {s} {st} {r.get("status")}')
    
    print(f"\n{family_name} preview {'OK' if ok else 'FALLOS'} {len(valid_children)} hijos {pt} {theme} | {title}")
    return ok

# Ejecutar todas las familias de calcetines en modo preview
print("="*80)
print("VALIDACIÓN DE CALCETINES DCI - MODO PREVIEW")
print("="*80)

all_ok = True
for familia in familias:
    if familia in spec:
        ok = process_socks_family(familia, 'preview')
        if not ok:
            all_ok = False

print("\n" + "="*80)
if all_ok:
    print("✅ TODAS LAS FAMILIAS DE CALCETINES VALIDADAS CORRECTAMENTE")
else:
    print("❌ HAY ERRORES DE VALIDACIÓN")
print("="*80)

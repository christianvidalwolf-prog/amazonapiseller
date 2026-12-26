#!/usr/bin/env python3
"""
Script para procesar UNA SOLA familia DCI.
Esto evita timeouts y permite procesar de una en una.
"""
import sys, json, copy, re, time, os
sys.path.insert(0, '.')
from build import *
from sp import *

# Marketplace - SOBRESCRIBIR el MP de sp.py
MP = sys.argv[1] if len(sys.argv) > 1 else 'A1RKKUPIHCS9HS'
set_marketplace(MP)

# Cargar spec
S = '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes'
# Guardar directorio actual antes de que sp.py lo cambie
original_dir = os.getcwd()
with open(f'{S}/pilot_spec_dci_only_no_socks.json', 'r') as f:
    spec = json.load(f)
FAMILY_NAME = sys.argv[2] if len(sys.argv) > 2 else None
MODE = sys.argv[3] if len(sys.argv) > 3 else 'preview'

if not FAMILY_NAME:
    print("Uso: python3 run_single_family.py <MP_ID> <family_name> [preview|submit]")
    print("Ejemplo: python3 run_single_family.py A1RKKUPIHCS9HS peluche_reyes_magos_dci preview")
    sys.exit(1)

# Procesar una sola familia
if FAMILY_NAME not in spec or not isinstance(spec[FAMILY_NAME], dict) or 'children' not in spec[FAMILY_NAME]:
    print(f"❌ Familia '{FAMILY_NAME}' no válida")
    sys.exit(1)

g = spec[FAMILY_NAME]
pt = g.get('productType_target', 'OTHER')
theme = g.get('theme', 'SIZE_NAME/COLOR_NAME')
# Generar parent_sku corto (max 40 bytes para cumplir con límite de Amazon)
# Si el spec tiene parent_sku pero supera 40 bytes, ignorarlo y generar uno nuevo
spec_parent_sku = g.get('parent_sku')
if spec_parent_sku and len(spec_parent_sku.encode('utf-8')) <= 40:
    psku = spec_parent_sku.strip()  # Asegurar sin espacios en blanco
else:
    # Generar parent_sku corto: P- + hasta 38 caracteres (para dejar margen)
    # Usar solo el nombre de familia, eliminar guiones y espacios, mayúsculas, y truncar
    base = FAMILY_NAME.upper().replace('_', '').replace(' ', '')
    # Asegurar que P- + base no supere 40 bytes
    max_base_length = 38  # 40 - len('P-') = 38, pero contar en bytes
    truncated_base = base[:max_base_length]
    psku = 'P-' + truncated_base
    # Verificar que no supere 40 bytes y no tenga espacios en blanco
    if len(psku.encode('utf-8')) > 40:
        # Si aún supera, acortar más
        max_bytes = 38  # Dejar 2 bytes para 'P-'
        while len(psku.encode('utf-8')) > 40:
            psku = 'P-' + base[:max_base_length]
            max_base_length -= 1
            if max_base_length <= 0:
                psku = 'P-' + base[:38]
                break
    psku = psku.strip()  # Asegurar sin espacios en blanco al final

title = g.get('title') or f"ROCKING GIFTS {FAMILY_NAME.replace('_', ' ').title()}"

children = {k: tuple(v) for k, v in g['children'].items()}
print(f"Procesando {FAMILY_NAME}: {len(children)} hijos, PT={pt}, Theme={theme}")

# Saltar familias con demasiados hijos para evitar timeouts
if len(children) > 100:
    print(f"  ⚠️  Saltando familia: tiene {len(children)} hijos (máximo permitido: 100)")
    print(f"\n{FAMILY_NAME}: 0 éxitos, 0 fallos | Mode: {MODE}")
    print("⚠️  FAMILIA SALTADA (demasiados hijos)")
    sys.exit(0)

# Determinar cuántos hijos tienen el PT target
child_pt_info = {}
for s in children:
    result = get_full(s)
    if isinstance(result, tuple) and len(result) == 2:
        result = result[1]
    summaries = result.get('summaries', [{}]) if isinstance(result, dict) else []
    cur_pt = summaries[0].get('productType', '') if summaries and len(summaries) > 0 else ''
    child_pt_info[s] = cur_pt

# Contar cuántos hijos coinciden con el PT target
target_matching_count = sum(1 for pt_val in child_pt_info.values() if pt_val == pt)
print(f"  Hijos con PT={pt}: {target_matching_count}/{len(children)}")

# Si hay menos de 2 hijos con el PT target, determinar automáticamente el PT más común
if target_matching_count < 2:
    from collections import Counter
    pt_counter = Counter(child_pt_info.values())
    most_common = pt_counter.most_common(1)
    if most_common and most_common[0][1] >= 2:
        new_pt = most_common[0][0]
        print(f"  ⚠️  Cambiando PT de {pt} a {new_pt} (mayoría: {most_common[0][1]}/{len(children)})")
        pt = new_pt
        target_matching_count = sum(1 for pt_val in child_pt_info.values() if pt_val == pt)
    else:
        # Si no hay mayoría clara, saltar
        print(f"  ⚠️  Saltando familia: no hay al menos 2 hijos con el mismo PT")
        print(f"\n{FAMILY_NAME}: 0 éxitos, 0 fallos | Mode: {MODE}")
        print("⚠️  FAMILIA SALTADA (no hay mayoría clara)")
        sys.exit(0)

print(f"  PT final: {pt} con {target_matching_count} hijos")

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

if not valid_children:
    print(f"❌ No hay hijos válidos para {FAMILY_NAME}")
    sys.exit(1)

print(f"Hijos válidos: {len(valid_children)}")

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
    extras = {
        'fabric_type': v('Poliéster'),
        'material': v('Poliéster'),
        'target_gender': v('unisex'),
        'age_range_description': vl('Adulto'),
        'care_instructions': vl('Lavar a máquina en frío, No usar lejía, Secar en secadora a baja temperatura'),
        'item_type_name': vl('Calcetines'),
        'department': vl('Hombre y Mujer'),
        'style': vl('Navideño'),
        'model_name': vl('Calcetín Navideño'),
        'outer': vo('Sintético'),
        'apparel_size': va('as4', 'numeric', 'Talla única'),
        'weave_type': vw('Tejido'),
        'fit_to_size_sentiment': v('true_to_size')
    }
elif pt == 'TRIVET':
    extras = {'is_fragile': v(True)}

# Crear payload del parent
rep = next(iter(valid_children))
child_attrs = full[rep].get('attributes', {})
pbody = parent_payload(child_attrs, pt, title, theme, extra=copy.deepcopy(extras) or None)

# Validar o enviar parent
q = {"mode": "VALIDATION_PREVIEW"} if MODE == 'preview' else None
st, r = call("PUT", psku, pbody, q)
errs = [(i['code'], i['message'][:140], i.get('attributeNames')) for i in r.get('issues', []) if i['severity'] == 'ERROR']
if st != 200 or r.get('status') not in ('VALID', 'ACCEPTED') or errs:
    print(f' ✗ PARENT {st} {r.get("status")} {errs[:3]}')
else:
    print(f' ✓ PARENT {st} {r.get("status")}')

# Procesar hijos - solo los que coincidan con el PT final
ok_count = 0
fail_count = 0
for s in valid_children:
    size, color = valid_children[s]
    summaries = full[s].get('summaries') if isinstance(full[s], dict) else []
    if not summaries:
        summaries = [{}]
    cur_pt = summaries[0].get('productType', '') if summaries and len(summaries) > 0 else ''
    
    # Saltar hijos con product_type diferente al PT final
    if cur_pt and cur_pt != pt:
        print(f'  ⚠️  SKIPPED {s} (product_type={cur_pt}, expected={pt})')
        continue
    
    if cur_pt and cur_pt != pt:
        # Usar PATCH - el hijo tiene un product_type diferente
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
        # Agregar atributos obligatorios según el product_type actual del hijo (cur_pt)
        if cur_pt == 'SCULPTURE':
            existing_pp = full[s].get('attributes', {}).get('power_plug_type', [])
            if not existing_pp:
                patches.append({"op": "add", "path": "/attributes/power_plug_type", "value": v('no_plug')})
        if cur_pt == 'SOCKS':
            sock_attrs = {
                'fabric_type': v('Poliéster'),
                'material': v('Poliéster'),
                'target_gender': v('unisex'),
                'age_range_description': vl('Adulto'),
                'care_instructions': vl('Lavar a máquina en frío, No usar lejía, Secar en secadora a baja temperatura'),
                'item_type_name': vl('Calcetines'),
                'department': vl('Hombre y Mujer'),
                'style': vl('Navideño'),
                'model_name': vl('Calcetín Navideño'),
                'outer': vo('Sintético'),
                'apparel_size': va('as4', 'numeric', 'Talla única'),
                'weave_type': vw('Tejido'),
                'fit_to_size_sentiment': v('true_to_size')
            }
            for attr_name, attr_value in sock_attrs.items():
                existing = full[s].get('attributes', {}).get(attr_name, [])
                if not existing:
                    patches.append({"op": "add", "path": f"/attributes/{attr_name}", "value": attr_value})
        summaries_pt = full[s].get('summaries') if isinstance(full[s], dict) else []
        if not summaries_pt:
            summaries_pt = [{}]
        current_pt = summaries_pt[0].get('productType', cur_pt) if summaries_pt and len(summaries_pt) > 0 else cur_pt
        st, r = call("PATCH", s, {"productType": current_pt, "patches": patches}, q)
    else:
        # Usar PUT
        a = copy.deepcopy(full[s].get('attributes', {}))
        # Eliminar atributos inválidos que pueden causar errores
        for attr in ['apparel_size', 'material_exterior']:
            if attr in a:
                del a[attr]
        a.update(copy.deepcopy(extras))
        if pt == 'SCULPTURE':
            if 'power_plug_type' not in a:
                a['power_plug_type'] = v('no_plug')
        if pt == 'SOCKS':
            # Asegurar atributos obligatorios para SOCKS - usando nombres correctos del esquema
            sock_attrs = {
                'fabric_type': v('Poliéster'),
                'material': v('Poliéster'),
                'target_gender': v('unisex'),
                'age_range_description': vl('Adulto'),
                'care_instructions': vl('Lavar a máquina en frío, No usar lejía, Secar en secadora a baja temperatura'),
                'item_type_name': vl('Calcetines'),
                'department': vl('Hombre y Mujer'),
                'style': vl('Navideño'),
                'model_name': vl('Calcetín Navideño'),
                'outer': vo('Sintético'),
                'apparel_size': va('as4', 'numeric', 'Talla única'),
                'weave_type': vw('Tejido'),
                'fit_to_size_sentiment': v('true_to_size')
            }
            for attr_name, attr_value in sock_attrs.items():
                if attr_name not in a:
                    a[attr_name] = attr_value
            # Debug: check if attributes are added
            if 'outer' in a:
                print(f"  DEBUG: {s} - outer added")
            else:
                print(f"  DEBUG: {s} - outer NOT added")
            # Check all SOCKS attributes
            missing = [k for k in sock_attrs.keys() if k not in a]
            if missing:
                print(f"  DEBUG: {s} - MISSING: {missing}")
        a['parentage_level'] = v('child')
        a['child_parent_sku_relationship'] = [{"child_relationship_type": "variation", "parent_sku": psku, "marketplace_id": MP}]
        a['variation_theme'] = [{"name": theme, "marketplace_id": MP}]
        a['brand'] = vl('ROCKING GIFTS')
        if 'size' not in a:
            a['size'] = vl(size) if size != 'N/A' else vl('One Size')
        if 'color' not in a:
            a['color'] = vl(color) if color != 'N/A' else vl('Multicolor')
        st, r = call("PUT", s, {"productType": pt, "requirements": "LISTING", "attributes": a}, q)
    
    errs = [(i['code'], i['message'][:140]) for i in r.get('issues', []) if i['severity'] == 'ERROR']
    if st != 200 or r.get('status') not in ('VALID', 'ACCEPTED') or errs:
        fail_count += 1
        print(f' ✗ {s} {st} {r.get("status")} {errs[:2]}')
    else:
        ok_count += 1
        print(f' ✓ {s} {st} {r.get("status")}')

print(f"\n{FAMILY_NAME}: {ok_count} éxitos, {fail_count} fallos | Mode: {MODE}")
if fail_count == 0:
    print("✅ FAMILIA COMPLETADA CORRECTAMENTE")
else:
    print("⚠️  FAMILIA CON ERRORES")

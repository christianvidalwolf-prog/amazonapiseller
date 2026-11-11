#!/usr/bin/env python3
"""
Script para crear variantes DCI directamente usando la API de Amazon.
Este script crea liftings padres y establece relaciones parent-child.
"""

import sys
import json
import os
import re
from datetime import datetime

# Configuración
WORK_DIR = "/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
sys.path.insert(0, WORK_DIR)

# Cargar módulos necesarios
from build import *

# Cargar datos
print(f"🔍 Cargando datos desde {WORK_DIR}...")

try:
    # Cargar pilot_spec_dci
    with open(f"{WORK_DIR}/pilot_spec_dci.json", 'r') as f:
        pilot_spec = json.load(f)
    
    # Cargar groups_final para obtener información de productos
    with open(f"{WORK_DIR}/groups_final.json", 'r') as f:
        groups_final_list = json.load(f)
    
    # Crear diccionario de grupos por ID
    groups_final = {}
    for group in groups_final_list:
        if 'key' in group:
            groups_final[group['key']] = group
    
    # Cargar items
    with open(f"{WORK_DIR}/items.json", 'r') as f:
        items = json.load(f)
    
    # Crear diccionario de items por SKU
    items_dict = {}
    for item in items:
        items_dict[item['sku']] = item
    
    print(f"✅ Datos cargados: {len(pilot_spec)} familias, {len(items_dict)} productos")
    
    # Procesar cada familia
    for family_name, spec in pilot_spec.items():
        print(f"\n{'='*80}")
        print(f"📦 Procesando: {family_name}")
        print(f"{'='*80}")
        
        parent_sku = spec.get('parent_sku', f'PARENT-{family_name.upper()}')
        product_type = spec.get('productType_target', 'SCULPTURE')
        theme = spec.get('theme', 'SIZE_NAME/COLOR_NAME')
        title = spec.get('title', f'ROCKING GIFTS {family_name}')
        children = spec.get('children', {})
        
        print(f"  Parent SKU: {parent_sku}")
        print(f"  Product Type: {product_type}")
        print(f"  Theme: {theme}")
        print(f"  Title: {title}")
        print(f"  Children: {len(children)} SKUs")
        
        # Validar que los SKUs existen en items
        missing_skus = []
        for sku in children.keys():
            if sku not in items_dict:
                missing_skus.append(sku)
        
        if missing_skus:
            print(f"  ⚠️  SKUs no encontrados en items.json: {missing_skus}")
            print(f"  ⚠️  Omitiendo familia {family_name}")
            continue
        
        # Obtener información completa de los hijos
        full = {}
        for sku, (size, color) in children.items():
            if sku in items_dict:
                full[sku] = {
                    'sku': sku,
                    'asin': items_dict[sku].get('asin', ''),
                    'title': items_dict[sku].get('title', ''),
                    'price': items_dict[sku].get('price', ''),
                    'size': size,
                    'color': color
                }
        
        # Crear payload del padre
        print(f"\n  📋 Creando payload del padre...")
        
        # Usar el primer hijo como referencia
        rep = next(iter(full.keys()))
        
        # Obtener atributos del producto de referencia
        ref_item = items_dict[rep]
        
        # Build parent payload
        extra = {}
        if product_type == 'TEAPOT':
            extra = {'number_of_sets': v(1)}
        elif product_type == 'LAMP':
            extra = {
                'power_source_type': vl('Eléctrico con cable'),
                'is_fragile': v(True),
                'included_components': vl('Lámpara de mosaico con cable'),
                'power_plug_type': v('type_c_2pin_eu'),
                'accepted_voltage_frequency': v('220v_240v_50hz')
            }
        elif product_type == 'WIND_CHIME':
            extra = {'is_fragile': v(True)}
        elif product_type == 'STORAGE_RACK':
            extra = {
                'unit_count': [{"value": 1, "type": {"language_tag": "es_ES", "value": "unidad"}, "marketplace_id": MP}],
                'included_components': vl('Especiero de madera con cajones de cerámica')
            }
        
        # Crear children mapping
        children_mapping = {}
        for sku, (size, color) in children.items():
            children_mapping[sku] = (size, color)
        
        # Crear payload del padre
        pbody = parent_payload(
            full[rep]['attributes'] if 'attributes' in full[rep] else {},
            product_type,
            title,
            theme,
            extra=extra or None
        )
        
        print(f"  ✅ Payload del padre creado")
        print(f"\n  📋 Creando payloads de los hijos...")
        
        # Validar cada hijo
        for sku in children.keys():
            size, color = children[sku]
            child_payload = child_body(sku, parent_sku, product_type, theme, size, color, full, MP)
            print(f"    ✓ {sku}: {size}, {color}")
        
        print(f"\n  ✅ Todos los payloads creados")
        print(f"  💡 Ejecutando en modo PREVIEW (validación)...")
        
        # Validar padre
        st, r = call("PUT", parent_sku, pbody, {"mode": "VALIDATION_PREVIEW"})
        errs = [(i['code'], i['message'][:140]) for i in r.get('issues', []) if i['severity'] == 'ERROR']
        
        if st != 200 or r.get('status') not in ('VALID', 'ACCEPTED') or errs:
            print(f"  ❌ PARENT: {st} {r.get('status')} {errs}")
            print(f"  ⚠️  Error en padre, omitiendo familia")
            continue
        else:
            print(f"  ✅ PARENT: VALID")
        
        # Validar hijos
        all_children_ok = True
        for sku in children.keys():
            size, color = children[sku]
            ex = {}
            if product_type == 'SCULPTURE':
                ex = {'power_plug_type': v('no_plug')}
            
            m, (st, r) = send_child(sku, parent_sku, product_type, theme, size, color, full, MP, True, ex)
            errs = [(i['code'], i['message'][:140]) for i in r.get('issues', []) if i['severity'] == 'ERROR']
            
            if st != 200 or r.get('status') not in ('VALID', 'ACCEPTED') or errs:
                print(f"    ❌ {sku}: {st} {r.get('status')} {errs}")
                all_children_ok = False
            else:
                print(f"    ✅ {sku}: VALID")
        
        if all_children_ok:
            print(f"\n  ✅ FAMILIA {family_name}: TODOS VALIDOS")
            print(f"  💡 Puedes ejecutar en modo SUBMIT para enviar a Amazon")
        else:
            print(f"\n  ⚠️  FAMILIA {family_name}: HAY ERRORES")
            print(f"  💡 Revisa los errores antes de enviar")

except Exception as e:
    print(f"\n❌ Error: {e}")
    import traceback
    traceback.print_exc()

print(f"\n{'='*80}")
print(f"✅ VALIDACIÓN COMPLETADA")
print(f"{'='*80}")
print(f"\n📋 Para enviar a Amazon, cambia el modo a SUBMIT en el script")

#!/usr/bin/env python3
"""
Validar la estructura del spec sin hacer llamadas API.
"""
import json
from collections import Counter

# Cargar spec
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/pilot_spec_dci.json', 'r') as f:
    spec = json.load(f)

print("="*80)
print("VALIDACIÓN DE ESTRUCTURA DEL SPEC")
print("="*80)

# Contar familias
familias_con_children = [k for k, v in spec.items() if isinstance(v, dict) and 'children' in v]
print(f"\nTotal familias con children: {len(familias_con_children)}")

# Validar cada familia
familias_validas = []
familias_invalidas = []

for family_name, family_data in spec.items():
    if not isinstance(family_data, dict):
        print(f"⚠️  {family_name}: No es un dict, es {type(family_data)}")
        continue
    
    if 'children' not in family_data:
        print(f"⚠️  {family_name}: No tiene 'children'")
        familias_invalidas.append(family_name)
        continue
    
    children = family_data['children']
    
    # Validar que children es un dict
    if not isinstance(children, dict):
        print(f"⚠️  {family_name}: 'children' no es un dict, es {type(children)}")
        familias_invalidas.append(family_name)
        continue
    
    # Validar que tiene al menos un hijo
    if len(children) == 0:
        print(f"⚠️  {family_name}: No tiene hijos")
        familias_invalidas.append(family_name)
        continue
    
    # Validar que cada hijo tiene un array de [size, color]
    for sku, size_color in children.items():
        if not isinstance(size_color, list) or len(size_color) != 2:
            print(f"⚠️  {family_name}: {sku} tiene size_color inválido: {size_color}")
            familias_invalidas.append(family_name)
            break
    else:
        familias_validas.append(family_name)

print(f"\n✅ Familias válidas: {len(familias_validas)}")
print(f"❌ Familias inválidas: {len(familias_invalidas)}")

if familias_invalidas:
    print("\nFamilias inválidas:")
    for f in familias_invalidas[:10]:
        print(f"  - {f}")

# Estadísticas por productType
print("\n" + "="*80)
print("ESTADÍSTICAS POR PRODUCT TYPE")
print("="*80)

pt_counts = Counter()
for family_name in familias_validas:
    pt = spec[family_name].get('productType_target', 'UNKNOWN')
    pt_counts[pt] += 1

for pt, count in pt_counts.most_common():
    total_children = sum(len(spec[f]['children']) for f in familias_validas if spec[f].get('productType_target') == pt)
    print(f"  {pt}: {count} familias, {total_children} productos")

# Estadísticas por tipología
print("\n" + "="*80)
print("ESTADÍSTICAS POR TIPOLOGÍA")
print("="*80)

typology_counts = Counter()
for family_name in familias_validas:
    typology = spec[family_name].get('typology', 'UNKNOWN')
    typology_counts[typology] += 1

for typology, count in typology_counts.most_common():
    total_children = sum(len(spec[f]['children']) for f in familias_validas if spec[f].get('typology') == typology)
    print(f"  {typology}: {count} familias, {total_children} productos")

# Contar SKUs únicos
total_skus = 0
for family_name in familias_validas:
    total_skus += len(spec[family_name]['children'])

print(f"\n" + "="*80)
print(f"TOTAL: {len(familias_validas)} familias, {total_skus} SKUs")
print("="*80)

# Verificar SKUs duplicados en el spec
all_skus = []
for family_name in familias_validas:
    all_skus.extend(spec[family_name]['children'].keys())

sku_counter = Counter(all_skus)
duplicates = {sku: count for sku, count in sku_counter.items() if count > 1}

if duplicates:
    print(f"\n⚠️  SKUs duplicados en familias ({len(duplicates)}):")
    for sku, count in list(duplicates.items())[:10]:
        print(f"  {sku}: aparece en {count} familias")
else:
    print("\n✅ No hay SKUs duplicados en el spec")

# Guardar lista de familias válidas
valid_families_file = '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/valid_families_dci.txt'
with open(valid_families_file, 'w') as f:
    for family_name in familias_validas:
        f.write(family_name + '\n')

print(f"\n✅ Lista de familias válidas guardada en: {valid_families_file}")

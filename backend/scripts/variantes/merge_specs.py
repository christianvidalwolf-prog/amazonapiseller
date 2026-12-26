#!/usr/bin/env python3
"""
Fusionar las nuevas familias DCI con el spec existente
"""
import json

# Cargar spec existente
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/pilot_spec_dci.json', 'r') as f:
    spec = json.load(f)

# Cargar nuevas familias
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/dci_new_families_v2.json', 'r') as f:
    new_families = json.load(f)

print(f"Familias existentes en spec: {len(spec)}")
print(f"Nuevas familias: {len(new_families)}")

# Verificar que no hay SKUs duplicados
skus_in_spec = set()
for family_name, family_data in spec.items():
    if 'children' in family_data:
        skus_in_spec.update(family_data['children'].keys())

skus_in_new = set()
for family_name, family_data in new_families.items():
    skus_in_new.update(family_data['children'].keys())

overlap = skus_in_spec & skus_in_new
if overlap:
    print(f"⚠️  ADVERTENCIA: {len(overlap)} SKUs duplicados: {list(overlap)[:10]}")
else:
    print("✅ No hay SKUs duplicados entre spec y nuevas familias")

# Fusionar specs - solo entries que son dicts con children
merged_spec = {}
for k, v in spec.items():
    if isinstance(v, dict) and 'children' in v:
        merged_spec[k] = v
merged_spec.update(new_families)

print(f"\nSpec fusionado: {len(merged_spec)} familias")
total_skus = sum(len(f.get('children', {})) for f in merged_spec.values())
print(f"Total SKUs en familias: {total_skus}")

# Guardar spec fusionado
output_file = '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/merged_spec_dci.json'
with open(output_file, 'w') as f:
    json.dump(merged_spec, f, indent=2, ensure_ascii=False)

print(f"\n✅ Spec fusionado guardado en: {output_file}")

# Mostrar estadísticas por tipología
typology_counts = {}
for family_name, family_data in merged_spec.items():
    if 'typology' in family_data:
        typology = family_data['typology']
        if typology not in typology_counts:
            typology_counts[typology] = []
        typology_counts[typology].append(family_name)

print("\n" + "="*80)
print("FAMILIAS POR TIPOLOGÍA")
print("="*80)
for typology, families in sorted(typology_counts.items(), key=lambda x: len(x[1]), reverse=True):
    total_children = sum(len(merged_spec[f].get('children', {})) for f in families)
    print(f"{typology}: {len(families)} familias, {total_children} productos")

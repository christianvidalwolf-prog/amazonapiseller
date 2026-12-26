#!/usr/bin/env python3
"""
Analizar productos no agrupados para mejorar el clustering
"""
import json
from collections import defaultdict, Counter

# Cargar todos los productos
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/dci_products_to_process.json', 'r') as f:
    products = json.load(f)

# Cargar familias generadas
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/dci_new_families.json', 'r') as f:
    new_families = json.load(f)

# Obtener SKUs en nuevas familias
skus_in_new_families = set()
for family_data in new_families.values():
    skus_in_new_families.update(family_data['children'].keys())

# Cargar spec actual
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/pilot_spec_dci.json', 'r') as f:
    spec = json.load(f)

# Obtener SKUs ya en spec
skus_in_spec = set()
for family_name, family_data in spec.items():
    if 'children' in family_data:
        skus_in_spec.update(family_data['children'].keys())
    elif 'excluded' in family_data:
        skus_in_spec.update(family_data['excluded'].keys())

# Productos sin agrupar
ungrouped = [p for p in products if p['sku'] not in skus_in_new_families and p['sku'] not in skus_in_spec]

print(f"Productos sin agrupar: {len(ungrouped)}")
print()

# Analizar por tipología
typology_count = Counter(p['typology'] for p in ungrouped)
print("Por tipología:")
for t, c in typology_count.most_common():
    print(f"  {t}: {c}")

print("\n" + "="*80)
print("MUESTRA DE PRODUCTOS SIN AGRUPAR - POR TIPOLOGÍA")
print("="*80)

# Mostrar muestra por tipología
typology_groups = defaultdict(list)
for p in ungrouped:
    typology_groups[p['typology']].append(p)

for typology in ['Peluche', 'Decoración', 'Navidad', 'Calcetín', 'Sant Jordi', 'Otros']:
    if typology in typology_groups:
        print(f"\n{typology} ({len(typology_groups[typology])} productos):")
        for p in typology_groups[typology][:15]:
            print(f"  {p['sku']}: {p['title'][:70]}")

# Analizar patrones de SKU
print("\n" + "="*80)
print("ANÁLISIS DE PATRONES DE SKU")
print("="*80)

# Contar prefijos de SKU
sku_prefixes = Counter()
for p in ungrouped:
    sku = p['sku']
    # Tomar los primeros 6-7 caracteres (excluyendo DCI)
    prefix = sku[:-3]  # Remover DCI
    sku_prefixes[prefix] += 1

print("Prefijos de SKU más comunes (sin DCI):")
for prefix, count in sku_prefixes.most_common(20):
    print(f"  {prefix}: {count} productos")

# Analizar longitud de títulos
print("\n" + "="*80)
print("ANÁLISIS DE TÍTULOS")
print("="*80)

title_lengths = Counter(len(p['title']) for p in ungrouped)
print(f"Longitud promedio de títulos: {sum(len(p['title']) for p in ungrouped) / len(ungrouped):.1f} caracteres")
print(f"Rango: {min(len(p['title']) for p in ungrouped)} - {max(len(p['title']) for p in ungrouped)} caracteres")

# Contar palabras en títulos
word_counts = Counter(len(p['title'].split()) for p in ungrouped)
print(f"\nPalabras por título:")
for words, count in sorted(word_counts.items()):
    print(f"  {words} palabras: {count} productos")

# Palabras más comunes en títulos
all_words = []
for p in ungrouped:
    all_words.extend(p['title'].lower().split())

word_freq = Counter(all_words)
print(f"\nPalabras más comunes en títulos:")
for word, count in word_freq.most_common(30):
    if len(word) > 2 and word not in ['de', 'la', 'el', 'los', 'las', 'del', 'con', 'para', 'y', 'en', 'un', 'una', 'gifts', 'rocking']:
        print(f"  {word}: {count}")

#!/usr/bin/env python3
"""
Script para agrupar productos DCI por tipología y características para crear familias de variantes.
"""
import json
import re
from collections import defaultdict

# Cargar productos a procesar
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/dci_products_to_process.json', 'r') as f:
    products = json.load(f)

# Cargar spec actual para no duplicar
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/pilot_spec_dci.json', 'r') as f:
    spec = json.load(f)

# Obtener SKUs ya en familias
skus_in_families = set()
for family_name, family_data in spec.items():
    if 'children' in family_data:
        for sku in family_data['children'].keys():
            skus_in_families.add(sku)
    elif 'excluded' in family_data:
        for sku in family_data['excluded'].keys():
            skus_in_families.add(sku)

print(f"Productos a procesar: {len(products)}")
print(f"Ya en familias: {len(skus_in_families)}")

# Funciones para extraer tamaño y color del título
def extract_size(title):
    """Extraer tamaño en cm o medida del producto"""
    # Patrones para tamaño
    patterns = [
        r'(\d+(?:[.,]\d+)?)\s*cm',  # 20 cm, 20,5 cm
        r'(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)',  # 20x15
        r'(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)',  # 20x15x10
        r'(\d+(?:[.,]\d+)?)\s*L',  # 0,5 L, 1 L
        r'(\d+(?:[.,]\d+)?)\s*litros?',
    ]
    
    title_lower = title.lower()
    
    for pattern in patterns:
        matches = re.findall(pattern, title_lower)
        if matches:
            # Tomar el primer match
            if isinstance(matches[0], tuple):
                # Múltiples dimensiones
                return 'x'.join([m.replace(',', '.') for m in matches[0]])
            else:
                return matches[0].replace(',', '.')
    
    return 'N/A'

def extract_color(title):
    """Extraer color del título"""
    colors = [
        'verde', 'azul', 'rojo', 'amarillo', 'blanco', 'negro', 'rosa', 'morado',
        'marrón', 'gris', 'beige', 'turquesa', 'naranja', 'multicolor', 'dorado',
        'plateado', 'bronce', 'colorido', 'colores', 'flores', 'pétalos', 'hojas',
        'mandala', 'mosaico', 'espiga', 'círculos', 'puntos', 'rayas', 'estriado',
        ' geometrica', 'geométrico'
    ]
    
    title_lower = title.lower()
    for color in colors:
        if color in title_lower:
            return color.title()
    
    return 'N/A'

def get_base_name(title):
    """Obtener nombre base sin tamaño ni color"""
    # Eliminar tamaño
    title = re.sub(r'\d+(?:[.,]\d+)?\s*(?:cm|x|L|litros?)', '', title, flags=re.IGNORECASE)
    # Eliminar colores comunes
    colors = ['Verde', 'Azul', 'Rojo', 'Amarillo', 'Blanco', 'Negro', 'Rosa', 'Morado',
              'Marrón', 'Gris', 'Beige', 'Turquesa', 'Naranja', 'Multicolor', 'Dorado',
              'Plateado', 'Bronce', 'Colorido', 'Colores']
    
    for color in colors:
        title = re.sub(r'\b' + color + r'\b', '', title, flags=re.IGNORECASE)
    
    # Limpiar múltiples espacios
    title = re.sub(r'\s+', ' ', title).strip()
    return title

# Procesar productos por tipología
typology_groups = defaultdict(list)
for p in products:
    if p['sku'] in skus_in_families:
        continue
    typology_groups[p['typology']].append(p)

print("\n" + "="*80)
print("PRODUCTOS AGRUPADOS POR TIPOLOGÍA")
print("="*80)

# Procesar cada tipología
new_families = {}

for typology, items in sorted(typology_groups.items(), key=lambda x: len(x[1]), reverse=True):
    print(f"\n{typology}: {len(items)} productos")
    
    # Agrupar por nombre base
    base_name_groups = defaultdict(list)
    for item in items:
        base = get_base_name(item['title'])
        base_name_groups[base].append(item)
    
    # Procesar grupos con suficiente tamaño (>1 producto)
    for base_name, group_items in base_name_groups.items():
        if len(group_items) < 2:
            continue
        
        # Ordenar por SKU para consistencia
        group_items.sort(key=lambda x: x['sku'])
        
        # Crear familia
        family_name = f"{typology.lower().replace(' ', '_').replace('/', '_')}_{base_name.lower().replace(' ', '_')[:30]}"
        
        # Determinar productType según tipología
        product_type_map = {
            'Peluche': 'SCULPTURE',
            'Decoración': 'HOME_DECOR',
            'Navidad': 'HOME_DECOR',
            'Calcetín': 'SOCKS',
            'Sant Jordi': 'SCULPTURE',
            'Juego': 'TOY',
            'Letras/Números': 'HOME_DECOR',
            'Cojín': 'HOME_DECOR',
            'Bombonera': 'HOME_DECOR',
            'Otros': 'OTHER'
        }
        
        pt = product_type_map.get(typology, 'OTHER')
        
        # Crear título para la familia
        title = f"ROCKING GIFTS {base_name}"
        
        # Extraer tamaño y color para cada hijo
        children = {}
        for item in group_items:
            size = extract_size(item['title'])
            color = extract_color(item['title'])
            children[item['sku']] = [size, color]
        
        # Crear especificación de familia
        if pt == 'SOCKS':
            theme = 'SIZE_NAME'
        elif typology in ['Letras/Números']:
            theme = 'CHARACTER_NAME'
        else:
            theme = 'SIZE_NAME/COLOR_NAME'
        
        parent_sku = f"PARENT-{typology.upper().replace(' ', '-')}-{base_name.upper().replace(' ', '-')[:20]}"
        
        new_families[family_name] = {
            'parent_sku': parent_sku,
            'productType_target': pt,
            'theme': theme,
            'title': title,
            'children': children,
            'typology': typology,
            'base_name': base_name
        }
        
        print(f"  ✓ Familia: {family_name} ({len(children)} hijos, PT={pt})")
        for sku, (size, color) in list(children.items())[:3]:
            print(f"    - {sku}: {size}, {color}")

print("\n" + "="*80)
print(f"FAMILIAS GENERADAS: {len(new_families)}")
print("="*80)

# Guardar las nuevas familias
output_file = '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/dci_new_families.json'
with open(output_file, 'w') as f:
    json.dump(new_families, f, indent=2, ensure_ascii=False)

print(f"\n✅ Familias guardadas en: {output_file}")

# Estadísticas finales
print("\n" + "="*80)
print("ESTADÍSTICAS FINALES")
print("="*80)
print(f"Total productos procesados: {len(products)}")
print(f"Productos en nuevas familias: {sum(len(f['children']) for f in new_families.values())}")
print(f"Productos sin agrupar: {len(products) - sum(len(f['children']) for f in new_families.values())}")
print(f"Número de familias creadas: {len(new_families)}")

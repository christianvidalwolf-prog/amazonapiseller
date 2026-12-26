#!/usr/bin/env python3
"""
Script mejorado para agrupar productos DCI por tipología y características.
Usa un enfoque más inteligente para identificar variantes.
"""
import json
import re
from collections import defaultdict, Counter

# Cargar productos a procesar
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/dci_products_to_process.json', 'r') as f:
    products = json.load(f)

# Cargar spec actual
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/pilot_spec_dci.json', 'r') as f:
    spec = json.load(f)

# Obtener SKUs ya en familias
skus_in_families = set()
for family_name, family_data in spec.items():
    if 'children' in family_data:
        skus_in_families.update(family_data['children'].keys())
    elif 'excluded' in family_data:
        skus_in_families.update(family_data['excluded'].keys())

print(f"Total productos a procesar: {len(products)}")
print(f"Ya en familias: {len(skus_in_families)}")
print()

# Funciones mejoradas de extracción
def extract_size(title):
    """Extraer tamaño en cm"""
    # Buscar patrones como "20 cm", "20x15 cm", "1,5 L", etc.
    patterns = [
        (r'(\d+(?:[.,]\d+)?)\s*cm', 'cm'),
        (r'(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*cm', 'x cm'),
        (r'(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*cm', 'x x cm'),
        (r'(\d+(?:[.,]\d+)?)\s*L', 'L'),
        (r'(\d+(?:[.,]\d+)?)\s*litros?', 'litros'),
    ]
    
    for pattern, unit in patterns:
        matches = re.findall(pattern, title, flags=re.IGNORECASE)
        if matches:
            if isinstance(matches[0], tuple):
                return 'x'.join([m.replace(',', '.') for m in matches[0]]) + (f' {unit}' if unit != 'cm' else '')
            else:
                return matches[0].replace(',', '.') + (f' {unit}' if unit != 'cm' else '')
    
    return 'N/A'

def extract_color(title):
    """Extraer color del título"""
    colors = [
        ('verde', 'Verde'), ('azul', 'Azul'), ('rojo', 'Rojo'), ('amarillo', 'Amarillo'),
        ('blanco', 'Blanco'), ('negro', 'Negro'), ('rosa', 'Rosa'), ('morado', 'Morado'),
        ('marrón', 'Marrón'), ('gris', 'Gris'), ('beige', 'Beige'), ('turquesa', 'Turquesa'),
        ('naranja', 'Naranja'), ('multicolor', 'Multicolor'), ('dorado', 'Dorado'),
        ('plateado', 'Plateado'), ('bronce', 'Bronce')
    ]
    
    title_lower = title.lower()
    for color_lower, color_title in colors:
        if color_lower in title_lower:
            return color_title
    
    return 'N/A'

def normalize_title(title):
    """Normalizar título para agrupación"""
    # Eliminar marca
    title = re.sub(r'ROCKING\s+GIFTS\s*', '', title, flags=re.IGNORECASE)
    # Eliminar tamaño
    title = re.sub(r'\d+(?:[.,]\d+)?\s*(?:cm|x|L|litros?|x\s*\d+(?:[.,]\d+)?(?:\s*cm)?|x\s*\d+(?:[.,]\d+)?\s*x\s*\d+(?:[.,]\d+)?\s*cm)', '', title, flags=re.IGNORECASE)
    # Eliminar colores
    colors = ['Verde', 'Azul', 'Rojo', 'Amarillo', 'Blanco', 'Negro', 'Rosa', 'Morado',
              'Marrón', 'Gris', 'Beige', 'Turquesa', 'Naranja', 'Multicolor', 'Dorado',
              'Plateado', 'Bronce']
    for color in colors:
        title = re.sub(r'\b' + color + r'\b', '', title, flags=re.IGNORECASE)
    # Eliminar 'cm', 'x'
    title = re.sub(r'\b(?:cm|x|L)\b', '', title, flags=re.IGNORECASE)
    # Limpiar múltiples espacios
    title = re.sub(r'\s+', ' ', title).strip()
    return title

def get_grouping_key(product):
    """Obtener clave de agrupación basada en tipología y nombre normalizado"""
    title = product['title']
    typology = product['typology']
    
    # Normalizar título
    normalized = normalize_title(title)
    
    # Para tipologías específicas, extraer características clave
    if typology == 'Peluche':
        # Buscar nombres de personajes o tipos
        keywords = ['Ratoncito Pérez', 'Dragón', 'Princesa', 'Oso', 'Elefante', 'Gato', 'Perro', 'Caballero']
        for kw in keywords:
            if kw.lower() in title.lower():
                return f"Peluche_{kw.replace(' ', '_')}"
        return f"Peluche_{normalized[:40]}"
    
    elif typology == 'Calcetín':
        keywords = ['Navidad', 'Navideño', 'Papá Noel', 'Reyes Magos', 'Caga Tió', 'Elfo', 'Santa']
        for kw in keywords:
            if kw.lower() in title.lower():
                return f"Calcetín_Navideño"
        # Buscar por diseño
        keywords2 = ['Ovejas', 'Gato', 'Gatos', 'Perros', 'Florales', 'Rayas', 'Corazones']
        for kw in keywords2:
            if kw.lower() in title.lower():
                return f"Calcetín_{kw}"
        return f"Calcetín_{normalized[:40]}"
    
    elif typology == 'Decoración':
        keywords = ['Navidad', 'Navideño', 'Papá Noel', 'Reyes Magos', 'Polo Norte']
        for kw in keywords:
            if kw.lower() in title.lower():
                return f"Decoración_Navideña"
        # Buscar por tipo de decoración
        keywords2 = ['Buzón', 'Cartel', 'Bandeja', 'Colgante', 'Adorno', 'Caja', 'Bolsa']
        for kw in keywords2:
            if kw.lower() in title.lower():
                return f"Decoración_{kw}"
        return f"Decoración_{normalized[:40]}"
    
    elif typology == 'Navidad':
        # Todos los productos de Navidad podrían agruparse en familias por tipo
        keywords = ['Plato', 'Bol', 'Ensaladera', 'Individual', 'Bajo Plato', 'Bola']
        for kw in keywords:
            if kw.lower() in title.lower():
                return f"Navidad_{kw}"
        return f"Navidad_{normalized[:40]}"
    
    elif typology == 'Sant Jordi':
        return f"Sant_Jordi_{normalized[:40]}"
    
    else:
        # Para "Otros", usar las primeras palabras clave
        words = normalized.split()[:3]
        return f"{typology}_{'_'.join(words)}"

# Agrupar productos
groups = defaultdict(list)
for p in products:
    if p['sku'] in skus_in_families:
        continue
    key = get_grouping_key(p)
    groups[key].append(p)

print(f"Grupos creados: {len(groups)}")
print()

# Filtrar grupos con al menos 2 productos
valid_groups = {k: v for k, v in groups.items() if len(v) >= 2}
print(f"Grupos con 2+ productos: {len(valid_groups)}")
print()

# Mostrar estadísticas
print("="*80)
print("ESTADÍSTICAS DE AGRUPAMIENTO")
print("="*80)

# Productos agrupados
grouped_products = sum(len(v) for v in valid_groups.values())
print(f"Productos agrupados: {grouped_products}")
print(f"Productos sin agrupar: {len(products) - len(skus_in_families) - grouped_products}")
print(f"Grupos creados: {len(valid_groups)}")
print()

# Mostrar los grupos más grandes
print("TOP 30 GRUPOS MÁS GRANDES:")
for key, items in sorted(valid_groups.items(), key=lambda x: len(x[1]), reverse=True)[:30]:
    print(f"  {key}: {len(items)} productos")

# Crear familias
new_families = {}

for group_key, items in valid_groups.items():
    # Determinar tipología principal
    typology = Counter(p['typology'] for p in items).most_common(1)[0][0]
    
    # Determinar productType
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
    
    # Crear título de familia
    # Tomar el título del primer producto y generalizarlo
    first_title = items[0]['title']
    
    # Eliminar tamaño y color del título
    title_base = re.sub(r'\d+(?:[.,]\d+)?\s*(?:cm|x|L|litros?)', '', first_title, flags=re.IGNORECASE)
    colors = ['Verde', 'Azul', 'Rojo', 'Amarillo', 'Blanco', 'Negro', 'Rosa', 'Morado',
              'Marrón', 'Gris', 'Beige', 'Turquesa', 'Naranja', 'Multicolor', 'Dorado']
    for color in colors:
        title_base = re.sub(r'\b' + color + r'\b', '', title_base, flags=re.IGNORECASE)
    title_base = re.sub(r'\s+', ' ', title_base).strip()
    
    family_name = f"{typology.lower().replace(' ', '_').replace('/', '_')}_{group_key[:40]}"
    parent_sku = f"PARENT-{typology.upper().replace(' ', '-')}-{group_key.upper().replace(' ', '-')[:30]}"
    
    # Extraer tamaño y color para cada hijo
    children = {}
    for item in items:
        size = extract_size(item['title'])
        color = extract_color(item['title'])
        children[item['sku']] = [size, color]
    
    # Determinar tema
    if pt == 'SOCKS':
        theme = 'SIZE_NAME'
    elif typology in ['Letras/Números']:
        theme = 'CHARACTER_NAME'
    else:
        theme = 'SIZE_NAME/COLOR_NAME'
    
    new_families[family_name] = {
        'parent_sku': parent_sku,
        'productType_target': pt,
        'theme': theme,
        'title': f"ROCKING GIFTS {title_base}",
        'children': children,
        'typology': typology,
        'group_key': group_key
    }

# Guardar familias
output_file = '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/dci_new_families_v2.json'
with open(output_file, 'w') as f:
    json.dump(new_families, f, indent=2, ensure_ascii=False)

print(f"\n✅ Familias guardadas en: {output_file}")
print(f"   Número de familias: {len(new_families)}")
print(f"   Productos en familias: {sum(len(f['children']) for f in new_families.values())}")

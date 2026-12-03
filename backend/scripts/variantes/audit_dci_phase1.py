import json, sys
from collections import defaultdict

sys.path.insert(0, '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/')

# Cargar items.json
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/items.json', 'r') as f:
    items = json.load(f)

# Filtrar DCI
all_dci = [item for item in items if 'DCI' in item.get('sku', '')]
print(f"Total productos DCI en items.json: {len(all_dci)}")

# Verificar si tiene familia (relaciones de variantes)
def has_family(item):
    relationships = item.get('relationships', [])
    attrs = item.get('attributes', {})
    if relationships:
        for rel in relationships:
            if rel.get('relationship_type') == 'variation':
                return True
    if attrs.get('parentage_level'):
        return True
    if attrs.get('child_parent_sku_relationship'):
        return True
    return False

dci_without_family = [item for item in all_dci if not has_family(item)]
print(f"Productos DCI SIN familia: {len(dci_without_family)}")

def get_typology(item):
    name = item.get('summaries', [{}])[0].get('itemName', '').lower()
    if any(w in name for w in ['peluche', 'muñec']):
        return 'Peluche'
    if any(w in name for w in ['calcetín', 'calcetin']):
        return 'Calcetín'
    if any(w in name for w in ['decoración', 'decorativo', 'adorno', 'figura decorativa', 'cartel', 'buzón', 'colgante', 'pinzas', 'bandeja', 'bolsa']):
        return 'Decoración'
    if any(w in name for w in ['juego']):
        return 'Juego'
    if any(w in name for w in ['cojín', 'almohada']):
        return 'Cojín'
    if any(w in name for w in ['bombonera']):
        return 'Bombonera'
    if any(w in name for w in ['letra', 'número']):
        return 'Letras/Números'
    if any(w in name for w in ['navideño', 'navidad']):
        return 'Navidad'
    return 'Otros'

results = []
for item in dci_without_family:
    sku = item.get('sku', '')
    summary = item.get('summaries', [{}])[0] if item.get('summaries') else {}
    attrs = item.get('attributes', {})
    
    size = ''
    if 'size' in attrs:
        size = attrs['size'][0].get('value', '') if attrs['size'] else ''
    elif 'item_depth_width_height' in attrs:
        dim = attrs['item_depth_width_height'][0]
        depth = dim.get('depth', {}).get('value', 0)
        width = dim.get('width', {}).get('value', 0)
        height = dim.get('height', {}).get('value', 0)
        size = f"{depth}x{width}x{height} cm"
    
    color = ''
    if 'color' in attrs:
        color = attrs['color'][0].get('value', '') if attrs['color'] else ''
    
    asin = summary.get('asin', '')
    has_asin = bool(asin)
    
    results.append({
        'sku': sku,
        'productType': summary.get('productType', ''),
        'asin': asin,
        'hasASIN': has_asin,
        'itemName': summary.get('itemName', ''),
        'brand': summary.get('brand', ''),
        'size': size,
        'color': color,
        'marketplaceId': 'A1RKKUPIHCS9HS',
        'typology': get_typology(item)
    })

typology_counts = defaultdict(int)
for r in results:
    typology_counts[r['typology']] += 1

with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/dci_audit_es.json', 'w') as f:
    json.dump(results, f, indent=2, ensure_ascii=False)

print()
print("=== ESTADÍSTICAS ===")
print(f"Total productos DCI: {len(all_dci)}")
print(f"Total DCI SIN familia: {len(results)}")
print()
print("Por tipología:")
for t, c in sorted(typology_counts.items(), key=lambda x: x[1], reverse=True):
    print(f"  {t}: {c}")

print()
print("=== PRIMEROS 10 PRODUCTOS SIN FAMILIA ===")
for r in results[:10]:
    print(f"  {r['sku']}: {r['typology']} - {r['itemName'][:50]} - ASIN: {r['hasASIN']} - Size: {r['size']} - Color: {r['color']}")

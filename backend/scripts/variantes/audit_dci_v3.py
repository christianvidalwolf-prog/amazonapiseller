import json, sys
from collections import defaultdict

# Cargar items.json
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/items.json', 'r') as f:
    items = json.load(f)

# Cargar spec actual para ver qué productos ya están en familias
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/pilot_spec_dci.json', 'r') as f:
    spec = json.load(f)

# Obtener SKUs que ya están en familias del spec
skus_in_families = set()
for family_name, family_data in spec.items():
    if 'children' in family_data:
        for sku in family_data['children'].keys():
            skus_in_families.add(sku)

print(f"Productos ya en familias (spec): {len(skus_in_families)}")

# Filtrar DCI
dci_items = [item for item in items if 'DCI' in item.get('sku', '')]
print(f"Total productos DCI en inventario: {len(dci_items)}")

# Productos DCI que NO están en familias del spec
dci_without_family_spec = [item for item in dci_items if item.get('sku') not in skus_in_families]
print(f"Productos DCI NO en spec: {len(dci_without_family_spec)}")

# Deducir tipología
def get_typology(title):
    t = title.lower()
    if any(w in t for w in ['peluche', 'muñec', 'muñeca', 'figura', 'oso', 'ratoncito', 'dragón', 'caballero', 'princesa']):
        return 'Peluche'
    if any(w in t for w in ['calcetín', 'calcetin', 'sock']):
        return 'Calcetín'
    if any(w in t for w in ['decoración', 'decorativo', 'adorno', 'cartel', 'buzón', 'colgante', 'pinzas', 'bandeja', 'bolsa', 'caja', 'soporte']):
        return 'Decoración'
    if any(w in t for w in ['juego', 'game']):
        return 'Juego'
    if any(w in t for w in ['cojín', 'almohada', 'cushion']):
        return 'Cojín'
    if any(w in t for w in ['bombonera', 'bomboniere']):
        return 'Bombonera'
    if any(w in t for w in ['letra', 'número', 'number', 'abc']):
        return 'Letras/Números'
    if any(w in t for w in ['navideño', 'navidad', 'christmas', 'reyes magos', 'papa noel', 'santa']):
        return 'Navidad'
    if any(w in t for w in ['sant jordi', 'rosas', 'rosa']):
        return 'Sant Jordi'
    return 'Otros'

# Procesar
results = []
for item in dci_without_family_spec:
    sku = item.get('sku', '')
    title = item.get('title', '')
    brand = item.get('brand', '')
    supplier = item.get('supplier', '')
    price = item.get('price', 0)
    qty = item.get('qty', 0)
    
    results.append({
        'sku': sku,
        'title': title,
        'brand': brand,
        'supplier': supplier,
        'price': price,
        'qty': qty,
        'typology': get_typology(title),
        'marketplaceId': 'A1RKKUPIHCS9HS',
        'in_spec': False
    })

# Stats
typology_counts = defaultdict(int)
for r in results:
    typology_counts[r['typology']] += 1

# Guardar
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/dci_products_to_process.json', 'w') as f:
    json.dump(results, f, indent=2, ensure_ascii=False)

print()
print("=== ESTADÍSTICAS - PRODUCTOS DCI PARA PROCESAR ===")
print(f"Total productos DCI: {len(dci_items)}")
print(f"Ya en familias: {len(skus_in_families)}")
print(f"Para procesar: {len(results)}")
print()
print("Por tipología:")
for t, c in sorted(typology_counts.items(), key=lambda x: x[1], reverse=True):
    print(f"  {t}: {c}")

print()
print("=== PRIMEROS 30 PRODUCTOS PARA PROCESAR ===")
for r in results[:30]:
    print(f"  {r['sku']}: {r['typology']} - {r['title'][:55]} - €{r['price']} - Qty: {r['qty']}")

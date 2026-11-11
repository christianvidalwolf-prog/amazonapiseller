import json, sys
from collections import defaultdict

# Cargar items.json (formato local)
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/items.json', 'r') as f:
    items = json.load(f)

# Filtrar DCI
dci_items = [item for item in items if 'DCI' in item.get('sku', '')]
print(f"Total productos DCI en inventario: {len(dci_items)}")

# Deducir tipología de title
def get_typology(title):
    t = title.lower()
    if any(w in t for w in ['peluche', 'muñec', 'muñeca', 'figura']):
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
for item in dci_items:
    sku = item.get('sku', '')
    title = item.get('title', '')
    brand = item.get('brand', '')
    supplier = item.get('supplier', '')
    
    results.append({
        'sku': sku,
        'title': title,
        'brand': brand,
        'supplier': supplier,
        'typology': get_typology(title),
        'marketplaceId': 'A1RKKUPIHCS9HS'
    })

# Stats
typology_counts = defaultdict(int)
for r in results:
    typology_counts[r['typology']] += 1

# Guardar
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/dci_audit_es.json', 'w') as f:
    json.dump(results, f, indent=2, ensure_ascii=False)

print()
print("=== ESTADÍSTICAS ===")
print(f"Total productos DCI: {len(dci_items)}")
print()
print("Por tipología:")
for t, c in sorted(typology_counts.items(), key=lambda x: x[1], reverse=True):
    print(f"  {t}: {c}")

print()
print("=== PRIMEROS 20 PRODUCTOS DCI ===")
for r in results[:20]:
    print(f"  {r['sku']}: {r['typology']} - {r['title'][:60]}")

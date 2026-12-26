import sys, json
sys.path.insert(0, '.')
from sp import get_full

spec = json.load(open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/pilot_spec_dci.json'))

familias = ['peluche_reyes_magos_dci', 'decoracion_reyes_magos_dci', 'calcetin_reyes_magos_dci', 'peluche_sant_jordi_dci', 'calcetin_navideno_dci']

for familia in familias:
    if familia in spec:
        g = spec[familia]
        print(f"\n=== {familia} ===")
        for sku in list(g['children'].keys()):
            try:
                full = get_full(sku)
                exists = True
                product_type = full.get('summaries', [{}])[0].get('productType', 'N/A')
                item_name = full.get('summaries', [{}])[0].get('itemName', 'N/A')[:50]
                relationships = full.get('relationships', [])
                has_parent = any(r.get('parent_sku') for r in relationships)
                print(f'  {sku}: PT={product_type}, has_parent={has_parent}, name={item_name}')
            except Exception as e:
                print(f'  {sku}: ERROR - {str(e)[:80]}')

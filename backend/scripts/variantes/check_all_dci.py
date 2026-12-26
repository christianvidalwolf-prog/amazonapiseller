import sys, json
sys.path.insert(0, '.')
from sp import get_full

spec = json.load(open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/pilot_spec_dci.json'))

familias = ['calcetin_reyes_magos_dci', 'peluche_sant_jordi_dci', 'calcetin_navideno_dci']

for familia in familias:
    if familia in spec:
        g = spec[familia]
        print(f'\n=== {familia} ===')
        for sku in list(g['children'].keys()):
            try:
                full = get_full(sku)
                pt = full['summaries'][0]['productType']
                asin = full['summaries'][0].get('asin', 'N/A')
                print(f'  {sku}: PT={pt}, ASIN={asin}')
            except Exception as e:
                print(f'  {sku}: ERROR - {str(e)[:60]}')

#!/usr/bin/env python3
"""
Replica productos DCI de España a DE e IT.
Solo los que no existan en el marketplace destino.
"""
import sys
import os
sys.path.insert(0, '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes')
sys.path.insert(0, '/Users/christianvidalwolf/orca/amazonapiseller')

from sp import set_marketplace, get_full
from create_listings_eu import build_target_attributes, create_listing, get_access_token, get_base_url
import json
import time

ES_MP = 'A1RKKUPIHCS9HS'
DE_MP = 'A18N8K6M97FQD'
IT_MP = 'A11UF8HDU8F0ZH'

# Cargar spec
with open('/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/pilot_spec_dci.json') as f:
    spec = json.load(f)

# Obtener todos los SKUs DCI
all_dci_skus = set()
for name, data in spec.items():
    if 'children' in data:
        for s in data['children'].keys():
            if 'DCI' in s:
                all_dci_skus.add(s)

print(f"Total SKUs DCI a replicar: {len(all_dci_skus)}")

def replicate_marketplace(target_mp, target_name, locale, price_offset):
    print(f"\n{'='*60}")
    print(f"Replicando a {target_name} ({target_mp})...")
    print(f"{'='*60}")
    
    created = 0
    exists = 0
    failed = 0
    no_es = 0
    
    token = get_access_token()
    base_url = get_base_url()
    
    for i, sku in enumerate(sorted(all_dci_skus), 1):
        # Verificar si existe en ES
        set_marketplace(ES_MP)
        es_data = get_full(sku)
        if not es_data or not es_data.get('sku'):
            no_es += 1
            continue
        
        # Verificar si existe en destino
        set_marketplace(target_mp)
        target_data = get_full(sku)
        if target_data and target_data.get('sku'):
            exists += 1
            continue
        
        # Replicar
        summaries = es_data.get('summaries', [{}])
        product_type = summaries[0].get('productType', 'PRODUCT') if summaries else 'PRODUCT'
        attrs_es = es_data.get('attributes', {})
        
        target_attrs = build_target_attributes(
            token, base_url, attrs_es, product_type, target_mp, locale, price_offset
        )
        
        result = create_listing(token, base_url, sku, product_type, target_attrs, 'DE' if target_name == 'DE' else 'IT')
        if result.get('success'):
            created += 1
        else:
            failed += 1
        
        if i % 10 == 0:
            print(f"  [{i}/{len(all_dci_skus)}] {target_name}: {created} creados, {exists} existentes, {failed} fallidos, {no_es} no en ES")
        
        time.sleep(0.5)
    
    print(f"\n{target_name}: {created} creados, {exists} existentes, {failed} fallidos, {no_es} no en ES")
    return created, exists, failed

# Replicar a DE
replicate_marketplace(DE_MP, 'DE', 'de_DE', 7.0)

# Replicar a IT
replicate_marketplace(IT_MP, 'IT', 'it_IT', 7.0)

print(f"\n{'='*60}")
print("REPLICACIÓN COMPLETADA")
print(f"{'='*60}")

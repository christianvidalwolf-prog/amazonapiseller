#!/usr/bin/env python3
"""
Replica productos DCI de España a DE e IT usando la API directamente.
"""
import sys
import os
sys.path.insert(0, '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes')
sys.path.insert(0, '/Users/christianvidalwolf/orca/amazonapiseller')

from sp import set_marketplace, call
import json
import time
import copy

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

def translate_text(text, lang):
    """Traducción simple usando Google Translate"""
    import urllib.request
    import urllib.parse
    if not text or not isinstance(text, str):
        return text
    try:
        url = f"https://translate.googleapis.com/translate_a/single?client=gtx&sl=es&tl={lang}&dt=t&q={urllib.parse.quote(text)}"
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            return "".join(part[0] for part in data[0] if part and part[0])
    except Exception:
        return text

def replicate_marketplace(target_mp, target_name, locale):
    print(f"\n{'='*60}")
    print(f"Replicando a {target_name} ({target_mp})...")
    print(f"{'='*60}")
    
    created = 0
    exists = 0
    failed = 0
    no_es = 0
    
    for i, sku in enumerate(sorted(all_dci_skus), 1):
        # Verificar si existe en ES
        set_marketplace(ES_MP)
        st_es, es_data = call("GET", sku, {"includedData": "summaries,attributes"})
        if st_es != 200 or not es_data.get('sku'):
            no_es += 1
            continue
        
        # Verificar si existe en destino
        set_marketplace(target_mp)
        st_target, target_data = call("GET", sku, {"includedData": "summaries"})
        if st_target == 200 and target_data.get('sku'):
            exists += 1
            continue
        
        # Construir payload para destino
        es_summaries = es_data.get('summaries', [{}])
        product_type = es_summaries[0].get('productType', 'PRODUCT')
        es_attrs = es_data.get('attributes', {})
        
        # Clonar atributos
        target_attrs = {}
        for k, val_list in es_attrs.items():
            if k in ('purchasable_offer', 'fulfillment_availability', 'merchant_shipping_group', 'recommended_browse_nodes'):
                continue
            new_list = []
            for entry in val_list:
                item = dict(entry)
                item['marketplace_id'] = target_mp
                if 'language_tag' in item:
                    item['language_tag'] = locale
                # Traducir textos
                if k in ('item_name', 'bullet_point', 'product_description') and 'value' in item:
                    item['value'] = translate_text(item['value'], locale[:2])
                new_list.append(item)
            target_attrs[k] = new_list
        
        # Precio
        base_price = 20.0
        po_list = es_attrs.get('purchasable_offer', [])
        if po_list and po_list[0].get('our_price'):
            try:
                base_price = float(po_list[0]['our_price'][0]['schedule'][0]['value_with_tax'])
            except Exception:
                pass
        
        offset = 7.0 if target_name in ('DE', 'IT') else 6.0
        target_price = round(base_price + offset, 2)
        
        target_attrs['purchasable_offer'] = [{
            'currency': 'EUR',
            'audience': 'ALL',
            'marketplace_id': target_mp,
            'our_price': [{'schedule': [{'value_with_tax': target_price}]}],
        }]
        
        # Stock
        target_attrs['fulfillment_availability'] = [{
            'fulfillment_channel_code': 'DEFAULT',
            'quantity': 0,
            'lead_time_to_ship_max_days': 2,
        }]
        
        # Merchant shipping group
        target_attrs['merchant_shipping_group'] = [{'value': 'legacy-template-id', 'marketplace_id': target_mp}]
        
        # Crear listing
        set_marketplace(target_mp)
        body = {
            'productType': product_type,
            'requirements': 'LISTING',
            'attributes': target_attrs,
        }
        
        try:
            st, r = call('PUT', sku, body, None)
            if st == 200 and r.get('status') in ('ACCEPTED', 'VALID'):
                created += 1
            else:
                failed += 1
        except Exception as e:
            failed += 1
        
        if i % 10 == 0:
            print(f"  [{i}/{len(all_dci_skus)}] {target_name}: {created} creados, {exists} existentes, {failed} fallidos, {no_es} no en ES")
        
        time.sleep(0.5)
    
    print(f"\n{target_name}: {created} creados, {exists} existentes, {failed} fallidos, {no_es} no en ES")
    return created, exists, failed

# Replicar a DE
replicate_marketplace(DE_MP, 'DE', 'de_DE')

# Replicar a IT
replicate_marketplace(IT_MP, 'IT', 'it_IT')

print(f"\n{'='*60}")
print("REPLICACIÓN COMPLETADA")
print(f"{'='*60}")

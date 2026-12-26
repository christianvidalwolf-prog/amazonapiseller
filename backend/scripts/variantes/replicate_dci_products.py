#!/usr/bin/env python3
"""
Replica productos DCI de España a DE, IT, FR.
Solo replica productos que no existan en el marketplace destino.
"""
import sys
import time
sys.path.insert(0, '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes')
sys.path.insert(0, '/Users/christianvidalwolf/orca/amazonapiseller')

from sp import set_marketplace, call, get_full
import json

ES_MP = 'A1RKKUPIHCS9HS'
DE_MP = 'A18N8K6M97FQD'
IT_MP = 'A11UF8HDU8F0ZH'
FR_MP = 'A13V1IB3VIYZZH'

def check_exists(sku, mp):
    """Verifica si un SKU existe en un marketplace"""
    set_marketplace(mp)
    st, data = get_full(sku)
    return st == 200 and data.get('sku') == sku

def replicate_sku(sku, source_mp, target_mp, target_name, price_offset):
    """Replica un SKU de source_mp a target_mp"""
    set_marketplace(source_mp)
    st, source_data = get_full(sku)
    
    if st != 200 or not source_data.get('sku'):
        print(f"  ⚠️  {sku} no existe en {source_mp}")
        return False
    
    # Verificar si ya existe en destino
    if check_exists(sku, target_mp):
        print(f"  ✅ {sku} ya existe en {target_name}")
        return True
    
    # Obtener datos del producto
    summaries = source_data.get('summaries', [{}])[0]
    attrs = source_data.get('attributes', {})
    product_type = summaries.get('productType', 'PRODUCT')
    
    # Calcular precio
    base_price = 20.0
    po_list = attrs.get('purchasable_offer', [])
    if po_list and po_list[0].get('our_price'):
        try:
            base_price = float(po_list[0]['our_price'][0]['schedule'][0]['value_with_tax'])
        except Exception:
            pass
    
    target_price = round(base_price + price_offset, 2)
    
    # Construir atributos para destino
    target_attrs = {}
    for k, val_list in attrs.items():
        if k in ('purchasable_offer', 'fulfillment_availability', 'merchant_shipping_group'):
            continue
        new_list = []
        for entry in val_list:
            item = dict(entry)
            item['marketplace_id'] = target_mp
            if 'language_tag' in item:
                item['language_tag'] = 'de_DE' if 'DE' in target_name else 'it_IT' if 'IT' in target_name else 'fr_FR'
            new_list.append(item)
        target_attrs[k] = new_list
    
    # Precio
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
            print(f"  ✅ {sku} creado en {target_name}")
            return True
        else:
            print(f"  ⚠️  {sku} falló en {target_name}: {r.get('status')}")
            return False
    except Exception as e:
        print(f"  ❌ {sku} error en {target_name}: {e}")
        return False

def main():
    # Cargar spec
    with open('pilot_spec_dci.json', 'r') as f:
        spec = json.load(f)
    
    # Obtener todos los SKUs DCI
    all_skus = set()
    for name, data in spec.items():
        if 'children' in data:
            for sku in data['children'].keys():
                if 'DCI' in sku:
                    all_skus.add(sku)
    
    print(f"Total SKUs DCI a replicar: {len(all_skus)}")
    
    # Precios offset
    offsets = {
        DE_MP: 7.0,
        IT_MP: 7.0,
        FR_MP: 6.0,
    }
    
    names = {
        DE_MP: 'DE',
        IT_MP: 'IT',
        FR_MP: 'FR',
    }
    
    for target_mp, name in names.items():
        print(f"\n{'='*60}")
        print(f"Replicando a {name} ({target_mp})...")
        print(f"{'='*60}")
        
        count = 0
        exists = 0
        created = 0
        failed = 0
        
        for sku in sorted(all_skus):
            count += 1
            if count % 10 == 0:
                print(f"  [{count}/{len(all_skus)}] Procesados...")
            
            if check_exists(sku, target_mp):
                exists += 1
                continue
            
            if replicate_sku(sku, ES_MP, target_mp, name, offsets[target_mp]):
                created += 1
            else:
                failed += 1
            
            time.sleep(0.5)
        
        print(f"\n{name}: {created} creados, {exists} ya existían, {failed} fallidos")

if __name__ == '__main__':
    main()

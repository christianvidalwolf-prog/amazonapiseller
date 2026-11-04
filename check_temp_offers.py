#!/usr/bin/env python3
"""
Script para verificar cuántos listings tienen ofertas temporales activas (discounted_price)
"""

import os
import sys
import csv
from datetime import datetime
from typing import Dict, List, Optional
import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from auth import get_access_token, get_base_url

SELLER_ID = os.getenv("SP_API_SELLER_ID", "A3RY0L9OY3TPHI").strip()

# Marketplaces EU
MARKETPLACES = {
    "ES": {"id": "A1RKKUPIHCS9HS", "name": "España"},
    "DE": {"id": "A1PA6795UKMFR9", "name": "Alemania"},
    "FR": {"id": "A13V1IB3VIYZZH", "name": "Francia"},
    "IT": {"id": "APJ6JRA9NG5V4", "name": "Italia"},
}

def get_listing_data(sku: str, marketplace_id: str) -> Optional[Dict]:
    """Obtener datos de listing desde la API"""
    url = f"{get_base_url()}/listings/2021-08-01/items/{SELLER_ID}/{sku}?marketplaceIds={marketplace_id}&includedData=summaries,attributes"
    try:
        token = get_access_token()
        res = requests.get(url, headers={"x-amz-access-token": token}, timeout=20)
        if res.status_code == 200:
            return res.json()
    except Exception as e:
        print(f"  ⚠️ Error con {sku}: {e}")
    return None

def has_active_discount(listing_data: Dict, marketplace_id: str) -> bool:
    """Verificar si el listing tiene oferta temporal activa"""
    now_iso = datetime.utcnow().isoformat()
    
    attributes = listing_data.get("attributes", {})
    purchasable_offers = attributes.get("purchasable_offer", [])
    
    for offer in purchasable_offers:
        if offer.get("marketplace_id") == marketplace_id:
            discounts = offer.get("discounted_price", [])
            for d in discounts:
                for s in d.get("schedule", []):
                    end_at = s.get("end_at", "")
                    if end_at and end_at > now_iso:
                        return True
    return False

def get_discount_details(listing_data: Dict, marketplace_id: str) -> Optional[Dict]:
    """Obtener detalles de la oferta activa"""
    now_iso = datetime.utcnow().isoformat()
    
    attributes = listing_data.get("attributes", {})
    purchasable_offers = attributes.get("purchasable_offer", [])
    
    for offer in purchasable_offers:
        if offer.get("marketplace_id") == marketplace_id:
            our_price = None
            try:
                our_price = offer["our_price"][0]["schedule"][0]["value_with_tax"]
            except (IndexError, KeyError):
                pass
            
            discounts = offer.get("discounted_price", [])
            for d in discounts:
                for s in d.get("schedule", []):
                    end_at = s.get("end_at", "")
                    value = s.get("value_with_tax")
                    start_at = s.get("start_at", "")
                    
                    if end_at and end_at > now_iso:
                        return {
                            "our_price": our_price,
                            "discounted_price": value,
                            "start_at": start_at,
                            "end_at": end_at,
                            "discount_percent": round(((float(our_price) - float(value)) / float(our_price)) * 100, 2) if our_price and value else 0
                        }
    return None

def load_skus_from_catalog(csv_path: str) -> List[str]:
    """Cargar SKUs desde el catálogo"""
    skus = []
    try:
        with open(csv_path, 'r', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f, delimiter=';')
            for row in reader:
                sku = row.get('seller-sku', '').strip()
                if sku:
                    skus.append(sku)
    except Exception as e:
        print(f"⚠️ Error leyendo catálogo: {e}")
    return skus

def main():
    from auth import get_access_token  # Import aquí para evitar circular import
    
    print("=" * 70)
    print("🔍 ESCANEANDO OFERTAS TEMPORALES EN LISTINGS")
    print("=" * 70)
    print()
    
    # Cargar SKUs desde catálogo
    csv_path = "/Users/christianvidalwolf/orca/amazonapiseller/catalogo_completo.csv"
    print(f"📄 Cargando SKUs desde {csv_path}...")
    skus = load_skus_from_catalog(csv_path)
    print(f"✅ {len(skus)} SKUs cargados\n")
    
    # Escanear por marketplace
    total_with_offers = 0
    total_checked = 0
    offers_details = []
    
    for mp_code, mp_info in MARKETPLACES.items():
        marketplace_id = mp_info["id"]
        print(f"🌍 Escaneando {mp_info['name']} ({mp_code})...")
        
        mp_with_offers = 0
        mp_checked = 0
        
        # Limitar a 100 SKUs por marketplace para evitar rate limiting
        for sku in skus[:100]:
            mp_checked += 1
            total_checked += 1
            
            listing_data = get_listing_data(sku, marketplace_id)
            if listing_data:
                if has_active_discount(listing_data, marketplace_id):
                    mp_with_offers += 1
                    total_with_offers += 1
                    details = get_discount_details(listing_data, marketplace_id)
                    if details:
                        offers_details.append({
                            "sku": sku,
                            "marketplace": mp_code,
                            **details
                        })
            
            # Mostrar progreso
            if mp_checked % 20 == 0:
                print(f"   Procesados: {mp_checked}/100")
        
        print(f"   ✅ {mp_code}: {mp_with_offers} ofertas activas de {mp_checked} revisados\n")
    
    # Resultados
    print("=" * 70)
    print("📊 RESULTADOS")
    print("=" * 70)
    print(f"Listings revisados: {total_checked}")
    print(f"Listings CON ofertas temporales: {total_with_offers}")
    print(f"Porcentaje: {(total_with_offers/total_checked)*100:.1f}%\n")
    
    if offers_details:
        print("🎯 DETALLES DE LAS OFERTAS ENCONTRADAS:")
        print()
        for detail in offers_details[:10]:  # Mostrar primeras 10
            print(f"  SKU: {detail['sku']}")
            print(f"    Marketplace: {detail['marketplace']}")
            print(f"    Precio normal: €{detail.get('our_price', 'N/A')}")
            print(f"    Precio oferta: €{detail.get('discounted_price', 'N/A')}")
            print(f"    Descuento: {detail.get('discount_percent', 0)}%")
            print(f"    Válida hasta: {detail.get('end_at', 'N/A')[:10]}")
            print()
        
        if len(offers_details) > 10:
            print(f"  ... y {len(offers_details) - 10} ofertas más")
    else:
        print("❌ NO se encontraron ofertas temporales activas")
    
    print()
    print("=" * 70)

if __name__ == "__main__":
    main()

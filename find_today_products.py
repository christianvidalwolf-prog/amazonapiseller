
import os
import requests
import json
from datetime import datetime
from cdiscount_client import CdiscountClient

def find_today_created_offers():
    client = CdiscountClient()
    headers = client.get_headers()

    print("=" * 65)
    print(" BUSCANDO PRODUCTOS CREADOS / ACTIVADOS HOY (2026-09-29)")
    print("=" * 65)

    # Consultar ofertas con updatedAt o createdAt reciente
    url = "https://api.octopia-io.net/seller/v2/offers"
    
    # Octopia permite filtrar por updatedAtMin
    today_str = datetime.now().strftime("%Y-%m-%d")
    params = {
        "salesChannelId": "CDISFR",
        "limit": 200,
        "updatedAtMin": f"{today_str}T00:00:00Z"
    }

    res = requests.get(url, headers=headers, params=params, timeout=25)
    print(f"Status Code: {res.status_code}")
    if res.status_code == 200:
        data = res.json()
        items = data.get("items", [])
        print(f"Total ofertas actualizadas/creadas hoy devueltas: {len(items)}")

        # Filtrar las creadas hoy (createdAt empieza con la fecha de hoy)
        created_today = []
        for it in items:
            created_at = it.get("createdAt", "")
            if today_str in created_at:
                created_today.append(it)

        print(f"\n🎉 OFERTAS CREADAS HOY EN CDISCOUNT: {len(created_today)}")
        print("-" * 65)
        for i, it in enumerate(created_today[:20], 1):
            sku = it.get("sellerExternalReference")
            gtin = it.get("product", {}).get("gtin")
            price = it.get("facialPrice", {}).get("price")
            state = it.get("offerState")
            created = it.get("createdAt")
            print(f"{i}. SKU: {sku} | EAN: {gtin} | Precio: {price}€ | Estado: {state} | Fecha: {created}")

        if len(created_today) > 20:
            print(f"... y {len(created_today) - 20} productos más creados hoy.")

        # Si no hubo por createdAt, mostrar los actualizados hoy
        if not created_today and items:
            print("\nProductos actualizados hoy:")
            for i, it in enumerate(items[:10], 1):
                sku = it.get("sellerExternalReference")
                gtin = it.get("product", {}).get("gtin")
                price = it.get("facialPrice", {}).get("price")
                print(f" - SKU: {sku} | EAN: {gtin} | Precio: {price}€")

if __name__ == "__main__":
    find_today_created_offers()

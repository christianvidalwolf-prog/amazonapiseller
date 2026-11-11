import os
import json
import requests
from check_cdiscount_catalog import get_token

PACKAGE_ID = "d8648b73-b0ef-46a2-af22-1cf0299737a7"

def check_status():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "SellerId": "9891",
        "SalesChannelId": "CDISFR"
    }

    print("=" * 60)
    print(f" Estado del Package: {PACKAGE_ID}")
    print("=" * 60)

    # 1. Consultar estado del paquete
    url_pkg = f"https://api.octopia-io.net/seller/v2/offer-packages/{PACKAGE_ID}"
    r1 = requests.get(url_pkg, headers=headers)
    print(f"Status Package: {r1.status_code}")
    print(f"Detalle Package: {r1.text}")

    # 2. Consultar resultados de las ofertas
    url_res = f"https://api.octopia-io.net/seller/v2/offer-packages/{PACKAGE_ID}/offer-requests-results"
    r2 = requests.get(url_res, headers=headers)
    print(f"\nStatus Results: {r2.status_code}")
    print(f"Detalle Results: {r2.text}")

if __name__ == "__main__":
    check_status()

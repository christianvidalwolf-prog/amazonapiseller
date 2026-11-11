import os
import json
import requests
from check_cdiscount_catalog import get_token

def test_package():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "SellerId": "9891"
    }

    url = "https://api.octopia-io.net/seller/v2/offer-packages"

    payloads = [
        {"PackageType": "Upsert", "SalesChannelId": "CDISFR"},
        {"packageType": "Upsert", "salesChannelId": "CDISFR"}
    ]

    for p in payloads:
        print(f"\nProbando POST {url} con body: {p}")
        try:
            res = requests.post(url, headers=headers, json=p, timeout=15)
            print(f"Status: {res.status_code}")
            try:
                print(f"Error JSON completo: {json.dumps(res.json(), indent=2)}")
            except:
                print(f"Body text: {res.text}")
            if res.status_code in [200, 201, 202]:
                print(" Paquete creado con éxito!")
                return res.json()
        except Exception as e:
            print(f"Error: {e}")

if __name__ == "__main__":
    test_package()

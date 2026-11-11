import requests
import json
from check_cdiscount_catalog import get_token

def test_package_params():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "SellerId": "9891"
    }

    url = "https://api.octopia-io.net/seller/v2/offer-packages"

    configs = [
        # Query param
        ({"PackageType": "Upsert"}, {"SalesChannelId": "CDISFR"}, {}),
        ({"PackageType": "Upsert"}, {"salesChannelId": "CDISFR"}, {}),
        # Header
        ({"PackageType": "Upsert"}, {}, {"SalesChannelId": "CDISFR"}),
        # Ambos en body con minúscula/mayúscula
        ({"PackageType": "Upsert", "salesChannelId": "CDISFR"}, {}, {}),
        ({"packageType": "Upsert", "SalesChannelId": "CDISFR"}, {}, {}),
    ]

    for body, params, extra_headers in configs:
        h = headers.copy()
        h.update(extra_headers)
        print(f"\nProbando body={body}, params={params}, extra_h={extra_headers}")
        res = requests.post(url, headers=h, json=body, params=params, timeout=10)
        print(f"Status: {res.status_code}")
        print(f"Respuesta: {res.text[:200]}")
        if res.status_code in [200, 201, 202]:
            print(" Éxito!!")
            return res.json()

if __name__ == "__main__":
    test_package_params()

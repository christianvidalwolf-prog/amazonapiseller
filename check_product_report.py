import os
import json
import requests
from check_cdiscount_catalog import get_token

PACKAGE_ID = "9325d4b6-fc2e-49b9-a7f4-f764bc939b50"

def check_product_report():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "SellerId": "9891"
    }

    endpoints = [
        f"https://api.octopia-io.net/seller/v2/products-integration-reports/{PACKAGE_ID}",
        f"https://api.octopia-io.net/seller/v2/products-integration-reports?packageId={PACKAGE_ID}",
    ]

    for url in endpoints:
        print(f"\nConsultando GET {url} ...")
        res = requests.get(url, headers=headers, timeout=15)
        print(f"Status: {res.status_code}")
        try:
            print(f"Body: {json.dumps(res.json(), indent=2, ensure_ascii=False)}")
            if res.status_code == 200:
                break
        except:
            print(f"Body: {res.text[:300]}")

if __name__ == "__main__":
    check_product_report()

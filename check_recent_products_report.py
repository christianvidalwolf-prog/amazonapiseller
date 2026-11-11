import os
import json
import requests
from cdiscount_client import CdiscountClient

def check_recent_product_reports():
    client = CdiscountClient()
    headers = client.get_headers()

    url = "https://api.octopia-io.net/seller/v2/products-integration-reports"
    print(f"Consultando informes de productos en: {url} ...")
    
    res = requests.get(url, headers=headers, timeout=20)
    print(f"Status: {res.status_code}")
    if res.status_code == 200:
        data = res.json()
        items = data.get("items", [])
        print(f"Total reportes devueltos: {len(items)}")
        for it in items[:10]:
            print("\n--------------------------------------------------")
            print(f"Package ID: {it.get('packageId')}")
            print(f"Submission Date: {it.get('submissionDate')}")
            print(f"Status: {it.get('status')}")
            print(f"Report Details: {json.dumps(it, indent=2, ensure_ascii=False)[:300]}")
    else:
        print(res.text)

if __name__ == "__main__":
    check_recent_product_reports()

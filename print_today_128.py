import requests
import json
from datetime import datetime
from cdiscount_client import CdiscountClient

def print_today_128_details():
    client = CdiscountClient()
    headers = client.get_headers()

    url = "https://api.octopia-io.net/seller/v2/offers"
    today_str = datetime.now().strftime("%Y-%m-%d")
    params = {
        "salesChannelId": "CDISFR",
        "limit": 200,
        "updatedAtMin": f"{today_str}T00:00:00Z"
    }

    res = requests.get(url, headers=headers, params=params)
    items = res.json().get("items", [])

    print(f"Total productos modificados/creados hoy: {len(items)}\n")
    for i, it in enumerate(items, 1):
        sku = it.get("sellerExternalReference")
        gtin = it.get("product", {}).get("gtin")
        price = it.get("facialPrice", {}).get("price")
        state = it.get("offerState")
        created = it.get("createdAt")
        updated = it.get("updatedAt")
        print(f"{i:3d}. SKU: {sku:<12} | EAN: {gtin} | {price:6.2f}€ | Estado: {state} | Created: {created[:10]} | Updated: {updated}")

if __name__ == "__main__":
    print_today_128_details()

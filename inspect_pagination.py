import os
import json
import requests
from check_cdiscount_catalog import get_token

def inspect_pagination():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "SellerId": "9891"
    }

    url = "https://api.octopia-io.net/seller/v2/offers"
    res = requests.get(url, headers=headers, params={"salesChannelId": "CDISFR", "limit": 2})
    data = res.json()
    print("KEYS DE LA RESPUESTA:")
    for k in data.keys():
        if k != "items":
            print(f"  {k}: {data[k]}")
    print("\nHEADERS:")
    for k, v in res.headers.items():
        if "link" in k.lower() or "next" in k.lower() or "page" in k.lower():
            print(f"  {k}: {v}")

if __name__ == "__main__":
    inspect_pagination()

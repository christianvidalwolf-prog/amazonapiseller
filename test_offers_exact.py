import os
import json
import requests
from dotenv import load_dotenv

load_dotenv()
load_dotenv(os.path.join(os.path.dirname(__file__), "backend", ".env"))

CLIENT_ID = os.getenv("CDISCOUNT_CLIENT_ID")
CLIENT_SECRET = os.getenv("CDISCOUNT_CLIENT_SECRET")
SELLER_ID = os.getenv("CDISCOUNT_SELLER_ID", "9891")
TOKEN_URL = "https://auth.octopia.com/auth/realms/maas/protocol/openid-connect/token"

def get_token():
    payload = {
        "grant_type": "client_credentials",
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET
    }
    headers = {"Content-Type": "application/x-www-form-urlencoded"}
    res = requests.post(TOKEN_URL, data=payload, headers=headers, timeout=15)
    return res.json().get("access_token")

def test_fetch_offers():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "SellerId": str(SELLER_ID)
    }

    url = "https://api.octopia-io.net/seller/v2/offers"

    tests = [
        {"salesChannelId": "CDISFR", "limit": 10},
        {"salesChannelId": "CDISFR", "limit": 10, "offerStates": "active"},
        {"salesChannelId": "CDISFR", "limit": 10, "offerStates": "Active"},
        {"salesChannelId": "CDISFR", "sellerExternalReferences": "272710DC"},
        {"salesChannelId": "CDISFR", "gtins": "8430301761997"},
        {"salesChannelId": "CDISFR", "offerIds": "36413846"},
    ]

    for p in tests:
        print(f"\nProbando params: {p}")
        r = requests.get(url, headers=headers, params=p, timeout=15)
        print(f"Status: {r.status_code}")
        if r.status_code == 200:
            data = r.json()
            items = data.get("items", [])
            print(f"Items encontrados: {len(items)}")
            if items:
                print(f"Ejemplo primer item: {json.dumps(items[0], indent=2, ensure_ascii=False)}")
                break
        else:
            print(f"Error: {r.text[:200]}")

if __name__ == "__main__":
    test_fetch_offers()

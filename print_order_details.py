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

def print_order():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "SellerId": str(SELLER_ID)
    }

    url = "https://api.octopia-io.net/seller/v2/orders?limit=1"
    res = requests.get(url, headers=headers)
    data = res.json()
    items = data.get("items", [])
    if items:
        print(json.dumps(items[0], indent=2, ensure_ascii=False))

if __name__ == "__main__":
    print_order()

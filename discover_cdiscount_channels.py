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

def discover():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "SellerId": str(SELLER_ID)
    }

    # 1. Obtener la información del vendedor y sus canales configurados
    print("=" * 60)
    print(" Buscando canales y configuración del vendedor...")
    print("=" * 60)

    # Intentemos obtener información del seller
    urls_to_test = [
        ("GET Sellers", "https://api.octopia-io.net/seller/v2/sellers", {}),
        ("GET Offers sin canal", "https://api.octopia-io.net/seller/v2/offers", {"limit": 10}),
        ("GET Offers CDIS_FR", "https://api.octopia-io.net/seller/v2/offers", {"salesChannelId": "CDIS_FR", "limit": 10}),
        ("GET Offers CDISCOUNT", "https://api.octopia-io.net/seller/v2/offers", {"salesChannelId": "CDISCOUNT", "limit": 10}),
        ("GET Offers Cdiscount FR", "https://api.octopia-io.net/seller/v2/offers", {"salesChannelId": "cdiscount-fr", "limit": 10}),
        ("GET Orders (para ver channel)", "https://api.octopia-io.net/seller/v2/orders", {"limit": 5}),
        ("GET Discussions", "https://api.octopia-io.net/seller/v2/discussions/sales-channel-configurations", {}),
    ]

    for label, url, params in urls_to_test:
        print(f"\n🔹 {label}: {url} (params: {params})")
        try:
            r = requests.get(url, headers=headers, params=params, timeout=10)
            print(f"   Status: {r.status_code}")
            if r.status_code == 200:
                print(f"   Respuesta: {r.text[:400]}")
            else:
                print(f"   Error: {r.text[:200]}")
        except Exception as e:
            print(f"   Excepción: {e}")

if __name__ == "__main__":
    discover()

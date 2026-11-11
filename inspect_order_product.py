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

def inspect_recent_order():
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
    if not items:
        print("No hay items")
        return

    order = items[0]
    print(f"📦 Pedido: {order.get('orderId')}")
    order_lines = order.get("orderLines", [])
    for line in order_lines:
        print("\nLinea de pedido:")
        print(f" - Product Name: {line.get('product', {}).get('name')}")
        print(f" - Seller SKU / Reference: {line.get('offer', {}).get('sellerExternalReference') or line.get('sellerProductReference')}")
        print(f" - EAN / GTIN: {line.get('product', {}).get('gtin')}")
        print(f" - Offer ID: {line.get('offer', {}).get('id')}")
        print(f" - Detalles oferta en pedido: {line.get('offer')}")
        
        # Ahora intentamos buscar ESTA oferta específica por sellerExternalReference o gtin
        sku = line.get('offer', {}).get('sellerExternalReference')
        gtin = line.get('product', {}).get('gtin')
        
        print("\n🔹 Consultando endpoint de ofertas con este producto específico:")
        if sku:
            test_url = f"https://api.octopia-io.net/seller/v2/offers?salesChannelId=CDISFR&sellerOfferId={sku}"
            r_sku = requests.get(test_url, headers=headers)
            print(f"  Búsqueda por sellerOfferId={sku} -> Status {r_sku.status_code}: {r_sku.text[:300]}")
        if gtin:
            test_url2 = f"https://api.octopia-io.net/seller/v2/offers?salesChannelId=CDISFR&gtin={gtin}"
            r_gtin = requests.get(test_url2, headers=headers)
            print(f"  Búsqueda por gtin={gtin} -> Status {r_gtin.status_code}: {r_gtin.text[:300]}")

if __name__ == "__main__":
    inspect_recent_order()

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
    if res.status_code == 200:
        return res.json().get("access_token")
    print(f"Error auth: {res.status_code} - {res.text}")
    return None

def check_cdiscount_offers():
    token = get_token()
    if not token:
        print("❌ No se pudo obtener el token.")
        return

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "SellerId": str(SELLER_ID)
    }

    print("=" * 60)
    print(f" Consultando Ofertas en Cdiscount (SellerId: {SELLER_ID})")
    print("=" * 60)

    # 1. Consultar ofertas activas en el canal CDISFR (Cdiscount Francia)
    url_offers = "https://api.octopia-io.net/seller/v2/offers"
    params = {
        "salesChannelId": "CDISFR",
        "limit": 50
    }

    try:
        print(f"\n🔹 GET {url_offers} (salesChannelId=CDISFR)...")
        res = requests.get(url_offers, headers=headers, params=params, timeout=20)
        print(f"Status Code: {res.status_code}")
        
        if res.status_code == 200:
            data = res.json()
            total = data.get("totalCount", len(data.get("offers", [])))
            print(f" Conexión exitosa a ofertas de Cdiscount!")
            print(f" Total de ofertas encontradas: {total}")
            
            # Guardamos un extracto para ver la estructura
            with open("cdiscount_offers_sample.json", "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
            print(" Muestra guardada en cdiscount_offers_sample.json")
            return data
        else:
            print(f"Body: {res.text}")
            
            # Si CDISFR no es el canal, consultemos los canales asociados al seller
            print("\n🔹 Consultando seller profile para confirmar channels...")
            res_seller = requests.get("https://api.octopia-io.net/seller/v2/sellers", headers=headers, timeout=15)
            print(f"Status Sellers: {res_seller.status_code}")
            print(f"Body Sellers: {res_seller.text[:400]}")

    except Exception as e:
        print(f"❌ Error: {e}")

if __name__ == "__main__":
    check_cdiscount_offers()

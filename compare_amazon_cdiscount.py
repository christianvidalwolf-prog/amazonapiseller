import os
import re
import csv
import json
import time
import requests
from urllib.parse import urlparse, parse_qs
from dotenv import load_dotenv

load_dotenv()
load_dotenv(os.path.join(os.path.dirname(__file__), "backend", ".env"))

CLIENT_ID = os.getenv("CDISCOUNT_CLIENT_ID")
CLIENT_SECRET = os.getenv("CDISCOUNT_CLIENT_SECRET")
SELLER_ID = os.getenv("CDISCOUNT_SELLER_ID", "9891")
TOKEN_URL = "https://auth.octopia.com/auth/realms/maas/protocol/openid-connect/token"
AMAZON_CATALOG = "catalogo_completo.csv"

def get_token():
    payload = {
        "grant_type": "client_credentials",
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET
    }
    headers = {"Content-Type": "application/x-www-form-urlencoded"}
    res = requests.post(TOKEN_URL, data=payload, headers=headers, timeout=15)
    return res.json().get("access_token")

def extract_next_cursor(link_header):
    if not link_header:
        return None
    # Header format: <offers?SalesChannelId=CDISFR&Cursor=...>; rel="next", ...
    matches = re.findall(r'<([^>]+)>;\s*rel="([^"]+)"', link_header)
    for url_part, rel in matches:
        if rel == "next":
            parsed = urlparse(url_part)
            qs = parse_qs(parsed.query)
            cursor = qs.get("Cursor") or qs.get("cursor")
            if cursor:
                return cursor[0]
    return None

def fetch_all_cdiscount_offers():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "SellerId": str(SELLER_ID)
    }

    url = "https://api.octopia-io.net/seller/v2/offers"
    cdiscount_offers = {}
    limit = 1000
    cursor = None
    page = 1

    print("=" * 60)
    print(" 1. Descargando ofertas existentes en Cdiscount (vía Cursor)...")
    print("=" * 60)

    while True:
        params = {
            "salesChannelId": "CDISFR",
            "limit": limit
        }
        if cursor:
            params["cursor"] = cursor

        try:
            r = requests.get(url, headers=headers, params=params, timeout=30)
            if r.status_code != 200:
                print(f"❌ Error en página {page}: {r.status_code} - {r.text[:200]}")
                break

            data = r.json()
            items = data.get("items", [])
            if not items:
                break

            for it in items:
                sku = it.get("sellerExternalReference")
                gtin = it.get("product", {}).get("gtin")
                state = it.get("offerState")
                price = it.get("facialPrice", {}).get("price")
                
                if sku:
                    cdiscount_offers[sku] = {
                        "sku": sku,
                        "gtin": gtin,
                        "state": state,
                        "price": price
                    }

            print(f"  Página {page}: {len(items)} ofertas (Total acumulado único: {len(cdiscount_offers)})")

            next_cursor = extract_next_cursor(r.headers.get("Link"))
            if not next_cursor or next_cursor == cursor:
                # Fin de páginas
                break

            cursor = next_cursor
            page += 1
            time.sleep(0.3)

        except Exception as e:
            print(f"Excepción en página {page}: {e}")
            break

    print(f"\n Descarga finalizada: {len(cdiscount_offers)} ofertas únicas en Cdiscount.")
    return cdiscount_offers

def compare_with_amazon():
    # 1. Obtener Cdiscount
    cdis_offers = fetch_all_cdiscount_offers()
    cdis_skus = set(cdis_offers.keys())
    cdis_gtins = {v["gtin"] for v in cdis_offers.values() if v.get("gtin")}

    print("\n" + "=" * 60)
    print(" 2. Comparando con catálogo activo de Amazon...")
    print("=" * 60)

    if not os.path.exists(AMAZON_CATALOG):
        print(f"❌ No se encontró {AMAZON_CATALOG}")
        return

    ya_en_cdiscount = []
    faltan_en_cdiscount = []

    with open(AMAZON_CATALOG, mode="r", encoding="utf-8-sig", errors="replace") as f:
        reader = csv.DictReader(f, delimiter="\t")
        for row in reader:
            status = row.get("status", "").strip().lower()
            if status != "active":
                continue

            sku = row.get("seller-sku", "").strip()
            ean = row.get("product-id", "").strip()
            title = row.get("item-name", "").strip()
            price_str = row.get("price", "").strip()
            qty_str = row.get("quantity", "").strip()

            try:
                price = float(price_str) if price_str else 0.0
                qty = int(qty_str) if qty_str else 0
            except ValueError:
                price = 0.0
                qty = 0

            # Solo consideramos items con stock > 0 y precio > 0
            if price <= 0 or qty <= 0:
                continue

            item_data = {
                "sku": sku,
                "ean": ean,
                "title": title,
                "price": price,
                "stock": qty,
                "asin": row.get("asin1", "").strip()
            }

            # Verificación: ¿está en Cdiscount por SKU o por EAN?
            is_present = (sku in cdis_skus) or (ean and ean in cdis_gtins)

            if is_present:
                ya_en_cdiscount.append(item_data)
            else:
                faltan_en_cdiscount.append(item_data)

    print("\n" + "=" * 60)
    print(" RESULTADO DE LA COMPARATIVA REAL")
    print("=" * 60)
    print(f" Total activos con stock en Amazon:   {len(ya_en_cdiscount) + len(faltan_en_cdiscount)}")
    print(f" Ya presentes en Cdiscount:           {len(ya_en_cdiscount)}")
    print(f" FALTAN EN CDISCOUNT:                 {len(faltan_en_cdiscount)}")
    print("=" * 60)

    # Exportar los que faltan a CSV
    output_csv = "productos_faltan_en_cdiscount.csv"
    with open(output_csv, mode="w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["sku", "ean", "title", "price", "stock", "asin"], delimiter=";")
        writer.writeheader()
        for item in faltan_en_cdiscount:
            writer.writerow(item)

    print(f"\n Archivo exportado: {output_csv}")
    if faltan_en_cdiscount:
        print("\nMuestra de los primeros 5 productos que faltan:")
        for it in faltan_en_cdiscount[:5]:
            print(f" - SKU: {it['sku']} | EAN: {it['ean']} | {it['price']}€ | Stock: {it['stock']} | {it['title'][:55]}...")

if __name__ == "__main__":
    compare_with_amazon()

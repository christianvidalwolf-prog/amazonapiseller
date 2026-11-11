import requests
import json
from cdiscount_client import CdiscountClient

def check_live_status():
    client = CdiscountClient()
    headers = client.get_headers()

    print("=" * 60)
    print(" ESTADO EN VIVO DE CDISCOUNT")
    print("=" * 60)

    # 1. Total de ofertas actuales
    url_offers = "https://api.octopia-io.net/seller/v2/offers"
    res_offers = requests.get(url_offers, headers=headers, params={"salesChannelId": "CDISFR", "limit": 1})
    if res_offers.status_code == 200:
        total_count = res_offers.json().get("totalCount")
        print(f"📦 Total de ofertas activas en catálogo: {total_count}")
    else:
        print(f"Status ofertas: {res_offers.status_code}")

    # 2. Reportes de productos procesados
    url_reports = "https://api.octopia-io.net/seller/v2/products-integration-reports"
    res_rep = requests.get(url_reports, headers=headers, params={"limit": 20})
    if res_rep.status_code == 200:
        data = res_rep.json()
        items = data.get("items", [])
        print(f"\n📑 Reportes de validación de productos recibidos: {len(items)}")
        
        status_counts = {}
        for it in items:
            st = it.get("status", "Unknown")
            status_counts[st] = status_counts.get(st, 0) + 1
        
        print(f"Desglose de estados recientes: {status_counts}")
        if items:
            print("\nMuestra del último reporte procesado:")
            sample = items[0]
            print(f" - SKU: {sample.get('sellerProductReference')} | EAN: {sample.get('gtin')}")
            print(f" - Estado: {sample.get('status')}")
            print(f" - Título: {sample.get('title')[:60]}...")
            if sample.get("errors"):
                print(f" - Errores: {sample.get('errors')}")
            if sample.get("warnings"):
                print(f" - Categorización: {sample.get('warnings')}")

if __name__ == "__main__":
    check_live_status()

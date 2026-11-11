import os
import json
import requests
from check_cdiscount_catalog import get_token

def test_upload():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "SellerId": "9891",
        "SalesChannelId": "CDISFR"
    }

    # 1. Crear Package
    url_pkg = "https://api.octopia-io.net/seller/v2/offer-packages"
    body_pkg = {"PackageType": "Upsert"}
    res_pkg = requests.post(url_pkg, headers=headers, json=body_pkg)
    if res_pkg.status_code != 201:
        print(f"Error creando paquete: {res_pkg.status_code} - {res_pkg.text}")
        return

    content_loc = res_pkg.headers.get("content-location")
    package_id = content_loc.split("/")[-1]
    print(f"📦 Package creado: {package_id}")

    # Estructura oficial documentada
    single_offer = {
        "sellerExternalReference": "10000VCT",
        "product": {
            "gtin": "8435703492586"
        },
        "condition": "New",
        "price": {
            "price": 37.50,
            "taxes": [
                {"code": "VAT", "value": 20}
            ]
        },
        "quantity": 10
    }

    url_req = f"https://api.octopia-io.net/seller/v2/offer-packages/{package_id}/offer-requests"

    # Probamos tanto lista [single_offer] como objeto single_offer
    for payload in [[single_offer], single_offer]:
        is_array = isinstance(payload, list)
        print(f"\n🔹 Probando envío como {'Array []' if is_array else 'Objeto {}'}:")
        res_req = requests.post(url_req, headers=headers, json=payload)
        print(f"Status: {res_req.status_code}")
        print(f"Body: {res_req.text[:400]}")
        if res_req.status_code in [200, 201, 202, 204]:
            print(" Oferta subida correctamente al paquete!")
            
            # Marcar paquete como Ready
            patch_url = f"https://api.octopia-io.net/seller/v2/offer-packages/{package_id}"
            res_patch = requests.patch(patch_url, headers=headers, json={"State": "Ready"})
            print(f"Status State Ready: {res_patch.status_code}")
            print(f"Body State Ready: {res_patch.text}")
            break

if __name__ == "__main__":
    test_upload()

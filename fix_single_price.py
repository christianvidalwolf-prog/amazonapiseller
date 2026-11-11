import requests
import json
import time
from cdiscount_client import CdiscountClient

def fix_price_12967vc():
    client = CdiscountClient()
    headers = client.get_headers()

    # 1. Crear paquete Update
    pkg_id = client.create_offer_package(package_type="Update")
    print(f"Paquete Update creado: {pkg_id}")

    # 2. Subir con la lista COMPLETA de impuestos requerida por Francia
    url_req = f"https://api.octopia-io.net/seller/v2/offer-packages/{pkg_id}/offer-requests"
    payload = [
        {
            "sellerExternalReference": "12967VC",
            "price": {
                "price": 17.95,
                "taxes": [
                    {"code": "VAT", "value": 20},
                    {"code": "EcoTax", "value": 0.0},
                    {"code": "DeaTax", "value": 0.0}
                ]
            },
            "quantity": 598
        }
    ]
    res_req = requests.post(url_req, headers=headers, json=payload)
    print(f"Status Subida: {res_req.status_code}")
    if res_req.status_code not in [200, 201, 202, 204]:
        print(res_req.text)
        return

    # 3. Finalizar paquete (Ready)
    res_patch = client.finalize_offer_package(pkg_id)
    print(f"Paquete Ready: {res_patch}")

    # 4. Esperar resultados
    print("Esperando validación en Cdiscount...")
    for _ in range(12):
        time.sleep(5)
        url_res = f"https://api.octopia-io.net/seller/v2/offer-packages/{pkg_id}/offer-requests-results"
        r = requests.get(url_res, headers=headers)
        if r.status_code == 200:
            print("RESULTADO DE INTEGRACIÓN:")
            print(json.dumps(r.json(), indent=2, ensure_ascii=False))
            break
        else:
            print(".", end="", flush=True)

if __name__ == "__main__":
    fix_price_12967vc()

import requests
import json
import time
from cdiscount_client import CdiscountClient

def test_numeric_price():
    client = CdiscountClient()
    headers = client.get_headers()

    # 1. Crear paquete Update
    pkg_id = client.create_offer_package(package_type="Update")
    print(f"Paquete Update creado: {pkg_id}")

    # 2. Subir con precio DIRECTO NUMÉRICO
    url_req = f"https://api.octopia-io.net/seller/v2/offer-packages/{pkg_id}/offer-requests"
    payload = [
        {
            "sellerExternalReference": "12967VC",
            "price": 17.95,
            "quantity": 598
        }
    ]
    res_req = requests.post(url_req, headers=headers, json=payload)
    print(f"Status Subida: {res_req.status_code}")
    print(f"Body Subida: {res_req.text}")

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
    test_numeric_price()

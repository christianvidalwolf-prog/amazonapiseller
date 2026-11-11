import requests
from cdiscount_client import CdiscountClient

def test_update():
    client = CdiscountClient()
    headers = client.get_headers()

    # 1. Crear Paquete tipo Update
    url_pkg = "https://api.octopia-io.net/seller/v2/offer-packages"
    body_pkg = {"PackageType": "Update"}
    res_pkg = requests.post(url_pkg, headers=headers, json=body_pkg)
    print(f"Status Create Package Update: {res_pkg.status_code}")
    if res_pkg.status_code != 201:
        print(res_pkg.text)
        return

    content_loc = res_pkg.headers.get("content-location")
    pkg_id = content_loc.split("/")[-1]
    print(f"Package Update ID: {pkg_id}")

    # 2. Subir item con precio y stock
    url_req = f"https://api.octopia-io.net/seller/v2/offer-packages/{pkg_id}/offer-requests"
    payload = [
        {
            "sellerExternalReference": "36556SG",
            "price": {
                "price": 38.90,
                "taxes": [{"code": "VAT", "value": 20}]
            },
            "quantity": 4
        }
    ]
    res_req = requests.post(url_req, headers=headers, json=payload)
    print(f"Status Subida Update: {res_req.status_code}")

    # 3. Finalizar (Ready)
    url_patch = f"https://api.octopia-io.net/seller/v2/offer-packages/{pkg_id}"
    res_patch = requests.patch(url_patch, headers=headers, json={"State": "Ready"})
    print(f"Status Ready: {res_patch.status_code}")

if __name__ == "__main__":
    test_update()

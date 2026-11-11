import json
import requests
from cdiscount_client import CdiscountClient

def test_image_field():
    client = CdiscountClient()
    headers = client.get_headers(accept_language="fr-FR")
    url = "https://api.octopia-io.net/seller/v2/products-integration"

    img_url = "https://m.media-amazon.com/images/I/513IETDMEXL.jpg"

    product_item = {
        "gtin": "8435703492586",
        "sellerProductReference": "10000VCT",
        "title": "ROCKING GIFTS Quartz rose brut : ajoutez de la chaleur et de l'harmonie à votre espace !",
        "brand": "ROCKING GIFTS",
        "description": "ROCKING GIFTS Quartz rose brut - Pièces 2-3kg environ - Cristal naturel pour la décoration, la méditation, le reiki et les thérapies holistiques.",
        "sellerPicture_1": img_url,
        "SellerPicture_1": img_url,
        "pictures": [img_url],
        "images": [{"url": img_url}]
    }

    payload = {"products": [product_item]}
    res = requests.post(url, headers=headers, json=payload)
    print(f"Status Code: {res.status_code}")
    print(f"Response: {res.text}")
    if res.status_code in [200, 202]:
        pkg_id = res.json().get("packageId")
        print(f"Package ID enviado: {pkg_id}")
        return pkg_id

if __name__ == "__main__":
    test_image_field()

import os
import json
import requests
from check_cdiscount_catalog import get_token

def test_create_product():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Accept-Language": "fr-FR",
        "SellerId": "9891"
    }

    url = "https://api.octopia-io.net/seller/v2/products-integration"

    # Estructura del producto en Francés
    product_data = {
        "products": [
            {
                "gtin": "8435703492586",
                "sellerProductReference": "10000VCT",
                "title": "ROCKING GIFTS Quartz rose brut : ajoutez de la chaleur et de l'harmonie à votre espace !",
                "brand": "ROCKING GIFTS",
                "description": "ROCKING GIFTS Quartz rose brut - Pièces 2-3kg environ - Cristal naturel pour la décoration, la méditation, le reiki et les thérapies holistiques.",
                "firstImage": "https://m.media-amazon.com/images/I/513IETDMEXL.jpg"
            }
        ]
    }

    print(f"Probando POST {url} ...")
    res = requests.post(url, headers=headers, json=product_data, timeout=20)
    print(f"Status Code: {res.status_code}")
    print(f"Headers: {dict(res.headers)}")
    try:
        print(f"Body: {json.dumps(res.json(), indent=2)}")
    except:
        print(f"Body text: {res.text}")

if __name__ == "__main__":
    test_create_product()

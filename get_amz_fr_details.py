import os
import requests
from auth import get_access_token, get_base_url

def get_amazon_product(asin="B0CV4CB3SY", marketplace_id="A13V1IB3VIYZZH"): # Francia
    token = get_access_token()
    base_url = get_base_url()
    
    url = f"{base_url}/catalog/2022-04-01/items/{asin}"
    params = {
        "marketplaceIds": marketplace_id,
        "includedData": "summaries,attributes,images,productTypes"
    }
    headers = {
        "x-amz-access-token": token,
        "Content-Type": "application/json"
    }

    print(f"Consultando ASIN {asin} en Amazon FR ({marketplace_id})...")
    res = requests.get(url, headers=headers, params=params)
    print(f"Status: {res.status_code}")
    if res.status_code == 200:
        data = res.json()
        summaries = data.get("summaries", [{}])[0]
        title = summaries.get("itemName")
        brand = summaries.get("brand")
        images = data.get("images", [{}])[0].get("images", [])
        main_image = images[0].get("link") if images else None
        
        print("\n DATOS OBTENIDOS DE AMAZON FR:")
        print(f" - Título FR: {title}")
        print(f" - Marca: {brand}")
        print(f" - Imagen Principal: {main_image}")
        return {
            "title": title,
            "brand": brand,
            "image": main_image,
            "asin": asin
        }
    else:
        print(f"Error: {res.text}")
        return None

if __name__ == "__main__":
    get_amazon_product()

import requests
from check_cdiscount_catalog import get_token

def check_seller():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json"
    }

    candidate_endpoints = [
        "https://api.octopia-io.net/seller/v1/sellers/me",
        "https://api.octopia-io.net/seller/v1/sellers",
        "https://api.octopia-io.net/seller/v2/sellers",
        "https://api.octopia-io.net/seller/v1/sales-channels",
        "https://api.octopia-io.net/seller/v2/sales-channels",
    ]

    for url in candidate_endpoints:
        print(f"\nProbando GET {url} ...")
        try:
            res = requests.get(url, headers=headers, timeout=10)
            print(f"Status: {res.status_code}")
            if res.status_code in [200, 201]:
                print(" Respuesta exitosa!")
                print(res.text[:600])
                return res.json()
            else:
                print(f"Body: {res.text[:200]}")
        except Exception as e:
            print(f"Error: {e}")

if __name__ == "__main__":
    check_seller()

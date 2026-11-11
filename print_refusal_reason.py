import json
import requests
from cdiscount_client import CdiscountClient

def print_refusal_reason():
    client = CdiscountClient()
    headers = client.get_headers()

    url = "https://api.octopia-io.net/seller/v2/products-integration-reports?packageId=9325d4b6-fc2e-49b9-a7f4-f764bc939b50"
    res = requests.get(url, headers=headers)
    data = res.json()
    items = data.get("items", [])
    if items:
        print(json.dumps(items[0], indent=2, ensure_ascii=False))

if __name__ == "__main__":
    print_refusal_reason()

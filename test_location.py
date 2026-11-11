import requests
from check_cdiscount_catalog import get_token

def test_location():
    token = get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "SellerId": "9891",
        "SalesChannelId": "CDISFR"
    }

    url = "https://api.octopia-io.net/seller/v2/offer-packages"
    body = {"PackageType": "Upsert"}

    res = requests.post(url, headers=headers, json=body, timeout=10)
    print(f"Status Code: {res.status_code}")
    print(f"Headers: {dict(res.headers)}")
    package_location = res.headers.get("Location")
    print(f"Package Location: {package_location}")

if __name__ == "__main__":
    test_location()

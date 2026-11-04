import requests
from auth import get_access_token, REGIONS
import os
from dotenv import load_dotenv

load_dotenv()
host = REGIONS[os.getenv("SP_API_REGION", "EU").upper()]
mkt = os.getenv("SP_API_MARKETPLACE_IDS").split(",")[0]
seller = os.getenv("SP_API_SELLER_ID")
hdr = {"x-amz-access-token": get_access_token()}

skus = [
    "2297147DCI",  # B0HKGZHTS8 Bandeja Melamina Navidad
    "2297140DCI",  # Bandeja Melamina Navidad Papa Noel
    "2297110DCI",  # Bandeja Melamina Zahara
    "grp_bandeja__madera_01",
    "grp_bandeja__ceramica_01",
    "grp_bandeja__metal_01",
]
for sku in skus:
    url = f"{host}/listings/2021-06-30/items/{seller}/{sku}"
    r = requests.get(url, headers=hdr, params={
        "marketplaceIds": mkt,
        "includedData": "attributes,summaries",
    })
    print("=" * 60)
    print(sku, r.status_code)
    if r.status_code == 200:
        d = r.json()
        print("summaries:", [
            {k: s.get(k) for k in ("status", "marketplaceId")}
            for s in d.get("summaries", [])
        ])
        attrs = d.get("attributes", {})
        print("variation_theme:", attrs.get("variation_theme"))
        print("color:", attrs.get("color_name"), "| parent_sku:", attrs.get("parent_sku"))
        print("relationships:", d.get("relationships"))
    else:
        print(r.text[:500])

#!/usr/bin/env python3
"""
Actualiza la ficha (título/descripción) de un producto en Cdiscount/Octopia.

- Envía la ficha completa a POST /seller/v2/products-integration y espera el informe
  para confirmar `Integrated` por artículo (un paquete aceptado no es una ficha creada).
- No toca precio ni stock: la oferta se gestiona aparte.

Uso:
  python3 scripts/cdiscount-update-product.py --file spec.json
  spec.json: {"gtin":"…","sku":"34752SGRI","title":"…","description":"…",
              "brand":"ROCKING GIFTS","categoryCode":"0E0811","pictures":["https://…"]}
"""
import argparse
import json
import os
import sys
import time

from dotenv import load_dotenv

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
load_dotenv(os.path.join(ROOT, "cdiscount", ".env"), override=True)

from cdiscount_client import CdiscountClient  # noqa: E402

API = "https://api.octopia-io.net/seller/v2"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--file", required=True)
    args = ap.parse_args()
    spec = json.load(open(args.file, encoding="utf-8"))

    product = {
        "gtin": spec["gtin"],
        "sellerProductReference": spec["sku"],
        "title": spec["title"],
        "description": spec["description"],
        "brand": spec.get("brand", "ROCKING GIFTS"),
    }
    if spec.get("categoryCode"):
        product["categoryCode"] = spec["categoryCode"]
    if spec.get("pictures"):
        product["sellerPictureUrls"] = [{"index": i + 1, "url": u} for i, u in enumerate(spec["pictures"])]

    print(f"título: {len(spec['title'])} caracteres · descripción: {len(spec['description'])} caracteres")
    client = CdiscountClient()
    res = client._request_with_retry(
        "POST", f"{API}/products-integration", headers=client.get_headers(accept_language="fr-FR"),
        json={"products": [product]}, timeout=60,
    )
    if res.status_code not in (200, 202):
        print("ERROR", res.status_code, res.text[:500])
        sys.exit(1)
    package = res.json().get("packageId")
    print("packageId:", package)

    for attempt in range(30):
        time.sleep(10)
        rep = client._request_with_retry(
            "GET", f"{API}/products-integration-reports?packageId={package}",
            headers=client.get_headers(accept_language="fr-FR"), timeout=40,
        )
        items = rep.json().get("items", [])
        if not items:
            print(f"  intento {attempt + 1}: informe aún vacío")
            continue
        for it in items:
            errs = it.get("errors") or it.get("errorMessages") or ""
            print(f"  {it.get('gtin')} → {it.get('status')} {errs}")
        if all(it.get("status") in ("Integrated", "Rejected") for it in items):
            break

    check = client._request_with_retry(
        "GET", f"{API}/products?gtin={spec['gtin']}",
        headers=client.get_headers(accept_language="fr-FR"), timeout=30,
    )
    item = (check.json().get("items") or [{}])[0]
    print("\nPublicado:")
    print("  título:", item.get("label"))
    print("  estado:", item.get("status"), "· marketable:", item.get("isMarketable"))


if __name__ == "__main__":
    main()

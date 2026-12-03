#!/usr/bin/env python3
"""
push_fixed_prices_feed.py
Envía en un JSON_LISTINGS_FEED por marketplace todos los precios fijos + panel
(price_overrides.load_overrides), salvo SKU/país con oferta vigente.

Por SKU: precio ALL, mínimo ×0,5, máximo ×2 y precio B2B al 95 %.
Guarda los feedId en Stock/logs/price_feeds_YYYYMMDD.json.

Uso:
  push_fixed_prices_feed.py                    # ES, DE, FR, IT
  push_fixed_prices_feed.py --marketplaces ES
  push_fixed_prices_feed.py --dry-run          # cuenta mensajes, no envía
"""
import argparse
import json
import os
import sys
import time
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP

import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from auth import get_access_token, get_base_url  # noqa: E402
from price_overrides import load_overrides  # noqa: E402
from sync_daily_stock_amz import MARKETPLACES  # noqa: E402

SELLER_ID = "A3RY0L9OY3TPHI"
BATCH = 10000


def q(x):
    return float(Decimal(str(x)).quantize(Decimal(".01"), rounding=ROUND_HALF_UP))


def schedule(value):
    return [{"schedule": [{"value_with_tax": value}]}]


def build_messages(fixed, sales, code):
    mid = MARKETPLACES[code]["id"]
    msgs = []
    for sku, by_country in fixed.items():
        if code not in by_country or code in sales.get(sku, {}):
            continue
        p = q(by_country[code])
        if p <= 0:
            continue
        offers = [
            {"currency": "EUR", "marketplace_id": mid, "audience": "ALL", "our_price": schedule(p),
             "minimum_seller_allowed_price": schedule(q(p * 0.5)),
             "maximum_seller_allowed_price": schedule(q(p * 2))},
            {"currency": "EUR", "marketplace_id": mid, "audience": "B2B", "our_price": schedule(q(p * 0.95))},
        ]
        msgs.append({"sku": sku, "operationType": "PATCH", "productType": "PRODUCT",
                     "patches": [{"op": "replace", "path": "/attributes/purchasable_offer", "value": offers}]})
    return msgs


def submit(base, code, chunk):
    payload = {"header": {"sellerId": SELLER_ID, "version": "2.0", "issueLocale": MARKETPLACES[code]["locale"]},
               "messages": [dict(m, messageId=i) for i, m in enumerate(chunk, 1)]}
    for _ in range(10):
        headers = {"x-amz-access-token": get_access_token()}
        doc = requests.post(f"{base}/feeds/2021-06-30/documents", headers=headers,
                            json={"contentType": "application/json; charset=UTF-8"}, timeout=60)
        if doc.status_code == 201:
            break
        time.sleep(30)
    doc.raise_for_status()
    doc = doc.json()
    requests.put(doc["url"], data=json.dumps(payload).encode(),
                 headers={"Content-Type": "application/json; charset=UTF-8"}, timeout=120).raise_for_status()
    for _ in range(10):
        r = requests.post(f"{base}/feeds/2021-06-30/feeds", headers=headers, timeout=60,
                          json={"feedType": "JSON_LISTINGS_FEED", "marketplaceIds": [MARKETPLACES[code]["id"]],
                                "inputFeedDocumentId": doc["feedDocumentId"]})
        if r.status_code == 202:
            return r.json()["feedId"]
        time.sleep(45)
    r.raise_for_status()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--marketplaces", default="ES,DE,FR,IT")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    fixed, sales = load_overrides()
    base = get_base_url()
    result = {}
    for code in [c.strip().upper() for c in args.marketplaces.split(",") if c.strip()]:
        msgs = build_messages(fixed, sales, code)
        print(f"{code}: {len(msgs):,} precios", flush=True)
        if args.dry_run:
            continue
        result[code] = [submit(base, code, msgs[s:s + BATCH]) for s in range(0, len(msgs), BATCH)]
        print(f"{code}: feeds {result[code]}", flush=True)
    if result:
        path = f"/Users/christianvidalwolf/Stock/logs/price_feeds_{datetime.now():%Y%m%d_%H%M}.json"
        with open(path, "w") as f:
            json.dump(result, f)
        print(f"feedIds -> {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

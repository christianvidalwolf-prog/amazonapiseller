#!/usr/bin/env python3
"""Programa una rebaja temporal del 10% para productos elegibles del informe Sellerboard."""
import argparse, json, os, time
from datetime import datetime, timezone
from pathlib import Path
import pandas as pd
import requests
from auth import get_access_token, get_base_url

SELLER_ID = os.getenv("SP_API_SELLER_ID", "A3RY0L9OY3TPHI").strip()
MARKETPLACES = {
    "ES": ("A1RKKUPIHCS9HS", "EUR"),
    "DE": ("A1PA6795UKMFR9", "EUR"),
    "FR": ("A13V1IB3VIYZZH", "EUR"),
    "IT": ("APJ6JRA9NG5V4", "EUR"),
    "BE": ("AMEN7PMS3EDWL", "EUR"),
}

def api(method, sku, marketplace_id, payload=None):
    url = f"{get_base_url()}/listings/2021-08-01/items/{SELLER_ID}/{requests.utils.quote(sku, safe='')}"
    params = {"marketplaceIds": marketplace_id}
    if method == "GET":
        params["includedData"] = "attributes,summaries"
    for attempt in range(6):
        token = get_access_token()
        headers = {"x-amz-access-token": token, "Content-Type": "application/json"}
        try:
            r = requests.request(method, url, params=params, headers=headers, json=payload, timeout=45)
        except requests.RequestException:
            time.sleep(min(30, 2 ** attempt))
            continue
        if r.status_code != 429:
            return r
        time.sleep(min(30, 2 ** attempt))
    return r

def eligible_skus(path):
    df = pd.read_excel(path)
    for c in ("Sales", "Net profit", "Units"):
        df[c] = pd.to_numeric(df[c], errors="coerce").fillna(0)
    a = df.groupby(["ASIN", "SKU"], dropna=False).agg(sales=("Sales", "sum"), net=("Net profit", "sum")).reset_index()
    a["margin"] = a["net"] / a["sales"]
    a["post_margin"] = (a["net"] - .10 * a["sales"]) / (.90 * a["sales"])
    return a[(a["margin"] >= .20) & (a["post_margin"] >= .20)][["ASIN", "SKU"]].dropna().drop_duplicates()

def to_iso_start(val):
    if not val: return val
    return val if "T" in val else f"{val}T00:00:00Z"

def to_iso_end(val):
    if not val: return val
    return val if "T" in val else f"{val}T23:59:59Z"

def build_payload(item, marketplace_id, start, end):
    attrs = item.get("attributes", {})
    offers = attrs.get("purchasable_offer") or []
    if not offers:
        return None, "sin purchasable_offer"
    offer = next((x for x in offers if x.get("marketplace_id") == marketplace_id), offers[0])
    our = offer.get("our_price") or []
    if not our or not our[0].get("schedule"):
        return None, "sin precio base"
    base = our[0]["schedule"][0].get("value_with_tax")
    if not isinstance(base, (int, float)) or base <= 0:
        return None, "precio base inválido"
    discounted = round(base * .90 + 1e-9, 2)
    new_offer = dict(offer)
    new_offer["our_price"] = our
    start_iso = to_iso_start(start)
    end_iso = to_iso_end(end)
    new_offer["discounted_price"] = [{"schedule": [{"value_with_tax": discounted, "start_at": start_iso, "end_at": end_iso}]}]
    new_offer["marketplace_id"] = marketplace_id
    summaries = item.get("summaries") or [{}]
    return {"productType": summaries[0].get("productType", "PRODUCT"),
            "patches": [{"op": "replace", "path": "/attributes/purchasable_offer", "value": [new_offer]}]}, (base, discounted)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--xlsx", required=True)
    ap.add_argument("--start", default="2026-10-05")
    ap.add_argument("--end", default="2026-10-10")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--delay", type=float, default=.25)
    args = ap.parse_args()
    products = eligible_skus(args.xlsx)
    print(f"Productos elegibles: {len(products)}")
    start_iso = to_iso_start(args.start)
    end_iso = to_iso_end(args.end)
    results = []
    for country, (mid, currency) in MARKETPLACES.items():
        print(f"[{country}] marketplace={mid}")
        for n, row in enumerate(products.itertuples(index=False), 1):
            sku = str(row.SKU)
            g = api("GET", sku, mid)
            if g.status_code != 200:
                results.append({"country": country, "sku": sku, "status": "get_error", "code": g.status_code})
                continue
            item = g.json()
            payload, info = build_payload(item, mid, args.start, args.end)
            if payload is None:
                results.append({"country": country, "sku": sku, "status": "skipped", "reason": info})
                continue
            base, disc = info
            existing = (item.get("attributes", {}).get("purchasable_offer") or [{}])[0].get("discounted_price") or []
            schedule = (existing[0].get("schedule") or [{}])[0] if existing else {}
            curr_start = schedule.get("start_at", "")
            curr_end = schedule.get("end_at", "")
            if (curr_start == start_iso or curr_start.startswith(args.start)) and (curr_end == end_iso or curr_end.startswith(args.end)) and round(float(schedule.get("value_with_tax", -1)), 2) == disc:
                results.append({"country": country, "sku": sku, "status": "already_applied", "base": base, "discounted": disc})
                continue
            if args.dry_run:
                results.append({"country": country, "sku": sku, "status": "dry_run", "base": base, "discounted": disc})
            else:
                p = api("PATCH", sku, mid, payload)
                results.append({"country": country, "sku": sku, "status": "patched" if p.status_code == 200 else "patch_error", "code": p.status_code, "base": base, "discounted": disc, "response": p.text[:500]})
            if n % 25 == 0: print(f"  {n}/{len(products)}")
            time.sleep(args.delay)
    out = Path("temporary_offer_results.json")
    out.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    from collections import Counter
    print(Counter(x["status"] for x in results))
    print(f"Resultado: {out}")

if __name__ == "__main__":
    main()

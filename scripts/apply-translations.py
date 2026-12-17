#!/usr/bin/env python3
"""
Aplica las traducciones propuestas (título) a los listings de DE/FR/IT.

- Lee el CSV de propuestas (país, sku, propuesta).
- Valida cada PATCH con VALIDATION_PREVIEW y, si es válido, lo aplica.
- Solo toca `item_name`; no cambia precio, stock, imágenes ni el resto de textos.

Uso:
  python3 scripts/apply-translations.py --csv <ruta> [--validate-only] [--limit N]
"""
from __future__ import annotations

import argparse
import csv
import os
import sys
import time
from typing import Any

import requests

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from auth import get_access_token, get_base_url  # noqa: E402

MARKETS = {"DE": ("A1PA6795UKMFR9", "de_DE"), "FR": ("A13V1IB3VIYZZH", "fr_FR"), "IT": ("APJ6JRA9NG5V4", "it_IT")}
SELLER = "A3RY0L9OY3TPHI"


def log(msg: str) -> None:
    print(msg, flush=True)


def get_product_type(token: str, sku: str, mid: str) -> str | None:
    url = f"{get_base_url()}/listings/2021-08-01/items/{SELLER}/{sku}?marketplaceIds={mid}&includedData=summaries"
    res = requests.get(url, headers={"x-amz-access-token": token}, timeout=20)
    if res.status_code != 200:
        return None
    items = res.json().get("summaries") or []
    return (items[0] or {}).get("productType")


def patch(token: str, sku: str, mid: str, locale: str, product_type: str, title: str, preview: bool) -> dict[str, Any]:
    url = f"{get_base_url()}/listings/2021-08-01/items/{SELLER}/{sku}?marketplaceIds={mid}&issueLocale={locale}"
    if preview:
        url += "&mode=VALIDATION_PREVIEW"
    body = {
        "productType": product_type,
        "patches": [
            {
                "op": "replace",
                "path": "/attributes/item_name",
                "value": [{"value": title, "language_tag": locale, "marketplace_id": mid}],
            }
        ],
    }
    res = requests.patch(url, headers={"x-amz-access-token": token, "Content-Type": "application/json"}, json=body, timeout=30)
    if res.status_code != 200:
        return {"status": f"HTTP {res.status_code}", "errors": [res.text[:200]]}
    data = res.json()
    errs = [f"{i.get('code')}: {str(i.get('message'))[:140]}" for i in data.get("issues", []) if i.get("severity") == "ERROR"]
    return {"status": data.get("status", "?"), "errors": errs}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", required=True)
    ap.add_argument("--validate-only", action="store_true")
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()

    rows = list(csv.DictReader(open(args.csv, encoding="utf-8-sig")))
    if args.limit:
        rows = rows[: args.limit]

    token = get_access_token()
    ok = invalid = 0
    results = []
    for i, r in enumerate(rows, 1):
        cc, sku = r["pais"], r["sku"]
        title = (r.get("propuesta_75") or r.get("propuesta") or "").strip()
        mid, locale = MARKETS[cc]
        if not title or title.startswith("(error"):
            results.append({**r, "estado": "OMITIDO", "detalle": "sin propuesta"})
            continue
        pt = get_product_type(token, sku, mid)
        if not pt:
            results.append({**r, "estado": "OMITIDO", "detalle": "sin productType"})
            continue
        pv = patch(token, sku, mid, locale, pt, title, preview=True)
        if pv["status"] not in ("VALID", "ACCEPTED"):
            invalid += 1
            results.append({**r, "estado": "INVALIDO", "detalle": " | ".join(pv["errors"])[:200]})
            log(f"{i}/{len(rows)} {cc} {sku}: INVALIDO · {' | '.join(pv['errors'])[:120]}")
            continue
        if args.validate_only:
            ok += 1
            results.append({**r, "estado": "VALIDO", "detalle": ""})
            log(f"{i}/{len(rows)} {cc} {sku}: VALIDO")
            continue
        ap_res = patch(token, sku, mid, locale, pt, title, preview=False)
        if ap_res["status"] in ("VALID", "ACCEPTED"):
            ok += 1
            results.append({**r, "estado": "APLICADO", "detalle": ""})
            log(f"{i}/{len(rows)} {cc} {sku}: APLICADO")
        else:
            invalid += 1
            results.append({**r, "estado": "ERROR", "detalle": " | ".join(ap_res["errors"])[:200]})
            log(f"{i}/{len(rows)} {cc} {sku}: ERROR · {' | '.join(ap_res['errors'])[:120]}")
        time.sleep(0.6)
        if i % 25 == 0:
            token = get_access_token()

    out = os.path.splitext(args.csv)[0] + ("_validacion.csv" if args.validate_only else "_aplicado.csv")
    with open(out, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=list(results[0].keys()))
        w.writeheader()
        w.writerows(results)
    log(f"\n{ok} correctos · {invalid} con error · detalle en {out}")


if __name__ == "__main__":
    main()

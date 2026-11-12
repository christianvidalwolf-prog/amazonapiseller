#!/usr/bin/env python3
"""
reconcile_amz_stock.py
Verifica que Amazon aplicó el stock FBM del fichero STOCK AMZ y corrige lo que no cuadre.

Motivo (12 nov 2026): los feeds JSON_LISTINGS_FEED diarios se aceptan sin errores, pero
Amazon no aplica parte de las cantidades (≈26 % de fichas activas descuadradas en ES,
algunas con stock > 0 cuando enviamos 0). El PATCH individual de Listings Items sí se aplica.

Flujo por marketplace:
  1. Pide el informe GET_MERCHANT_LISTINGS_ALL_DATA (cantidad FBM actual en Amazon).
  2. Compara con la cantidad del fichero STOCK AMZ (misma lectura que sync_daily_stock_amz.py,
     que ya excluye los SKU protegidos).
  3. Envía PATCH de fulfillment_availability solo a los SKU descuadrados.
     Primero los que Amazon tiene con stock y nosotros 0 (riesgo de sobreventa).

Uso:
  reconcile_amz_stock.py                      # ES, DE, FR, IT
  reconcile_amz_stock.py --marketplaces ES    # solo España
  reconcile_amz_stock.py --dry-run            # solo informe, sin PATCH
  reconcile_amz_stock.py --wait-minutes 45    # esperar antes (para que los feeds se procesen)
"""
import argparse
import csv
import gzip
import io
import json
import os
import sys
import time
from datetime import datetime
from urllib.parse import quote

import requests

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, CURRENT_DIR)

from auth import get_access_token, get_base_url  # noqa: E402
from sync_daily_stock_amz import (  # noqa: E402
    MARKETPLACES,
    find_latest_stock_file,
    load_protected_stock_skus,
    parse_stock_file,
)

SELLER_ID = "A3RY0L9OY3TPHI"
LOG_DIR = "/Users/christianvidalwolf/Stock/logs"
PATCH_PAUSE = 0.22  # Listings Items PATCH: 5 req/s
TOKEN_TTL = 2400


def log(msg):
    print(f"[{datetime.now():%Y-%m-%d %H:%M:%S}] {msg}", flush=True)


class Api:
    def __init__(self):
        self.base = get_base_url()
        self._token, self._t0 = None, 0.0

    def headers(self, json_body=False):
        if not self._token or time.time() - self._t0 > TOKEN_TTL:
            self._token, self._t0 = get_access_token(), time.time()
        h = {"x-amz-access-token": self._token}
        if json_body:
            h["Content-Type"] = "application/json"
        return h

    def request(self, method, path, **kw):
        for attempt in range(6):
            r = requests.request(method, self.base + path, headers=self.headers("json" in kw), timeout=60, **kw)
            if r.status_code == 429 or r.status_code >= 500:
                time.sleep(3 * (attempt + 1))
                continue
            return r
        return r


def fetch_listing_quantities(api, marketplace_id):
    """Devuelve {sku: (cantidad, estado)} de las fichas FBM (DEFAULT) del marketplace."""
    r = api.request("POST", "/reports/2021-06-30/reports",
                    json={"reportType": "GET_MERCHANT_LISTINGS_ALL_DATA", "marketplaceIds": [marketplace_id]})
    r.raise_for_status()
    report_id = r.json()["reportId"]
    status = {}
    for _ in range(90):
        time.sleep(20)
        status = api.request("GET", f"/reports/2021-06-30/reports/{report_id}").json()
        if status.get("processingStatus") in ("DONE", "CANCELLED", "FATAL"):
            break
    if status.get("processingStatus") != "DONE":
        raise RuntimeError(f"Informe {report_id} no disponible: {status.get('processingStatus')}")
    doc = api.request("GET", f"/reports/2021-06-30/documents/{status['reportDocumentId']}").json()
    raw = requests.get(doc["url"], timeout=120).content
    if doc.get("compressionAlgorithm") == "GZIP":
        raw = gzip.decompress(raw)
    text = raw.decode("cp1252", errors="replace").lstrip("﻿").lstrip("ï»¿")
    result = {}
    for row in csv.DictReader(io.StringIO(text), delimiter="\t"):
        if (row.get("fulfillment-channel") or "").upper() != "DEFAULT":
            continue
        try:
            qty = int(row.get("quantity") or 0)
        except ValueError:
            continue
        try:
            price = float((row.get("price") or "").replace(",", "."))
        except ValueError:
            price = None
        if row.get("seller-sku"):
            result[row["seller-sku"]] = (qty, row.get("status", ""), price)
    return result


def load_expected_prices():
    """{sku: {CC: precio}}: precios fijos de Supabase con los del panel encima (mismo orden que el feed)."""
    from price_overrides import load_overrides
    fixed, sales = load_overrides()
    return fixed, sales


def fix_prices(rows, dry_run, detail):
    """Aplica precios con sync_prices_stock (ajusta también mínimo/máximo)."""
    if not rows or dry_run:
        return 0, 0
    import tempfile
    from sync_prices_stock import process_csv
    with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False, encoding="utf-8", newline="") as tmp:
        w = csv.writer(tmp, delimiter=";")
        w.writerow(["sku", "pais", "precio"])
        w.writerows(rows)
        path = tmp.name
    for sku, cc, price in rows:
        detail.write(json.dumps({"tipo": "precio", "mp": cc, "sku": sku, "precio": price}) + "\n")
    try:
        process_csv(path, delay_seconds=PATCH_PAUSE)
    finally:
        os.unlink(path)
    return len(rows), 0


def patch_quantity(api, sku, marketplace_id, quantity, lead_time):
    body = {
        "productType": "PRODUCT",
        "patches": [{
            "op": "replace",
            "path": "/attributes/fulfillment_availability",
            "value": [{
                "fulfillment_channel_code": "DEFAULT",
                "quantity": int(quantity),
                "lead_time_to_ship_max_days": int(lead_time or 2),
            }],
        }],
    }
    r = api.request("PATCH", f"/listings/2021-08-01/items/{SELLER_ID}/{quote(sku, safe='')}",
                    params={"marketplaceIds": marketplace_id}, json=body)
    try:
        data = r.json()
    except ValueError:
        data = {}
    return r.status_code == 200 and data.get("status") == "ACCEPTED", r.status_code, data.get("issues")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--marketplaces", default="ES,DE,FR,IT")
    parser.add_argument("--file", help="fichero STOCK AMZ concreto (por defecto el más reciente)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--wait-minutes", type=int, default=0)
    args = parser.parse_args()

    if args.wait_minutes:
        log(f"⏳ Esperando {args.wait_minutes} min para que Amazon procese los feeds...")
        time.sleep(args.wait_minutes * 60)

    stock_file = find_latest_stock_file(args.file)
    items = {it["sku"]: it for it in parse_stock_file(stock_file)}
    protected = load_protected_stock_skus()
    log(f"📄 {stock_file}: {len(items):,} SKU")

    try:
        expected_prices, active_sales = load_expected_prices()
    except Exception as exc:
        log(f"⚠️ No se pudieron cargar precios fijos/panel ({exc}); solo se concilia stock.")
        expected_prices, active_sales = {}, {}
    log(f"💶 Precios fijos/panel cargados: {sum(len(v) for v in expected_prices.values()):,} SKU/país")

    api = Api()
    os.makedirs(LOG_DIR, exist_ok=True)
    detail_path = os.path.join(LOG_DIR, f"reconcile_amz_{datetime.now():%Y%m%d}.jsonl")
    totals = {}
    with open(detail_path, "a", encoding="utf-8") as detail:
        for code in [c.strip().upper() for c in args.marketplaces.split(",") if c.strip()]:
            mkt = MARKETPLACES[code]
            log(f"🌍 {mkt['flag']} {code}: descargando informe de fichas...")
            try:
                amazon = fetch_listing_quantities(api, mkt["id"])
            except Exception as exc:  # seguir con el resto de mercados
                log(f"❌ {code}: {exc}")
                continue
            # Precios: fijos/panel que Amazon no tiene (p. ej. revertidos por un feed antiguo)
            price_rows = []
            for sku, (_, _, amz_price) in amazon.items():
                want = expected_prices.get(sku, {}).get(code)
                if want is None or code in active_sales.get(sku, {}):
                    continue
                if amz_price is None or abs(amz_price - float(want)) > 0.005:
                    price_rows.append((sku, code, f"{float(want):.2f}"))
            log(f"   💶 precios fijos/panel descuadrados: {len(price_rows):,}")
            if not args.dry_run and price_rows:
                fix_prices(price_rows, args.dry_run, detail)

            mismatches = []
            for sku, (amz_qty, status, _) in amazon.items():
                item = items.get(sku)
                if item is None or sku.upper() in protected:
                    continue
                if int(item["quantity"]) != amz_qty:
                    mismatches.append((sku, int(item["quantity"]), amz_qty, status))
            # primero riesgo de sobreventa
            mismatches.sort(key=lambda m: (not (m[1] == 0 and m[2] > 0), m[0]))
            risk = sum(1 for m in mismatches if m[1] == 0 and m[2] > 0)
            log(f"   {len(amazon):,} fichas FBM | descuadradas {len(mismatches):,} | sobreventa {risk:,}")
            ok = fail = 0
            if not args.dry_run:
                for sku, qty, amz_qty, status in mismatches:
                    good, http, issues = patch_quantity(api, sku, mkt["id"], qty, items[sku].get("lead_time"))
                    ok += good
                    fail += not good
                    detail.write(json.dumps({"mp": code, "sku": sku, "enviado": qty, "amazon_antes": amz_qty,
                                             "estado": status, "ok": good, "http": http,
                                             "issues": None if good else issues}, ensure_ascii=False) + "\n")
                    time.sleep(PATCH_PAUSE)
                log(f"   ✅ corregidas {ok:,} | ❌ fallos {fail:,}")
            totals[code] = {"descuadradas": len(mismatches), "sobreventa": risk, "ok": ok, "fallos": fail}
    log(f"🏁 Conciliación terminada: {json.dumps(totals, ensure_ascii=False)}")
    return 0 if all(t["fallos"] == 0 for t in totals.values()) else 1


if __name__ == "__main__":
    sys.exit(main())

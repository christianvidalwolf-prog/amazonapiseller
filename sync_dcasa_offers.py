#!/usr/bin/env python3
"""
Sincronización perpetua diaria de ofertas de DCasa (~/Stock/DataWeb<AAAAMMDD>.csv) → Amazon EU.

Qué hace cada día (por defecto en dry-run; usa --apply para escribir en Amazon y Supabase):
  1. Lee el último ~/Stock/DataWeb*.csv y detecta todos los productos con dto > 0.
  2. Cruza con catalogo_completo.csv (SKUs activos CLM/DCI/DC/CLMFBA/etc. o por EAN).
  3. Compara con el estado guardado en Supabase (`rules:dcasa-offers:state`):
     - ALTAS: SKU activo nuevo con dto > 0 (y margen neto estimado >= --min-margin) →
       aplica oferta tachada (-15 % ES, -10 % DE/FR/IT) con vigencia de 60 días
       y la registra en `rules:sales` para que sync_daily_stock_amz.py la respete.
     - RENOVACIONES: SKU ya gestionado que sigue con dto > 0 y al que le quedan < 30 días
       de vigencia → renueva automáticamente la fecha de fin a hoy + 60 días (perpetuo).
     - BAJAS: SKU ya gestionado que ya NO tiene dto > 0 en DCasa →
       quita el precio de oferta en Amazon (vuelve al precio normal `our_price`) y lo
       elimina de `rules:sales` y de `rules:dcasa-offers:state`.
  4. Respeta precios manuales del panel (`rules:manual-price:*`).
  5. Guarda el informe de la ejecución en Supabase (`rules:dcasa-offers:last-run`).

Uso:
    python3 sync_dcasa_offers.py                     # dry-run (solo muestra el plan)
    python3 sync_dcasa_offers.py --apply             # aplica altas, renovaciones y bajas
    python3 sync_dcasa_offers.py --seed-from-sales   # inicializa estado con las ofertas activas de hoy
"""

import argparse
import csv
import glob
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import requests
from dotenv import load_dotenv

from auth import get_access_token, get_base_url
from price_overrides import (
    COUNTRIES,
    SALES_KEY,
    _now,
    _read,
    _write,
    load_manual_prices,
    parse_time,
)
from set_sale_price import get_offer, set_sale
from sync_prices_stock import MARKETPLACES, SELLER_ID, _first_value, log

load_dotenv()

STOCK_DIR = os.path.expanduser("~/Stock")
CATALOG_CSV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "catalogo_completo.csv")
STATE_KEY = "rules:dcasa-offers:state"
REPORT_KEY = "rules:dcasa-offers:last-run"

DISCOUNTS = {"ES": 0.15, "DE": 0.10, "FR": 0.10, "IT": 0.10}
WINDOW_DAYS = 60
RENEW_THRESHOLD_DAYS = 30


def _fl(s: Optional[str]) -> Optional[float]:
    val = (s or "").strip().replace(",", ".")
    if not val:
        return None
    try:
        return float(val)
    except ValueError:
        return None


def find_latest_dcasa_csv(stock_dir: str = STOCK_DIR) -> str:
    files = sorted(glob.glob(os.path.join(stock_dir, "DataWeb*.csv")))
    if not files:
        raise FileNotFoundError(f"No se encontró ningún DataWeb*.csv en {stock_dir}")
    return files[-1]


def load_dcasa_offers(csv_path: str) -> Tuple[Dict[str, dict], Dict[str, dict]]:
    by_code: Dict[str, dict] = {}
    by_ean: Dict[str, dict] = {}
    with open(csv_path, encoding="latin-1") as f:
        r = csv.reader(f, delimiter=";")
        next(r, None)
        for row in r:
            if len(row) <= 23:
                continue
            dto = _fl(row[23])
            if dto and dto > 0:
                code = row[1].strip()
                ean = row[7].strip()
                info = {
                    "code": code,
                    "tarifa_a": _fl(row[4]),
                    "dto": dto,
                    "stock": int(_fl(row[17]) or 0),
                }
                by_code[code] = info
                if ean:
                    by_ean[ean] = info
    return by_code, by_ean


def load_active_dcasa_skus(
    catalog_csv: str,
    dc_by_code: Dict[str, dict],
    dc_by_ean: Dict[str, dict],
) -> Dict[str, dict]:
    """Devuelve {sku: {code, dto, tarifa_a, es_price, channel}} para SKUs activos en oferta en DCasa."""
    out: Dict[str, dict] = {}
    with open(catalog_csv, encoding="utf-8", errors="ignore") as f:
        r = csv.reader(f, delimiter=";")
        hdr = next(r)
        i_sku = next(i for i, h in enumerate(hdr) if h.endswith("seller-sku"))
        i_st = next(i for i, h in enumerate(hdr) if h.endswith("status"))
        i_ch = next(i for i, h in enumerate(hdr) if h.endswith("fulfillment-channel"))
        i_pr = next(i for i, h in enumerate(hdr) if h.endswith("price"))
        i_pid = next((i for i, h in enumerate(hdr) if h.endswith("product-id")), -1)

        for row in r:
            if len(row) <= max(i_sku, i_st, i_ch, i_pr):
                continue
            if row[i_st].strip() != "Active":
                continue
            sku = row[i_sku].strip()
            pid = row[i_pid].strip() if i_pid >= 0 and len(row) > i_pid else ""
            m = re.match(r"^(\d+)([A-Za-z].*)$", sku)
            code = m.group(1) if m else None
            suf = m.group(2).upper() if m else ""
            hit = None
            if code and code in dc_by_code and any(k in suf for k in ("CLM", "DC", "LAMA")):
                hit = dc_by_code[code]
            elif pid and pid in dc_by_ean:
                hit = dc_by_ean[pid]
            if hit:
                out[sku] = {
                    "code": hit["code"],
                    "dto": hit["dto"],
                    "tarifa_a": hit["tarifa_a"],
                    "es_price": _fl(row[i_pr]),
                    "channel": row[i_ch].strip(),
                }
    return out


def estimated_es_margin_pct(es_price: Optional[float], tarifa_a: Optional[float], dto: float) -> Optional[float]:
    if not es_price or es_price <= 0 or not tarifa_a or tarifa_a <= 0:
        return None
    cogs_net = tarifa_a * (1.0 - dto / 100.0)
    rev_ex_vat = es_price / 1.21
    profit = rev_ex_vat - (es_price * 0.15) - 4.00 - cogs_net
    return (profit / rev_ex_vat) * 100.0


def remove_sale_in_amazon(sku: str, country: str, apply: bool) -> bool:
    """Quita el precio de oferta (discounted_price) en Amazon sin tocar our_price."""
    mkt = MARKETPLACES[country]
    marketplace_id = mkt["id"]
    offer = get_offer(sku, marketplace_id)
    if not offer:
        return True
    price = _first_value(offer.get("our_price"))
    if price is None:
        return True

    # Enviamos purchasable_offer sin discounted_price (respetando priceBounds)
    value: Dict[str, Any] = {
        "currency": mkt["currency"],
        "audience": "ALL",
        "marketplace_id": marketplace_id,
        "our_price": [{"schedule": [{"value_with_tax": price}]}],
    }
    cur_min = _first_value(offer.get("minimum_seller_allowed_price"))
    if cur_min is not None and cur_min > price:
        value["minimum_seller_allowed_price"] = [{"schedule": [{"value_with_tax": round(price / 2, 2)}]}]
    cur_max = _first_value(offer.get("maximum_seller_allowed_price"))
    if cur_max is not None and cur_max < price:
        value["maximum_seller_allowed_price"] = [{"schedule": [{"value_with_tax": round(price * 2, 2)}]}]

    payload = {
        "productType": "PRODUCT",
        "patches": [{"op": "replace", "path": "/attributes/purchasable_offer", "value": [value]}],
    }
    log(f"🔙 [{mkt['name']}] {sku}: quitando oferta (vuelve a precio normal {price} €)")
    if not apply:
        return True

    url = f"{get_base_url()}/listings/2021-08-01/items/{SELLER_ID}/{sku}?marketplaceIds={marketplace_id}"
    res = requests.patch(
        url,
        headers={"x-amz-access-token": get_access_token(), "Content-Type": "application/json"},
        json=payload,
        timeout=20,
    )
    data = res.json() if res.content else {}
    if res.status_code != 200 or data.get("status") != "ACCEPTED":
        log(f"   ❌ HTTP {res.status_code}: {res.text}")
        return False
    return True


def remove_sale_from_supabase(sku: str) -> None:
    data = _read(SALES_KEY) or {"sales": {}}
    sales = data.get("sales", {})
    if sku in sales:
        del sales[sku]
        _write(SALES_KEY, {"updatedAt": _now(), "sales": sales})


def seed_state_from_sales(dc_active: Dict[str, dict]) -> None:
    """Inicializa rules:dcasa-offers:state con los SKUs de DCasa que ya tienen oferta activa en rules:sales."""
    sales_data = _read(SALES_KEY) or {"sales": {}}
    sales = sales_data.get("sales", {})
    now = datetime.now(timezone.utc)
    managed: Dict[str, dict] = {}
    for sku, by_country in sales.items():
        if sku not in dc_active:
            continue
        es_sale = by_country.get("ES") or next(iter(by_country.values()), None)
        if not es_sale:
            continue
        if parse_time(es_sale["end"]) <= now:
            continue
        managed[sku] = {
            "code": dc_active[sku]["code"],
            "dto": dc_active[sku]["dto"],
            "endAt": es_sale["end"],
            "appliedAt": es_sale.get("recordedAt", now.isoformat()),
            "origin": "seeded",
        }
    state = {"version": 1, "updatedAt": _now(), "managed": managed}
    _write(STATE_KEY, state)
    log(f"🌱 Estado inicial guardado en Supabase ({STATE_KEY}): {len(managed)} SKUs gestionados.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Sincronización perpetua de ofertas DCasa → Amazon EU.")
    parser.add_argument("--apply", action="store_true", help="Aplica cambios reales en Amazon y Supabase.")
    parser.add_argument("--seed-from-sales", action="store_true", help="Inicializa el estado con las ofertas activas de rules:sales.")
    parser.add_argument("--min-margin", type=float, default=20.0, help="Margen neto mínimo estimado en ES para nuevas altas (default: 20%%).")
    parser.add_argument("--max-changes", type=int, default=200, help="Límite máximo de SKUs a modificar por ejecución (default: 200).")
    args = parser.parse_args()

    dcasa_csv = find_latest_dcasa_csv()
    log(f"📄 Feed DCasa: {os.path.basename(dcasa_csv)}")
    dc_by_code, dc_by_ean = load_dcasa_offers(dcasa_csv)
    dc_active = load_active_dcasa_skus(CATALOG_CSV, dc_by_code, dc_by_ean)
    log(f"📦 DCasa con dto > 0: {len(dc_by_code)} referencias | Activos en Amazon: {len(dc_active)} SKUs")

    if args.seed_from_sales:
        seed_state_from_sales(dc_active)
        return

    state = _read(STATE_KEY) or {"version": 1, "updatedAt": _now(), "managed": {}}
    managed: Dict[str, dict] = dict(state.get("managed", {}))
    manual_prices = load_manual_prices()

    now = datetime.now(timezone.utc)
    start_str = now.strftime("%Y-%m-%dT00:00:00Z")
    new_end_dt = now + timedelta(days=WINDOW_DAYS)
    end_str = new_end_dt.strftime("%Y-%m-%dT23:59:59Z")

    to_add: List[str] = []
    to_renew: List[str] = []
    to_remove: List[str] = []
    skipped_margin = 0

    # 1. Detectar bajas (estaban gestionados, pero ya no tienen dto > 0 en DCasa)
    for sku in list(managed.keys()):
        if sku not in dc_active:
            to_remove.append(sku)

    # 2. Detectar renovaciones y altas
    for sku, info in dc_active.items():
        if sku in managed:
            cur_end = parse_time(managed[sku]["endAt"])
            if (cur_end - now).days < RENEW_THRESHOLD_DAYS:
                to_renew.append(sku)
        else:
            margin = estimated_es_margin_pct(info["es_price"], info["tarifa_a"], info["dto"])
            if margin is not None and margin < args.min_margin:
                skipped_margin += 1
                continue
            to_add.append(sku)

    log(
        f"📊 Plan: +{len(to_add)} altas | ↻ {len(to_renew)} renovaciones | -{len(to_remove)} bajas "
        f"| omitidos por margen < {args.min_margin}%: {skipped_margin}"
    )

    changes_done = 0
    stats = {"added": 0, "renewed": 0, "removed": 0, "errors": 0}

    # Ejecutar bajas
    for sku in to_remove:
        if changes_done >= args.max_changes:
            break
        ok_all = True
        for country in COUNTRIES:
            if country in manual_prices.get(sku, {}):
                continue
            if not remove_sale_in_amazon(sku, country, args.apply):
                ok_all = False
            time.sleep(0.15)
        if ok_all:
            if args.apply:
                remove_sale_from_supabase(sku)
                managed.pop(sku, None)
            stats["removed"] += 1
        else:
            stats["errors"] += 1
        changes_done += 1

    # Ejecutar altas y renovaciones
    for mode, sku_list in (("add", to_add), ("renew", to_renew)):
        for sku in sku_list:
            if changes_done >= args.max_changes:
                break
            any_ok = False
            for country, pct in DISCOUNTS.items():
                if country in manual_prices.get(sku, {}):
                    continue
                mid = MARKETPLACES[country]["id"]
                offer = get_offer(sku, mid)
                if not offer:
                    continue
                price = _first_value(offer.get("our_price"))
                if not price or price <= 0:
                    continue
                sale = round(price * (1.0 - pct), 2)
                if sale >= price:
                    continue
                if set_sale(sku, country, sale, start_str, end_str, expected_price=None, apply=args.apply):
                    any_ok = True
                time.sleep(0.15)
            if any_ok:
                if args.apply:
                    managed[sku] = {
                        "code": dc_active[sku]["code"],
                        "dto": dc_active[sku]["dto"],
                        "endAt": end_str,
                        "appliedAt": _now(),
                        "origin": "dcasa-auto-offer",
                    }
                if mode == "add":
                    stats["added"] += 1
                else:
                    stats["renewed"] += 1
            else:
                stats["errors"] += 1
            changes_done += 1

    report = {
        "updatedAt": _now(),
        "feed": os.path.basename(dcasa_csv),
        "apply": args.apply,
        "managedTotal": len(managed),
        "planned": {"add": len(to_add), "renew": len(to_renew), "remove": len(to_remove), "skippedMargin": skipped_margin},
        "executed": stats,
    }
    if args.apply:
        _write(STATE_KEY, {"version": 1, "updatedAt": _now(), "managed": managed})
        _write(REPORT_KEY, report)
    log(f"✅ Terminado ({'APLICADO' if args.apply else 'DRY-RUN'}): {json.dumps(stats)}")


if __name__ == "__main__":
    main()

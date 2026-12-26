#!/usr/bin/env python3
"""
Precios fijos y ofertas decididos desde este proyecto, compartidos por Supabase (`snapshots`)
para que el feed diario de stock (sync_daily_stock_amz.py, 9:00 en el Mac de STOCK AMZ) no los pise.

  rules:fixed-prices            {updatedAt, prices: {sku: {ES: 109.0, ...}}}          ← fixed_prices.csv
  rules:sales                   {updatedAt, sales: {sku: {DE: {price, start, end}}}}  ← set_sale_price.py
  rules:manual-price:<sku>:<CC> {sku, country, price, recordedAt}                     ← cambios en el panel
                                (backend/src/lib/manualPrices.ts)

Un precio del panel manda sobre fixed_prices.csv para ese SKU/país (es la decisión manual más reciente).
Al añadir un precio fijo a un SKU/país con precio del panel hay que borrar este con clear-manual.

Uso:
    python3 price_overrides.py publish-fixed [--csv=fixed_prices.csv]
    python3 price_overrides.py check-fixed [--csv=fixed_prices.csv]
    python3 price_overrides.py show
    python3 price_overrides.py clear-manual --sku=SKU --pais=DE
"""

import argparse
import csv
import json
import os
from datetime import datetime, timezone
from typing import Dict, Optional, Tuple

import requests
from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
FIXED_KEY = "rules:fixed-prices"
SALES_KEY = "rules:sales"
MANUAL_PREFIX = "rules:manual-price:"
COUNTRIES = ("ES", "DE", "FR", "IT")


def _headers() -> dict:
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    return {"apikey": SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}"}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _read(key: str) -> Optional[dict]:
    res = requests.get(f"{SUPABASE_URL}/rest/v1/snapshots", params={"key": f"eq.{key}", "select": "data"}, headers=_headers(), timeout=60)
    res.raise_for_status()
    rows = res.json()
    return rows[0]["data"] if rows else None


def _write(key: str, data: dict) -> None:
    headers = {**_headers(), "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"}
    res = requests.post(f"{SUPABASE_URL}/rest/v1/snapshots?on_conflict=key", headers=headers,
                        json={"key": key, "data": data, "updated_at": data["updatedAt"]}, timeout=60)
    res.raise_for_status()


def parse_time(value: str) -> datetime:
    """ISO 8601 con o sin hora/zona (Python 3.9 no acepta 'Z'); sin zona se toma UTC."""
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def is_active(sale: dict, now: Optional[datetime] = None) -> bool:
    now = now or datetime.now(timezone.utc)
    return parse_time(sale["start"]) <= now < parse_time(sale["end"])


def read_fixed_prices_csv(path: str) -> Dict[str, Dict[str, float]]:
    prices: Dict[str, Dict[str, float]] = {}
    with open(path, newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f, delimiter=";"):
            sku = (row.get("sku") or "").strip()
            country = (row.get("pais") or "ES").strip().upper()
            raw = (row.get("precio") or "").strip().replace(",", ".")
            if sku and country in COUNTRIES and raw:
                prices.setdefault(sku, {})[country] = round(float(raw), 2)
    return prices


def publish_fixed_prices(path: str = "fixed_prices.csv", replace: bool = False) -> int:
    local = read_fixed_prices_csv(path)
    if replace:
        prices = local
    else:
        remote_data = _read(FIXED_KEY)
        if remote_data and remote_data.get("prices"):
            merged = {sku: dict(by_c) for sku, by_c in remote_data.get("prices", {}).items()}
            preserved = sum(1 for sku, by_c in merged.items() for c in by_c if c not in local.get(sku, {}))
            for sku, by_c in local.items():
                merged.setdefault(sku, {}).update(by_c)
            if preserved > 0:
                print(
                    f"⚠️ Supabase tenía {preserved} precio(s) fijo(s) ausente(s) en {path}; "
                    f"se conservan en {FIXED_KEY} para no perderlos (usa --replace para reemplazar por completo)."
                )
            prices = merged
        else:
            prices = local
    _write(FIXED_KEY, {"updatedAt": _now(), "source": os.path.basename(path), "prices": prices})
    return sum(len(v) for v in prices.values())


def check_fixed_prices(path: str = "fixed_prices.csv", allow_additions: bool = False) -> int:
    """Fail closed when the tracked CSV differs from the fixed prices already in Supabase.

    With allow_additions, SKU/country pairs present only in the CSV (new fixed prices) are accepted;
    a pair missing from the CSV or with a different price still fails.
    """
    local = read_fixed_prices_csv(path)
    remote_data = _read(FIXED_KEY)
    if remote_data is None:
        raise RuntimeError(f"No existe {FIXED_KEY} en Supabase; no se publican precios desde un CSV sin comparar.")
    remote = remote_data.get("prices", {})
    mismatches = []
    for sku in sorted(set(local) | set(remote)):
        for country in sorted(set(local.get(sku, {})) | set(remote.get(sku, {}))):
            local_price = local.get(sku, {}).get(country)
            remote_price = remote.get(sku, {}).get(country)
            if allow_additions and remote_price is None and local_price is not None:
                continue
            if local_price is None or remote_price is None or round(float(local_price), 2) != round(float(remote_price), 2):
                mismatches.append((sku, country, local_price, remote_price))
    if mismatches:
        preview = "; ".join(
            f"{sku}/{country}: CSV={csv_price if csv_price is not None else '∅'}, Supabase={db_price if db_price is not None else '∅'}"
            for sku, country, csv_price, db_price in mismatches[:20]
        )
        more = f" (y {len(mismatches) - 20} más)" if len(mismatches) > 20 else ""
        raise RuntimeError(
            f"{len(mismatches)} diferencias entre {path} y {FIXED_KEY}: {preview}{more}. "
            "Se detiene para no revertir precios; concilia y publica el CSV primero."
        )
    return sum(len(v) for v in local.values())


def record_sale(sku: str, country: str, price: float, start: str, end: str) -> None:
    """Guarda (o sustituye) la oferta de un SKU/país y limpia las ya caducadas."""
    data = _read(SALES_KEY) or {"sales": {}}
    now = datetime.now(timezone.utc)
    sales = {
        s: {c: v for c, v in by_country.items() if parse_time(v["end"]) > now}
        for s, by_country in data.get("sales", {}).items()
    }
    sales.setdefault(sku, {})[country] = {"price": round(price, 2), "start": start, "end": end, "recordedAt": now.isoformat()}
    _write(SALES_KEY, {"updatedAt": now.isoformat(), "sales": {s: v for s, v in sales.items() if v}})


def load_manual_prices() -> Dict[str, Dict[str, float]]:
    """Precios puestos a mano en el panel, por SKU y país."""
    prices: Dict[str, Dict[str, float]] = {}
    page = 1000
    offset = 0
    while True:
        res = requests.get(f"{SUPABASE_URL}/rest/v1/snapshots", headers=_headers(), timeout=60,
                           params={"key": f"like.{MANUAL_PREFIX}*", "select": "data", "order": "key", "limit": page, "offset": offset})
        res.raise_for_status()
        rows = res.json()
        for row in rows:
            d = row["data"]
            prices.setdefault(d["sku"], {})[d["country"]] = round(float(d["price"]), 2)
        if len(rows) < page:
            return prices
        offset += page


def clear_manual_price(sku: str, country: str) -> None:
    res = requests.delete(f"{SUPABASE_URL}/rest/v1/snapshots", headers=_headers(), timeout=60,
                          params={"key": f"eq.{MANUAL_PREFIX}{sku}:{country}"})
    res.raise_for_status()


def load_overrides() -> Tuple[Dict[str, Dict[str, float]], Dict[str, Dict[str, dict]]]:
    """(precios fijos con los del panel encima, ofertas vigentes) por SKU y país."""
    fixed: Dict[str, Dict[str, float]] = {}
    sales: Dict[str, Dict[str, dict]] = {}
    data = _read(FIXED_KEY)
    if data:
        fixed = data.get("prices", {})
    for sku, by_country in load_manual_prices().items():
        fixed[sku] = {**fixed.get(sku, {}), **by_country}
    data = _read(SALES_KEY)
    if data:
        for sku, by_country in data.get("sales", {}).items():
            active = {c: v for c, v in by_country.items() if is_active(v)}
            if active:
                sales[sku] = active
    return fixed, sales


def main():
    parser = argparse.ArgumentParser(description="Precios fijos y ofertas compartidos con el feed diario de stock.")
    parser.add_argument("command", choices=["publish-fixed", "check-fixed", "show", "clear-manual"])
    parser.add_argument("--csv", default="fixed_prices.csv")
    parser.add_argument("--sku")
    parser.add_argument("--pais")
    parser.add_argument("--allow-additions", action="store_true",
                        help="check-fixed: acepta filas nuevas del CSV que aún no están en Supabase")
    parser.add_argument("--replace", action="store_true",
                        help="publish-fixed: reemplaza por completo rules:fixed-prices con el CSV (por defecto fusiona para no perder filas de otras ramas)")
    args = parser.parse_args()
    if args.command == "clear-manual":
        if not args.sku or not args.pais:
            parser.error("clear-manual necesita --sku y --pais")
        clear_manual_price(args.sku, args.pais.upper())
        print(f"🗑️ Precio del panel de {args.sku} ({args.pais.upper()}) borrado.")
    elif args.command == "publish-fixed":
        n = publish_fixed_prices(args.csv, replace=args.replace)
        print(f"☁️ {n} precios fijos publicados en Supabase ({FIXED_KEY}).")
    elif args.command == "check-fixed":
        n = check_fixed_prices(args.csv, allow_additions=args.allow_additions)
        print(f"✅ Los {n} precios fijos de {args.csv} coinciden con Supabase ({FIXED_KEY}).")
    else:
        fixed, sales = load_overrides()
        print(json.dumps({"fixed": fixed, "activeSales": sales}, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()

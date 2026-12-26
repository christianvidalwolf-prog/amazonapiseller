#!/usr/bin/env python3
"""
Stock, precio y SKU para ofertas Cdiscount a partir de todas las fuentes locales.

STOCK (primera fuente con cantidad > 0, tope MAX_QUANTITY):
  1. cdisc precio YYYYMMDD.xlsx (fichero diario Cdiscount)
  2. ~/Stock/Stock Web.csv (stock de la tienda web)
  3. ~/Stock/STOCK AMZ.txt (stock FBM del feed diario de Amazon)
  Los SKU FBA sólo usan cdisc precio: su stock real está en almacenes de Amazon.
  Las fuentes 2 y 3 sólo cuentan si tienen menos de MAX_SOURCE_AGE_HOURS.

PRECIO: Amazon FR -> precio de cdisc precio -> precio ES de STOCK AMZ + FR_PRICE_OFFSET.

SKU de fichas antiguas (referencia HOM/ROC/AUC... + EAN): se casan por EAN con
catalogo_completo.csv, catalogo_amazon_fr.csv y la columna EAN de cdisc precio.
"""

from __future__ import annotations

import csv
import os
import time

import openpyxl

STOCK_DIR = "/Users/christianvidalwolf/Stock"
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STOCK_WEB_FILE = os.path.join(STOCK_DIR, "Stock Web.csv")
STOCK_AMZ_FILE = os.path.join(STOCK_DIR, "STOCK AMZ.txt")
AMAZON_CATALOG_FILES = [os.path.join(BASE_DIR, "catalogo_completo.csv"),
                        os.path.join(BASE_DIR, "catalogo_amazon_fr.csv")]
MAX_SOURCE_AGE_HOURS = 36
MAX_QUANTITY = 99
FR_PRICE_OFFSET = 6.0
VALID_EAN_LENGTHS = {8, 12, 13, 14}

csv.field_size_limit(10 ** 9)


def _fresh(path: str) -> bool:
    return os.path.isfile(path) and (time.time() - os.path.getmtime(path)) / 3600 <= MAX_SOURCE_AGE_HOURS


def _to_int(value) -> int:
    try:
        return int(float(str(value).replace(",", ".")))
    except (TypeError, ValueError):
        return 0


def _to_price(value) -> float:
    try:
        price = round(float(str(value).replace(",", ".")), 2)
    except (TypeError, ValueError):
        return 0.0
    return price if price > 0 else 0.0


def is_fba_sku(sku: str) -> bool:
    return sku.upper().endswith("FBA")


def read_cdisc_file(path: str) -> dict:
    """{sku: {"stock", "price", "ean"}} del fichero cdisc precio."""
    rows = {}
    if not path or not os.path.isfile(path):
        return rows
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        for row in wb.active.iter_rows(min_row=5, values_only=True):
            if not row or not row[0] or len(row) < 4:
                continue
            sku = str(row[0]).strip()
            rows[sku] = {"stock": _to_int(row[2]), "price": _to_price(row[3]),
                         "ean": str(row[1] or "").strip()}
    finally:
        wb.close()
    return rows


def read_stock_web(path: str = STOCK_WEB_FILE) -> dict:
    stock = {}
    if not _fresh(path):
        return stock
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            parts = line.strip().split(";")
            if len(parts) >= 2 and parts[0].strip():
                stock[parts[0].strip()] = _to_int(parts[1])
    return stock


def read_stock_amz(path: str = STOCK_AMZ_FILE) -> dict:
    """{sku: {"stock", "price"}} del feed FBM (col 0 SKU, col 2 cantidad, col 6 precio ES)."""
    rows = {}
    if not _fresh(path):
        return rows
    with open(path, encoding="utf-8", errors="replace", newline="") as f:
        for row in csv.reader(f, delimiter="\t"):
            if len(row) > 6 and row[0].strip() and not row[0].startswith("settings="):
                rows[row[0].strip()] = {"stock": _to_int(row[2]), "price": _to_price(row[6])}
    return rows


def combine_stock(cdisc: dict, web: dict, amz: dict) -> dict:
    """Primera fuente con cantidad > 0; los FBA sólo toman la cantidad de cdisc precio."""
    combined = {}
    for sku in set(cdisc) | set(web) | set(amz):
        candidates = [cdisc.get(sku, {}).get("stock", 0)]
        if not is_fba_sku(sku):
            candidates += [web.get(sku, 0), amz.get(sku, {}).get("stock", 0)]
        quantity = next((q for q in candidates if q > 0), 0)
        combined[sku] = min(quantity, MAX_QUANTITY)
    return combined


def load_combined_stock(cdisc_path: str) -> dict:
    """Stock físico por SKU para Cdiscount combinando las tres fuentes."""
    cdisc = read_cdisc_file(cdisc_path)
    combined = combine_stock(cdisc, read_stock_web(), read_stock_amz())
    positives = sum(1 for q in combined.values() if q > 0)
    from_cdisc = sum(1 for r in cdisc.values() if r["stock"] > 0)
    print(f"   Stock combinado Cdiscount: {positives} SKU con stock "
          f"({from_cdisc} de cdisc precio, {positives - from_cdisc} de Stock Web / STOCK AMZ)", flush=True)
    return combined


def resolve_price(sku: str, amazon_fr_price: float, cdisc: dict, amz: dict) -> float:
    if amazon_fr_price and amazon_fr_price > 0:
        return round(amazon_fr_price, 2)
    if cdisc.get(sku, {}).get("price"):
        return cdisc[sku]["price"]
    if amz.get(sku, {}).get("price"):
        return round(amz[sku]["price"] + FR_PRICE_OFFSET, 2)
    return 0.0


def _norm_ean(ean: str) -> str:
    ean = str(ean or "").strip()
    if not ean.isdigit() or len(ean) not in VALID_EAN_LENGTHS:
        return ""
    return ean.zfill(13) if len(ean) == 12 else ean


def load_ean_index(cdisc: dict) -> dict:
    """{ean: sku}. Con varios SKU por EAN se prefiere el no FBA."""
    index = {}

    def add(ean, sku):
        ean = _norm_ean(ean)
        if not ean or not sku:
            return
        current = index.get(ean)
        if current is None or (is_fba_sku(current) and not is_fba_sku(sku)):
            index[ean] = sku

    for path in AMAZON_CATALOG_FILES:
        if not os.path.isfile(path):
            continue
        with open(path, encoding="utf-8-sig", errors="replace", newline="") as f:
            for row in csv.DictReader(f, delimiter="\t"):
                add(row.get("product-id"), (row.get("seller-sku") or "").strip())
    for sku, row in cdisc.items():
        add(row.get("ean"), sku)
    return index


def load_sku_identifiers(cdisc_path: str) -> tuple[dict, dict]:
    """({sku: ean}, {sku: asin}) desde catalogo_completo.csv y cdisc precio."""
    sku_to_ean = {}
    for ean, sku in load_ean_index(read_cdisc_file(cdisc_path)).items():
        sku_to_ean.setdefault(sku, ean)
    sku_to_asin = {}
    for path in AMAZON_CATALOG_FILES:
        if not os.path.isfile(path):
            continue
        with open(path, encoding="utf-8-sig", errors="replace", newline="") as f:
            for row in csv.DictReader(f, delimiter="\t"):
                sku = (row.get("seller-sku") or "").strip()
                pid = (row.get("product-id") or "").strip()
                asin = (row.get("asin1") or "").strip() or (pid if pid.startswith("B0") and len(pid) == 10 else "")
                if sku and asin:
                    sku_to_asin.setdefault(sku, asin)
    return sku_to_ean, sku_to_asin


def existing_fiche_offer_rows(product_refs: dict, amazon_rows: dict, cdisc_path: str) -> dict:
    """
    Filas {sku: {sku, ean, title, price, asin}} para fichas Cdiscount ya creadas
    (product_refs: {gtin: referencia del vendedor}) que no están en amazon_rows.
    El EAN de la fila es el GTIN de la ficha para que la oferta se enganche a ella.
    """
    cdisc = read_cdisc_file(cdisc_path)
    amz = read_stock_amz()
    ean_index = load_ean_index(cdisc)
    known = set(amazon_rows)
    rows = {}
    for gtin, ref in product_refs.items():
        sku = ref if ref in cdisc or ref in amz else ean_index.get(_norm_ean(gtin))
        if not sku or sku in known or sku in rows or is_fba_sku(sku):
            continue
        price = resolve_price(sku, 0.0, cdisc, amz)
        if price <= 0:
            continue
        rows[sku] = {"sku": sku, "ean": gtin, "title": "", "price": price, "asin": ""}
    return rows

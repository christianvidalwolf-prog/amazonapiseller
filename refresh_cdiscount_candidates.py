#!/usr/bin/env python3
"""Rebuild the Cdiscount product queue from live catalog/offer state and stock.

Read-only by default. ``--apply`` only updates local queue/progress files; it
does not submit products or offers to Cdiscount.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import tempfile
import time
from datetime import datetime, timedelta

import requests

from cdiscount_client import CdiscountClient
from cdiscount_stock_sources import existing_fiche_offer_rows, load_combined_stock, load_sku_identifiers

BASE_URL = "https://api.octopia-io.net/seller/v2"
PRODUCTS_URL = f"{BASE_URL}/products"
PRODUCTS_FILE = "productos_faltan_en_cdiscount.csv"
OFFER_ONLY_FILE = "cdiscount_offer_only_candidates.csv"
PROGRESS_FILE = "cdiscount_catalog_progress.json"
AMAZON_FILE = "catalogo_amazon_fr.csv"
REPORT_COLUMNS = ["sku", "ean", "title", "price", "stock", "asin"]
MAX_PRODUCT_AGE_HOURS = 24
MAX_STOCK_AGE_HOURS = 36
VALID_EAN_LENGTHS = {8, 12, 13, 14}


def valid_ean(value: str) -> bool:
    value = str(value or "").strip()
    return value.isdigit() and len(value) in VALID_EAN_LENGTHS


def load_amazon_rows(path: str, sku_to_ean: dict | None = None, sku_to_asin: dict | None = None) -> dict:
    """SKU activos de Amazon FR. En FR `product-id` suele ser el ASIN: el EAN y el ASIN
    se completan entonces con `sku_to_ean` / `sku_to_asin` (catálogo ES y cdisc precio)."""
    sku_to_ean, sku_to_asin = sku_to_ean or {}, sku_to_asin or {}
    rows = {}
    with open(path, encoding="utf-8-sig", errors="replace", newline="") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            sku = (row.get("seller-sku") or "").strip()
            product_id = (row.get("product-id") or "").strip()
            ean = product_id if valid_ean(product_id) else sku_to_ean.get(sku, "")
            if not sku or not valid_ean(ean) or (row.get("status") or "").strip().lower() != "active":
                continue
            try:
                price = round(float(row.get("price") or 0), 2)
            except (ValueError, TypeError):
                price = 0
            if price <= 0:
                continue
            rows[sku] = {
                "sku": sku,
                "ean": ean,
                "title": (row.get("item-name") or "").strip(),
                "price": price,
                "asin": (row.get("asin1") or "").strip() or sku_to_asin.get(sku, ""),
            }
    return rows


def load_cdiscount_products(client: CdiscountClient) -> tuple[set, set, set, int, dict]:
    """Return seller SKU refs, all catalog GTINs, marketable GTINs, count and {marketable GTIN: seller ref}."""
    url = f"{PRODUCTS_URL}?limit=100"
    seen_urls = set()
    seller_skus, gtins, marketable_gtins = set(), set(), set()
    refs_by_gtin = {}
    product_count = 0
    while url:
        if url in seen_urls:
            raise RuntimeError("El cursor de /products ha entrado en bucle; se aborta sin modificar archivos.")
        seen_urls.add(url)
        for attempt in range(4):
            response = requests.get(url, headers=client.get_headers(), timeout=30)
            if response.status_code != 429:
                break
            time.sleep(float(response.headers.get("Retry-After", 2 ** attempt)))
        if response.status_code != 200:
            raise RuntimeError(f"GET /products devolvió HTTP {response.status_code}: {response.text[:200]}")
        items = response.json().get("items")
        if not isinstance(items, list):
            raise RuntimeError("Respuesta de /products sin lista items; se aborta.")
        product_count += len(items)
        for product in items:
            gtin = str(product.get("gtin") or "").strip()
            if gtin:
                gtins.add(gtin)
                if product.get("isMarketable") is True:
                    marketable_gtins.add(gtin)
            for seller in product.get("sellers") or []:
                if str(seller.get("reference")) == str(client.seller_id):
                    ref = str(seller.get("productReference") or "").strip()
                    if ref:
                        seller_skus.add(ref)
                        if gtin and product.get("isMarketable") is True:
                            refs_by_gtin[gtin] = ref
        next_link = next((link for link, rel in re.findall(
            r'<([^>]+)>;\s*rel="([^"]+)"', response.headers.get("Link", "")) if rel == "next"), None)
        url = f"https://api.octopia-io.net/seller/v2{next_link}" if next_link else None
        if url:
            time.sleep(0.05)
    if product_count == 0 or not seller_skus:
        raise RuntimeError("El catálogo Cdiscount salió vacío; se aborta para evitar vaciar la cola.")
    return seller_skus, gtins, marketable_gtins, product_count, refs_by_gtin


def migrate_progress(progress: dict, product_skus: set, offers: dict, now: datetime) -> tuple[dict, dict]:
    """Use live catalog evidence; release only legacy pending entries older than 24h."""
    offer_skus = set(offers)
    confirmed = product_skus | offer_skus
    migrated = dict(progress)
    migrated["submitted_skus"] = sorted(confirmed)
    migrated["total_submitted"] = len(confirmed)
    migrated["refused_skus"] = {s: v for s, v in (progress.get("refused_skus") or {}).items() if s not in confirmed}
    migrated["blocked_skus"] = {s: v for s, v in (progress.get("blocked_skus") or {}).items() if s not in confirmed}
    migrated["offer_blocked_skus"] = dict(progress.get("offer_blocked_skus") or {})
    migrated["variant_group_skus"] = sorted(set(progress.get("variant_group_skus") or []) - confirmed)
    migrated["attribute_skus"] = {s: v for s, v in (progress.get("attribute_skus") or {}).items() if s not in confirmed}
    last_product_submission = progress.get("last_product_submission_at")
    last_package_id = progress.get("last_package_id")
    if not last_product_submission and last_package_id:
        latest_package = next((p for p in progress.get("pending_packages") or []
                               if p.get("packageId") == last_package_id), None)
        if latest_package:
            last_product_submission = latest_package.get("submittedAt")
    if last_product_submission:
        migrated["last_product_submission_at"] = last_product_submission

    kept_packages = []
    released = set()
    removed_confirmed = set()
    for package in progress.get("pending_packages") or []:
        submitted_at = package.get("submittedAt")
        try:
            age = now - datetime.fromisoformat(submitted_at) if submitted_at else timedelta(0)
        except (ValueError, TypeError):
            age = timedelta(0)
        remaining = []
        for sku in package.get("skus") or []:
            if sku in confirmed:
                removed_confirmed.add(sku)
            elif age >= timedelta(hours=MAX_PRODUCT_AGE_HOURS):
                released.add(sku)
            else:
                remaining.append(sku)
        if remaining:
            updated = dict(package)
            updated["skus"] = sorted(set(remaining))
            kept_packages.append(updated)
    migrated["pending_packages"] = kept_packages
    migrated["catalog_reconciled_at"] = now.isoformat(timespec="seconds")
    return migrated, {
        "confirmed_skus": len(confirmed),
        "removed_from_pending_as_confirmed": len(removed_confirmed),
        "released_after_24h_without_catalog_record": len(released),
        "pending_packages_remaining": len(kept_packages),
        "pending_skus_remaining": len({s for p in kept_packages for s in p.get("skus", [])}),
    }


def make_candidates(amazon_rows: dict, stock: dict, product_skus: set, product_gtins: set,
                    marketable_gtins: set, offers: dict, progress: dict) -> tuple[list, list, dict]:
    offer_skus = set(offers)
    offer_gtins = {str(v.get("gtin") or "").strip() for v in offers.values() if v.get("gtin")}
    active_offer_skus = {sku for sku, offer in offers.items() if offer.get("state") == "Active"}
    active_offer_gtins = {str(v.get("gtin") or "").strip() for v in offers.values()
                          if v.get("state") == "Active" and v.get("gtin")}
    blocked = set((progress.get("blocked_skus") or {}).keys())
    offer_blocked = set((progress.get("offer_blocked_skus") or {}).keys())
    pending = {s for p in progress.get("pending_packages") or [] for s in p.get("skus") or []}
    candidates, offer_candidates = [], []
    counts = {"amazon_active_valid": len(amazon_rows), "positive_stock": 0, "already_present": 0,
              "offer_only": 0, "blocked": 0, "offer_policy_blocked": 0, "young_pending": 0}
    for sku, row in amazon_rows.items():
        quantity = int(stock.get(sku, 0) or 0)
        if quantity <= 0:
            continue
        counts["positive_stock"] += 1
        if sku in offer_blocked:
            counts["offer_policy_blocked"] += 1
        has_fiche = sku in product_skus or row["ean"] in product_gtins or sku in offer_skus or row["ean"] in offer_gtins
        if has_fiche:
            counts["already_present"] += 1
            if (sku not in active_offer_skus and row["ean"] not in active_offer_gtins
                    and row["ean"] in marketable_gtins and sku not in pending and sku not in offer_blocked):
                candidate = dict(row)
                candidate["stock"] = quantity
                offer_candidates.append(candidate)
            continue
        if sku in blocked or sku in offer_blocked:
            counts["blocked"] += 1
            continue
        if sku in pending:
            counts["young_pending"] += 1
            continue
        candidate = dict(row)
        candidate["stock"] = quantity
        candidates.append(candidate)
    candidates.sort(key=lambda item: (-item["stock"], item["sku"]))
    offer_candidates.sort(key=lambda item: (-item["stock"], item["sku"]))
    counts["ready"] = len(candidates)
    counts["offer_only_ready"] = len(offer_candidates)
    return candidates, offer_candidates, counts


def write_atomic(path: str, writer_fn) -> None:
    directory = os.path.dirname(os.path.abspath(path))
    fd, temp_path = tempfile.mkstemp(prefix=".cdiscount-queue-", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
            writer_fn(f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp_path, path)
    except Exception:
        try:
            os.unlink(temp_path)
        except OSError:
            pass
        raise


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Actualizar CSV y progreso locales (no publica en Cdiscount)")
    parser.add_argument("--if-stock-changed", action="store_true",
                        help="No consultar Cdiscount si el fichero de stock no es más reciente que la última conciliación")
    args = parser.parse_args()
    for path in (AMAZON_FILE, PROGRESS_FILE):
        if not os.path.isfile(path):
            raise SystemExit(f"No existe {path}; no se modifica nada.")
    age_hours = (datetime.now().timestamp() - os.path.getmtime(AMAZON_FILE)) / 3600
    if age_hours > 48:
        raise SystemExit(f"El catálogo Amazon FR tiene {age_hours:.1f} h (>48 h); actualízalo primero.")

    with open(PROGRESS_FILE, encoding="utf-8") as f:
        old_progress = json.load(f)
    from sync_daily_cdiscount_stock import find_latest_stock_file
    stock_path = find_latest_stock_file()
    if not stock_path:
        raise SystemExit("No hay fichero diario de stock Cdiscount; no se modifica nada.")
    stock_mtime = os.path.getmtime(stock_path)
    stock_age_hours = (datetime.now().timestamp() - stock_mtime) / 3600
    if stock_age_hours > MAX_STOCK_AGE_HOURS:
        raise SystemExit(f"El fichero de stock tiene {stock_age_hours:.1f} h (>36 h); no se modifica nada.")
    if args.if_stock_changed and old_progress.get("catalog_reconciled_at"):
        try:
            last_reconciled = datetime.fromisoformat(old_progress["catalog_reconciled_at"]).timestamp()
        except (ValueError, TypeError):
            last_reconciled = 0
        if stock_mtime <= last_reconciled:
            print("Fichero de stock sin cambios desde la última conciliación; se omite la consulta completa a Cdiscount.")
            return 0

    client = CdiscountClient()
    product_skus, product_gtins, marketable_gtins, product_count, refs_by_gtin = load_cdiscount_products(client)
    offers = client.get_existing_offers()
    stock = load_combined_stock(stock_path)
    if not stock or not any(int(qty or 0) > 0 for qty in stock.values()):
        raise SystemExit("El fichero diario no contiene stock positivo; no se modifica nada.")
    amazon_rows = load_amazon_rows(AMAZON_FILE, *load_sku_identifiers(stock_path))
    # Fichas ya creadas en Cdiscount cuyo SKU no está en Amazon FR (p. ej. referencias HOM/ROC + EAN):
    # sólo pueden recibir oferta, nunca una ficha nueva, porque su GTIN ya está en el catálogo.
    extra_rows = existing_fiche_offer_rows(refs_by_gtin, amazon_rows, stock_path)
    amazon_rows = {**amazon_rows, **extra_rows}
    now = datetime.now()
    progress, migration = migrate_progress(old_progress, product_skus, offers, now)
    candidates, offer_candidates, counts = make_candidates(
        amazon_rows, stock, product_skus, product_gtins, marketable_gtins, offers, progress)

    print(f"Catálogo Cdiscount: {product_count} fichas; ofertas actuales: {len(offers)}")
    print(f"Catálogo Amazon FR + fichas existentes casadas por EAN: {len(amazon_rows)} SKU "
          f"({len(extra_rows)} fuera de Amazon FR); stock: {stock_path} + Stock Web + STOCK AMZ")
    print(f"Pendientes: confirmados={migration['removed_from_pending_as_confirmed']}, "
          f"liberados tras 24h sin ficha={migration['released_after_24h_without_catalog_record']}, "
          f"paquetes restantes={migration['pending_packages_remaining']}, "
          f"SKU restantes={migration['pending_skus_remaining']}")
    print(f"Candidatos con stock físico: listos={counts['ready']}, positivos={counts['positive_stock']}, "
          f"ya existentes={counts['already_present']}, bloqueados={counts['blocked']}, "
          f"restricción de oferta={counts['offer_policy_blocked']}, pendiente reciente={counts['young_pending']}, "
          f"fichas existentes sin oferta={counts['offer_only_ready']}")
    print("Nuevas fichas:", ", ".join(f"{r['sku']} (stock {r['stock']})" for r in candidates[:25]) or "ninguna")
    print("Solo oferta:", ", ".join(f"{r['sku']} (stock {r['stock']})" for r in offer_candidates[:25]) or "ninguna")
    if not args.apply:
        print("DRY RUN: no se modificaron archivos ni se enviaron datos a Cdiscount.")
        return 0

    def write_csv(f):
        writer = csv.DictWriter(f, fieldnames=REPORT_COLUMNS, delimiter=";", lineterminator="\n")
        writer.writeheader()
        writer.writerows(candidates)

    def write_json(f):
        json.dump(progress, f, indent=2, ensure_ascii=False)
        f.write("\n")

    write_atomic(PRODUCTS_FILE, write_csv)
    def write_offer_csv(f):
        writer = csv.DictWriter(f, fieldnames=REPORT_COLUMNS, delimiter=";", lineterminator="\n")
        writer.writeheader()
        writer.writerows(offer_candidates)

    write_atomic(OFFER_ONLY_FILE, write_offer_csv)
    write_atomic(PROGRESS_FILE, write_json)
    print(f"Actualizados localmente: {PRODUCTS_FILE} ({len(candidates)} fichas), "
          f"{OFFER_ONLY_FILE} ({len(offer_candidates)} ofertas), {PROGRESS_FILE}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

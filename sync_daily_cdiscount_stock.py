#!/usr/bin/env python3
"""
Sincronización Diaria de Stock y Precios a Cdiscount Marketplace
-----------------------------------------------------------------
REGLA MAESTRA:
- El PRECIO es SIEMPRE el precio oficial de Amazon Francia (catalogo_amazon_fr.csv).
- El STOCK combina cdisc precio, Stock Web y STOCK AMZ (ver cdiscount_stock_sources.py).
- Si un producto de Amazon no está en Dropbox, mantiene su stock de Amazon.
- Envía actualizaciones masivas por paquetes tipo 'Update' a Cdiscount API.
"""

import os
import sys
import glob
import time
import csv
import openpyxl
from datetime import datetime
from cdiscount_client import CdiscountClient
from cdiscount_stock_sources import load_combined_stock
from download_amazon_fr_catalog import download_fr_catalog, OUTPUT_FILE as AMZ_FR_CATALOG_FILE

DROPBOX_DIRS = [
    "/Users/christianvidalwolf/Library/CloudStorage/Dropbox/Christian/Stock",
    "/Users/christianvidalwolf/Library/CloudStorage/Dropbox/Christian/Ficheros Stock",
    # Copia local: launchd puede perder el permiso de macOS sobre CloudStorage (Operation not permitted)
    "/Users/christianvidalwolf/Stock",
]

def log(msg: str):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] {msg}", flush=True)

def ensure_amazon_fr_catalog():
    """Garantiza que tengamos el catálogo oficial de Amazon Francia actualizado."""
    if not os.path.exists(AMZ_FR_CATALOG_FILE):
        log("📥 Catálogo de Amazon FR no encontrado localmente. Descargando vía SP-API...")
        download_fr_catalog()
    else:
        # Si tiene más de 24 horas, se puede refrescar
        mtime = os.path.getmtime(AMZ_FR_CATALOG_FILE)
        age_hours = (time.time() - mtime) / 3600
        if age_hours > 24:
            log(f"🔄 Catálogo de Amazon FR tiene {age_hours:.1f} horas. Refrescando desde SP-API...")
            try:
                download_fr_catalog()
            except Exception as e:
                log(f"⚠️ No se pudo refrescar catálogo de Amazon FR ({e}). Usando versión local.")

def load_amazon_fr_prices() -> dict:
    """Carga los precios oficiales de Amazon Francia por SKU."""
    ensure_amazon_fr_catalog()
    log(f"📖 Cargando precios oficiales de Amazon FR desde: {AMZ_FR_CATALOG_FILE}")
    prices = {}
    if not os.path.exists(AMZ_FR_CATALOG_FILE):
        log(f"❌ Error: No se encontró {AMZ_FR_CATALOG_FILE}")
        return prices

    with open(AMZ_FR_CATALOG_FILE, mode="r", encoding="utf-8-sig", errors="replace") as f:
        reader = csv.DictReader(f, delimiter="\t")
        for row in reader:
            sku = row.get("seller-sku", "").strip()
            if not sku:
                continue

            price_str = row.get("price", "").strip()
            qty_str = row.get("quantity", "").strip()

            try:
                price = round(float(price_str), 2) if price_str else 0.0
            except ValueError:
                price = 0.0

            try:
                stock = int(qty_str) if qty_str else 0
            except ValueError:
                stock = 0

            if price > 0:
                prices[sku] = {
                    "sku": sku,
                    "price": price,
                    "stock": stock,
                    "title": row.get("item-name", "").strip(),
                    "ean": row.get("product-id", "").strip()
                }

    log(f"   Total de referencias con precio oficial en Amazon FR: {len(prices)}")
    return prices

def find_latest_stock_file() -> str:
    """Encuentra el fichero cdisc precio *.xlsx más reciente en Dropbox."""
    candidates = []
    for d in DROPBOX_DIRS:
        if os.path.exists(d):
            found = glob.glob(os.path.join(d, "cdisc precio *.xlsx"))
            found += glob.glob(os.path.join(d, "*cdisc*.xlsx"))
            candidates.extend(found)

    if not candidates:
        return None

    candidates.sort(key=os.path.getmtime, reverse=True)
    return candidates[0]

def load_dropbox_stock(file_path: str) -> dict:
    """Lee el stock del fichero de Dropbox."""
    log(f"📖 Leyendo fichero de stock diario: {file_path}")
    wb = openpyxl.load_workbook(file_path, data_only=True)
    sheet = wb.active

    stock_map = {}
    sku_col, stock_col = None, None

    for row_idx, row in enumerate(sheet.iter_rows(values_only=True)):
        row_str = [str(c).lower() if c is not None else "" for c in row]
        for col_idx, cell in enumerate(row_str):
            if "votre référence" in cell or "your reference" in cell or "référence" in cell:
                sku_col = col_idx
            elif "stock" in cell:
                stock_col = col_idx

        if sku_col is not None and stock_col is not None:
            header_row = row_idx
            break

    if sku_col is None or stock_col is None:
        sku_col, stock_col = 0, 2
        header_row = 3

    for row in sheet.iter_rows(min_row=header_row + 2, values_only=True):
        if not row or len(row) <= max(sku_col, stock_col):
            continue

        raw_sku = row[sku_col]
        raw_stock = row[stock_col]

        if not raw_sku:
            continue

        sku = str(raw_sku).strip()
        try:
            stock = int(raw_stock) if raw_stock is not None else 0
        except (ValueError, TypeError):
            stock = 0

        stock_map[sku] = stock

    log(f"   Total referencias con stock leídas de Dropbox: {len(stock_map)}")
    return stock_map

def run_daily_sync():
    log("=" * 70)
    log(" INICIANDO SINCRONIZACIÓN DIARIA (PRECIO OFICIAL AMAZON FR -> CDISCOUNT)")
    log("=" * 70)

    # 1. Cargar precios oficiales de Amazon FR
    amz_catalog = load_amazon_fr_prices()
    if not amz_catalog:
        log("❌ No se pudieron cargar los precios de Amazon FR.")
        return

    # 2. Cargar stock diario de Dropbox
    latest_file = find_latest_stock_file()
    dropbox_stock = {}
    if latest_file:
        log(f"📖 Stock combinado (cdisc precio + Stock Web + STOCK AMZ) con: {latest_file}")
        dropbox_stock = load_combined_stock(latest_file)
    else:
        log("⚠️ No se encontró archivo de Dropbox. Se usará el stock de Amazon.")

    # 3. Consolidar: PRECIO SIEMPRE DE AMAZON FR, Stock combinado (o Amazon)
    items_to_sync = []
    for sku, amz_info in amz_catalog.items():
        price = amz_info["price"]
        # Stock: si está en las fuentes locales, usarlas; si no, usar stock de Amazon
        stock = dropbox_stock.get(sku, amz_info["stock"])

        items_to_sync.append({
            "sku": sku,
            "price": price,
            "stock": stock
        })

    # 4. Ofertas Cdiscount fuera de Amazon FR: mantienen su precio y sólo se actualiza el stock.
    if latest_file:
        for sku, offer in CdiscountClient().get_existing_offers().items():
            if sku in amz_catalog or not offer.get("price"):
                continue
            items_to_sync.append({"sku": sku, "price": offer["price"], "stock": dropbox_stock.get(sku, 0)})

    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="Simular sin enviar a Cdiscount")
    parser.add_argument("--limit", type=int, default=None, help="Límite de productos a enviar")
    args = parser.parse_args()

    if args.dry_run:
        log("\n🔍 MODO DRY-RUN: Precios oficiales de Amazon FR listos:")
        for item in items_to_sync[:10]:
            log(f" - SKU: {item['sku']} | Precio Oficial Amazon FR: {item['price']}€ | Stock: {item['stock']}")
        log(f"Total productos preparados con precio oficial: {len(items_to_sync)}")
        return

    cdiscount = CdiscountClient()
    if args.limit:
        items_to_sync = items_to_sync[:args.limit]

    batch_size = 1000
    total_batches = (len(items_to_sync) + batch_size - 1) // batch_size
    log(f"\n🚀 Enviando {len(items_to_sync)} ofertas a Cdiscount con precio oficial en {total_batches} paquetes...")

    success_batches = 0
    for i in range(0, len(items_to_sync), batch_size):
        chunk = items_to_sync[i:i + batch_size]
        batch_num = (i // batch_size) + 1

        log(f"📦 [Paquete {batch_num}/{total_batches}] Actualizando {len(chunk)} ofertas...")
        try:
            pkg_id = cdiscount.create_offer_package(package_type="Update")

            payload = []
            for item in chunk:
                payload.append({
                    "sellerExternalReference": item["sku"],
                    "price": {
                        "price": round(float(item["price"]), 2),
                        "currencyCode": "EUR",
                        "taxes": [
                            {"code": "vat", "type": "Rate", "value": 0.2}
                        ]
                    },
                    "quantity": int(item["stock"])
                })

            url_req = f"https://api.octopia-io.net/seller/v2/offer-packages/{pkg_id}/offer-requests"
            headers = cdiscount.get_headers()
            import requests
            r_req = requests.post(url_req, headers=headers, json=payload, timeout=40)
            if r_req.status_code not in [200, 201, 202, 204]:
                log(f"   ❌ Error subiendo lote {batch_num}: {r_req.status_code}")
                continue

            url_patch = f"https://api.octopia-io.net/seller/v2/offer-packages/{pkg_id}"
            r_patch = requests.patch(url_patch, headers=headers, json={"State": "Ready"}, timeout=20)
            if r_patch.status_code in [200, 204]:
                log(f"   ✅ Paquete {pkg_id} enviado y en proceso ({len(chunk)} ofertas)")
                success_batches += 1

            time.sleep(2)
        except Exception as e:
            log(f"   ❌ Excepción en lote {batch_num}: {e}")
            time.sleep(5)

    log("\n" + "=" * 70)
    log(f" SINCRONIZACIÓN FINALIZADA CON PRECIOS OFICIALES DE AMAZON FR:")
    log(f"  - Paquetes completados: {success_batches}/{total_batches}")
    log(f"  - Ofertas actualizadas: {len(items_to_sync)}")
    log("=" * 70)

if __name__ == "__main__":
    run_daily_sync()

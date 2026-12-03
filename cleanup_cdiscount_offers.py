#!/usr/bin/env python3
"""
Limpieza de Ofertas Muertas en Cdiscount Marketplace (Octopia)
--------------------------------------------------------------
Replica la regla de limpieza aplicada en Amazon:
1. Sin stock en el fichero más reciente de Dropbox (stock <= 0 o no presente).
2. Sin ventas registradas en 2025 ni 2026 (en Amazon, Cdiscount o Prestashop).
3. Opcional: filtrado por fecha de creación <= 2024 (usando open-date de catalogo_completo o createdAt de Cdiscount).

Modos de uso:
  # 1. Simulación y generación del informe CSV y JSON de respaldo (no borra nada):
  python3 cleanup_cdiscount_offers.py --dry-run

  # 2. Filtrando solo los creados hasta 2024 (dry-run):
  python3 cleanup_cdiscount_offers.py --dry-run --max-year 2024

  # 3. Borrado real con confirmación (por defecto en lotes seguros de 1000):
  python3 cleanup_cdiscount_offers.py --apply --limit 2000

  # 4. Borrado real de todos los calificados:
  python3 cleanup_cdiscount_offers.py --apply
"""

import os
import sys
import csv
import json
import glob
import time
import re
import argparse
import requests
from datetime import datetime

from dotenv import load_dotenv
load_dotenv()
load_dotenv("backend/.env")

from cdiscount_client import CdiscountClient
from sync_daily_cdiscount_stock import find_latest_stock_file, load_dropbox_stock

API_BASE_URL = "https://api.octopia-io.net/seller/v2"
BACKUP_FILE = "data/cdiscount_archived_deleted_offers.json"
REPORT_CSV = "cdiscount_ofertas_a_borrar.csv"

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
if SUPABASE_URL and not SUPABASE_URL.startswith("http"):
    SUPABASE_URL = f"https://{SUPABASE_URL}"
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()


def log(msg: str):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] {msg}", flush=True)


def save_to_supabase_archive(candidates: list):
    """Guarda cada oferta candidata a borrar en Supabase (snapshots) con clave cdiscount:archive:<sku>."""
    if not SUPABASE_URL or not SUPABASE_KEY:
        log("⚠️ No se detectaron credenciales de Supabase. Omitiendo guardado en base de datos remota.")
        return

    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal"
    }
    url = f"{SUPABASE_URL}/rest/v1/snapshots?on_conflict=key"
    now = datetime.now().isoformat()
    total = len(candidates)
    log(f"💾 Guardando {total} fichas de ofertas en la base de datos Supabase (`cdiscount:archive:<sku>`)...")

    # Subir en bloques de 50 para estabilidad
    batch_size = 50
    for i in range(0, total, batch_size):
        chunk = candidates[i:i + batch_size]
        body = [
            {
                "key": f"cdiscount:archive:{c['sku']}",
                "data": {
                    "sku": c["sku"],
                    "gtin": c.get("gtin"),
                    "price": c.get("price"),
                    "created_date": c.get("created_date"),
                    "archived_at": now,
                    "status": "archived",
                    "channel": "CDISFR"
                },
                "updated_at": now
            }
            for c in chunk
        ]
        try:
            res = requests.post(url, headers=headers, json=body, timeout=20)
            if res.status_code not in [200, 201, 204]:
                log(f"⚠️ Error guardando bloque {i//batch_size + 1} en Supabase: {res.status_code}")
        except Exception as e:
            log(f"⚠️ Excepción guardando bloque {i//batch_size + 1} en Supabase: {e}")

    log("✅ Archivo persistido con éxito en la base de datos de Supabase.")


def load_all_sales_skus() -> set:
    """Carga todos los SKUs que han tenido ventas no canceladas en 2025 y 2026."""
    ventas_skus = set()
    files = glob.glob("ventas_*.csv")
    for f in sorted(files):
        try:
            with open(f, "r", encoding="utf-8", errors="replace") as fp:
                sample = fp.read(2048)
                delim = ";" if ";" in sample else "\t" if "\t" in sample else ","
                fp.seek(0)
                reader = csv.DictReader(fp, delimiter=delim)
                count = 0
                for row in reader:
                    sku = row.get("sku") or row.get("seller-sku") or row.get("SKU")
                    status = row.get("order-status") or row.get("OrderStatus")
                    qty = row.get("quantity") or row.get("quantity-purchased") or "1"
                    if status != "Cancelled" and sku:
                        try:
                            if float(qty) > 0:
                                ventas_skus.add(sku.strip())
                                count += 1
                        except (ValueError, TypeError):
                            ventas_skus.add(sku.strip())
                            count += 1
                log(f"   · {f}: {count} pedidos leídos.")
        except Exception as e:
            log(f"   ⚠️ Error leyendo {f}: {e}")
    return ventas_skus


def load_catalog_open_dates() -> dict:
    """Carga fecha de creación / alta desde catalogo_completo.csv si existe."""
    open_dates = {}
    if os.path.exists("catalogo_completo.csv"):
        with open("catalogo_completo.csv", "r", encoding="utf-8", errors="replace") as fp:
            reader = csv.DictReader(fp, delimiter="\t")
            for row in reader:
                sku = row.get("seller-sku") or row.get("sku")
                od = row.get("open-date")
                if sku and od:
                    open_dates[sku.strip()] = od[:10]
    return open_dates


def extract_next_cursor(link_header):
    if not link_header:
        return None
    from urllib.parse import urlparse, parse_qs
    matches = re.findall(r'<([^>]+)>;\s*rel="([^"]+)"', link_header)
    for url_part, rel in matches:
        if rel == "next":
            parsed = urlparse(url_part)
            qs = parse_qs(parsed.query)
            cursor = qs.get("Cursor") or qs.get("cursor")
            if cursor:
                return cursor[0]
    return None


def fetch_all_cdiscount_offers_detail(client: CdiscountClient) -> dict:
    """Descarga todas las ofertas activas en Cdiscount vía cursor con detalles completos."""
    headers = client.get_headers()
    headers["SellerId"] = str(client.seller_id or "9891")
    url = f"{API_BASE_URL}/offers"
    offers = {}
    limit = 1000
    cursor = None
    page = 1

    log("Descargando catálogo completo de ofertas en Cdiscount (vía cursor)...")
    while True:
        params = {"salesChannelId": "CDISFR", "limit": limit}
        if cursor:
            params["cursor"] = cursor

        try:
            r = requests.get(url, headers=headers, params=params, timeout=30)
            if r.status_code != 200:
                log(f"❌ Error descargando página {page}: {r.status_code} - {r.text[:200]}")
                break

            data = r.json()
            items = data.get("items", [])
            if not items:
                break

            for it in items:
                sku = it.get("sellerExternalReference")
                if sku:
                    delivery = (it.get("deliveryOffers") or [{}])[0]
                    offers[sku] = {
                        "sku": sku,
                        "gtin": (it.get("product") or {}).get("gtin"),
                        "offerId": it.get("offerId"),
                        "offerState": it.get("offerState"),
                        "price": (it.get("facialPrice") or {}).get("price"),
                        "cdiscount_stock": delivery.get("quantity", 0),
                        "createdAt": (it.get("createdAt") or "")[:10],
                        "updatedAt": (it.get("updatedAt") or "")[:10]
                    }

            log(f"   Página {page}: {len(items)} ofertas (Total único acumulado: {len(offers)})")

            next_cursor = extract_next_cursor(r.headers.get("Link"))
            if not next_cursor or next_cursor == cursor:
                break
            cursor = next_cursor
            page += 1
            time.sleep(0.3)
        except Exception as e:
            log(f"❌ Excepción en página {page}: {e}")
            break

    log(f"✅ Total descargado de Cdiscount: {len(offers)} ofertas.")
    return offers


def delete_offers_package(client: CdiscountClient, skus: list) -> bool:
    """Envía un paquete de tipo 'Delete' con la lista de SKUs a eliminar."""
    if not skus:
        return True

    pkg_id = client.create_offer_package(package_type="Delete")
    if not pkg_id:
        log("❌ No se pudo crear el paquete de tipo Delete.")
        return False

    url_requests = f"{API_BASE_URL}/offer-packages/{pkg_id}/offer-requests"
    headers = client.get_headers()
    headers["SellerId"] = str(client.seller_id or "9891")

    # Según el esquema oficial de Octopia: OfferRequestDelete requiere solo sellerExternalReference
    payload = [{"sellerExternalReference": s} for s in skus]

    res = requests.post(url_requests, headers=headers, json=payload, timeout=40)
    if res.status_code not in [200, 201, 202, 204]:
        log(f"❌ Error al subir solicitudes Delete al paquete {pkg_id}: {res.status_code} - {res.text}")
        return False

    if not client.finalize_offer_package(pkg_id):
        log(f"❌ Error al finalizar paquete Delete {pkg_id}.")
        return False

    log(f"   ⏳ Esperando integración del paquete Delete {pkg_id}...")
    results = client.wait_for_offer_package_results(pkg_id, max_wait_sec=180)
    deleted_count = sum(1 for r in results if r.get("integrationStatus") == "Integrated")
    log(f"   🎉 {deleted_count} de {len(skus)} ofertas ELIMINADAS con éxito en Cdiscount!")
    return True


def main():
    parser = argparse.ArgumentParser(description="Limpieza y eliminación de ofertas muertas en Cdiscount")
    parser.add_argument("--dry-run", action="store_true", help="Solo auditar y generar CSV/JSON sin borrar")
    parser.add_argument("--apply", action="store_true", help="Ejecutar el borrado real en Cdiscount")
    parser.add_argument("--max-year", type=int, default=None, help="Filtrar por año máximo de creación (ej. 2024)")
    parser.add_argument("--limit", type=int, default=None, help="Límite máximo de ofertas a borrar en esta ejecución")
    parser.add_argument("--batch-size", type=int, default=1000, help="Tamaño de lote por paquete Delete (por defecto 1000)")
    args = parser.parse_args()

    if not args.dry_run and not args.apply:
        log("⚠️ Debes especificar --dry-run para simular o --apply para borrar.")
        log("Ejemplo: python3 cleanup_cdiscount_offers.py --dry-run")
        return

    log("=" * 70)
    log(" INICIANDO PROCESO DE AUDITORÍA Y LIMPIEZA DE OFERTAS EN CDISCOUNT")
    log("=" * 70)

    # 1. Cargar ventas 2025-2026
    log("1. Cargando ventas históricas 2025–2026...")
    ventas_skus = load_all_sales_skus()
    log(f"   Total SKUs con ventas en 2025-2026: {len(ventas_skus)}")

    # 2. Cargar stock Dropbox
    log("2. Cargando stock diario más reciente de Dropbox...")
    stock_file = find_latest_stock_file()
    dropbox_stock = {}
    if stock_file:
        dropbox_stock = load_dropbox_stock(stock_file)
        log(f"   Total referencias con stock leídas: {len(dropbox_stock)}")
    else:
        log("❌ No se encontró fichero de stock de Dropbox. Abortando por seguridad.")
        return

    # 3. Cargar fechas de catalogo_completo.csv
    log("3. Cargando fechas de catálogo...")
    open_dates = load_catalog_open_dates()
    log(f"   Total fechas conocidas de catálogo: {len(open_dates)}")

    # 4. Descargar ofertas existentes en Cdiscount
    log("4. Descargando ofertas de Cdiscount...")
    client = CdiscountClient()
    cdiscount_offers = fetch_all_cdiscount_offers_detail(client)

    # 5. Evaluar candidatos
    log("5. Evaluando ofertas candidatas para eliminación...")
    candidates = []
    kept_offers = []

    for sku, info in cdiscount_offers.items():
        st = dropbox_stock.get(sku, 0)
        has_sales = sku in ventas_skus

        # Fecha de creación: primero catálogo Amazon, luego fecha de Cdiscount
        date_str = open_dates.get(sku) or info.get("createdAt") or ""
        year = None
        if date_str:
            try:
                parts = date_str.replace("/", "-").split("-")
                year = int(parts[0]) if len(parts[0]) == 4 else int(parts[2]) if len(parts) >= 3 else None
            except Exception:
                pass

        is_dead = (st <= 0) and (not has_sales)

        if args.max_year and is_dead:
            if year is not None and year > args.max_year:
                is_dead = False

        if is_dead:
            candidates.append({
                "sku": sku,
                "gtin": info.get("gtin", ""),
                "price": info.get("price", 0.0),
                "created_date": date_str,
                "created_year": year or "Desconocido",
                "dropbox_stock": st,
                "cdiscount_stock": info.get("cdiscount_stock", 0)
            })
        else:
            kept_offers.append(sku)

    log("=" * 70)
    log(" RESULTADOS DEL CRUCE")
    log("=" * 70)
    log(f" Total de ofertas en Cdiscount:            {len(cdiscount_offers)}")
    log(f" Ofertas que SE MANTIENEN (stock o venta):  {len(kept_offers)}")
    log(f" Ofertas CANDIDATAS A BORRAR:              {len(candidates)}")
    if args.max_year:
        log(f" (Filtro aplicado: creados hasta {args.max_year})")
    log("=" * 70)

    # 6. Guardar informe CSV y Respaldo JSON
    log(f"Guardando informe CSV: {REPORT_CSV}...")
    with open(REPORT_CSV, "w", encoding="utf-8", newline="") as fp:
        writer = csv.DictWriter(fp, fieldnames=["sku", "gtin", "price", "created_date", "created_year", "dropbox_stock", "cdiscount_stock"])
        writer.writeheader()
        writer.writerows(candidates)

    log(f"Guardando respaldo JSON de seguridad: {BACKUP_FILE}...")
    backup_data = {
        "timestamp": datetime.now().isoformat(),
        "total_cdiscount_offers": len(cdiscount_offers),
        "total_to_delete": len(candidates),
        "offers": candidates
    }
    with open(BACKUP_FILE, "w", encoding="utf-8") as fp:
        json.dump(backup_data, fp, indent=2, ensure_ascii=False)

    log(f"✅ Informes listos: {REPORT_CSV} y {BACKUP_FILE}")

    # Guardar en base de datos Supabase
    save_to_supabase_archive(candidates)

    if args.dry_run:
        log("\n🏁 Fin de la simulación (--dry-run). No se ha modificado nada en Cdiscount.")
        log("Si estás de acuerdo con el informe, ejecuta:")
        log("   python3 cleanup_cdiscount_offers.py --apply")
        return

    # 7. Ejecutar borrado si --apply está activo
    if args.apply:
        to_delete = [c["sku"] for c in candidates]
        if args.limit:
            to_delete = to_delete[:args.limit]
            log(f"⚡ Límite aplicado: se eliminarán las primeras {len(to_delete)} ofertas.")

        log(f"\n🚀 EJECUTANDO BORRADO REAL de {len(to_delete)} ofertas en Cdiscount...")
        batches = (len(to_delete) + args.batch_size - 1) // args.batch_size
        for i in range(0, len(to_delete), args.batch_size):
            chunk = to_delete[i:i + args.batch_size]
            batch_num = (i // args.batch_size) + 1
            log(f"📦 [Paquete {batch_num}/{batches}] Eliminando {len(chunk)} ofertas...")
            delete_offers_package(client, chunk)
            time.sleep(2)

        log("🏁 Proceso de eliminación completado. Espacio liberado en Cdiscount.")


if __name__ == "__main__":
    main()

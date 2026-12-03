#!/usr/bin/env python3
"""
Pipeline de Sincronización Autónoma de Catálogo Amazon FR -> Cdiscount Marketplace
-----------------------------------------------------------------------------------
- Procesa en bloques progresivos de 100 productos.
- Guarda el estado en 'cdiscount_sync_state.json' para evitar reprocesar lo ya enviado.
- Para ofertas con EAN conocido se activan al instante.
- Para EANs nuevos, consulta los datos en FR y sube las fichas técnicas.
"""

import os
import sys
import time
import json
import argparse
from datetime import datetime
from cdiscount_client import CdiscountClient
from amazon_fr_catalog import AmazonFRCatalog

STATE_FILE = "data/cdiscount_sync_state.json"
AMZ_CACHE_FILE = "amz_fr_catalog_cache.json"

def log(msg: str):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] {msg}", flush=True)

def load_state() -> dict:
    if os.path.exists(STATE_FILE):
        try:
            with open(STATE_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"processed_skus": [], "products_created": [], "last_run": None}

def save_state(state: dict):
    state["last_run"] = datetime.now().isoformat()
    with open(STATE_FILE, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2, ensure_ascii=False)

def load_amz_cache() -> dict:
    if os.path.exists(AMZ_CACHE_FILE):
        try:
            with open(AMZ_CACHE_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}

def save_amz_cache(cache: dict):
    with open(AMZ_CACHE_FILE, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False)

def run_sync(limit: int = None, batch_size: int = 100):
    log("=" * 70)
    log(" INICIANDO PIPELINE DE SINCRONIZACIÓN AUTÓNOMO (AMAZON FR -> CDISCOUNT)")
    log("=" * 70)

    cdiscount = CdiscountClient()
    amazon_cat = AmazonFRCatalog()
    state = load_state()
    amz_cache = load_amz_cache()

    processed_skus = set(state.get("processed_skus", []))
    log(f"📌 SKUs procesados en ejecuciones anteriores: {len(processed_skus)}")

    missing_products = amazon_cat.get_missing_products_from_csv()
    if not missing_products:
        log("❌ No se encontraron productos en productos_faltan_en_cdiscount.csv")
        return

    # Filtrar los que ya se enviaron
    pending_products = [p for p in missing_products if p["sku"] not in processed_skus]
    log(f"📋 Total productos pendientes por sincronizar: {len(pending_products)}")

    if not pending_products:
        log("🎉 ¡Todo el catálogo ya ha sido procesado y enviado a Cdiscount!")
        return

    if limit:
        to_process = pending_products[:limit]
    else:
        to_process = pending_products

    log(f"🚀 Procesando lote actual de: {len(to_process)} productos en bloques de {batch_size}...")

    total_integrated = 0
    total_created_products = 0

    for i in range(0, len(to_process), batch_size):
        chunk = to_process[i:i + batch_size]
        chunk_num = (i // batch_size) + 1
        total_chunks = (len(to_process) + batch_size - 1) // batch_size

        log(f"\n📦 [Bloque {chunk_num}/{total_chunks}] Enviando {len(chunk)} ofertas a Cdiscount...")

        try:
            # 1. Crear Paquete de Ofertas
            pkg_id = cdiscount.create_offer_package(package_type="Upsert")
            log(f"   Paquete ID: {pkg_id}")

            # 2. Subir ofertas
            if not cdiscount.upload_offer_requests(pkg_id, chunk):
                log("   ❌ Error al subir ofertas. Saltando bloque...")
                continue

            # 3. Finalizar paquete (Ready)
            if not cdiscount.finalize_offer_package(pkg_id):
                log("   ❌ Error al marcar paquete como Ready.")
                continue

            log("   ⏳ Ofertas en proceso. Esperando resultado de Cdiscount...")
            results = cdiscount.wait_for_offer_package_results(pkg_id, max_wait_sec=180)

            chunk_by_sku = {p["sku"]: p for p in chunk}
            needs_product_creation = []

            for item in results:
                sku = item.get("sellerExternalReference")
                status = item.get("integrationStatus")
                res_list = item.get("results", [])

                if status == "Integrated":
                    total_integrated += 1
                elif status == "Rejected":
                    is_missing_ean = any(r.get("resultCode") == "1324" or "does not exist" in r.get("message", "") for r in res_list)
                    if is_missing_ean and sku in chunk_by_sku:
                        needs_product_creation.append(chunk_by_sku[sku])

            log(f"   📊 Resultado del bloque: {len(results) - len(needs_product_creation)} ofertas integradas | {len(needs_product_creation)} necesitan ficha técnica.")

            # 4. Crear fichas técnicas para los EANs nuevos
            if needs_product_creation:
                log(f"   🛠 Obteniendo detalles de Amazon FR para {len(needs_product_creation)} productos...")
                prods_payload = []
                for p in needs_product_creation:
                    asin = p.get("asin")
                    if asin in amz_cache:
                        amz_data = amz_cache[asin]
                    else:
                        amz_data = amazon_cat.fetch_product_details(asin)
                        if amz_data:
                            amz_cache[asin] = amz_data
                        time.sleep(0.3)

                    title = amz_data.get("title") if amz_data else p.get("title")
                    brand = amz_data.get("brand") if amz_data else "Generic"
                    image = amz_data.get("image") if amz_data else None

                    item_dict = {
                        "gtin": p["ean"],
                        "sellerProductReference": p["sku"],
                        "title": title[:132] if title else p["title"][:132],
                        "brand": brand,
                        "description": title or p["title"],
                    }
                    if image:
                        item_dict["sellerPictureUrls"] = [{"index": 1, "url": image}]

                    prods_payload.append(item_dict)

                save_amz_cache(amz_cache)

                if prods_payload:
                    log(f"   📤 Enviando {len(prods_payload)} fichas de producto a Cdiscount...")
                    prod_pkg = cdiscount.create_products(prods_payload)
                    if prod_pkg:
                        log(f"   ✅ Fichas técnicas aceptadas (Package: {prod_pkg})")
                        total_created_products += len(prods_payload)

            # 5. Actualizar estado persistente
            for p in chunk:
                processed_skus.add(p["sku"])
            state["processed_skus"] = list(processed_skus)
            save_state(state)
            log(f"   💾 Progreso guardado ({len(processed_skus)}/{len(missing_products)} completados)")

            # Pequeña pausa de cortesía entre bloques
            time.sleep(3)

        except Exception as e:
            log(f"   ❌ Excepción en bloque {chunk_num}: {e}")
            time.sleep(5)

    log("\n" + "=" * 70)
    log(f" RESUMEN DE LA EJECUCIÓN:")
    log(f"  - Ofertas activadas al instante: {total_integrated}")
    log(f"  - Fichas técnicas enviadas a Cdiscount: {total_created_products}")
    log(f"  - Total procesados en esta sesión: {len(to_process)}")
    log(f"  - Total acumulado global procesado: {len(processed_skus)}/{len(missing_products)}")
    log("=" * 70)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=None, help="Límite de productos a procesar")
    parser.add_argument("--batch-size", type=int, default=100, help="Tamaño de bloque")
    args = parser.parse_args()

    run_sync(limit=args.limit, batch_size=args.batch_size)

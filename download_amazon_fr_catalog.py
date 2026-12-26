#!/usr/bin/env python3
"""
Descarga el catálogo maestro oficial de Amazon Francia (A13V1IB3VIYZZH)
con los precios y stocks exactos de Francia usando el reporte
GET_MERCHANT_LISTINGS_ALL_DATA de Amazon SP-API.
"""

import os
import sys
import time
import gzip
import csv
from datetime import datetime
import requests
from auth import get_access_token, get_base_url

MARKETPLACE_FR = "A13V1IB3VIYZZH"
OUTPUT_FILE = "catalogo_amazon_fr.csv"

def log(msg: str):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] {msg}", flush=True)

def download_fr_catalog():
    token = get_access_token()
    base_url = get_base_url()

    url_report = f"{base_url}/reports/2021-06-30/reports"
    payload = {
        "reportType": "GET_MERCHANT_LISTINGS_ALL_DATA",
        "marketplaceIds": [MARKETPLACE_FR],
    }

    log("Solicitando informe oficial de precios y stock de Amazon FR (A13V1IB3VIYZZH)...")
    res = requests.post(
        url_report,
        headers={"x-amz-access-token": token, "Content-Type": "application/json"},
        json=payload,
        timeout=30
    )

    if res.status_code != 202:
        log(f"❌ Error al solicitar reporte ({res.status_code}): {res.text}")
        return False

    report_id = res.json().get("reportId")
    log(f"   Reporte en cola (ID: {report_id}). Esperando generación en Amazon...")

    # Sondeo
    doc_id = None
    for attempt in range(60):
        time.sleep(5)
        curr_token = get_access_token()
        status_res = requests.get(
            f"{base_url}/reports/2021-06-30/reports/{report_id}",
            headers={"x-amz-access-token": curr_token},
            timeout=20
        )
        if status_res.status_code != 200:
            continue
        data = status_res.json()
        proc_status = data.get("processingStatus")

        if proc_status == "DONE":
            doc_id = data.get("reportDocumentId")
            log(f"✅ Reporte generado con éxito (DocID: {doc_id})")
            break
        elif proc_status in ["CANCELLED", "FATAL"]:
            log(f"❌ El reporte falló en Amazon con estado: {proc_status}")
            return False
        else:
            log(f"   Estado del reporte: {proc_status} (intento {attempt+1}/60)...")

    if not doc_id:
        log("❌ Tiempo de espera agotado para el reporte.")
        return False

    # Obtener URL del documento
    doc_res = requests.get(
        f"{base_url}/reports/2021-06-30/documents/{doc_id}",
        headers={"x-amz-access-token": get_access_token()},
        timeout=20
    )
    if doc_res.status_code != 200:
        log(f"❌ Error al obtener URL del documento: {doc_res.text}")
        return False

    doc_data = doc_res.json()
    download_url = doc_data.get("url")
    compression = doc_data.get("compressionAlgorithm")

    # Descargar contenido
    log("📥 Descargando documento de catálogo...")
    content_res = requests.get(download_url, timeout=60)
    content = content_res.content

    if compression == "GZIP":
        content = gzip.decompress(content)

    # Guardar en archivo
    with open(OUTPUT_FILE, "wb") as f:
        f.write(content)

    log(f"✅ Catálogo de Amazon FR guardado en: {OUTPUT_FILE}")
    return True

if __name__ == "__main__":
    download_fr_catalog()

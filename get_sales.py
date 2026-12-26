import calendar
import os
import sys
import time
import gzip
import csv
from datetime import datetime, timezone
from typing import Optional
import requests
from auth import get_access_token, get_base_url
from report_text import decode_report
from sales_files import sales_years

DEFAULT_MARKETPLACE_ID = "A1RKKUPIHCS9HS"
FIRST_FULL_YEAR = 2026
SPANISH_MONTHS = [
    "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
]


def build_months(year: int, now: Optional[datetime] = None):
    """Genera los meses de un año desde enero hasta hoy."""
    now = now or datetime.now(timezone.utc)
    if now.year < year:
        return []
    last_month = 12 if now.year > year else now.month
    months = []
    for m in range(1, last_month + 1):
        last_day = calendar.monthrange(year, m)[1]
        if now.year == year and m == now.month:
            end_str = now.strftime("%Y-%m-%dT%H:%M:%SZ")
        else:
            end_str = f"{year}-{m:02d}-{last_day:02d}T23:59:59Z"
        months.append((f"{year}-{m:02d}-01T00:00:00Z", end_str, f"{SPANISH_MONTHS[m]} {year}"))
    return months


def request_and_download_report(start_time, end_time, label):
    """Solicita un reporte a Amazon Reports API, espera a que finalice y devuelve su contenido."""
    token = get_access_token()
    base_url = get_base_url()

    url_report = f"{base_url}/reports/2021-06-30/reports"
    payload = {
        "reportType": "GET_FLAT_FILE_ALL_ORDERS_DATA_BY_ORDER_DATE_GENERAL",
        "marketplaceIds": [DEFAULT_MARKETPLACE_ID],
        "dataStartTime": start_time,
        "dataEndTime": end_time,
    }

    print(f"📥 Solicitando reporte para {label} ({start_time[:10]} al {end_time[:10]})...")
    
    # Reintento con backoff en caso de rate-limit
    for _ in range(5):
        res = requests.post(
            url_report,
            headers={"x-amz-access-token": token, "Content-Type": "application/json"},
            json=payload,
        )
        if res.status_code == 202:
            break
        elif res.status_code == 429:
            print("   ⚠️ Límite de tasa al solicitar reporte. Esperando 10s...")
            time.sleep(10)
        else:
            print(f"❌ Error al solicitar reporte ({res.status_code}): {res.text}")
            return []
    else:
        return []

    report_id = res.json().get("reportId")
    print(f"   Reporte en cola (ID: {report_id}). Esperando generación en Amazon...")

    # Esperar hasta que esté DONE
    for _ in range(40):
        time.sleep(3)
        status_res = requests.get(
            f"{base_url}/reports/2021-06-30/reports/{report_id}",
            headers={"x-amz-access-token": token},
        )
        if status_res.status_code != 200:
            continue
        data = status_res.json()
        status = data.get("processingStatus")
        if status == "DONE":
            doc_id = data.get("reportDocumentId")
            # Obtener URL del documento
            doc_res = requests.get(
                f"{base_url}/reports/2021-06-30/documents/{doc_id}",
                headers={"x-amz-access-token": token},
            ).json()
            doc_url = doc_res["url"]
            comp = doc_res.get("compressionAlgorithm")
            
            # Descargar archivo
            file_data = requests.get(doc_url)
            if comp == "GZIP":
                text = decode_report(gzip.decompress(file_data.content))
            else:
                text = decode_report(file_data.content)
            
            lines = text.splitlines()
            if len(lines) <= 1:
                print(f"   ℹ️ {label}: Sin ventas registradas.")
                return []
            
            headers = lines[0].split("\t")
            rows = []
            for line in lines[1:]:
                parts = line.split("\t")
                if len(parts) == len(headers):
                    rows.append(dict(zip(headers, parts)))
            
            print(f"   ✅ {label}: {len(rows)} líneas de productos vendidas.")
            return rows

        elif status in ["FATAL", "CANCELLED"]:
            print(f"   ❌ El reporte terminó con estado {status}: {data}")
            return []
            
    print(f"   ⚠️ Tiempo de espera agotado para {label}.")
    return []

def _row_key(r):
    return f"{r.get('amazon-order-id', '')}|{r.get('sku', '')}|{r.get('order-item-id', '')}"


def _month_looks_complete(all_rows, month_prefix, end_time):
    """Un mes está completo si cubre desde el día 1 y (si ya terminó) llega al final del mes."""
    dates = sorted(
        (r.get("purchase-date") or "")[:10]
        for r in all_rows
        if (r.get("purchase-date") or "").startswith(month_prefix)
    )
    if not dates:
        return False
    first_day_found = int(dates[0][8:10])
    if first_day_found > 1:
        return False
    # El mes en curso lo actualiza sync_recent_data.py; basta con verificar que no falte el inicio.
    now_prefix = datetime.now(timezone.utc).strftime("%Y-%m")
    if month_prefix == now_prefix:
        return True
    last_day_expected = int(end_time[8:10])
    last_day_found = int(dates[-1][8:10])
    return last_day_found >= max(1, last_day_expected - 3)


def sync_year(year: int):
    print("=" * 80)
    print(f"🚀 EXTRAYENDO / COMPLETANDO VENTAS DE {year} (SP-API REPORTS)")
    print("=" * 80)

    output_csv = f"ventas_{year}.csv"
    rows_by_key = {}
    fieldnames = []

    if os.path.exists(output_csv):
        try:
            with open(output_csv, "r", encoding="utf-8-sig") as f:
                reader = csv.DictReader(f, delimiter=";")
                fieldnames = reader.fieldnames or []
                for r in reader:
                    uk = _row_key(r)
                    if uk != "||":
                        rows_by_key[uk] = r
            print(f"📦 Datos previos encontrados en {output_csv}: {len(rows_by_key)} filas.")
        except Exception as e:
            print(f"⚠️ Error leyendo {output_csv} existente: {e}")

    months = build_months(year)
    updated_any = False

    for start_time, end_time, label in months:
        month_prefix = start_time[:7]
        if _month_looks_complete(rows_by_key.values(), month_prefix, end_time):
            print(f"⏩ {label} ya está completo. Saltando...")
            continue

        rows = request_and_download_report(start_time, end_time, label)
        if not rows:
            print(f"⚠️ {label} sin filas devueltas; se conserva el estado previo.")
            time.sleep(2)
            continue

        new_count = 0
        updated_count = 0
        for r in rows:
            unique_key = _row_key(r)
            if unique_key in rows_by_key:
                updated_count += 1
            else:
                new_count += 1
            rows_by_key[unique_key] = r

        all_rows = sorted(rows_by_key.values(), key=lambda x: x.get("purchase-date", ""), reverse=True)
        if not fieldnames:
            fieldnames = list(all_rows[0].keys())
        with open(output_csv, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames, delimiter=";", extrasaction="ignore")
            writer.writeheader()
            writer.writerows(all_rows)
        updated_any = True
        print(f"💾 Guardado incremental {label}: +{new_count} nuevas, {updated_count} actualizadas (total: {len(all_rows)})")
        time.sleep(2)  # Pausa de cortesía

    all_rows = list(rows_by_key.values())
    if not all_rows:
        print("❌ No se obtuvieron registros de ventas.")
        return

    print("\n" + "=" * 80)
    status_label = "actualizado" if updated_any else "ya completo"
    print(f"💾 {output_csv} {status_label} ({len(all_rows)} líneas)")
    print("=" * 80)

    # --- ANÁLISIS DE VENTAS ---
    # Filtrar solo pedidos válidos (no cancelados)
    valid_orders = [r for r in all_rows if r.get("order-status", "").lower() != "cancelled"]

    total_revenue = 0.0
    order_ids = set()
    total_units = 0
    by_channel = {}
    by_fulfillment = {}
    by_month = {}
    by_product = {}

    for r in valid_orders:
        oid = r.get("amazon-order-id")
        order_ids.add(oid)

        qty = int(r.get("quantity", 1) or 1)
        total_units += qty

        # Precio del producto
        price_str = r.get("item-price", "0").replace(",", ".")
        try:
            price = float(price_str) if price_str else 0.0
        except ValueError:
            price = 0.0
        total_revenue += price

        # Canal / Marketplace
        channel = r.get("sales-channel", "Desconocido")
        by_channel[channel] = by_channel.get(channel, 0.0) + price

        # Logística (FBA vs FBM)
        f_channel = r.get("fulfillment-channel", "Desconocido")
        by_fulfillment[f_channel] = by_fulfillment.get(f_channel, 0) + qty

        # Por Mes
        p_date = r.get("purchase-date", "")[:7] # YYYY-MM
        by_month[p_date] = by_month.get(p_date, 0.0) + price

        # Por Producto (SKU)
        sku = r.get("sku", "Sin SKU")
        name = r.get("product-name", "")[:50]
        if sku not in by_product:
            by_product[sku] = {"name": name, "units": 0, "revenue": 0.0}
        by_product[sku]["units"] += qty
        by_product[sku]["revenue"] += price

    print(f"\n📊 RESUMEN EJECUTIVO DE VENTAS {year}")
    print("-" * 80)
    print(f" • Facturación Total (Bruta):   {total_revenue:,.2f} €")
    print(f" • Total Pedidos Únicos:         {len(order_ids):,}")
    print(f" • Total Unidades Vendidas:      {total_units:,}")
    print(f" • Ticket Medio por Pedido:      {total_revenue / len(order_ids):,.2f} €" if order_ids else "")
    print(f" • Líneas de Pedido Totales:     {len(valid_orders):,}")

    print("\n🌍 Ventas por Canal / País:")
    for ch, rev in sorted(by_channel.items(), key=lambda x: x[1], reverse=True):
        pct = (rev / total_revenue * 100) if total_revenue > 0 else 0
        print(f"   • {ch:<18}: {rev:>10,.2f} €  ({pct:>5.1f}%)")

    print("\n🚚 Cumplimiento / Logística (Unidades):")
    for f_ch, units in sorted(by_fulfillment.items(), key=lambda x: x[1], reverse=True):
        f_label = "FBA (Amazon)" if "amazon" in f_ch.lower() or "afn" in f_ch.lower() else "FBM (Vendedor)"
        pct = (units / total_units * 100) if total_units > 0 else 0
        print(f"   • {f_label:<18} ({f_ch}): {units:>6,} uds ({pct:>5.1f}%)")

    print(f"\n📅 Evolución Mensual de Ventas ({year}):")
    for m, rev in sorted(by_month.items()):
        print(f"   • {m}: {rev:>10,.2f} €")

    print("\n🏆 Top 10 Productos Más Vendidos (por Facturación):")
    sorted_prods = sorted(by_product.items(), key=lambda x: x[1]["revenue"], reverse=True)[:10]
    print(f"{'SKU':<18} {'UDS':>6} {'TOTAL €':>10}  NOMBRE")
    print("-" * 80)
    for sku, data in sorted_prods:
        print(f"{sku:<18} {data['units']:>6} {data['revenue']:>9,.2f} €  {data['name']}")

def main():
    """Sin argumentos completa todos los años desde 2026 (2025 tiene su propio script); con años, solo esos."""
    years = [int(a) for a in sys.argv[1:]] or [int(y) for y in sales_years() if int(y) >= FIRST_FULL_YEAR]
    for year in years:
        sync_year(year)


if __name__ == "__main__":
    main()

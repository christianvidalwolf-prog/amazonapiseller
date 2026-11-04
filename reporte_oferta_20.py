#!/usr/bin/env python3
"""
Informe de la campaña -20% sobre el stock FBA parado (25/10/2026 -> 31/12/2026).

Descarga los pedidos del periodo desde la SP-API (Reports), los cruza con los SKUs de la
campaña (plan_oferta_20_2026.csv), calcula unidades/ingresos/pedidos por SKU y país, añade
el stock FBA que queda y deja un CSV + un resumen en Markdown. Publica el resultado en
Supabase (rules:oferta-20:resultado) y lanza una notificación de macOS.

La campaña caduca sola el 31/12/2026 a las 23:59:59 (CET): Amazon retira el discounted_price.
Para el resultado completo conviene ejecutarlo el 1/1/2027 (el pase del 31/12 no incluye el
último día). Sin --notify no muestra notificación.

Uso:
    python3 reporte_oferta_20.py                          # hasta hoy, sin notificación
    python3 reporte_oferta_20.py --hasta=2026-12-31 --notify
    python3 reporte_oferta_20.py --desde=2026-10-25 --hasta=2027-01-01 --notify
"""

import argparse
import csv
import gzip
import json
import os
import subprocess
import sys
import time
from datetime import date, datetime, timedelta, timezone

import requests

from auth import get_access_token, get_base_url
from price_overrides import _read, _write

REPO = os.path.dirname(os.path.abspath(__file__))
PLAN = os.path.join(REPO, "plan_oferta_20_2026.csv")
RESULT_KEY = "rules:oferta-20:resultado"
MARKETPLACES = ["A1RKKUPIHCS9HS", "A1PA6795UKMFR9", "A13V1IB3VIYZZH", "APJ6JRA9NG5V4", "AMEN7PMS3EDWL"]
PAIS_POR_CANAL = {
    "Amazon.es": "ES", "Amazon.de": "DE", "Amazon.fr": "FR", "Amazon.it": "IT",
    "Amazon.com.be": "BE", "Non-Amazon": "ES", "Non-Amazon ES": "ES",
}
REPORT_TYPE = "GET_FLAT_FILE_ALL_ORDERS_DATA_BY_ORDER_DATE_GENERAL"


def num(value):
    try:
        return float(str(value).replace(",", ".").strip() or 0)
    except ValueError:
        return 0.0


def campaign_skus():
    """SKU -> {pais: (precio_normal, precio_oferta)} desde el plan que se aplicó.

    Si el CSV local no está (p. ej. en otra máquina), se reconstruye desde Supabase
    `rules:sales`, donde set_sale_price/el bulk registró cada oferta con su fecha de inicio.
    """
    plan = {}
    if os.path.exists(PLAN):
        with open(PLAN, newline="", encoding="utf-8-sig") as f:
            for row in csv.DictReader(f, delimiter=";"):
                if row["sku"].startswith("amzn."):
                    continue
                plan.setdefault(row["sku"], {})[row["pais"]] = (
                    float(row["precio_actual"]), float(row["precio_oferta"]))
        return plan

    print(f"Aviso: no está {os.path.basename(PLAN)}; reconstruyo la campaña desde Supabase", flush=True)
    sales = (_read("rules:sales") or {}).get("sales", {})
    for sku, by_country in sales.items():
        for pais, v in by_country.items():
            if v["start"].startswith("2026-10-25"):
                plan.setdefault(sku, {})[pais] = (float(v["price"]), float(v["price"]))
    return plan


def ventanas(desde: date, hasta: date):
    """La API de pedidos admite como máximo 31 días por informe."""
    out, start = [], desde
    while start < hasta:
        end = min(start + timedelta(days=30), hasta)
        out.append((start, end))
        start = end + timedelta(days=1)
    return out


def pedir_informe(start: date, end: date):
    token = get_access_token()
    base = get_base_url()
    payload = {"reportType": REPORT_TYPE, "marketplaceIds": MARKETPLACES,
               "dataStartTime": f"{start.isoformat()}T00:00:00Z",
               "dataEndTime": f"{end.isoformat()}T23:59:59Z"}
    report_id = None
    for attempt in range(6):
        res = requests.post(f"{base}/reports/2021-06-30/reports",
                            headers={"x-amz-access-token": token, "Content-Type": "application/json"},
                            json=payload, timeout=30)
        if res.status_code in (200, 202):
            report_id = res.json()["reportId"]
            break
        if res.status_code == 429:
            time.sleep(15 * (attempt + 1))
            continue
        raise RuntimeError(f"Report {start}->{end}: HTTP {res.status_code} {res.text[:200]}")
    if not report_id:
        raise RuntimeError(f"No se pudo crear el informe {start}->{end}")
    for _ in range(90):
        time.sleep(4)
        st = requests.get(f"{base}/reports/2021-06-30/reports/{report_id}",
                          headers={"x-amz-access-token": token}, timeout=30).json()
        estado = st.get("processingStatus")
        if estado == "DONE":
            doc = requests.get(f"{base}/reports/2021-06-30/documents/{st['reportDocumentId']}",
                               headers={"x-amz-access-token": token}, timeout=30).json()
            blob = requests.get(doc["url"], timeout=120).content
            text = (gzip.decompress(blob) if doc.get("compressionAlgorithm") == "GZIP" else blob).decode("latin-1", "replace")
            lines = text.splitlines()
            if len(lines) <= 1:
                return []
            header = lines[0].split("\t")
            return [dict(zip(header, p)) for p in (l.split("\t") for l in lines[1:]) if len(p) == len(header)]
        if estado in ("FATAL", "CANCELLED"):
            raise RuntimeError(f"Informe {start}->{end} terminó en {estado}")
    raise RuntimeError(f"Timeout esperando el informe {start}->{end}")


def pedidos(desde: date, hasta: date):
    vistos, filas = set(), []
    for start, end in ventanas(desde, hasta):
        print(f"· pedidos {start} -> {end}", flush=True)
        for row in pedir_informe(start, end):
            key = row.get("order-item-id") or f"{row.get('amazon-order-id')}|{row.get('sku')}"
            if key not in vistos:
                vistos.add(key)
                filas.append(row)
        time.sleep(2)
    return filas


def stock_fba(skus):
    base = get_base_url()
    out = {}
    skus = sorted(skus)
    for i in range(0, len(skus), 50):
        trozo = skus[i:i + 50]
        res = requests.get(f"{base}/fba/inventory/v1/summaries",
                           headers={"x-amz-access-token": get_access_token()},
                           params={"details": "true", "granularityType": "Marketplace",
                                   "granularityId": MARKETPLACES[0], "marketplaceIds": MARKETPLACES[0],
                                   "sellerSkus": ",".join(trozo)}, timeout=30)
        res.raise_for_status()
        for s in res.json().get("payload", {}).get("inventorySummaries", []):
            det = s.get("inventoryDetails") or {}
            out[s["sellerSku"]] = {
                "total": s.get("totalQuantity") or 0,
                "disponible": det.get("fulfillableQuantity") or 0,
                "reservado": (det.get("reservedQuantity") or {}).get("totalReservedQuantity") or 0,
            }
        time.sleep(0.5)
    return out


def notificar(titulo: str, mensaje: str):
    try:
        subprocess.run(["osascript", "-e",
                        f'display notification {json.dumps(mensaje, ensure_ascii=False)} with title {json.dumps(titulo, ensure_ascii=False)} sound name "Glass"'],
                       check=False, timeout=15)
    except Exception as e:
        print(f"(sin notificación: {e})")


def main():
    hoy = date.today()
    ap = argparse.ArgumentParser(description="Informe de la campaña -20% sobre stock FBA parado.")
    ap.add_argument("--desde", default="2026-10-25")
    ap.add_argument("--hasta", default=hoy.isoformat())
    ap.add_argument("--notify", action="store_true", help="Muestra una notificación de macOS")
    ap.add_argument("--sin-supabase", action="store_true")
    args = ap.parse_args()

    desde = datetime.strptime(args.desde, "%Y-%m-%d").date()
    hasta = datetime.strptime(args.hasta, "%Y-%m-%d").date()
    plan = campaign_skus()
    print(f"Campaña -20%: {len(plan)} SKUs, {desde} -> {hasta}", flush=True)

    filas = pedidos(desde, hasta)
    validas = [f for f in filas if (f.get("order-status") or "").lower() != "cancelled"]
    print(f"Líneas de pedido: {len(filas)} (válidas {len(validas)})", flush=True)

    por_sku = {}
    for f in validas:
        sku = (f.get("sku") or "").strip()
        if sku not in plan:
            continue
        pais = PAIS_POR_CANAL.get(f.get("sales-channel", ""), "?")
        q = int(num(f.get("quantity", 1)) or 1)
        precio = num(f.get("item-price"))
        d = por_sku.setdefault(sku, {"uds": 0, "importe": 0.0, "pedidos": set(), "paises": {}, "asin": f.get("asin", "")})
        d["uds"] += q
        d["importe"] += precio
        d["pedidos"].add(f.get("amazon-order-id"))
        pp = d["paises"].setdefault(pais, {"uds": 0, "importe": 0.0})
        pp["uds"] += q
        pp["importe"] += precio

    stock = stock_fba(plan.keys())

    stamp = hasta.isoformat()
    csv_path = os.path.join(REPO, f"ofertas_20_resultado_{stamp}.csv")
    md_path = os.path.join(REPO, f"ofertas_20_resultado_{stamp}.md")
    total_uds = sum(v["uds"] for v in por_sku.values())
    total_imp = sum(v["importe"] for v in por_sku.values())
    con_venta = len(por_sku)
    sin_venta = len(plan) - con_venta

    with open(csv_path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["SKU", "uds_vendidas", "importe", "pedidos", "ES", "DE", "FR", "IT", "BE",
                    "stock_fba_total", "stock_fba_disponible", "precio_normal_ES", "precio_oferta_ES", "resultado"])
        for sku in sorted(plan, key=lambda s: -por_sku.get(s, {}).get("uds", 0)):
            v = por_sku.get(sku, {"uds": 0, "importe": 0.0, "pedidos": set(), "paises": {}})
            st = stock.get(sku, {})
            p = plan[sku].get("ES") or next(iter(plan[sku].values()))
            w.writerow([sku, v["uds"], f"{v['importe']:.2f}", len(v["pedidos"]),
                        v["paises"].get("ES", {}).get("uds", 0), v["paises"].get("DE", {}).get("uds", 0),
                        v["paises"].get("FR", {}).get("uds", 0), v["paises"].get("IT", {}).get("uds", 0),
                        v["paises"].get("BE", {}).get("uds", 0), st.get("total", ""), st.get("disponible", ""),
                        f"{p[0]:.2f}", f"{p[1]:.2f}", "vende" if v["uds"] else "sigue sin venderse"])

    top = sorted(por_sku.items(), key=lambda kv: -kv[1]["uds"])[:15]
    lineas = [
        f"# Campaña -20% stock FBA parado ({desde} → {hasta})",
        "",
        f"- **SKUs en campaña:** {len(plan)} (209 ofertas en ES/DE/FR/IT)",
        f"- **SKUs con al menos una venta:** {con_venta} ({con_venta / len(plan) * 100:.0f} %)",
        f"- **SKUs que siguen sin venderse:** {sin_venta}",
        f"- **Unidades vendidas:** {total_uds}",
        f"- **Facturación (item-price):** {total_imp:,.2f} €",
        f"- **Precio medio real:** {total_imp / total_uds:,.2f} €" if total_uds else "- Sin ventas",
        "",
        "## Top SKUs por unidades",
        "",
        "| SKU | uds | importe | ES | DE | FR | IT | stock FBA restante |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for sku, v in top:
        lineas.append(f"| {sku} | {v['uds']} | {v['importe']:.2f} € | {v['paises'].get('ES', {}).get('uds', 0)} | "
                      f"{v['paises'].get('DE', {}).get('uds', 0)} | {v['paises'].get('FR', {}).get('uds', 0)} | "
                      f"{v['paises'].get('IT', {}).get('uds', 0)} | {stock.get(sku, {}).get('disponible', '?')} |")
    lineas += ["", f"Detalle completo: `{os.path.basename(csv_path)}`", ""]
    with open(md_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lineas))

    resumen = {"at": datetime.now(timezone.utc).isoformat(), "desde": desde.isoformat(), "hasta": hasta.isoformat(),
               "skus": len(plan), "con_venta": con_venta, "sin_venta": sin_venta,
               "unidades": total_uds, "importe": round(total_imp, 2),
               "detalle": {sku: {"uds": v["uds"], "importe": round(v["importe"], 2),
                                 "paises": v["paises"], "stock_restante": stock.get(sku, {})}
                           for sku, v in por_sku.items()},
               "sin_vender": [s for s in plan if s not in por_sku]}
    if not args.sin_supabase:
        try:
            _write(RESULT_KEY, resumen)
            print("Publicado en Supabase:", RESULT_KEY)
        except Exception as e:
            print(f"Aviso: no se pudo publicar en Supabase: {e}")

    print(f"\n{con_venta}/{len(plan)} SKUs con venta · {total_uds} uds · {total_imp:,.2f} €")
    print(f"CSV:  {csv_path}\nMD:   {md_path}")
    if args.notify:
        notificar("Campaña -20% FBA finalizada",
                  f"{con_venta}/{len(plan)} SKUs con venta · {total_uds} uds · {total_imp:,.0f} €")


if __name__ == "__main__":
    sys.exit(main())

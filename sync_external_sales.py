#!/usr/bin/env python3
"""
sync_external_sales.py

Descarga y sincroniza las ventas de PrestaShop, Cdiscount y Temu (2025 y 2026).
Genera archivos CSV compatibles con la estructura unificada de ventas:
  - ventas_prestashop_2025.csv / ventas_prestashop_2026.csv
  - ventas_cdiscount_2025.csv / ventas_cdiscount_2026.csv
  - ventas_temu_2025.csv / ventas_temu_2026.csv
y, con el mismo formato que devoluciones_<año>.csv de Amazon, los reembolsos:
  - devoluciones_prestashop_<año>.csv / devoluciones_cdiscount_<año>.csv / devoluciones_temu_<año>.csv

Mismas cifras que Amazon (specs/sales §2.4): precios con IVA, IVA en item-tax,
fechas en UTC, pedidos sin pagar como Pending y reembolsos como devoluciones
(la venta se mantiene en su fecha y el reembolso resta de la neta).
"""

import os
import csv
import json
import time
import requests
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR / "backend" / ".env")

CSV_HEADERS = [
    "amazon-order-id",
    "merchant-order-id",
    "purchase-date",
    "last-updated-date",
    "order-status",
    "fulfillment-channel",
    "sales-channel",
    "order-channel",
    "ship-service-level",
    "product-name",
    "sku",
    "asin",
    "item-status",
    "quantity",
    "currency",
    "item-price",
    "item-tax",
    "shipping-price",
    "shipping-tax",
    "gift-wrap-price",
    "gift-wrap-tax",
    "item-promotion-discount",
    "ship-promotion-discount",
    "ship-city",
    "ship-state",
    "ship-postal-code",
    "ship-country",
    "promotion-ids",
    "is-business-order",
    "purchase-order-number",
    "price-designation",
    "fulfilled-by",
    "buyer-tax-registration-country",
    "buyer-tax-registration-type",
    "is-iba",
    "order-invoice-type",
    "order-item-id",
    "is-prime"
]

RETURN_HEADERS = [
    "return-date",
    "order-id",
    "sku",
    "asin",
    "fnsku",
    "product-name",
    "quantity",
    "fulfillment-center-id",
    "detailed-disposition",
    "reason",
    "status",
    "license-plate-number",
    "customer-comments",
]

# PrestaShop guarda las fechas en la hora de la tienda; Amazon las da en UTC.
PS_TIMEZONE = ZoneInfo(os.getenv("PS_TIMEZONE", "Europe/Madrid"))


def ps_date_to_utc(value: str) -> str:
    local = datetime.strptime(value.strip()[:19], "%Y-%m-%d %H:%M:%S").replace(tzinfo=PS_TIMEZONE)
    return local.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+00:00")


def return_row(date: str, order_id: str, sku: str, asin: str, name: str, qty: int, status: str) -> dict:
    return {
        "return-date": date,
        "order-id": order_id,
        "sku": sku,
        "asin": asin,
        "product-name": name,
        "quantity": str(qty),
        "reason": "REFUNDED",
        "status": status,
    }


def write_returns(filename: str, rows: list):
    with open(BASE_DIR / filename, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f, delimiter="\t")
        writer.writerow(RETURN_HEADERS)
        for r in rows:
            writer.writerow([r.get(h, "") for h in RETURN_HEADERS])
    print(f"✅ Guardado {filename} con {len(rows)} devoluciones.")


def format_num(val) -> str:
    if val is None or val == "":
        return "0"
    try:
        f = float(str(val).replace(",", "."))
        return f"{f:.2f}"
    except Exception:
        return "0"

def write_csv(filename: str, rows: list):
    filepath = BASE_DIR / filename
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f, delimiter=";")
        writer.writerow(CSV_HEADERS)
        for r in rows:
            writer.writerow([r.get(h, "") for h in CSV_HEADERS])
    print(f"✅ Guardado {filename} con {len(rows)} filas.")

# -------------------------------------------------------------
# PrestaShop
# -------------------------------------------------------------
CANCELLED_STATES = {"6", "8"}  # Cancelado, Error en el pago
REFUND_STATE = "7"  # Reembolso
PS_UNPAID_DAYS = 15  # días que un pedido sin pagar cuenta como Pending antes de darlo por perdido

def sync_prestashop():
    print("\n--- Sincronizando PrestaShop ---")
    ps_url = os.getenv("PS_URL", "https://www.vidalregals.com").rstrip("/")
    ps_key = os.getenv("PS_API_KEY", "")
    if not ps_key:
        print("⚠️ PS_API_KEY no encontrada en .env")
        return

    # Traer todos los pedidos con display=full
    print("Descargando pedidos de PrestaShop...")
    resp = requests.get(
        f"{ps_url}/api/orders",
        params={"output_format": "JSON", "display": "full", "ws_key": ps_key},
        timeout=90
    )
    if resp.status_code != 200:
        print(f"❌ Error al consultar PrestaShop: {resp.status_code} {resp.text[:300]}")
        return

    orders = resp.json().get("orders", [])
    print(f"Total pedidos PrestaShop recibidos: {len(orders)}")

    states_resp = requests.get(
        f"{ps_url}/api/order_states",
        params={"output_format": "JSON", "display": "[id,paid]", "ws_key": ps_key},
        timeout=60
    )
    states_resp.raise_for_status()
    paid_states = {str(st["id"]) for st in states_resp.json().get("order_states", []) if str(st.get("paid")) == "1"}

    # Fecha en que cada pedido pasó a Reembolso (la última, si hubo varias)
    hist_resp = requests.get(
        f"{ps_url}/api/order_histories",
        params={"output_format": "JSON", "display": "[id_order,date_add]", "filter[id_order_state]": REFUND_STATE, "ws_key": ps_key},
        timeout=90
    )
    hist_resp.raise_for_status()
    refund_dates = {}
    for h in hist_resp.json().get("order_histories", []) or []:
        oid = str(h.get("id_order") or "")
        if oid and (h.get("date_add") or "") > refund_dates.get(oid, ""):
            refund_dates[oid] = h["date_add"]

    rows_2025 = []
    rows_2026 = []
    returns_by_year = {"2025": [], "2026": []}

    for o in orders:
        date_add = (o.get("date_add") or "").strip()
        if not date_add or len(date_add) < 4:
            continue
        year = date_add[:4]
        if year not in ("2025", "2026"):
            continue

        order_id = str(o.get("id") or "")
        ref = str(o.get("reference") or order_id)
        current_state = str(o.get("current_state") or "")
        refunded = current_state == REFUND_STATE
        if current_state in CANCELLED_STATES:
            status = "Cancelled"
        elif refunded or current_state in paid_states:
            status = "Shipped"
        else:
            status = None
        purchase_date = ps_date_to_utc(date_add)
        if status is None:
            # Sin pagar (transferencia, contra reembolso...): Pending como en Amazon; pasado el
            # plazo ya no se va a cobrar y deja de contar, igual que un pedido cancelado.
            age_days = (datetime.now(timezone.utc) - datetime.fromisoformat(purchase_date)).days
            status = "Cancelled" if age_days > PS_UNPAID_DAYS else "Pending"
        date_upd = ps_date_to_utc(o.get("date_upd") or date_add)
        refund_date = ps_date_to_utc(refund_dates.get(order_id) or o.get("date_upd") or date_add)

        total_shipping = float(o.get("total_shipping_tax_incl") or 0)
        shipping_tax = float(o.get("total_shipping_tax_incl") or 0) - float(o.get("total_shipping_tax_excl") or 0)
        total_discounts = float(o.get("total_discounts_tax_incl") or 0)

        assoc = o.get("associations") or {}
        order_rows = assoc.get("order_rows") or []
        if isinstance(order_rows, dict):
            order_rows = [order_rows]

        num_items = len(order_rows) if order_rows else 1

        if not order_rows:
            # Pedido sin desglose de líneas
            row_data = {
                "amazon-order-id": f"PS-{order_id}",
                "merchant-order-id": ref,
                "purchase-date": purchase_date,
                "last-updated-date": date_upd,
                "order-status": status,
                "fulfillment-channel": "Merchant",
                "sales-channel": "PrestaShop",
                "order-channel": "vidalregals.com",
                "ship-service-level": "Standard",
                "product-name": "Pedido PrestaShop",
                "sku": f"PS-{order_id}",
                "asin": "",
                "item-status": status,
                "quantity": "1",
                "currency": "EUR",
                "item-price": format_num(float(o.get("total_products_wt") or o.get("total_paid_tax_incl") or 0)),
                "item-tax": format_num(float(o.get("total_paid_tax_incl") or 0) - float(o.get("total_paid_tax_excl") or 0)),
                "shipping-price": format_num(total_shipping),
                "shipping-tax": format_num(shipping_tax),
                "gift-wrap-price": "0",
                "gift-wrap-tax": "0",
                "item-promotion-discount": format_num(-abs(total_discounts)) if total_discounts else "0",
                "ship-promotion-discount": "0",
                "ship-city": "",
                "ship-state": "",
                "ship-postal-code": "",
                "ship-country": "ES",
                "promotion-ids": "",
                "is-business-order": "false",
                "purchase-order-number": "",
                "price-designation": "",
                "fulfilled-by": "PrestaShop",
                "buyer-tax-registration-country": "",
                "buyer-tax-registration-type": "",
                "is-iba": "false",
                "order-invoice-type": "",
                "order-item-id": f"PS-{order_id}-1",
                "is-prime": "false"
            }
            if year == "2025":
                rows_2025.append(row_data)
            else:
                rows_2026.append(row_data)
            if refunded:
                returns_by_year.setdefault(refund_date[:4], []).append(
                    return_row(refund_date, f"PS-{order_id}", f"PS-{order_id}", "", "Pedido PrestaShop", 1, "Reembolsado")
                )
        else:
            for idx, item in enumerate(order_rows):
                qty = int(item.get("product_quantity") or 1)
                unit_price_tax_incl = float(item.get("unit_price_tax_incl") or item.get("product_price") or 0)
                unit_price_tax_excl = float(item.get("unit_price_tax_excl") or item.get("product_price") or 0)
                item_total_price = unit_price_tax_incl * qty
                item_tax = (unit_price_tax_incl - unit_price_tax_excl) * qty

                # Distribuir portes y descuentos en la primera línea para no duplicar
                ship_share = total_shipping if idx == 0 else 0
                ship_tax_share = shipping_tax if idx == 0 else 0
                disc_share = total_discounts if idx == 0 else 0

                sku = item.get("product_reference") or f"PROD-{item.get('product_id')}"
                p_name = item.get("product_name") or sku

                row_data = {
                    "amazon-order-id": f"PS-{order_id}",
                    "merchant-order-id": ref,
                    "purchase-date": purchase_date,
                    "last-updated-date": date_upd,
                    "order-status": status,
                    "fulfillment-channel": "Merchant",
                    "sales-channel": "PrestaShop",
                    "order-channel": "vidalregals.com",
                    "ship-service-level": "Standard",
                    "product-name": p_name,
                    "sku": sku,
                    "asin": item.get("product_ean13") or "",
                    "item-status": status,
                    "quantity": str(qty),
                    "currency": "EUR",
                    "item-price": format_num(item_total_price),
                    "item-tax": format_num(item_tax),
                    "shipping-price": format_num(ship_share),
                    "shipping-tax": format_num(ship_tax_share),
                    "gift-wrap-price": "0",
                    "gift-wrap-tax": "0",
                    "item-promotion-discount": format_num(-abs(disc_share)) if disc_share else "0",
                    "ship-promotion-discount": "0",
                    "ship-city": "",
                    "ship-state": "",
                    "ship-postal-code": "",
                    "ship-country": "ES",
                    "promotion-ids": "",
                    "is-business-order": "false",
                    "purchase-order-number": "",
                    "price-designation": "",
                    "fulfilled-by": "PrestaShop",
                    "buyer-tax-registration-country": "",
                    "buyer-tax-registration-type": "",
                    "is-iba": "false",
                    "order-invoice-type": "",
                    "order-item-id": f"PS-{order_id}-{item.get('id') or idx}",
                    "is-prime": "false"
                }
                if year == "2025":
                    rows_2025.append(row_data)
                else:
                    rows_2026.append(row_data)
                if refunded:
                    returns_by_year.setdefault(refund_date[:4], []).append(
                        return_row(refund_date, f"PS-{order_id}", sku, row_data["asin"], p_name, qty, "Reembolsado")
                    )

    write_csv("ventas_prestashop_2025.csv", rows_2025)
    write_csv("ventas_prestashop_2026.csv", rows_2026)
    for year in ("2025", "2026"):
        write_returns(f"devoluciones_prestashop_{year}.csv", returns_by_year.get(year, []))

# -------------------------------------------------------------
# Cdiscount
# -------------------------------------------------------------
CD_CANCELLED = {"cancelled", "refused", "cancelledbycustomer", "notaccepted", "canceled"}
CD_PENDING = {"waitingforacceptance", "acceptedbyseller", "accepted", "waitingforshipment", "waitingforsellerresponse"}
CD_DEFAULT_VAT = 0.20


def cd_vat_rate(price_obj: dict, target: str) -> float:
    """Tipo de IVA de la línea; la API lo da como 0.2 o como 20 según el campo."""
    for tax in price_obj.get("taxes") or []:
        if tax.get("code") == "VAT" and tax.get("target") == target and tax.get("rate") is not None:
            rate = float(tax["rate"])
            return rate / 100 if rate > 1 else rate
    return CD_DEFAULT_VAT


def vat_included(gross: float, rate: float) -> float:
    return gross - gross / (1 + rate) if rate > 0 else 0.0


def cd_status(raw: str) -> str:
    key = (raw or "").replace("_", "").lower()
    if key in CD_CANCELLED:
        return "Cancelled"
    if key in CD_PENDING:
        return "Pending"
    return "Shipped"


def cd_refund_date(line: dict, fallback: str) -> str:
    for event in reversed(line.get("statusEvents") or []):
        name = str(event.get("status") or event.get("name") or "").lower()
        if "refund" in name or "return" in name:
            return event.get("date") or event.get("createdAt") or fallback
    return fallback

def sync_cdiscount():
    print("\n--- Sincronizando Cdiscount ---")
    try:
        from cdiscount_client import CdiscountClient, API_BASE_URL
    except ImportError:
        print("❌ No se pudo importar CdiscountClient.")
        return

    c = CdiscountClient()
    headers = c.get_headers()

    rows_2025 = []
    rows_2026 = []
    returns_by_year = {"2025": [], "2026": []}

    page = 1
    total_orders_count = 0
    print("Descargando pedidos de Cdiscount...")

    while True:
        r = requests.get(
            f"{API_BASE_URL}/orders",
            headers=headers,
            params={"size": 100, "pageIndex": page},
            timeout=30
        )
        if r.status_code != 200:
            print(f"❌ Error al consultar Cdiscount (página {page}): {r.status_code} {r.text[:300]}")
            break

        items = r.json().get("items", [])
        if not items:
            break

        total_orders_count += len(items)

        for order in items:
            purchased_at = order.get("purchasedAt") or order.get("createdAt") or ""
            if not purchased_at or len(purchased_at) < 4:
                continue
            year = purchased_at[:4]
            if year not in ("2025", "2026"):
                continue

            order_id = str(order.get("orderId") or "")
            order_ref = str(order.get("reference") or order_id)
            status = cd_status(str(order.get("status") or ""))

            updated_at = order.get("updatedAt") or purchased_at
            b_addr = order.get("billingAddress") or {}
            city = b_addr.get("city") or ""
            state = ""
            postal_code = b_addr.get("postalCode") or ""
            country = b_addr.get("countryCode") or "FR"

            currency = order.get("currencyCode") or "EUR"
            is_biz = "true" if order.get("businessOrder") else "false"

            lines = order.get("lines") or []
            if not lines:
                tot = order.get("totalPrice") or {}
                selling_price = float(tot.get("sellingPrice") or tot.get("offerPrice") or 0)
                order_tax = vat_included(selling_price, CD_DEFAULT_VAT)
                row_data = {
                    "amazon-order-id": f"CD-{order_id}",
                    "merchant-order-id": order_ref,
                    "purchase-date": purchased_at,
                    "last-updated-date": updated_at,
                    "order-status": status,
                    "fulfillment-channel": "Merchant",
                    "sales-channel": "Cdiscount",
                    "order-channel": "Cdiscount.com",
                    "ship-service-level": "Standard",
                    "product-name": "Commande Cdiscount",
                    "sku": f"CD-{order_id}",
                    "asin": "",
                    "item-status": status,
                    "quantity": "1",
                    "currency": currency,
                    "item-price": format_num(selling_price),
                    "item-tax": format_num(order_tax),
                    "shipping-price": "0",
                    "shipping-tax": "0",
                    "gift-wrap-price": "0",
                    "gift-wrap-tax": "0",
                    "item-promotion-discount": "0",
                    "ship-promotion-discount": "0",
                    "ship-city": city,
                    "ship-state": state,
                    "ship-postal-code": postal_code,
                    "ship-country": country,
                    "promotion-ids": "",
                    "is-business-order": is_biz,
                    "purchase-order-number": "",
                    "price-designation": "",
                    "fulfilled-by": "Cdiscount",
                    "buyer-tax-registration-country": "",
                    "buyer-tax-registration-type": "",
                    "is-iba": "false",
                    "order-invoice-type": "",
                    "order-item-id": f"CD-{order_id}-1",
                    "is-prime": "false"
                }
                if year == "2025":
                    rows_2025.append(row_data)
                else:
                    rows_2026.append(row_data)
            else:
                for line in lines:
                    line_status = str(line.get("status") or "")
                    l_status = cd_status(line_status) if line_status else status
                    refunded = "refund" in line_status.lower() or "return" in line_status.lower()
                    qty = int(line.get("quantity") or 1)
                    line_addr = line.get("shippingAddress") or {}

                    offer_obj = line.get("offer") or {}
                    sku = offer_obj.get("sellerProductId") or offer_obj.get("id") or "Sin SKU"
                    p_name = offer_obj.get("productTitle") or sku
                    ean = offer_obj.get("productGtin") or ""

                    s_price = line.get("sellingPrice") or line.get("totalPrice") or {}
                    unit_sales_price = float(s_price.get("unitSalesPrice") or 0)
                    line_shipping = float(s_price.get("shippingCost") or 0)

                    # Si unitSalesPrice es 0, intentar calcular desde totalPrice
                    if unit_sales_price == 0 and "sellingPrice" in s_price and isinstance(s_price["sellingPrice"], (int, float)):
                        tot_val = float(s_price["sellingPrice"])
                        unit_sales_price = (tot_val - line_shipping) / qty if qty > 0 else tot_val

                    item_price = unit_sales_price * qty
                    item_tax = vat_included(item_price, cd_vat_rate(s_price, "offer"))
                    shipping_tax = vat_included(line_shipping, cd_vat_rate(s_price, "shippingFees"))
                    line_id = line.get("orderLineId") or "1"

                    row_data = {
                        "amazon-order-id": f"CD-{order_id}",
                        "merchant-order-id": order_ref,
                        "purchase-date": purchased_at,
                        "last-updated-date": updated_at,
                        "order-status": l_status,
                        "fulfillment-channel": "Merchant",
                        "sales-channel": "Cdiscount",
                        "order-channel": "Cdiscount.com",
                        "ship-service-level": "Standard",
                        "product-name": p_name,
                        "sku": sku,
                        "asin": ean,
                        "item-status": l_status,
                        "quantity": str(qty),
                        "currency": currency,
                        "item-price": format_num(item_price),
                        "item-tax": format_num(item_tax),
                        "shipping-price": format_num(line_shipping),
                        "shipping-tax": format_num(shipping_tax),
                        "gift-wrap-price": "0",
                        "gift-wrap-tax": "0",
                        "item-promotion-discount": "0",
                        "ship-promotion-discount": "0",
                        "ship-city": line_addr.get("city") or city,
                        "ship-state": state,
                        "ship-postal-code": line_addr.get("postalCode") or postal_code,
                        "ship-country": line_addr.get("countryCode") or country,
                        "promotion-ids": "",
                        "is-business-order": is_biz,
                        "purchase-order-number": "",
                        "price-designation": "",
                        "fulfilled-by": "Cdiscount",
                        "buyer-tax-registration-country": "",
                        "buyer-tax-registration-type": "",
                        "is-iba": "false",
                        "order-invoice-type": "",
                        "order-item-id": f"CD-{order_id}-{line_id}",
                        "is-prime": "false"
                    }
                    if year == "2025":
                        rows_2025.append(row_data)
                    else:
                        rows_2026.append(row_data)
                    if refunded:
                        refund_date = cd_refund_date(line, updated_at)
                        returns_by_year.setdefault(refund_date[:4], []).append(
                            return_row(refund_date, f"CD-{order_id}", sku, ean, p_name, qty, line_status)
                        )

        link_header = r.headers.get("Link", "")
        if 'rel="next"' not in link_header:
            break
        page += 1

    print(f"Total pedidos Cdiscount procesados: {total_orders_count}")
    write_csv("ventas_cdiscount_2025.csv", rows_2025)
    write_csv("ventas_cdiscount_2026.csv", rows_2026)
    for year in ("2025", "2026"):
        write_returns(f"devoluciones_cdiscount_{year}.csv", returns_by_year.get(year, []))

# -------------------------------------------------------------
# Temu
# -------------------------------------------------------------
TEMU_DEFAULT_VAT = 0.21
TEMU_PENDING_STATUSES = {1, 2}
TEMU_CANCELLED_STATUSES = {3}
TEMU_SITE_COUNTRIES = {
    109: "ES",
    105: "DE",
    106: "FR",
    107: "IT",
    104: "GB",
}


def temu_ts_to_utc(value) -> str:
    if not value:
        return ""
    try:
        ts = float(value)
        if ts > 1e12:  # milisegundos
            ts /= 1000.0
        return datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+00:00")
    except Exception:
        return ""


def temu_status(raw_status, is_cancelled_pending: bool = False, qty: int = 1, canceled_qty: int = 0) -> str:
    if is_cancelled_pending or (qty == 0 and canceled_qty > 0):
        return "Cancelled"
    try:
        code = int(raw_status)
    except Exception:
        return "Shipped"
    if code in TEMU_CANCELLED_STATUSES:
        return "Cancelled"
    if code in TEMU_PENDING_STATUSES:
        return "Pending"
    return "Shipped"


def _temu_parse_amount_response(result: dict) -> tuple[dict[str, float], float, float, str]:
    """Extrae (precio_linea_por_orderSn, shipping, tax_total, currency) de bg.order.amount.query."""
    currency = str(result.get("currency") or "EUR")
    by_order_sn: dict[str, float] = {}
    for detail in result.get("orderAmountDetailList") or []:
        osn = str(detail.get("orderSn") or "")
        if not osn:
            continue
        raw_val = detail.get("goodsAmount")
        if raw_val is None:
            raw_val = detail.get("supplyPrice")
        try:
            by_order_sn[osn] = float(raw_val or 0)
        except Exception:
            pass
    try:
        shipping = float(result.get("totalShippingAmount") or 0)
    except Exception:
        shipping = 0.0
    try:
        tax = float(result.get("totalTaxAmount") or 0)
    except Exception:
        tax = 0.0
    return by_order_sn, shipping, tax, currency


from typing import Optional

def _temu_supabase_headers() -> Optional[tuple[str, dict]]:
    sb_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    sb_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not sb_url or not sb_key:
        return None
    return sb_url, {
        "apikey": sb_key,
        "Authorization": f"Bearer {sb_key}",
        "Content-Type": "application/json",
    }


def _save_temu_rows_supabase(year: str, rows: list[dict]) -> None:
    cfg = _temu_supabase_headers()
    if not cfg:
        return
    sb_url, headers = cfg
    key = f"external:sales:temu:{year}"
    payload = {
        "key": key,
        "data": {"rows": rows, "count": len(rows)},
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        r = requests.post(
            f"{sb_url}/rest/v1/snapshots",
            params={"on_conflict": "key"},
            headers={**headers, "Prefer": "resolution=merge-duplicates"},
            json=payload,
            timeout=20,
        )
        if r.status_code in (200, 201, 204):
            print(f"☁️ Respaldo Supabase actualizado: {key} ({len(rows)} filas).")
        else:
            print(f"⚠️ No se pudo guardar {key} en Supabase: HTTP {r.status_code}")
    except Exception as err:
        print(f"⚠️ Error guardando respaldo Temu en Supabase ({key}): {err}")


def _restore_temu_from_supabase(year: str) -> bool:
    """Restaura ventas_temu_<year>.csv desde Supabase cuando la API bloquea la IP."""
    cfg = _temu_supabase_headers()
    if not cfg:
        return False
    sb_url, headers = cfg
    key = f"external:sales:temu:{year}"
    try:
        r = requests.get(
            f"{sb_url}/rest/v1/snapshots",
            params={"key": f"eq.{key}", "select": "data"},
            headers=headers,
            timeout=20,
        )
        if r.status_code != 200:
            return False
        items = r.json() or []
        rows = (items[0].get("data") or {}).get("rows") if items else None
        if not rows:
            return False
        write_csv(f"ventas_temu_{year}.csv", rows)
        print(f"☁️ Restaurado ventas_temu_{year}.csv desde respaldo Supabase ({key}).")
        return True
    except Exception as err:
        print(f"⚠️ Error restaurando respaldo Temu desde Supabase ({key}): {err}")
        return False


def sync_temu():
    print("\n--- Sincronizando Temu ---")
    required_keys = ("TEMU_API_BASE_URL", "TEMU_APP_KEY", "TEMU_APP_SECRET", "TEMU_ACCESS_TOKEN")
    temu_env = {k: os.getenv(k, "").strip() for k in required_keys}
    missing = [k for k, v in temu_env.items() if not v]
    if missing:
        print(f"⚠️ Faltan variables Temu en el entorno ({', '.join(missing)}); se intenta respaldo Supabase.")
        for year in ("2025", "2026"):
            _restore_temu_from_supabase(year)
        return

    try:
        from temu_api import TemuApi
    except ImportError:
        print("❌ No se pudo importar TemuApi.")
        return

    api = TemuApi(temu_env)

    rows_2025 = []
    rows_2026 = []
    returns_by_year = {"2025": [], "2026": []}

    goods_cache: dict[int, dict[int, dict]] = {}
    amount_api_denied = False
    api_failed = False

    def get_sku_catalog_info(goods_id: int, sku_id: int) -> dict:
        if goods_id not in goods_cache:
            sku_map: dict[int, dict] = {}
            try:
                detail = api.call("bg.local.goods.detail.query", goodsId=goods_id).get("result") or {}
                for s in detail.get("skuList") or []:
                    sid = int(s.get("skuId") or 0)
                    price_obj = (s.get("price") or {}).get("retailPrice") or {}
                    amount = price_obj.get("amount")
                    currency = price_obj.get("currency") or "EUR"
                    if amount is None:
                        rp = s.get("retailPrice") or {}
                        if rp.get("amount") is not None:
                            try:
                                amount = float(rp["amount"]) / 100.0
                            except Exception:
                                amount = 0.0
                            currency = rp.get("currency") or currency
                    barcodes = s.get("barCodeList") or []
                    ean = ""
                    if barcodes:
                        first = barcodes[0]
                        raw_ean = first.get("barCode") if isinstance(first, dict) else first
                        ean = str(raw_ean or "")
                    sku_map[sid] = {
                        "unit_price": float(amount or 0),
                        "currency": str(currency),
                        "out_sku_sn": str(s.get("outSkuSn") or ""),
                        "ean": ean,
                    }
            except Exception as err:
                print(f"⚠️ Temu goods detail error ({goods_id}): {err}")
            goods_cache[goods_id] = sku_map
        return goods_cache[goods_id].get(sku_id, {})

    page = 1
    page_size = 100
    total_orders = 0
    seen_parent_sns = set()

    print("Descargando pedidos de Temu...")
    while True:
        try:
            res = api.call("bg.order.list.v2.get", pageNumber=page, pageSize=page_size)
        except Exception as err:
            print(f"❌ Error al consultar pedidos Temu (página {page}): {err}")
            api_failed = True
            break

        result = res.get("result") or {}
        items = result.get("pageItems") or result.get("dataList") or []
        if not items:
            break

        for entry in items:
            parent = entry.get("parentOrderMap") or entry
            order_lines = entry.get("orderList") or []
            parent_sn = str(parent.get("parentOrderSn") or "")
            if not parent_sn or parent_sn in seen_parent_sns:
                continue
            seen_parent_sns.add(parent_sn)

            purchase_date = temu_ts_to_utc(parent.get("parentOrderTime"))
            if not purchase_date or len(purchase_date) < 4:
                continue
            year = purchase_date[:4]
            if year not in ("2025", "2026"):
                continue

            total_orders += 1
            updated_date = temu_ts_to_utc(parent.get("updateTime") or parent.get("parentOrderTime"))
            parent_status = parent.get("parentOrderStatus")
            site_id = int(parent.get("siteId") or 0)
            country = TEMU_SITE_COUNTRIES.get(site_id, "ES")

            amount_by_line: dict[str, float] = {}
            order_shipping = 0.0
            order_currency = "EUR"
            if not amount_api_denied:
                try:
                    amt_res = api.call("bg.order.amount.query", parentOrderSn=parent_sn).get("result") or {}
                    amount_by_line, order_shipping, _order_tax, order_currency = _temu_parse_amount_response(amt_res)
                except RuntimeError as err:
                    if "3000032" in str(err):
                        amount_api_denied = True
                        print(
                            "⚠️ Temu bg.order.amount.query no autorizado en el token (3000032). "
                            "Usando precio retail actual de bg.local.goods.detail.query como respaldo."
                        )
                    else:
                        print(f"⚠️ Temu bg.order.amount.query error ({parent_sn}): {err}")

            for idx, line in enumerate(order_lines):
                order_sn = str(line.get("orderSn") or f"{idx + 1}")
                qty_raw = int(line.get("quantity") or 0)
                orig_qty = int(line.get("originalOrderQuantity") or qty_raw or 1)
                canceled_qty = int(line.get("canceledQuantityBeforeShipment") or 0)
                status = temu_status(
                    line.get("orderStatus", parent_status),
                    bool(line.get("isCancelledDuringPending")),
                    qty_raw,
                    canceled_qty,
                )
                qty = qty_raw if qty_raw > 0 else orig_qty

                goods_id = int(line.get("goodsId") or 0)
                sku_id = int(line.get("skuId") or 0)
                product_list = line.get("productList") or []
                ext_code = ""
                if product_list and isinstance(product_list[0], dict):
                    ext_code = str(product_list[0].get("extCode") or "")

                cat_info = get_sku_catalog_info(goods_id, sku_id) if goods_id else {}
                sku = ext_code or cat_info.get("out_sku_sn") or str(sku_id or goods_id or "Sin SKU")
                ean = cat_info.get("ean") or ""
                p_name = str(line.get("goodsName") or line.get("originalGoodsName") or sku)

                if order_sn in amount_by_line:
                    item_price = amount_by_line[order_sn]
                else:
                    unit_price = float(cat_info.get("unit_price") or 0)
                    item_price = unit_price * qty

                currency = order_currency if order_sn in amount_by_line else (cat_info.get("currency") or "EUR")
                item_tax = vat_included(item_price, TEMU_DEFAULT_VAT)
                ship_share = order_shipping if idx == 0 else 0.0
                ship_tax_share = vat_included(ship_share, TEMU_DEFAULT_VAT)

                row_data = {
                    "amazon-order-id": f"TM-{parent_sn}",
                    "merchant-order-id": parent_sn,
                    "purchase-date": purchase_date,
                    "last-updated-date": updated_date,
                    "order-status": status,
                    "fulfillment-channel": "Merchant",
                    "sales-channel": "Temu",
                    "order-channel": "Temu.com",
                    "ship-service-level": "Standard",
                    "product-name": p_name,
                    "sku": sku,
                    "asin": ean,
                    "item-status": status,
                    "quantity": str(qty),
                    "currency": currency,
                    "item-price": format_num(item_price),
                    "item-tax": format_num(item_tax),
                    "shipping-price": format_num(ship_share),
                    "shipping-tax": format_num(ship_tax_share),
                    "gift-wrap-price": "0",
                    "gift-wrap-tax": "0",
                    "item-promotion-discount": "0",
                    "ship-promotion-discount": "0",
                    "ship-city": "",
                    "ship-state": "",
                    "ship-postal-code": "",
                    "ship-country": country,
                    "promotion-ids": "",
                    "is-business-order": "false",
                    "purchase-order-number": "",
                    "price-designation": "",
                    "fulfilled-by": "Temu",
                    "buyer-tax-registration-country": "",
                    "buyer-tax-registration-type": "",
                    "is-iba": "false",
                    "order-invoice-type": "",
                    "order-item-id": f"TM-{order_sn}",
                    "is-prime": "false",
                }
                if year == "2025":
                    rows_2025.append(row_data)
                else:
                    rows_2026.append(row_data)

        total_num = int(result.get("totalItemNum") or result.get("totalCount") or 0)
        if len(items) < page_size or (total_num and page * page_size >= total_num):
            break
        page += 1

    print(f"Total pedidos Temu procesados: {total_orders}")
    if api_failed and total_orders == 0:
        print("⚠️ No se sobrescriben los CSV de Temu tras el error de API; buscando respaldo en Supabase...")
        for year in ("2025", "2026"):
            _restore_temu_from_supabase(year)
        return
    write_csv("ventas_temu_2025.csv", rows_2025)
    write_csv("ventas_temu_2026.csv", rows_2026)
    _save_temu_rows_supabase("2025", rows_2025)
    _save_temu_rows_supabase("2026", rows_2026)
    for year in ("2025", "2026"):
        write_returns(f"devoluciones_temu_{year}.csv", returns_by_year.get(year, []))


if __name__ == "__main__":
    sync_prestashop()
    sync_cdiscount()
    sync_temu()
    print("\n🎉 Sincronización de ventas de PrestaShop, Cdiscount y Temu completada con éxito.")

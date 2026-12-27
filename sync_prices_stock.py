#!/usr/bin/env python3
"""
Script de Sincronización Automática de Precios y Stock con Amazon SP-API.

Uso:
    python3 sync_prices_stock.py --csv=mi_archivo.csv [--dry-run]
    python3 sync_prices_stock.py --sku=MI_SKU --precio=15.99
    python3 sync_prices_stock.py --sku=MI_SKU --stock=25 --lead-time=2
    python3 sync_prices_stock.py --sku=MI_SKU --precio=19.95 --stock=10

Formatos de CSV soportados (delimitador ';' o ','):
    sku;precio;stock;lead_time_days
    27593SGFBA;12.50;;
    2676192CLM;28.90;50;2
"""

import os
import sys
import time
import csv
import argparse
import json
from typing import Optional
from datetime import datetime
import requests
from auth import get_access_token, get_base_url

# Marketplaces de la región EU soportados
MARKETPLACES = {
    "ES": {"id": "A1RKKUPIHCS9HS", "name": "España", "currency": "EUR"},
    "FR": {"id": "A13V1IB3VIYZZH", "name": "Francia", "currency": "EUR"},
    "IT": {"id": "APJ6JRA9NG5V4", "name": "Italia", "currency": "EUR"},
    "DE": {"id": "A1PA6795UKMFR9", "name": "Alemania", "currency": "EUR"},
}

# Países admitidos solo en las filas de un CSV o con --pais. Van aparte de MARKETPLACES porque otros
# scripts (ofertas, DCasa) lo importan y no deben actuar en ellos.
EXTRA_MARKETPLACES = {
    "NL": {"id": "A1805IZSGTT6HS", "name": "Países Bajos", "currency": "EUR"},
    "BE": {"id": "AMEN7PMS3EDWL", "name": "Bélgica", "currency": "EUR"},
}

# Excepción de precio que prevalece sobre las reglas generales. España no está
# incluida y conserva su precio normal.
FIXED_PRICE_OVERRIDES = {
    ("5878SGFBA", "A1PA6795UKMFR9"): 39.99,  # Alemania
    ("5878SGFBA", "APJ6JRA9NG5V4"): 39.99,  # Italia
    ("5878SGFBA", "A13V1IB3VIYZZH"): 39.99,  # Francia
    ("25410RGSGFBA", "A1PA6795UKMFR9"): 35.00,  # Alemania
    ("25410RGSGFBA", "A13V1IB3VIYZZH"): 39.00,  # Francia
    ("25410RGSGFBA", "APJ6JRA9NG5V4"): 39.00,  # Italia
    ("6047SGFBA", "A1PA6795UKMFR9"): 27.00,  # Alemania
    ("6047SGFBA", "A13V1IB3VIYZZH"): 29.99,  # Francia
    ("6047SGFBA", "APJ6JRA9NG5V4"): 29.99,  # Italia
    ("2890438CLMFBA", "A1PA6795UKMFR9"): 35.00,  # Alemania
    ("2890438CLMFBA", "A13V1IB3VIYZZH"): 39.00,  # Francia
    ("2890438CLMFBA", "APJ6JRA9NG5V4"): 39.00,  # Italia
    ("2684319CLMFBA", "A1PA6795UKMFR9"): 19.99,  # Alemania
    ("2684319CLMFBA", "A13V1IB3VIYZZH"): 23.99,  # Francia
    ("2684319CLMFBA", "APJ6JRA9NG5V4"): 23.99,  # Italia
    ("22212445CLMFBA", "A1PA6795UKMFR9"): 29.00,  # Alemania
    ("22212445CLMFBA", "A13V1IB3VIYZZH"): 34.00,  # Francia
    ("22212445CLMFBA", "APJ6JRA9NG5V4"): 34.00,  # Italia
    ("27760SGRGFBA", "A1PA6795UKMFR9"): 35.00,  # Alemania
    ("27760SGRGFBA", "A13V1IB3VIYZZH"): 39.00,  # Francia
    ("27760SGRGFBA", "APJ6JRA9NG5V4"): 39.00,  # Italia
    ("880VCIFBA", "A1PA6795UKMFR9"): 21.00,  # Alemania
    ("880VCIFBA", "A13V1IB3VIYZZH"): 22.00,  # Francia
    ("880VCIFBA", "APJ6JRA9NG5V4"): 22.00,  # Italia
}

SELLER_ID = os.getenv("SP_API_SELLER_ID", "A3RY0L9OY3TPHI").strip()
DEFAULT_MARKETPLACE_ID = os.getenv("SP_API_MARKETPLACE_IDS", "A1RKKUPIHCS9HS").split(",")[0].strip()
MAX_ATTEMPTS = 5
RETRY_BASE_SECONDS = 3
REQUEST_TIMEOUT_SECONDS = 30
PRICE_CAMPAIGN_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "price_campaign_protection.json")


def load_active_price_campaign() -> dict:
    if not os.path.exists(PRICE_CAMPAIGN_FILE):
        return {}
    try:
        with open(PRICE_CAMPAIGN_FILE, "r", encoding="utf-8") as f:
            campaign = json.load(f)
        start = datetime.fromisoformat(campaign.get("protectionStartAt", campaign["startAt"]).replace("Z", "+00:00"))
        end = datetime.fromisoformat(campaign["endAt"].replace("Z", "+00:00"))
        now = datetime.now().astimezone()
        if start.tzinfo is None or end.tzinfo is None or not start <= now < end:
            return {}
        campaign["_protected_skus"] = {str(x).strip().upper() for x in campaign["skus"]}
        campaign["_marketplaces"] = {str(x).strip().upper() for x in campaign.get("marketplaces", ["ES"])}
        return campaign
    except Exception as exc:
        log(f"⚠️ Manifiesto de promoción inválido ({exc}); se mantiene la sincronización normal de precios.")
        return {}


def resolve_marketplace(country_code_or_id: Optional[str]) -> tuple:
    """Devuelve (marketplace_id, currency, country_name)."""
    if not country_code_or_id:
        return DEFAULT_MARKETPLACE_ID, "EUR", "España (por defecto)"
    
    code = country_code_or_id.strip().upper()
    supported = {**MARKETPLACES, **EXTRA_MARKETPLACES}
    if code in supported:
        m = supported[code]
        return m["id"], m["currency"], m["name"]
    
    # Comprobar si han pasado el ID directamente (ej: A1RKKUPIHCS9HS)
    for v in supported.values():
        if v["id"] == code:
            return v["id"], v["currency"], v["name"]
            
    return code, "EUR", code


def log(msg: str):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] {msg}")


def _first_value(attr) -> Optional[float]:
    try:
        v = float(str(attr[0]["schedule"][0]["value_with_tax"]).replace(",", "."))
        return v if v > 0 else None
    except (IndexError, KeyError, TypeError, ValueError):
        return None


def price_bounds_fix(sku: str, price: float, marketplace_id: str) -> dict:
    """
    Misma regla que backend/src/lib/priceBounds.ts: con oferta (discounted_price no caducado)
    el mínimo es la mitad de la oferta; sin oferta, un mínimo por encima del precio baja a la mitad
    del precio; si el precio nuevo supera el máximo, el máximo pasa a ser el doble del precio.
    """
    url = f"{get_base_url()}/listings/2021-08-01/items/{SELLER_ID}/{sku}?marketplaceIds={marketplace_id}&includedData=attributes"
    try:
        res = requests.get(url, headers={"x-amz-access-token": get_access_token()}, timeout=20)
        if res.status_code != 200:
            return {}
        offers = res.json().get("attributes", {}).get("purchasable_offer", [])
    except Exception:
        return {}
    offer = next((o for o in offers if o.get("audience", "ALL") == "ALL"), None)
    if not offer:
        return {}

    now = datetime.utcnow().isoformat()
    sale = None
    for d in offer.get("discounted_price", []):
        for s in d.get("schedule", []):
            end_at = s.get("end_at")
            value = _first_value([{"schedule": [s]}])
            if value is None or (end_at and end_at <= now):
                continue
            sale = value if sale is None else min(sale, value)

    cur_min = _first_value(offer.get("minimum_seller_allowed_price"))
    cur_max = _first_value(offer.get("maximum_seller_allowed_price"))
    fix = {}
    if sale is not None:
        if cur_min != round(sale / 2, 2):
            fix["minimum_seller_allowed_price"] = round(sale / 2, 2)
    elif cur_min is not None and cur_min > price:
        fix["minimum_seller_allowed_price"] = round(price / 2, 2)
    if cur_max is not None and cur_max < price:
        fix["maximum_seller_allowed_price"] = round(price * 2, 2)
    return fix


def update_listing_item(
    sku: str,
    price: Optional[float] = None,
    stock: Optional[int] = None,
    lead_time_days: int = 2,
    currency: str = "EUR",
    marketplace_id: str = DEFAULT_MARKETPLACE_ID,
    dry_run: bool = False,
) -> dict:
    """
    Envía una petición PATCH a Listings Items API para actualizar precio, stock o ambos.
    """
    if price is None and stock is None:
        return {"success": False, "sku": sku, "message": "No se especificó ni precio ni stock."}

    # Este SKU mantiene un precio fijo en DE/IT/FR incluso si el llamador
    # proporciona otro precio. El marketplace ES queda fuera de la excepción.
    if price is not None:
        price = FIXED_PRICE_OVERRIDES.get((sku, marketplace_id), price)

    patches = []

    # 1. Parche de Precio (con mínimo/máximo ajustados si el precio nuevo queda fuera de ellos)
    if price is not None:
        offer = {
            "currency": currency,
            "marketplace_id": marketplace_id,
            "our_price": [{"schedule": [{"value_with_tax": round(float(price), 2)}]}],
        }
        if not dry_run:
            for attr, value in price_bounds_fix(sku, round(float(price), 2), marketplace_id).items():
                log(f"   ↕️ SKU {sku}: {attr} -> {value}")
                offer[attr] = [{"schedule": [{"value_with_tax": value}]}]
        patches.append({
            "op": "replace",
            "path": "/attributes/purchasable_offer",
            "value": [offer],
        })

    # 2. Parche de Stock (Fulfillment Availability para FBM)
    if stock is not None:
        patches.append({
            "op": "replace",
            "path": "/attributes/fulfillment_availability",
            "value": [
                {
                    "fulfillment_channel_code": "DEFAULT",
                    "quantity": int(stock),
                    "lead_time_to_ship_max_days": int(lead_time_days),
                }
            ],
        })

    payload = {
        "productType": "PRODUCT",
        "patches": patches,
    }

    if dry_run:
        log(f"   [DRY-RUN] Simulado SKU={sku} | Precio={price} | Stock={stock}")
        return {"success": True, "sku": sku, "dry_run": True, "payload": payload}

    base_url = get_base_url()
    url = f"{base_url}/listings/2021-08-01/items/{SELLER_ID}/{sku}?marketplaceIds={marketplace_id}"

    # Reintentos ante rate limiting (429), errores 5xx y cortes de red. El PATCH es un "replace"
    # con valores absolutos, así que repetirlo es seguro aunque Amazon ya lo hubiera aplicado.
    last_error = ""
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            headers = {
                "x-amz-access-token": get_access_token(),
                "Content-Type": "application/json",
            }
            res = requests.patch(url, headers=headers, json=payload, timeout=REQUEST_TIMEOUT_SECONDS)
            if res.status_code == 200:
                data = res.json()
                return {
                    "success": True,
                    "sku": sku,
                    "status": data.get("status"),
                    "submissionId": data.get("submissionId"),
                    "issues": data.get("issues", []),
                }
            if res.status_code != 429 and res.status_code < 500:
                return {
                    "success": False,
                    "sku": sku,
                    "status_code": res.status_code,
                    "error": res.text,
                }
            last_error = f"HTTP {res.status_code}"
        except requests.RequestException as exc:
            last_error = f"{type(exc).__name__}: {exc}"

        if attempt < MAX_ATTEMPTS:
            wait = RETRY_BASE_SECONDS * attempt
            log(f"   ⚠️ SKU {sku}: {last_error}. Reintentando en {wait}s (intento {attempt}/{MAX_ATTEMPTS})...")
            time.sleep(wait)

    return {"success": False, "sku": sku, "error": f"Sin éxito tras {MAX_ATTEMPTS} intentos ({last_error})"}


def process_csv(csv_path: str, country: Optional[str] = None, dry_run: bool = False, delay_seconds: float = 0.5, skip_manual: bool = False):
    """
    Lee un archivo CSV con columnas sku, precio, stock, lead_time_days y opcionalmente pais/marketplace.
    Con skip_manual no cambia el precio de los SKU/país con precio puesto a mano en el panel.
    """
    if not os.path.exists(csv_path):
        log(f"❌ El archivo no existe: {csv_path}")
        sys.exit(1)

    default_mk_id, default_curr, default_name = resolve_marketplace(country)

    with open(csv_path, "r", encoding="utf-8-sig") as f:
        # Detectar delimitador (; o ,)
        sample = f.read(2048)
        f.seek(0)
        delimiter = ";" if ";" in sample else ","
        reader = csv.DictReader(f, delimiter=delimiter)

        # Normalizar nombres de columnas a minúsculas
        fieldnames = [fn.strip().lower() for fn in (reader.fieldnames or [])]
        rows = list(reader)

    log(f"📄 Procesando {len(rows)} filas desde {csv_path}...")
    log(f"   Mercado base: {default_name} ({default_mk_id})")
    log(f"   Modo: {'[SIMULACIÓN DRY-RUN]' if dry_run else '[REAL EN AMAZON SP-API]'}")

    manual: dict = {}
    if skip_manual:
        try:
            from price_overrides import load_manual_prices
            manual = load_manual_prices()
        except Exception as e:
            raise RuntimeError("No se pudieron cargar los precios manuales; se cancela el paso de precios fijos para no sobrescribirlos") from e

    campaign = load_active_price_campaign()
    if campaign:
        log(f"🏷️ Protección activa para campaña {campaign.get('campaignId', 'sin ID')} ({len(campaign['_protected_skus'])} SKU).")
    success_count = 0
    error_count = 0

    for i, row in enumerate(rows, 1):
        # Normalizar claves y valores
        normalized = {k.strip().lower(): (v.strip() if v else "") for k, v in row.items() if k}
        sku = normalized.get("sku")

        # Ignorar comentarios o filas vacías
        if not sku or sku.startswith("#"):
            continue

        row_country = normalized.get("pais") or normalized.get("country") or normalized.get("marketplace")
        if row_country:
            mk_id, curr, mk_name = resolve_marketplace(row_country)
        else:
            mk_id, curr, mk_name = default_mk_id, default_curr, default_name

        raw_price = normalized.get("precio") or normalized.get("price")
        raw_stock = normalized.get("stock") or normalized.get("cantidad") or normalized.get("quantity")
        raw_lead = normalized.get("lead_time_days") or normalized.get("lead_time") or "2"

        price = None
        if raw_price:
            try:
                price = float(raw_price.replace(",", "."))
            except ValueError:
                log(f"⚠️ [{i}/{len(rows)}] SKU {sku}: precio inválido '{raw_price}'. Se omite precio.")

        if (campaign and sku.strip().upper() in campaign["_protected_skus"]
                and mk_id in {MARKETPLACES.get(code, {}).get("id") for code in campaign["_marketplaces"]}):
            if price is not None:
                log(f"🔒 [{i}/{len(rows)}] SKU {sku}: se omite precio de fixed_prices durante la campaña; stock sigue permitido.")
            price = None

        stock = None
        if raw_stock:
            try:
                stock = int(raw_stock)
            except ValueError:
                log(f"⚠️ [{i}/{len(rows)}] SKU {sku}: stock inválido '{raw_stock}'. Se omite stock.")

        lead_time = 2
        try:
            lead_time = int(raw_lead)
        except ValueError:
            lead_time = 2

        country_code = next((c for c, m in MARKETPLACES.items() if m["id"] == mk_id), None)
        if price is not None and country_code in manual.get(sku, {}):
            # El panel manda: se envía su precio. Antes se omitía el precio, pero el feed diario
            # tampoco lo envía para SKU con precio de panel, así que nadie lo aplicaba en Amazon.
            panel_price = manual[sku][country_code]
            if round(float(panel_price), 2) != round(float(price), 2):
                log(f"🎛️ [{i}/{len(rows)}] [{mk_name}] {sku}: precio del panel ({panel_price}) manda sobre el CSV ({price}).")
            price = float(panel_price)

        if price is None and stock is None:
            continue

        cambios = []
        if price is not None:
            cambios.append(f"Precio={price:.2f} {curr}")
        if stock is not None:
            cambios.append(f"Stock={stock} (Lead={lead_time}d)")

        log(f"🔄 [{i}/{len(rows)}] [{mk_name}] Actualizando SKU '{sku}' -> {', '.join(cambios)}...")

        result = update_listing_item(
            sku=sku,
            price=price,
            stock=stock,
            lead_time_days=lead_time,
            currency=curr,
            marketplace_id=mk_id,
            dry_run=dry_run,
        )

        if result.get("success"):
            success_count += 1
            log(f"   ✅ Aceptado por Amazon (Submission: {result.get('submissionId', 'DRY-RUN')})")
        else:
            error_count += 1
            log(f"   ❌ Error en SKU {sku}: {result.get('error') or result.get('message')}")

        if not dry_run and delay_seconds > 0:
            time.sleep(delay_seconds)

    log("=" * 70)
    log(f"🏁 Finalizado: {success_count} correctos, {error_count} errores de un total de {len(rows)} filas.")
    log("=" * 70)


def main():
    parser = argparse.ArgumentParser(description="Sincronizador de Precios y Stock con Amazon SP-API")
    parser.add_argument("--csv", help="Ruta al archivo CSV con las actualizaciones")
    parser.add_argument("--pais", choices=[*MARKETPLACES, *EXTRA_MARKETPLACES], help="País destino (ES=España, FR=Francia, IT=Italia, DE=Alemania, NL=Países Bajos, BE=Bélgica)")
    parser.add_argument("--sku", help="SKU individual a actualizar")
    parser.add_argument("--precio", type=float, help="Nuevo precio para el SKU individual")
    parser.add_argument("--stock", type=int, help="Nuevo stock FBM para el SKU individual")
    parser.add_argument("--lead-time", type=int, default=2, help="Días de preparación (por defecto: 2)")
    parser.add_argument("--dry-run", action="store_true", help="Simula los cambios sin enviarlos a Amazon")
    parser.add_argument("--delay", type=float, default=0.5, help="Pausa entre peticiones en segundos (por defecto: 0.5s)")
    parser.add_argument("--skip-manual", action="store_true", help="No cambia el precio de los SKU/país con precio puesto a mano en el panel")

    args = parser.parse_args()

    if args.csv:
        process_csv(args.csv, country=args.pais, dry_run=args.dry_run, delay_seconds=args.delay, skip_manual=args.skip_manual)
    elif args.sku:
        if args.precio is None and args.stock is None:
            print("❌ Debes especificar al menos --precio o --stock para el SKU.")
            sys.exit(1)

        mk_id, curr, mk_name = resolve_marketplace(args.pais)
        log(f"Actualizando SKU '{args.sku}' en [{mk_name}] (Precio: {args.precio}, Stock: {args.stock})...")
        res = update_listing_item(
            sku=args.sku,
            price=args.precio,
            stock=args.stock,
            lead_time_days=args.lead_time,
            currency=curr,
            marketplace_id=mk_id,
            dry_run=args.dry_run,
        )
        if res.get("success"):
            log(f"✅ ¡Actualización aceptada por Amazon! SubmissionId: {res.get('submissionId')}")
        else:
            log(f"❌ Error al actualizar: {res.get('error') or res.get('message')}")
            sys.exit(1)
    else:
        parser.print_help()


if __name__ == "__main__":
    main()

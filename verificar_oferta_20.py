#!/usr/bin/env python3
"""
Comprueba si el precio de la campaña -20% ya se ve en Amazon (ES/DE/FR/IT) y avisa.

Amazon acepta el `discounted_price` al instante pero puede tardar hasta 24 h en aplicar el
precio de venta. Este script recorre las 209 ofertas de `plan_oferta_20_2026.csv`, compara el
precio que devuelve la Product Pricing API con el precio de oferta y deja un CSV + notificación.

Uso:
    python3 verificar_oferta_20.py                 # todas
    python3 verificar_oferta_20.py --limite=10     # muestra
    python3 verificar_oferta_20.py --solo-pendientes
"""

import argparse
import csv
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone

import requests

from auth import get_access_token, get_base_url
from sync_prices_stock import MARKETPLACES, SELLER_ID

REPO = os.path.dirname(os.path.abspath(__file__))
PLAN = os.path.join(REPO, "plan_oferta_20_2026.csv")
CSV_OUT = os.path.join(REPO, "ofertas_20_verificacion.csv")
ESTADO_KEY = os.path.join(REPO, ".ofertas_20_ultima_verificacion.json")


def notificar(titulo, mensaje):
    try:
        subprocess.run(["osascript", "-e",
                        f'display notification {json.dumps(mensaje, ensure_ascii=False)} with title {json.dumps(titulo, ensure_ascii=False)} sound name "Glass"'],
                       check=False, timeout=15)
    except Exception:
        pass


def precios_visibles(asin, marketplace_id):
    """Precios de nuestras ofertas (todas las condiciones) para un ASIN."""
    for intento in range(4):
        res = requests.get(f"{get_base_url()}/products/pricing/v0/items/{asin}/offers",
                           headers={"x-amz-access-token": get_access_token()},
                           params={"MarketplaceId": marketplace_id, "ItemCondition": "New"}, timeout=30)
        if res.status_code == 429:
            time.sleep(4 * (intento + 1))
            continue
        if res.status_code != 200:
            return None
        return [o["ListingPrice"]["Amount"] for o in res.json().get("payload", {}).get("Offers", [])
                if o.get("SellerId") == SELLER_ID]
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limite", type=int, default=0)
    args = ap.parse_args()

    inv = {}
    with open(os.path.join(REPO, "inventario_fba.csv"), newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f, delimiter=";"):
            inv[row["SKU"]] = row["ASIN"]

    plan = [r for r in csv.DictReader(open(PLAN, encoding="utf-8-sig"), delimiter=";")
            if not r["sku"].startswith("amzn.")]
    if args.limite:
        plan = plan[: args.limite]

    visibles, pendientes, errores = [], [], []
    for i, r in enumerate(plan, 1):
        asin = inv.get(r["sku"], "")
        if not asin:
            errores.append((r["sku"], r["pais"], "sin ASIN en inventario")); continue
        precios = precios_visibles(asin, MARKETPLACES[r["pais"]]["id"])
        if precios is None:
            errores.append((r["sku"], r["pais"], "sin respuesta de pricing"))
        elif any(abs(p - float(r["precio_oferta"])) < 0.02 for p in precios):
            visibles.append((r["sku"], r["pais"], r["precio_oferta"], precios))
        else:
            pendientes.append((r["sku"], r["pais"], r["precio_oferta"], precios))
        time.sleep(2.1)  # getItemOffers: 0.5 req/s
        if i % 25 == 0:
            print(f"  {i}/{len(plan)}", flush=True)

    with open(CSV_OUT, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["sku", "pais", "precio_oferta", "precios_vistos", "estado"])
        for grupo, etiqueta in ((visibles, "visible"), (pendientes, "pendiente"), (errores, "error")):
            for x in grupo:
                w.writerow([x[0], x[1], x[2] if len(x) > 2 else "", ",".join(map(str, x[3])) if len(x) > 3 else "", etiqueta])

    resumen = {"at": datetime.now(timezone.utc).isoformat(), "total": len(plan),
               "visibles": len(visibles), "pendientes": len(pendientes), "errores": len(errores)}
    with open(ESTADO_KEY, "w", encoding="utf-8") as f:
        json.dump(resumen, f)

    print(f"Visibles: {len(visibles)} | pendientes: {len(pendientes)} | errores: {len(errores)} -> {CSV_OUT}")
    if pendientes:
        notificar("Oferta -20%: aún sin aplicar",
                  f"{len(visibles)}/{len(plan)} ofertas ya con precio rebajado; {len(pendientes)} pendientes en Amazon")
    else:
        notificar("Oferta -20% activa", f"{len(visibles)}/{len(plan)} ofertas con precio rebajado en Amazon")


if __name__ == "__main__":
    sys.exit(main())

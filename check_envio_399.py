#!/usr/bin/env python3
"""Monitor diario: verifica que los pedidos MFN nuevos de Alemania con SKU *DCI o *SGI
cobran 3,99 € de envío (plantilla legacy-template-id).
- Registra todos los pedidoslaus en logs/envio_399_monitor.csv
- Si encuentra algún SKU *DCI/*SGI SIN 3,99 € -> escribe un alerta en logs/envio_399_ALERTAS.csv
  y lanza una notificación macOS.
Uso directo o por launchd. Reanudable (procesa soloLastError 48h).
"""
import os, sys, csv, time, json, subprocess
import requests

ROOT = os.path.dirname(os.path.abspath(__file__))
os.chdir(ROOT)
sys.path.insert(0, ROOT)
from auth import get_access_token, get_base_url

DE_MP = "A1PA6795UKMFR9"
LOG = "logs/envio_399_monitor.csv"
ALERTAS = "logs/envio_399_ALERTAS.csv"
LAST = "logs/envio_399_last.json"
os.makedirs("logs", exist_ok=True)

def log(m): print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {m}", flush=True)

def fetch_orders(params):
    out = []
    while True:
        for a in range(5):
            r = requests.get(f"{get_base_url()}/orders/v0/orders",
                             headers={"x-amz-access-token": get_access_token()}, params=params)
            if r.status_code == 200: break
            time.sleep(2**a)
        d = r.json().get("payload", {})
        out += d.get("Orders", [])
        ni = d.get("NextToken")
        if not ni: break
        params = {**{k: v for k, v in params.items() if k != "NextToken"}, "NextToken": ni}
    return out

def main():
    try: last = json.load(open(LAST))
    except Exception: last = {}
    since = last.get("lastUpdatedAfter")
    if since:
        import datetime
        from_ts = datetime.datetime.strptime(since, "%Y-%m-%dT%H:%M:%SZ") - datetime.timedelta(hours=6)
        since = from_ts.strftime("%Y-%m-%dT%H:%M:%SZ")
    else:
        since = "2026-10-26T00:00:00Z"

    orders = fetch_orders({"LastUpdatedAfter": since,
                           "MarketplaceIds": DE_MP,
                           "FulfillmentChannel": "MFN",
                           "MaxResultsPerPage": 100})
    if not orders:
        log("sin pedidos nuevos"); last["lastUpdatedAfter"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()); json.dump(last, open(LAST, "w")); return
    n_items = 0; fallos = []
    log(f"pedidos MFN DE a revisar: {len(orders)}")
    for o in orders:
        oid = o["AmazonOrderId"]; dt = o.get("PurchaseDate", "")[:10]
        r = requests.get(f"{get_base_url()}/orders/v0/orders/{oid}/orderItems", headers={"x-amz-access-token": get_access_token()})
        d = r.json()
        items = d["payload"]["OrderItems"] if isinstance(d.get("payload"), dict) and "OrderItems" in d["payload"] else d.get("OrderItems", [])
        for i in items:
            sku = (i.get("SellerSKU") or "")
            if not (sku.endswith("DCI") or sku.endswith("SGI")): continue
            n_items += 1
            ship = (i.get("ShippingPrice") or {}).get("Amount")
            ship = f"{ship}" if ship else "0"
            ok = ship == "3.99"
            with open(LOG, "a", newline="", encoding="utf-8-sig") as f:
                csv.writer(f).writerow([time.strftime("%Y-%m-%d %H:%M:%S"), oid, dt, sku, i.get("ItemPrice",{}).get("Amount"), ship, o.get("OrderStatus"), "OK" if ok else "FALLO"])
            if not ok:
                fallos.append([time.strftime("%Y-%m-%d %H:%M:%S"), oid, dt, sku, ship])
    if fallos:
        with open(ALERTAS, "a", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f); [w.writerow(x) for x in fallos]
        msg = f"⚠️ {len(fallos)} pedidos DCI/SGI en .de SIN 3,99 € de envío. Ver {ALERTAS}"
        log(msg)
        try:
            subprocess.run(["osascript", "-e", f'display notification "{msg}" with title "Amazon .de" sound name "Basso"'], timeout=10)
        except Exception: pass
    else:
        log(f"OK: {n_items} items DCI/SGI revisados, todos con 3,99 € (o sin pedidos)")
    last["lastUpdatedAfter"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    json.dump(last, open(LAST, "w"))

if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Reasigna los SKUs DCI de Alemania a la plantilla de envío por defecto (la que cobra 3,99 €)
poniendo a None su atributo merchant_shipping_group via Listings Items API (PATCH).
Uso: python3 dci_reasignar_default.py test                  # prueba con 1 SKU
     python3 dci_reasignar_default.py                      # DRY-RUN (lista lo que haría)
     python3 dci_reasignar_default.py apply                # aplica a todos
     python3 dci_reasignar_default.py apply 500            # aplica a los primeros 500
Reanudable: guarda el cache de productType en sgi_reasignar_cache.json y lo salta si ya se hizo bien.
"""
import os, sys, json, time, csv, urllib.parse, argparse
import requests

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
os.chdir(ROOT)
from auth import get_access_token, get_base_url

DE_MP = "A1PA6795UKMFR9"
SELLER = "A3RY0L9OY3TPHI"
CACHE = "sgi_reasignar_cache.json"
DONE = "sgi_reasignar_done.json"
TAG = "395e11ea-3c51-4820-aa8f-74e6cf2a4e72"  # plantilla actual de los DCI (anunciada 'GRUPO 4', envío 0 €)

def log(m): print(f"[{time.strftime('%H:%M:%S')}] {m}", flush=True)

SKUS = []
with open("de_all_listing_report.tsv", encoding="utf-8-sig") as f:
    for row in csv.DictReader(f, delimiter="\t"):
        sku = row["seller-sku"].strip()
        if sku.endswith("SGI"):
            SKUS.append(sku)
SKUS = sorted(set(SKUS))
log(f"SGI objetivo: {len(SKUS)}")

try: cache = json.load(open(CACHE))
except Exception: cache = {}
try: done = json.load(open(DONE))
except Exception: done = {}

def call(method, sku, body=None, params=None):
    url = f"{get_base_url()}/listings/2021-08-01/items/{SELLER}/{urllib.parse.quote(sku, safe='')}"
    for a in range(7):
        try:
            r = requests.request(method, url,
                params={"marketplaceIds": DE_MP, **(params or {})}, json=body,
                headers={"x-amz-access-token": get_access_token(), "Content-Type": "application/json"},
                timeout=60)
        except requests.RequestException:
            time.sleep(2**a); continue
        if r.status_code in (429, 500, 503):
            time.sleep(2**a); continue
        return r.status_code, (r.json() if r.text else {})
    return 0, {}

def get_product_type(sku):
    if sku in cache: return cache[sku]
    st, d = call("GET", sku, params={"includedData": "summaries"})
    if st != 200:
        cache[sku] = None
        return None
    pt = None
    for s in d.get("summaries", []):
        pt = s.get("productType"); break
    cache[sku] = pt
    return pt

def patch_clear_group(sku, pt):
    """Asigna la plantilla por defecto (legacy-template-id = 3,99 €) probada en test."""
    body = {
        **({"productType": pt} if pt else {}),
        "patches": [{"op": "replace", "path": "/attributes/merchant_shipping_group",
                     "value": [{"value": "legacy-template-id", "marketplace_id": DE_MP}]}],
    }
    st, d = call("PATCH", sku, body=body, params={"issuedLocale": "de_DE"})
    fatal = [x for x in d.get("issues", []) if x.get("severity") == "ERROR"]
    if st in (200, 202) and not fatal:
        return st, "legacy-template-id", []
    return st, "none", fatal if fatal else d.get("issues", [])

mode = sys.argv[1] if len(sys.argv) > 1 else "dry"
limit = int(sys.argv[2]) if len(sys.argv) > 2 else 0
targets = SKUS[:limit] if limit else SKUS

if mode == "test":
    sku = targets[0]
    pt = get_product_type(sku)
    log(f"TEST {sku} productType={pt}")
    st, used, fatal = patch_clear_group(sku, pt)
    log(f"estado={st} patched={used} errors={fatal}")
    sys.exit(1 if (st not in (200,202) or fatal) else 0)

if mode == "dry":
    log("DRY-RUN: no toca nada. Ejecuta con 'apply' para aplicar.")
    log(f"quitaría merchant_shipping_group ({TAG}) a {len(targets)} SKUs")
    sys.exit(0)

# apply
ok = bad = 0; errs = {}
t0 = time.time()
for i, sku in enumerate(targets, 1):
    if done.get(sku) == "ok":
        ok += 1; continue
    pt = get_product_type(sku)
    if not pt:
        bad += 1; errs[sku] = "sin productType"; continue
    time.sleep(0.25)  # ~2 rps
    st, used, fatal = patch_clear_group(sku, pt)
    if st in (200, 202) and not fatal:
        done[sku] = "ok"; ok += 1
    else:
        done[sku] = "err"; bad += 1; errs[sku] = f"{st}:{(fatal or [{}])[0].get('code','')}"
    if i % 200 == 0:
        json.dump(cache, open(CACHE, "w")); json.dump(done, open(DONE, "w"))
        log(f"  progreso {i}/{len(targets)} ok={ok} err={bad} ({time.time()-t0:.0f}s)")

json.dump(cache, open(CACHE, "w")); json.dump(done, open(DONE, "w"))
log(f"FIN: ok={ok} err={bad} ({time.time()-t0:.0f}s) de {len(targets)}")
if errs:
    with open("sgi_reasignar_errores.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f); w.writerow(["sku", "error"])
        for k, v in errs.items(): w.writerow([k, v])
    log("errores -> sgi_reasignar_errores.csv")

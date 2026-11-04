#!/usr/bin/env python3
"""Analiza el informe maestro de ALEMANIA (GET_MERCHANT_LISTINGS_ALL_DATA):
SKU terminados en DCI sin grupo de envío 4."""
import os, sys, time, gzip, csv, io
import requests
from auth import get_access_token, get_base_url

DE_MP = "A1PA6795UKMFR9"

def log(m): print(f"[{time.strftime('%H:%M:%S')}] {m}", flush=True)

token = get_access_token(); base = get_base_url()
res = requests.post(f"{base}/reports/2021-06-30/reports",
    headers={"x-amz-access-token": token, "Content-Type": "application/json"},
    json={"reportType": "GET_MERCHANT_LISTINGS_ALL_DATA", "marketplaceIds": [DE_MP]},
)
res.raise_for_status(); rid = res.json()["reportId"]
log(f"Informe solicitado: {rid}")

for attempt in range(120):
    time.sleep(10)
    r = requests.get(f"{base}/reports/2021-06-30/reports/{rid}",
                     headers={"x-amz-access-token": token})
    st = r.json().get("processingStatus")
    if st == "DONE":
        url = r.json()["reportDocumentId"] and None
        doc_id = r.json()["reportDocumentId"]; break
    if st in ("CANCELLED", "FATAL"): log(f"Estado: {st}"); sys.exit(1)
else: log("Timeout"); sys.exit(1)

d = requests.get(f"{base}/reports/2021-06-30/documents/{doc_id}",
                 headers={"x-amz-access-token": token}).json()
url = d["url"]; raw = requests.get(url).content
try: text = gzip.decompress(raw).decode("utf-8-sig", errors="replace")
except Exception: text = raw.decode("utf-8-sig", errors="replace")

reader = csv.DictReader(io.StringIO(text), delimiter="\t")
rows = list(reader)
log(f"Filas totales catálogo DE: {len(rows):,}")

dci = [r for r in rows if r.get("seller-sku","").strip().endswith("DCI")]
log(f"SKUs DCI en DE: {len(dci):,}")

from collections import Counter
groups = Counter(r.get("merchant-shipping-group","").strip() for r in dci)
log("Grupos de envío (DCI): " + str(dict(groups)))

wrong = [r for r in dci if "grupo 4" not in r.get("merchant-shipping-group","").strip().lower()]
mode_ok = [r for r in dci if "grupo 4" in r.get("merchant-shipping-group","").strip().lower()]
log(f"DCI CON GRUPO 4: {len(mode_ok):,}")
log(f"DCI SIN grupo 4: {len(wrong):,}")

# todos los SKUs (catálogo completo DE) por grupo
all_groups = Counter(r.get("merchant-shipping-group","").strip() for r in rows)
log("Grupos de envío (TODOS los SKUs DE): " + str(dict(all_groups.most_common())))

out = "dci_de_sin_grupo4.csv"
with open(out, "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f)
    w.writerow(["seller-sku","item-name","price","quantity","status","merchant-shipping-group","asin1"])
    for r in sorted(wrong, key=lambda x: x.get("seller-sku","")):
        w.writerow([r.get("seller-sku"),r.get("item-name"),r.get("price"),r.get("quantity"),r.get("status"),r.get("merchant-shipping-group"),r.get("asin1")])
log(f"Guardado: {out}")

# resumen por grupo
for g, c in groups.most_common():
    print(f"  grupo '{g}': {c}")
print(f"\nTOTAL DCI DE: {len(dci)} | SIN grupo 4: {len(wrong)}")

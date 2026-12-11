#!/usr/bin/env python3
"""
Prepara un lote de prueba de traducciones (SIN tocar Amazon).

- Lee la auditoría de idiomas y selecciona N listings CONFIRMADO + Active.
- Toma el título ES del mismo SKU y propone traducción al idioma del marketplace.
- Escribe CSV + XLSX para revisión con: SKU, país, título actual, título ES, propuesta.

Uso: python3 scripts/translate-test-batch.py [--n 50] [--apply-file docs/...]
"""
import argparse
import csv
import json
import os
import re
import time
import urllib.parse
import urllib.request

BASE = "docs/auditorias/idiomas-2026-12-11"
CACHE_DIR = "/tmp/lang_audit_cache"
OUT = os.path.join(BASE, "prueba_traduccion_50.csv")
LANG = {"DE": "de", "FR": "fr", "IT": "it"}


BRANDS = ("ROCKING GIFTS", "Art Deco Home", "Vidal Regalos", "Signes Grimalt", "Mineral Import", "Vives Cortada")


def translate(text: str, target: str) -> str:
    # Protege las marcas con marcadores para que el traductor no las toque ni las duplique.
    protected = text
    for i, brand in enumerate(BRANDS):
        protected = re.sub(re.escape(brand), f"§{i}§", protected, flags=re.I)
    out = _mt(protected, target)
    for i, brand in enumerate(BRANDS):
        out = out.replace(f"§{i}§", brand)
    return re.sub(r"\s+", " ", out).strip()


def _mt(text: str, target: str) -> str:
    url = (
        f"https://translate.googleapis.com/translate_a/single?client=gtx&sl=es&tl={target}&dt=t&q="
        + urllib.parse.quote(text)
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return "".join(part[0] for part in data[0] if part and part[0]).strip()


def es_titles() -> dict[str, str]:
    path = os.path.join(CACHE_DIR, "ES_listings.tsv")
    if not os.path.exists(path):
        raise SystemExit("Falta el TSV de ES; ejecuta antes scripts/lang-audit.py")
    out = {}
    with open(path, encoding="utf-8") as fh:
        for r in csv.DictReader(fh, delimiter="\t"):
            out[r.get("seller-sku", "")] = r.get("item-name", "")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=50)
    args = ap.parse_args()

    rows = []
    for cc in ("DE", "FR", "IT"):
        for r in csv.DictReader(open(f"{BASE}/{cc}_sin_traducir.csv", encoding="utf-8-sig")):
            if r["veredicto"] == "CONFIRMADO" and r["estado"] == "Active":
                rows.append(r)

    # muestra equilibrada y determinista
    por_pais = {"DE": 10, "FR": 20, "IT": 20}
    sel = []
    for cc, n in por_pais.items():
        cand = sorted([r for r in rows if r["pais"] == cc], key=lambda x: x["sku"])
        step = max(1, len(cand) // n)
        sel += cand[::step][:n]

    es = es_titles()
    out = []
    for i, r in enumerate(sel, 1):
        src = es.get(r["sku"], "")
        if not src:
            continue
        try:
            dst = translate(src, LANG[r["pais"]])
        except Exception as e:
            dst = f"(error: {e})"
        out.append({
            "pais": r["pais"],
            "sku": r["sku"],
            "asin": r["asin"],
            "titulo_actual": r["titulo"],
            "titulo_es": src,
            "propuesta": dst,
        })
        time.sleep(0.4)
        if i % 10 == 0:
            print(f"  {i}/{len(sel)} traducidos…", flush=True)

    with open(OUT, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=list(out[0].keys()))
        w.writeheader()
        w.writerows(out)

    try:
        import pandas as pd
        pd.DataFrame(out).to_excel(OUT.replace(".csv", ".xlsx"), index=False)
    except Exception:
        pass

    print(f"\n{len(out)} propuestas → {OUT}")
    for r in out[:8]:
        print(f"  {r['pais']} {r['sku']}: {r['titulo_es'][:70]}\n        → {r['propuesta'][:80]}")


if __name__ == "__main__":
    main()

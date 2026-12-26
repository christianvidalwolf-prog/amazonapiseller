#!/usr/bin/env python3
"""
Alta en el catálogo del feed diario (~/Stock) de los SKU de Minerales (Vives Cortada)
que hoy tienen stock en el proveedor pero quedaron fuera del catálogo que usa
auto_update_stock_fast.py, y corrección de los VCT con provider=Unknown.

Qué hace (con copia de seguridad previa de cada fichero):
  1. `precios ES.xlsx`      → añade sku + precio ES actual (el que ya tiene en Amazon).
  2. `catalog_robust.json`  → añade {sku, id, provider: "VC", fixed_price: null} y corrige Unknown→VC.
  3. `auto_update_stock_fast.py` → añade el SKU a PRECIOS_FIJOS con su precio actual, para que
     apply_vc_price_increase (que sube un 5 % lo que vale < 30 €) NO cambie el precio.

Solo escribe en ~/Stock; no toca Amazon. Idempotente: no duplica filas ni entradas.
Uso:  python3 prepare_stock_catalog.py [--apply]   (sin --apply solo informa)
"""
from __future__ import annotations

import csv
import json
import re
import shutil
import sys
from datetime import datetime
from pathlib import Path

STOCK = Path.home() / "Stock"
REPO = Path("/Users/christianvidalwolf/orca/amazonapiseller")
APPLY = "--apply" in sys.argv
STAMP = datetime.now().strftime("%Y%m%d-%H%M%S")

RX = re.compile(r"^(.*?)(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$", re.I)


def supplier_stock() -> dict[str, int]:
    latest = sorted(STOCK.glob("minerales_stock_*.csv"))[-1]
    out: dict[str, int] = {}
    with open(latest, encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh, delimiter=";"):
            ref = (row.get("Referencia") or "").strip()
            try:
                qty = int(float(row.get("Cantidad") or 0))
            except ValueError:
                qty = 0
            if ref:
                out[ref] = max(out.get(ref, 0), qty)
    print(f"stock proveedor: {latest.name} · {len(out)} referencias")
    return out


def catalog_rows() -> list[dict]:
    with open(REPO / "catalogo_completo.csv", encoding="utf-8-sig", newline="") as fh:
        return [r for r in csv.DictReader(fh, delimiter=";") if RX.match((r.get("seller-sku") or "").strip())]


def main() -> None:
    stock = supplier_stock()
    robust_path = STOCK / "catalog_robust.json"
    catalog = json.loads(robust_path.read_text(encoding="utf-8"))
    by_sku = {c["sku"]: c for c in catalog}

    to_add: list[tuple[str, str, float]] = []  # sku, ref, precio ES actual
    unknown: list[str] = []

    for row in catalog_rows():
        sku = row["seller-sku"].strip()
        ref = RX.match(sku).group(1)
        if stock.get(ref, 0) < 5:
            continue
        try:
            price = float((row.get("price") or "0").replace(",", "."))
        except ValueError:
            price = 0.0
        entry = by_sku.get(sku)
        if entry is None:
            if row.get("fulfillment-channel") == "AMAZON_EU":
                continue  # los FBA no van por este feed
            if price <= 0:
                print(f"  omitido (sin precio): {sku}")
                continue
            to_add.append((sku, ref, price))
        elif entry.get("provider") == "Unknown":
            unknown.append(sku)

    print(f"a añadir: {len(to_add)} · provider Unknown a corregir: {len(unknown)}")
    if not APPLY:
        for sku, ref, price in to_add[:10]:
            print(f"  + {sku} (ref {ref}) {price:.2f} €")
        print("  ... (sin --apply no se escribe nada)")
        return

    # 1) copias de seguridad
    backups = STOCK / "backups" / STAMP
    backups.mkdir(parents=True, exist_ok=True)
    for name in ("catalog_robust.json", "precios ES.xlsx", "auto_update_stock_fast.py"):
        shutil.copy2(STOCK / name, backups / name)
    print(f"backups en {backups}")

    # 2) catalog_robust.json
    for sku, ref, _ in to_add:
        if sku not in by_sku:
            catalog.append({"sku": sku, "id": ref, "provider": "VC", "fixed_price": None})
    for sku in unknown:
        by_sku[sku]["provider"] = "VC"
    robust_path.write_text(json.dumps(catalog, ensure_ascii=False), encoding="utf-8")
    print(f"catalog_robust.json: {len(catalog)} entradas (+{len(to_add)}, {len(unknown)} corregidas)")

    # 3) precios ES.xlsx
    import openpyxl

    wb = openpyxl.load_workbook(STOCK / "precios ES.xlsx")
    ws = wb.active
    header = [str(c.value).strip() if c.value else "" for c in ws[1]]
    i_sku, i_price = header.index("sku"), header.index("price")
    existing = {str(ws.cell(r, i_sku + 1).value).strip() for r in range(2, ws.max_row + 1)}
    added = 0
    for sku, _, price in to_add:
        if sku in existing:
            continue
        ws.append([None] * len(header))
        r = ws.max_row
        ws.cell(r, i_sku + 1, sku)
        ws.cell(r, i_price + 1, price)
        added += 1
    wb.save(STOCK / "precios ES.xlsx")
    print(f"precios ES.xlsx: +{added} filas")

    # 4) PRECIOS_FIJOS en el script (evita el +5 % de apply_vc_price_increase)
    script = STOCK / "auto_update_stock_fast.py"
    src = script.read_text(encoding="utf-8")
    marker = "PRECIOS_FIJOS = {\n"
    assert marker in src, "no encuentro PRECIOS_FIJOS"
    lines = "".join(f'    "{sku}": {price:.2f},  # alta Minerales {STAMP}\n' for sku, _, price in to_add if f'"{sku}"' not in src)
    src = src.replace(marker, marker + lines, 1)
    script.write_text(src, encoding="utf-8")
    print(f"auto_update_stock_fast.py: +{lines.count(chr(10))} precios fijos")


if __name__ == "__main__":
    main()

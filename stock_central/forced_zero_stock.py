from layout import ROOT
"""SKUs con stock 0 permanente, compartidos por los generadores de stock diarios.

La lista vive en stock_cero_skus.txt (un SKU por línea, '#' para comentarios).
Un SKU queda forzado a 0 si coincide con una entrada o empieza por ella, igual
que SKUS_FORZAR_CERO en auto_update_stock_fast.py.

Una entrada puede llevar fecha de fin: "62207SG hasta=2027-02-20". Se fuerza a 0
hasta ese día incluido; a partir del día siguiente se ignora sola.
"""
import datetime
import os

FORCED_ZERO_FILE = os.path.join(str(ROOT), "stock_cero_skus.txt")


def load_forced_zero_skus(path: str = FORCED_ZERO_FILE, today: "datetime.date | None" = None) -> frozenset:
    if not os.path.exists(path):
        raise FileNotFoundError(f"No existe la lista de stock cero: {path}")
    today = today or datetime.date.today()
    skus = set()
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            parts = line.split("#", 1)[0].split()
            if not parts:
                continue
            until = next((p[len("hasta="):] for p in parts[1:] if p.lower().startswith("hasta=")), None)
            if until and datetime.date.fromisoformat(until) < today:
                continue
            skus.add(parts[0].upper())
    return frozenset(skus)


def is_forced_zero(sku: str, forced: frozenset) -> bool:
    clean = str(sku).upper().strip()
    return clean in forced or any(clean.startswith(s) for s in forced)

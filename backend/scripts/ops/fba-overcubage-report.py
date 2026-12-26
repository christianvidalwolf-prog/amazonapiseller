#!/usr/bin/env python3
"""
Auditoría de sobrecubicaje FBA — proveedores Signes (SGI) y DCasa (DCI).

Cruza tres fuentes:
  1. Feed diario de Signes  (~/Stock/signes_stock.csv)      -> medidas cm / peso g
  2. Feed diario de DCasa   (~/Stock/DataWeb<AAAAMMDD>.csv) -> medidas cm / peso kg
  3. Fee Preview de Amazon  (scripts/ops/data/fba-fee-preview-ES-*.tsv)
     = medidas que Amazon tiene APLICADAS + banda de tamaño + tarifa FBA real.
  4. Inventario FBA live    (scripts/ops/data/fba-inventory-ES-*.csv)

Salida:
  docs/auditorias/sobrecubicaje-<fecha>/
    informe_sobrecubicaje_signes_dcasa.xlsx
    alertas_sobrecubicaje.csv
    comparativa_todos.csv
    sin_medidas_feed.csv

Solo lectura sobre Amazon. No modifica listings ni precios.
"""
from __future__ import annotations

import csv
import glob
import math
import os
import re
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
STOCK_DIR = os.path.expanduser("~/Stock")
OPS_DATA = os.path.join(ROOT, "backend", "scripts", "ops", "data")
OUT_DIR = os.path.join(ROOT, "docs", "auditorias", f"sobrecubicaje-{date.today().isoformat()}")

# --------------------------------------------------------------------------------------
# Proveedores: sufijo de SKU -> proveedor
# --------------------------------------------------------------------------------------
SUPPLIER_RULES = [
    # Signes: SG + variantes (RG, R, RI, AZ-RJ, RO-AM, ...) + FBA opcional.
    (re.compile(r"^\d[^;]*SG[A-Z\-]*FBA$"), "Signes", "SG"),
    (re.compile(r"^\d[^;]*SG[A-Z\-]*$"), "Signes", "SG"),
    # DCasa: DC, DCA, DCASA, DCI + variantes (RGDC) + FBA opcional.
    (re.compile(r"^\d[^;]*DC(ASA|A|I)?FBA$"), "DCasa", ""),
    (re.compile(r"^\d[^;]*DC(ASA|A|I)?$"), "DCasa", ""),
]

# --------------------------------------------------------------------------------------
# Tarifa FBA España (Rate Card Europa, efectiva 2-nov-2026). Columna ES.
# Pesos en kg. Envelopes: peso unitario. Parcel/oversize: max(unitario, volumétrico).
# --------------------------------------------------------------------------------------
STD_FEES = {
    "LightEnvelope": [(0.02, 2.77), (0.04, 2.84), (0.06, 2.87), (0.08, 3.21), (0.10, 3.23)],
    "StandardEnvelope": [(0.21, 3.26), (0.46, 3.45)],
    "LargeEnvelope": [(0.96, 3.60)],
    "ExtraLargeEnvelope": [(0.96, 3.85)],
    "SmallParcel": [(0.15, 3.52), (0.40, 3.74), (0.90, 3.95), (1.40, 4.21), (1.90, 4.27), (3.90, 5.50)],
    "StandardParcel": [(0.15, 3.55), (0.40, 3.77), (0.90, 3.99), (1.40, 4.85), (1.90, 4.94),
                       (2.90, 4.98), (3.90, 5.53), (5.90, 5.96), (8.90, 7.24), (11.90, 7.85)],
}
OVERSIZE_STD = {  # base <=760g (o <=15.76kg), €/kg extra, umbral kg
    "SmallOversize": (5.68, 0.04, 0.76),
    "StandardOversizeLight": (6.55, 0.34, 0.76),
    "StandardOversizeHeavy": (11.72, 0.27, 15.76),
    "StandardOversizeLarge": (6.76, 0.33, 0.76),
    "BulkyOversize": (9.95, 0.43, 0.76),
    "HeavyOversize": (14.00, 0.0, 0.0),
}
LP_FEES = {
    "LightEnvelope": [(0.02, 2.15), (0.04, 2.21), (0.06, 2.23), (0.08, 2.55), (0.10, 2.59)],
    "StandardEnvelope": [(0.21, 2.61), (0.46, 2.85)],
    "LargeEnvelope": [(0.96, 3.00)],
    "ExtraLargeEnvelope": [(0.96, 3.23)],
    "SmallParcel": [(0.15, 3.23), (0.40, 3.46)],
}
SEC_FEES = {  # categorías seleccionadas: (base <=100g, €/100g extra)
    "SmallParcel1": (3.55, 0.04), "SmallParcel2": (3.59, 0.04), "SmallParcel3": (3.62, 0.05),
    "MediumParcel1": (3.85, 0.07), "MediumParcel2": (3.91, 0.08),
    "LargeParcel1": (4.08, 0.11), "LargeParcel2": (4.53, 0.11),
}
SURCHARGE = 1.02  # recargo combustible/logística 2% desde 2-nov-2026

# Orden de evaluación de Amazon. (nombre, (L,M,S), peso máx kg, usa peso volumétrico, dim weight máx)
TIERS = [
    ("LightEnvelope", (33, 23, 2.5), 0.10, False, None),
    ("StandardEnvelope", (33, 23, 2.5), 0.46, False, None),
    ("LargeEnvelope", (33, 23, 4), 0.96, False, None),
    ("ExtraLargeEnvelope", (33, 23, 6), 0.96, False, None),
    ("SmallParcel", (35, 25, 12), 3.90, True, 2.10),
    ("StandardParcel", (45, 34, 26), 11.90, True, 7.96),
    ("SmallOversize", (61, 46, 46), 1.76, True, 25.82),
    ("StandardOversizeLight", (101, 60, 60), 15.0, True, 72.72),
    ("StandardOversizeHeavy", (101, 60, 60), 23.0, True, 72.72),
    ("StandardOversizeLarge", (120, 60, 60), 23.0, True, 86.40),
    ("BulkyOversize", (math.inf, math.inf, math.inf), 23.0, True, 126.0),
    ("HeavyOversize", (math.inf, math.inf, math.inf), 31.5, True, 126.0),
    ("SpecialOversize", (math.inf, math.inf, math.inf), math.inf, True, math.inf),
]
SEC_TIERS = [
    ("SmallParcel1", (35, 25, 7), 3.90, False, None),
    ("SmallParcel2", (35, 25, 9), 3.90, False, None),
    ("SmallParcel3", (35, 25, 12), 3.90, False, None),
    ("MediumParcel1", (40, 30, 6), 11.90, False, None),
    ("MediumParcel2", (40, 30, 20), 11.90, False, None),
    ("LargeParcel1", (45, 34, 10), 11.90, False, None),
    ("LargeParcel2", (45, 34, 26), 11.90, False, None),
    ("SmallOversize", (61, 46, 46), 1.76, True, 25.82),
    ("StandardOversizeLight", (101, 60, 60), 15.0, True, 72.72),
    ("StandardOversizeHeavy", (101, 60, 60), 23.0, True, 72.72),
    ("StandardOversizeLarge", (120, 60, 60), 23.0, True, 86.40),
    ("BulkyOversize", (math.inf, math.inf, math.inf), 23.0, True, 126.0),
    ("HeavyOversize", (math.inf, math.inf, math.inf), 31.5, True, 126.0),
    ("SpecialOversize", (math.inf, math.inf, math.inf), math.inf, True, math.inf),
]
TIER_ORDER = {t[0]: i for i, t in enumerate(TIERS)}
TIER_LABEL = {
    "LightEnvelope": "Sobre ligero", "StandardEnvelope": "Sobre estándar",
    "LargeEnvelope": "Sobre grande", "ExtraLargeEnvelope": "Sobre extragrande",
    "SmallParcel": "Paquete pequeño", "StandardParcel": "Paquete estándar",
    "SmallOversize": "Gran tamaño pequeño", "StandardOversizeLight": "Gran tamaño estándar ligero",
    "StandardOversizeHeavy": "Gran tamaño estándar pesado", "StandardOversizeLarge": "Gran tamaño estándar grande",
    "BulkyOversize": "Gran tamaño voluminoso", "HeavyOversize": "Gran tamaño pesado",
    "SpecialOversize": "Gran tamaño especial",
    "SmallParcel1": "Paquete pequeño 1", "SmallParcel2": "Paquete pequeño 2",
    "SmallParcel3": "Paquete pequeño 3", "MediumParcel1": "Paquete mediano 1",
    "MediumParcel2": "Paquete mediano 2", "LargeParcel1": "Paquete grande 1",
    "LargeParcel2": "Paquete grande 2",
}
SESSION_TIERS = {"SmallParcel1", "SmallParcel2", "SmallParcel3", "MediumParcel1", "MediumParcel2",
                 "LargeParcel1", "LargeParcel2"}


def num(value):
    if value is None:
        return None
    s = str(value).strip()
    if not s or s in {"--", "-", "nan"}:
        return None
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".")
    else:
        s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def latest(pattern: str) -> str | None:
    files = sorted(glob.glob(pattern))
    return files[-1] if files else None


def signes_weight(raw):
    """Peso de Signes en gramos. El feed usa '.' como separador de miles (1.290 = 1290 g)
    y ',' como decimal (4,17 g). No mezcla kg: el campo SIEMPRE está en gramos."""
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"\d{1,3}\.\d{3}", s):
        s = s.replace(".", "")  # 1.290 -> 1290
    try:
        return float(s)
    except ValueError:
        return None


def load_signes():
    path = latest(os.path.join(STOCK_DIR, "signes_stock.csv"))
    out = {}
    if not path:
        return out, None
    # El feed es CP850 (no latin-1): 0xA2='ó', 0xA5='Ñ'. Leer con latin-1 corrompe descripciones.
    with open(path, encoding="cp850", newline="") as fh:
        reader = csv.DictReader(fh, delimiter=";")
        for row in reader:
            code = (row.get("Codigo") or "").strip()
            if not code:
                continue
            dims = [num(row.get("Longitud")), num(row.get("Anchura")), num(row.get("Altura"))]
            peso = signes_weight(row.get("Peso neto"))
            # La descripción material trae los gramos exactos ("Peso neto: 1.290 grs.").
            material = row.get("Descripcion material") or ""
            m = re.search(r"peso\s*neto\s*:?\s*([\d.,]+)\s*(grs|gr|g|kg)", material, re.I)
            if m:
                v = signes_weight(m.group(1))
                if v is not None:
                    peso = v * 1000 if m.group(2).lower() == "kg" else v
            out[code.upper()] = {
                "code": code,
                "desc": (row.get("Descripcion") or "").strip(),
                "dims": dims,
                "peso_g": peso,
                "ean": (row.get("C¢d. EAN") or row.get("Cód. EAN") or "").strip(),
                "stock_feed": num(row.get("Stock")),
                "source": path,
            }
    return out, path


def load_dcasa():
    path = latest(os.path.join(STOCK_DIR, "DataWeb*.csv"))
    out = {}
    if not path:
        return out, None
    with open(path, encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh, delimiter=";"):
            code = (row.get("CODIGO") or "").strip()
            if not code:
                continue
            peso_kg = num(row.get("PESO"))
            out[code.upper()] = {
                "code": code,
                "desc": (row.get("DESCRIPCION") or "").strip(),
                "dims": [num(row.get("LARGO")), num(row.get("ANCHO")), num(row.get("ALTO"))],
                "peso_g": peso_kg * 1000 if peso_kg is not None else None,
                "ean": (row.get("EAN_UNITARIO") or "").strip(),
                "stock_feed": num(row.get("STOCK_DISPONIBLE")),
                "source": path,
            }
    return out, path


def load_inventory():
    path = latest(os.path.join(OPS_DATA, "fba-inventory-ES-*.csv"))
    out = {}
    if not path:
        return out, None
    with open(path, encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh, delimiter=";"):
            try:
                qty = sum(int(row.get(k) or 0) for k in
                          ("Fulfillable", "Reserved", "InboundWorking", "InboundShipped", "InboundReceiving"))
            except ValueError:
                qty = 0
            out[row["SKU"]] = {"asin": row.get("ASIN"), "total": qty,
                               "fulfillable": int(row.get("Fulfillable") or 0)}
    return out, path


def load_fee_preview():
    path = latest(os.path.join(OPS_DATA, "fba-fee-preview-ES-*.tsv"))
    if not path:
        return [], None
    with open(path, encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh, delimiter="\t")), path


def load_sales():
    """Unidades vendidas 2026 y últimos 90 días por SKU (pedidos no cancelados)."""
    path = latest(os.path.join(ROOT, "ventas_2026.csv"))
    units, units90 = defaultdict(int), defaultdict(int)
    if not path:
        return units, units90, None
    cutoff = None
    with open(path, encoding="utf-8-sig", newline="") as fh:
        rows = list(csv.DictReader(fh, delimiter=";"))
    dates = []
    for r in rows:
        d = (r.get("purchase-date") or "")[:10]
        try:
            dates.append(datetime.strptime(d, "%Y-%m-%d").date())
        except ValueError:
            pass
    if dates:
        cutoff = max(dates) - timedelta(days=90)
    for r in rows:
        if (r.get("order-status") or "").lower() in {"cancelled", "canceled"}:
            continue
        sku = r.get("sku") or ""
        try:
            q = int(float(r.get("quantity") or 0))
        except ValueError:
            continue
        units[sku] += q
        d = (r.get("purchase-date") or "")[:10]
        try:
            dd = datetime.strptime(d, "%Y-%m-%d").date()
        except ValueError:
            continue
        if cutoff and dd >= cutoff:
            units90[sku] += q
    return units, units90, path


def supplier_of(sku: str):
    for rx, supplier, _ in SUPPLIER_RULES:
        if rx.search(sku):
            return supplier
    return None


def feed_lookup(sku: str, signes, dcasa):
    supplier = supplier_of(sku)
    if not supplier:
        return None, supplier
    base = re.sub(r"FBA$", "", sku)
    digits_match = re.match(r"(\d+)", sku)
    digits = digits_match.group(1) if digits_match else base
    if supplier == "Signes":
        candidates = [f"SG-{base}", f"SG-{digits}", base, digits]
    else:
        candidates = [base, digits, base.lstrip("0"), digits.lstrip("0")]
    for c in candidates:
        key = c.upper()
        rec = signes.get(key) if supplier == "Signes" else dcasa.get(key)
        if rec:
            return rec, supplier
    return None, supplier


def sorted_dims(dims):
    if not dims or any(d is None or d <= 0 for d in dims):
        return None
    return sorted(dims, reverse=True)  # [L, M, S]


def classify_tier(dims, weight_kg, selected=False):
    if not dims or weight_kg is None:
        return None
    L, M, S = dims
    dim_weight = L * M * S / 5000.0
    table = SEC_TIERS if selected else TIERS
    for name, (ml, mm, ms), maxw, uses_dim, dimmax in table:
        billable = max(weight_kg, dim_weight) if uses_dim else weight_kg
        ok = L <= ml and M <= mm and S <= ms and billable <= maxw
        if dimmax is not None and dim_weight > dimmax:
            ok = False
        if ok:
            return name
    return "SpecialOversize"


def fee_for(tier, weight_kg, dims, program):
    """Tarifa ES (sin recargo) para una banda y peso de facturación."""
    if tier in SEC_FEES:
        base, per100 = SEC_FEES[tier]
        extra = max(0.0, math.ceil((weight_kg * 1000 - 100) / 100)) * per100
        return round(base + extra, 2)
    dim_weight = (dims[0] * dims[1] * dims[2] / 5000.0) if dims else 0
    if tier in ("LightEnvelope", "StandardEnvelope", "LargeEnvelope", "ExtraLargeEnvelope"):
        billable = weight_kg
    else:
        billable = max(weight_kg, dim_weight)
    table = LP_FEES if program == "lowprice" else STD_FEES
    if tier in table:
        for limit, fee in table[tier]:
            if billable <= limit + 1e-9:
                return fee
        return None
    if tier in OVERSIZE_STD and program != "lowprice":
        base, per_kg, threshold = OVERSIZE_STD[tier]
        return round(base + max(0.0, billable - threshold) * per_kg, 2)
    return None


def resolve_program(actual_fee, tier, weight_kg, dims):
    """Elige la tabla (Low-Price o estándar) que reproduce mejor la tarifa real."""
    candidates = []
    for program in ("lowprice", "standard"):
        f = fee_for(tier, weight_kg, dims, program)
        if f:
            candidates.append((abs(f * SURCHARGE - actual_fee), program, f))
    if not candidates:
        return "standard", SURCHARGE
    candidates.sort()
    _, program, table_fee = candidates[0]
    factor = actual_fee / table_fee if table_fee else SURCHARGE
    # Si la tabla no explica la tarifa (Pan-EU, EFN, etc.), no extrapolamos: usamos el recargo base.
    if not (0.80 <= factor <= 1.30):
        factor = SURCHARGE
    return program, factor


def fmt_dims(dims):
    if not dims:
        return ""
    return f"{dims[0]:.1f}×{dims[1]:.1f}×{dims[2]:.1f}"


def build_rows():
    signes, signes_path = load_signes()
    dcasa, dcasa_path = load_dcasa()
    inventory, inv_path = load_inventory()
    fee_rows, fee_path = load_fee_preview()
    units, units90, sales_path = load_sales()

    # Agrupa fee preview por SKU real (resuelve el prefijo amzn.gr. y el hash).
    by_store = defaultdict(dict)
    for row in fee_rows:
        raw = row["sku"]
        if raw.startswith("amzn.gr."):
            raw = raw[len("amzn.gr."):]
        key = None
        for sku in sorted(inventory, key=len, reverse=True):
            if raw == sku or raw.startswith(sku + "-") or raw.startswith(sku + "_"):
                key = sku
                break
        if not key:
            for rx in (re.compile(r"^(.+?)-(?=[A-Za-z0-9_\-]{15,}$)"),):
                m = rx.match(raw)
                if m:
                    key = m.group(1)
                    break
        key = key or raw
        by_store[key].setdefault(row.get("amazon-store") or "?", row)

    # Universo: SKUs FBA de Signes o DCasa con stock físico o con listing activo en Fee Preview.
    universe = set()
    for sku, inv in inventory.items():
        if supplier_of(sku) and inv.get("total", 0) > 0:
            universe.add(sku)
    for sku in by_store:
        if supplier_of(sku):
            universe.add(sku)

    rows = []
    for sku in sorted(universe):
        supplier = supplier_of(sku)
        feed, _ = feed_lookup(sku, signes, dcasa)
        stores = by_store.get(sku, {})
        amz = stores.get("ES")
        inv = inventory.get(sku, {})
        row = {
            "sku": sku,
            "asin": (amz or {}).get("asin") or inv.get("asin") or "",
            "proveedor": supplier,
            "codigo_feed": feed["code"] if feed else "",
            "descripcion": (feed or {}).get("desc") or (amz or {}).get("product-name") or "",
            "stock_fba": inv.get("total", 0),
            "stock_disponible_fba": inv.get("fulfillable", 0),
            "stock_feed": (feed or {}).get("stock_feed"),
            "unidades_2026": units.get(sku, 0),
            "unidades_90d": units90.get(sku, 0),
            "amazon_store": (amz or {}).get("amazon-store"),
            "tiendas": ",".join(sorted(stores)),
        }
        f_dims = sorted_dims((feed or {}).get("dims"))
        f_w = (feed or {}).get("peso_g")
        row["feed_dims"] = f_dims
        row["feed_peso_g"] = f_w

        if not amz:
            row.update(estado="SIN_FEE_PREVIEW_ES", severidad="",
                       notas="Sin fila ES en Fee Preview (listing inactivo, solo en otro marketplace o sin inventario local).",
                       accion="Revisar si el listing está activo en FBA España.")
            rows.append(row)
            continue

        a_dims = sorted_dims([num(amz.get("longest-side")), num(amz.get("median-side")), num(amz.get("shortest-side"))])
        a_w = num(amz.get("item-package-weight"))
        if (amz.get("unit-of-weight") or "").lower().startswith("kg"):
            a_w = a_w * 1000 if a_w is not None else None
        tier_amz = amz.get("product-size-weight-band")
        if tier_amz not in TIER_ORDER and tier_amz not in SEC_FEES:
            tier_amz = None
        fee_amz = num(amz.get("expected-domestic-fulfilment-fee-per-unit"))
        precio = num(amz.get("your-price"))

        row.update(amz_dims=a_dims, amz_peso_g=a_w, tier_amz=tier_amz, fee_amz=fee_amz, precio=precio)

        if not a_dims:
            row.update(estado="AMAZON_SIN_MEDIDAS", severidad="MEDIA",
                       notas="Amazon no tiene medidas válidas en el Fee Preview (dims '--').",
                       accion="Solicitar remedición FBA para que Amazon mida el producto.")
            rows.append(row)
            continue

        if not f_dims or not f_w:
            row.update(estado="SIN_MEDIDAS_FEED", severidad="",
                       notas="El feed del proveedor no trae las 3 medidas y/o el peso. No se puede contrastar.",
                       accion="Completar medidas y peso en el feed del proveedor.")
            rows.append(row)
            continue

        vol_f = f_dims[0] * f_dims[1] * f_dims[2]
        vol_a = a_dims[0] * a_dims[1] * a_dims[2] if a_dims else None
        selected = tier_amz in SESSION_TIERS
        # Margen de embalaje: +1 cm por dimensión y +5% peso (Amazon mide el paquete, no la figura).
        f_pkg = [f_dims[0] + 1, f_dims[1] + 1, f_dims[2] + 1]
        tier_feed = classify_tier(f_pkg, f_w / 1000.0 * 1.05, selected=selected)
        tier_feed_raw = classify_tier(f_dims, f_w / 1000.0, selected=selected)

        row.update(tier_feed=tier_feed, tier_feed_raw=tier_feed_raw,
                   vol_feed_cm3=round(vol_f, 1), vol_amz_cm3=round(vol_a, 1) if vol_a else None,
                   ratio_volumen=round(vol_a / vol_f, 2) if vol_a and vol_f else None,
                   ratio_peso=round(a_w / f_w, 2) if a_w and f_w else None)

        # Impacto económico
        fee_corr = None
        program, factor = ("standard", SURCHARGE)
        if tier_amz and a_w is not None and a_dims and fee_amz:
            program, factor = resolve_program(fee_amz, tier_amz, a_w / 1000.0, a_dims)
        if tier_feed and f_w and fee_amz:
            base_corr = fee_for(tier_feed, f_w / 1000.0, f_pkg, program)
            if base_corr is not None:
                fee_corr = round(base_corr * factor, 2)
        row.update(fee_corregido=fee_corr,
                   delta_eur_ud=round(fee_amz - fee_corr, 2) if fee_amz is not None and fee_corr is not None else None)

        # Diagnóstico
        idx_a = TIER_ORDER.get(tier_amz, 99)
        idx_f = TIER_ORDER.get(tier_feed, 99)
        ratio = row["ratio_volumen"] or 0
        max_side_diff = max((a_dims[i] - f_dims[i]) for i in range(3)) if a_dims else 0
        dim_w_amz = vol_a / 5000 if vol_a else 0
        dim_drive = (dim_w_amz / (a_w / 1000.0)) if a_w else 0
        delta = row["delta_eur_ud"] if row["delta_eur_ud"] is not None else 0
        feed_suspect = min(f_dims) < 0.5 or (f_w is not None and f_w < 2)

        notes = []
        if feed_suspect:
            estado = "FEED_DUDOSO"
            notes.append("El feed trae una medida o peso poco fiables; hay que corregir el dato del proveedor antes de reclamar.")
            sev = "MEDIA" if delta >= 0.3 else "BAJA"
        elif idx_f < idx_a and delta >= 0.10:
            estado = "SOBRECUBICAJE_CONFIRMADO"
            notes.append(f"Amazon asigna {TIER_LABEL.get(tier_amz, tier_amz)} pero con las medidas del feed "
                         f"({fmt_dims(f_dims)} cm, {f_w:.0f} g) corresponde {TIER_LABEL.get(tier_feed, tier_feed)}.")
        elif (idx_f < idx_a or ratio >= 2.0) and delta >= 0.10:
            estado = "SOBRECUBICAJE_PROBABLE"
            notes.append("Misma banda o salto menor, pero el volumen medido por Amazon es "
                         f"{ratio:.1f}× el del feed y la tarifa baja al corregir.")
        elif ratio <= 0.75:
            estado = "INFRACUBICAJE_AMAZON"
            notes.append("Amazon mide MENOS que el feed: riesgo de recargo/remedición posterior.")
        elif ratio >= 1.5 and delta > 0.02:
            estado = "REVISAR_SOBRECUBICAJE"
            notes.append(f"Volumen Amazon {ratio:.1f}× el del feed, pero sin salto de banda; vigilar.")
        else:
            estado = "OK"
            notes.append("Medidas coherentes (±35% volumen).")

        if ratio >= 1.5:
            notes.append(f"Lados Amazon vs feed: {max_side_diff:+.1f} cm en el lado mayor.")
        if a_w and f_w and (a_w / f_w >= 1.5 or f_w / a_w >= 1.5):
            notes.append(f"Peso Amazon {a_w:.0f} g vs feed {f_w:.0f} g.")
        if fee_corr is not None and fee_amz is not None and fee_corr < fee_amz - 0.01:
            notes.append(f"Tarifa actual {fee_amz:.2f} € vs estimada corregida {fee_corr:.2f} €.")

        # Severidad económica
        if estado in ("SOBRECUBICAJE_CONFIRMADO", "SOBRECUBICAJE_PROBABLE"):
            sev = "ALTA" if delta >= 0.50 else "MEDIA"
        elif estado == "INFRACUBICAJE_AMAZON":
            sev = "MEDIA" if delta <= -0.30 else "BAJA"
        elif estado == "FEED_DUDOSO":
            sev = "MEDIA" if delta >= 0.3 else "BAJA"
        elif estado == "REVISAR_SOBRECUBICAJE":
            sev = "BAJA"
        else:
            sev = ""
        row.update(estado=estado, severidad=sev, notas=" ".join(notes))
        if estado == "OK":
            row["delta_eur_ud"] = 0.0
            delta = 0.0
        economic_delta = delta if estado not in ("OK", "SIN_MEDIDAS_FEED", "SIN_FEE_PREVIEW") else 0.0
        row["impacto_90d"] = round(economic_delta * units90.get(sku, 0), 2) if economic_delta else 0.0
        row["impacto_2026"] = round(economic_delta * units.get(sku, 0), 2) if economic_delta else 0.0
        row["impacto_12m"] = round(economic_delta * units90.get(sku, 0) * 4, 2) if economic_delta else 0.0
        row["accion"] = {
            "SOBRECUBICAJE_CONFIRMADO": "Solicitar remedición FBA y reclamar la diferencia de tarifa.",
            "SOBRECUBICAJE_PROBABLE": "Verificar embalaje real y solicitar remedición FBA.",
            "REVISAR_SOBRECUBICAJE": "Revisar embalaje; si el volumen real es menor, solicitar remedición.",
            "INFRACUBICAJE_AMAZON": "Revisar: Amazon mide de menos y puede recargar más adelante.",
            "FEED_DUDOSO": "Corregir medidas/peso en el feed del proveedor.",
            "SIN_MEDIDAS_FEED": "Completar medidas y peso en el feed del proveedor.",
            "SIN_FEE_PREVIEW": "Listing sin Fee Preview: revisar si está activo en FBA.",
        }.get(estado, "")
        rows.append(row)

    meta = {
        "signes_path": signes_path, "dcasa_path": dcasa_path, "inventory_path": inv_path,
        "fee_path": fee_path, "sales_path": sales_path, "generated": datetime.now().isoformat(timespec="seconds"),
    }
    return rows, meta


# --------------------------------------------------------------------------------------
# Excel
# --------------------------------------------------------------------------------------
HEADERS = [
    ("severidad", "Severidad", 10),
    ("estado", "Diagnóstico", 24),
    ("sku", "SKU", 16),
    ("asin", "ASIN", 13),
    ("proveedor", "Proveedor", 10),
    ("codigo_feed", "Código feed", 14),
    ("descripcion", "Producto", 46),
    ("stock_fba", "Stock FBA", 9),
    ("stock_disponible_fba", "Disp. FBA", 9),
    ("unidades_90d", "Uds 90d", 8),
    ("unidades_2026", "Uds 2026", 9),
    ("feed_dims", "Medidas feed (cm)", 17),
    ("feed_peso_g", "Peso feed (g)", 11),
    ("amz_dims", "Medidas Amazon (cm)", 19),
    ("amz_peso_g", "Peso Amazon (g)", 13),
    ("ratio_volumen", "Vol. Amazon / feed", 15),
    ("ratio_peso", "Peso Amazon / feed", 15),
    ("tier_amz", "Banda Amazon", 20),
    ("tier_feed", "Banda según feed", 20),
    ("fee_amz", "Tarifa FBA actual (€)", 16),
    ("fee_corregido", "Tarifa FBA estimada corregida (€)", 20),
    ("delta_eur_ud", "Sobrecoste / ud (€)", 15),
    ("impacto_90d", "Sobrecoste 90d (€)", 15),
    ("impacto_12m", "Sobrecoste anualizado (€)", 16),
    ("impacto_2026", "Sobrecoste 2026 (€)", 16),
    ("accion", "Acción recomendada", 44),
    ("notas", "Evidencia / notas", 70),
]


def dims_text(v):
    if isinstance(v, (list, tuple)):
        return fmt_dims(v)
    return ""


def write_sheet(ws, rows, headers, dims_cols=("feed_dims", "amz_dims")):
    ws.append([h[1] for h in headers])
    for r in rows:
        ws.append([dims_text(r.get(key)) if key in dims_cols else r.get(key) for key, _, _ in headers])
    header_fill = PatternFill("solid", fgColor="1F3864")
    for c in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=c)
        cell.font = Font(bold=True, color="FFFFFF", size=10)
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    for i, (_, _, width) in enumerate(headers, start=1):
        ws.column_dimensions[get_column_letter(i)].width = width
    ws.freeze_panes = "C2"
    ws.auto_filter.ref = ws.dimensions
    ws.row_dimensions[1].height = 34
    for row in ws.iter_rows(min_row=2, max_row=ws.max_row):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=False)
    # Formatos numéricos
    money_cols = {"fee_amz", "fee_corregido", "delta_eur_ud", "impacto_90d", "impacto_12m", "impacto_2026"}
    ratio_cols = {"ratio_volumen", "ratio_peso"}
    for idx, (key, _, _) in enumerate(headers, start=1):
        if key in money_cols:
            for row in ws.iter_rows(min_row=2, min_col=idx, max_col=idx):
                row[0].number_format = '#,##0.00 "€"'
        elif key in ratio_cols:
            for row in ws.iter_rows(min_row=2, min_col=idx, max_col=idx):
                row[0].number_format = '0.00"×"'
    # Semáforo de severidad
    fills = {"ALTA": PatternFill("solid", fgColor="F8CBAD"),
             "MEDIA": PatternFill("solid", fgColor="FFE699"),
             "BAJA": PatternFill("solid", fgColor="DDEBF7")}
    for row in ws.iter_rows(min_row=2, max_row=ws.max_row):
        sev = row[0].value
        if sev in fills:
            for cell in row:
                cell.fill = fills[sev]
    thin = Side(style="thin", color="D9D9D9")
    for row in ws.iter_rows(min_row=1, max_row=ws.max_row):
        for cell in row:
            cell.border = Border(bottom=thin)


def main():
    rows, meta = build_rows()
    signes, _ = load_signes()
    dcasa, _ = load_dcasa()
    os.makedirs(OUT_DIR, exist_ok=True)

    alerts = [r for r in rows if r.get("severidad") in ("ALTA", "MEDIA")]
    comparativa = sorted(rows, key=lambda r: (-(r.get("delta_eur_ud") or -99), r["sku"]))
    sin_medidas = [r for r in rows if r.get("estado") in
                   ("SIN_MEDIDAS_FEED", "SIN_FEE_PREVIEW_ES", "AMAZON_SIN_MEDIDAS")]

    # CSVs
    def dump_csv(path, data, headers):
        with open(path, "w", encoding="utf-8-sig", newline="") as fh:
            w = csv.writer(fh, delimiter=";")
            w.writerow([h[1] for h in headers])
            for r in data:
                w.writerow([dims_text(r.get(k)) if k in ("feed_dims", "amz_dims") else r.get(k) for k, _, _ in headers])

    dump_csv(os.path.join(OUT_DIR, "alertas_sobrecubicaje.csv"), alerts, HEADERS)
    dump_csv(os.path.join(OUT_DIR, "comparativa_todos.csv"), comparativa, HEADERS)
    dump_csv(os.path.join(OUT_DIR, "sin_medidas_feed.csv"), sin_medidas, HEADERS)

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Resumen"
    ws.column_dimensions["A"].width = 4
    ws.column_dimensions["B"].width = 46
    ws.column_dimensions["C"].width = 18
    ws.column_dimensions["D"].width = 60
    for col in ("E", "F", "G"):
        ws.column_dimensions[col].width = 16

    title = ws.cell(row=1, column=2, value="Auditoría de sobrecubicaje FBA — Signes y DCasa")
    title.font = Font(bold=True, size=16, color="1F3864")
    ws.cell(row=2, column=2, value=f"Generado: {meta['generated']}").font = Font(italic=True, size=9, color="808080")

    n_conf = sum(1 for r in rows if r.get("estado") == "SOBRECUBICAJE_CONFIRMADO")
    n_prob = sum(1 for r in rows if r.get("estado") == "SOBRECUBICAJE_PROBABLE")
    n_rev = sum(1 for r in rows if r.get("estado") == "REVISAR_SOBRECUBICAJE")
    n_inf = sum(1 for r in rows if r.get("estado") == "INFRACUBICAJE_AMAZON")
    n_feed = sum(1 for r in rows if r.get("estado") == "FEED_DUDOSO")
    n_ok = sum(1 for r in rows if r.get("estado") == "OK")
    n_sin = sum(1 for r in rows if r.get("estado") == "SIN_MEDIDAS_FEED")
    n_sin_amz = sum(1 for r in rows if r.get("estado") == "AMAZON_SIN_MEDIDAS")
    n_sin_fee = sum(1 for r in rows if r.get("estado") == "SIN_FEE_PREVIEW_ES")
    impact_90 = sum(r.get("impacto_90d") or 0 for r in rows)
    impact_12 = sum(r.get("impacto_12m") or 0 for r in rows)
    impact_12_conf = sum(r.get("impacto_12m") or 0 for r in rows
                         if r.get("estado") in ("SOBRECUBICAJE_CONFIRMADO", "SOBRECUBICAJE_PROBABLE"))
    impact_26 = sum(r.get("impacto_2026") or 0 for r in rows)
    sellable = sum(r.get("stock_fba") or 0 for r in rows)

    kpis = [
        ("SKUs FBA analizados (Signes + DCasa)", len(rows)),
        ("SKUs con stock FBA", sum(1 for r in rows if (r.get("stock_fba") or 0) > 0)),
        ("Unidades en almacenes FBA", sellable),
        ("Sobrecubicaje confirmado", n_conf),
        ("Sobrecubicaje probable", n_prob),
        ("Revisar (volumen anómalo sin impacto claro)", n_rev),
        ("Feed con medidas dudosas", n_feed),
        ("Infra-cubaje (Amazon mide menos)", n_inf),
        ("Medidas correctas (OK)", n_ok),
        ("Feed sin medidas completas", n_sin),
        ("Amazon sin medidas válidas", n_sin_amz),
        ("Sin Fee Preview ES (listing inactivo/otro market)", n_sin_fee),
        ("Sobrecoste estimado últimos 90 días (€)", round(impact_90, 2)),
        ("Sobrecoste anualizado (€/año)", round(impact_12, 2)),
        ("  de lo cual, confirmado + probable (€/año)", round(impact_12_conf, 2)),
        ("Sobrecoste estimado acumulado 2026 (€)", round(impact_26, 2)),
    ]
    r0 = 4
    for i, (k, v) in enumerate(kpis, start=r0):
        ws.cell(row=i, column=2, value=k).font = Font(size=10)
        c = ws.cell(row=i, column=3, value=v)
        c.font = Font(bold=True, size=11)
        c.alignment = Alignment(horizontal="right")

    ws.cell(row=r0 + len(kpis) + 2, column=2, value="Fuentes de datos").font = Font(bold=True, size=11, color="1F3864")
    for i, (k, v) in enumerate([
        ("Feed Signes", meta["signes_path"]), ("Feed DCasa", meta["dcasa_path"]),
        ("Inventario FBA (live)", meta["inventory_path"]), ("Fee Preview Amazon", meta["fee_path"]),
        ("Ventas", meta["sales_path"]),
    ], start=r0 + len(kpis) + 3):
        ws.cell(row=i, column=2, value=k)
        ws.cell(row=i, column=3, value=os.path.basename(v) if v else "no encontrado")

    ws.cell(row=r0 + len(kpis) + 10, column=2, value="Criterio de detección").font = Font(bold=True, size=11, color="1F3864")
    criterios = [
        "1. Se comparan las medidas del feed del proveedor con las que Amazon tiene aplicadas en el Fee Preview.",
        "2. Se añade 1 cm por dimensión y 5% de peso como margen de embalaje antes de recalcular la banda.",
        "3. SOBRECUBICAJE CONFIRMADO = Amazon asigna una banda superior a la que corresponden las medidas del feed.",
        "4. SOBRECUBICAJE PROBABLE = misma banda, pero volumen Amazon ≥1,5× el del feed y el peso volumétrico domina la tarifa.",
        "5. La tarifa corregida se estima con el Rate Card ES (2-nov-2026, columna ES, recargo 2%).",
        "6. El sobrecoste se multiplica por las unidades vendidas (90 días y acumulado 2026) del histórico de pedidos.",
    ]
    for i, txt in enumerate(criterios, start=r0 + len(kpis) + 11):
        ws.cell(row=i, column=2, value=txt).font = Font(size=9)
        ws.merge_cells(start_row=i, start_column=2, end_row=i, end_column=4)

    # Top incidencias por impacto anualizado
    top_row = r0 + len(kpis) + 11 + len(criterios) + 2
    ws.cell(row=top_row, column=2, value="Top incidencias por sobrecoste anualizado").font = Font(bold=True, size=11, color="1F3864")
    headers_top = ["SKU", "Proveedor", "Diagnóstico", "Sobrecoste/ud (€)", "Uds 90d", "Anualizado (€)"]
    for j, h in enumerate(headers_top, start=2):
        c = ws.cell(row=top_row + 1, column=j, value=h)
        c.font = Font(bold=True, color="FFFFFF", size=9)
        c.fill = PatternFill("solid", fgColor="1F3864")
    top = sorted([r for r in rows if r.get("severidad") in ("ALTA", "MEDIA", "BAJA")],
                 key=lambda r: -(r.get("impacto_12m") or 0))[:10]
    for i, r in enumerate(top, start=top_row + 2):
        ws.cell(row=i, column=2, value=r["sku"])
        ws.cell(row=i, column=3, value=r["proveedor"])
        ws.cell(row=i, column=4, value=r["estado"])
        ws.cell(row=i, column=5, value=r.get("delta_eur_ud"))
        ws.cell(row=i, column=6, value=r.get("unidades_90d"))
        ws.cell(row=i, column=7, value=r.get("impacto_12m"))

    ws2 = wb.create_sheet("Alertas sobrecubicaje")
    write_sheet(ws2, sorted(alerts, key=lambda r: ({"ALTA": 0, "MEDIA": 1}.get(r.get("severidad"), 2),
                                                   -(r.get("impacto_90d") or 0))), HEADERS)

    ws3 = wb.create_sheet("Comparativa completa")
    write_sheet(ws3, comparativa, HEADERS)

    ws4 = wb.create_sheet("Sin datos e incidencias")
    write_sheet(ws4, sin_medidas, HEADERS)

    # Errores de datos del feed
    feed_errors = []
    for r in rows:
        f = r.get("feed_dims")
        if not f:
            continue
        warnings = []
        if min(f) < 0.2:
            warnings.append("algún lado < 0,2 cm")
        if max(f) > 150:
            warnings.append("algún lado > 150 cm")
        if r.get("feed_peso_g") and (r["feed_peso_g"] < 2 or r["feed_peso_g"] > 30000):
            warnings.append("peso fuera de rango")
        if warnings:
            feed_errors.append((r["sku"], r["proveedor"], r["codigo_feed"], fmt_dims(f), r.get("feed_peso_g"),
                                "; ".join(warnings)))
    ws5 = wb.create_sheet("Errores de datos feed")
    ws5.append(["SKU", "Proveedor", "Código feed", "Medidas feed (cm)", "Peso feed (g)", "Incidencia"])
    for e in feed_errors:
        ws5.append(list(e))
    for c in range(1, 7):
        cell = ws5.cell(row=1, column=c)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F3864")
    for i, w in enumerate([16, 11, 14, 20, 13, 40], start=1):
        ws5.column_dimensions[get_column_letter(i)].width = w
    ws5.freeze_panes = "A2"

    # Calidad global de los feeds (todos los productos, no solo los FBA)
    ws5b = wb.create_sheet("Calidad de los feeds")
    ws5b.append(["Proveedor", "Productos", "Con 3 medidas + peso", "% completo",
                 "Alguna dimensión = 0", "Alguna dimensión > 200 cm", "Peso = 0"])
    for name, feed in (("Signes", signes), ("DCasa", dcasa)):
        total = len(feed)
        complete = 0
        d0 = big = w0 = 0
        for rec in feed.values():
            dims = rec.get("dims") or []
            peso = rec.get("peso_g")
            if len(dims) == 3 and all(d is not None and d > 0 for d in dims) and peso and peso > 0:
                complete += 1
            if any(d is not None and d <= 0 for d in dims):
                d0 += 1
            if any(d is not None and d > 200 for d in dims):
                big += 1
            if peso is not None and peso <= 0:
                w0 += 1
        ws5b.append([name, total, complete, round(complete / total * 100, 1) if total else 0, d0, big, w0])
    for c in range(1, 8):
        cell = ws5b.cell(row=1, column=c)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F3864")
        cell.alignment = Alignment(horizontal="center", wrap_text=True)
    for i, w in enumerate([12, 11, 20, 11, 20, 26, 10], start=1):
        ws5b.column_dimensions[get_column_letter(i)].width = w

    ws6 = wb.create_sheet("Metodología")
    lines = [
        "METODOLOGÍA",
        "",
        "Fuente de medidas del proveedor: feed diario de stock.",
        "  · Signes: signes_stock.csv (cm; el peso se normaliza a gramos leyendo 'Peso neto: X grs' de la descripción;",
        "    si no existe, valores ≤20 se interpretan como kg).",
        "  · DCasa: DataWeb<fecha>.csv (LARGO/ANCHO/ALTO en cm; PESO en kg).",
        "",
        "Fuente de medidas de Amazon: informe GET_FBA_ESTIMATED_FBA_FEES_TXT_DATA (Fee Preview) del marketplace ES.",
        "  · longest-side / median-side / shortest-side / item-package-weight = lo que Amazon mide y tarifa.",
        "  · product-size-weight-band = banda aplicada; expected-domestic-fulfilment-fee-per-unit = tarifa real.",
        "",
        "Bandas y tarifas: Rate Card Europa efectiva 2-nov-2026, columna ES, tablas Low-Price FBA (precio ≤20 €),",
        "estándar y categorías seleccionadas; recargo combustible/logística del 2%.",
        "",
        "Limitaciones:",
        "  · El feed del proveedor da medidas de producto; Amazon mide el paquete. Por eso se aplica +1 cm/lado y +5% peso.",
        "  · La tarifa corregida es una ESTIMACIÓN. Para reclamar, solicita remedición FBA y compara con la tarifa real.",
        "  · Las ventas usan ventas_2026.csv (pedidos no cancelados); no incluye devoluciones.",
        "  · SKUs sin fila en Fee Preview (listing inactivo/sin inventario local) se listan aparte.",
    ]
    for i, txt in enumerate(lines, start=1):
        c = ws6.cell(row=i, column=1, value=txt)
        if i == 1:
            c.font = Font(bold=True, size=14, color="1F3864")
        else:
            c.font = Font(size=10)
    ws6.column_dimensions["A"].width = 120

    out = os.path.join(OUT_DIR, "informe_sobrecubicaje_signes_dcasa.xlsx")
    wb.save(out)

    print(f"OK → {out}")
    print(f"  SKUs analizados: {len(rows)} | alertas: {len(alerts)} | sin medidas: {len(sin_medidas)}")
    print(f"  confirmados: {n_conf} | probables: {n_prob} | revisar: {n_rev} | OK: {n_ok}")
    print(f"  impacto estimado 90d: {impact_90:.2f} € | 2026: {impact_26:.2f} €")


if __name__ == "__main__":
    main()

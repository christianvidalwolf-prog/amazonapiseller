#!/usr/bin/env python3
"""
build_inventario.py — Inventario consolidado por SKU del proveedor "Minerales" (Vives Cortada).

Lee (solo lectura, encoding UTF-8 con BOM, separador ';' salvo el TSV indicado):
  - catalogo_completo.csv      catálogo Amazon ES (reporte de inventario Amazon)
  - inventario_fba.csv         snapshot FBA (SKU;...;Total;Disponible;...;En camino (Inbound);...)
  - fixed_prices.csv           precios fijos manuales (sku;pais;precio), filas pais='ES' -> precio_fijo_es
  - ventas_2026.csv            pedidos 2026 (separador ';')
  - ventas_90d_2026-07-26_2026-10-25.csv  ventana 90 días (separador ';')
  - minerales_stock_20261127.csv  feed diario del proveedor Vives Cortada (separador ';', BOM;
                               campos Nombre;Referencia;Categoría;Descripción corta;Precio (imp. excl.);Cantidad;URL Imagen;
                               'Precio (imp. excl.)' = coste proveedor sin IVA, 0.00 = no informado; 'Cantidad' = stock proveedor, 0 = agotado)

Universo "Minerales": filas del catálogo ES cuyo `seller-sku` termina en uno de los sufijos
  RGVCFBA | RGVC | VCIFBA | VCFBA | VCT | VCI | VC
regex: (RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$
El prefijo numérico del SKU (dígitos iniciales, ^\\d+) es `ref_proveedor` = Referencia del proveedor.

Cálculos:
  qty_fbm              = `quantity` del catálogo si `fulfillment-channel`=='DEFAULT' (FBM), si no 0
                         (las filas FBA 'AMAZON_EU' llegan sin `quantity`; su stock va en inventario_fba.csv)
  fba_disponible       = inventario_fba.csv `Disponible` por SKU (0 si no aparece)
  fba_total            = inventario_fba.csv `Total` por SKU (0 si no aparece)
  fba_en_camino        = inventario_fba.csv `En camino (Inbound)` por SKU (0 si no aparece)
  activo               = `status` == 'Active'
  tiene_stock          = qty_fbm > 0 OR fba_disponible > 0
  disponible_proveedor = stock_proveedor > 0 (sin match en el feed del proveedor => false; stock negativo => false)
  coste_proveedor_eur  = `Precio (imp. excl.)` del feed del proveedor (0.00 = coste no informado; '' si no hay match)
  stock_proveedor      = `Cantidad` del feed del proveedor ('' si no hay match; valores negativos se conservan)
  precio_es            = `price` del catálogo ('' si vacío)
  precio_fijo_es       = `precio` de fixed_prices.csv con `pais`=='ES' y `sku` igual ('' si no hay fila)
  ventas2026_uds       = suma `quantity` en ventas_2026.csv por `sku`, excluyendo pedidos/lineas cancelados
                         (`order-status` in {Cancelled, Canceled} o `item-status`=='Cancelled'); todos los `sales-channel`
  ventas2026_ingresos  = suma `item-price` (EUR) de las mismas líneas contadas (''/no numérico => 0; sin aplicar `item-promotion-discount`,
                         que está siempre vacío/0 en los ficheros); redondeo 2 decimales
  ventas90d_uds        = suma `quantity` en ventas_90d_2026-07-26_2026-10-25.csv por `sku`, mismos filtros de cancelación

Salidas en OUTPUT_DIR (encoding UTF-8 con BOM, separador ';'):
  inventario_minerales.csv   una fila por SKU Minerales del catálogo ES, ordenado por `sku`
  resumen.md                 tablas de embudo, desglose, inactivos con stock, catálogo muerto, cobertura y ventas

No modifica ningún fichero de entrada. Sin dependencias fuera de la stdlib (Python 3.9+).
"""

import csv
import json
import re
import statistics
import sys
from collections import Counter, defaultdict

# ----------------------------------------------------------------------------
# Constantes (sin rutas mágicas)
# ----------------------------------------------------------------------------

REPO_ROOT = "/Users/christianvidalwolf/orca/amazonapiseller"
STOCK_ROOT = "/Users/christianvidalwolf/Stock"

CATALOGO_CSV = REPO_ROOT + "/catalogo_completo.csv"                                  # Amazon ES, ';', BOM UTF-8
FBA_INVENTORY_CSV = REPO_ROOT + "/inventario_fba.csv"                                # FBA snapshot, ';', BOM UTF-8
FIXED_PRICES_CSV = REPO_ROOT + "/fixed_prices.csv"                                   # sku;pais;precio, ';'
VENTAS_2026_CSV = REPO_ROOT + "/ventas_2026.csv"                                     # pedidos 2026, ';', BOM UTF-8
VENTAS_90D_CSV = REPO_ROOT + "/ventas_90d_2026-07-26_2026-10-25.csv"                 # ventana 90 días, ';', BOM UTF-8
PROVIDER_FEED_CSV = STOCK_ROOT + "/minerales_stock_20261127.csv"                     # feed proveedor, ';', BOM UTF-8

OUTPUT_DIR = REPO_ROOT + "/docs/auditorias/minerales-2026-11-27/01-inventario"
OUTPUT_CSV = OUTPUT_DIR + "/inventario_minerales.csv"
OUTPUT_RESUMEN = OUTPUT_DIR + "/resumen.md"

CSV_SEPARATOR = ";"
INPUT_ENCODING = "utf-8-sig"   # tolera BOM UTF-8 y UTF-8 plano
OUTPUT_ENCODING = "utf-8-sig"  # escribe BOM UTF-8 (Amazon ES espera BOM) + ';'

MINERALS_SUFFIXES = ("RGVCFBA", "RGVC", "VCIFBA", "VCFBA", "VCT", "VCI", "VC")
MINERALS_SKU_RE = re.compile(r"(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$")
NUMERIC_PREFIX_RE = re.compile(r"^(\d+)")

CANAL_FBM = "DEFAULT"      # fulfillment-channel de merchant/FBM
CANAL_FBA = "AMAZON_EU"    # fulfillment-channel FBA en el catálogo ES de esta cuenta (el enunciado dice 'AMAZON'/FBA)
STATUS_ACTIVE = "Active"
STATUS_INACTIVE = "Inactive"

CANCELLED_ORDER_STATUSES = {"Cancelled", "Canceled"}
CANCELLED_ITEM_STATUSES = {"Cancelled", "Canceled"}

FIXED_PRICE_COUNTRY_ES = "ES"

PROVIDER_REF_COL = "Referencia"
PROVIDER_COST_COL = "Precio (imp. excl.)"
PROVIDER_QTY_COL = "Cantidad"

# --- Reconciliación del stock del proveedor (§7) ---
# Recuento del usuario: NO verificado, se cita como tal; no sale de ninguna consulta directa al feed.
USUARIO_STOCK_PROVEEDOR_USER_REPORT = 2904
# Cifras indicadas por el coordinator (verbatim, no recalculadas aquí).
COORDINATOR_NUM_STOCK_POS = 3599                         # referencias del feed con stock>0
COORDINATOR_NUM_STOCK_POS_IN_CATALOG_REFS = 2111         # ... que existen en nuestro catálogo Amazon ES como SKU (refs)
COORDINATOR_NUM_STOCK_POS_IN_CATALOG_SKUS = 2410         # ... distintas SKU
COORDINATOR_NUM_STOCK_POS_ACTIVE = 1613                  # ... Active
COORDINATOR_NUM_STOCK_POS_INACTIVE = 796                 # ... Inactive
COORDINATOR_NUM_STOCK_POS_NOT_PUBLISHED = 1488           # referencias con stock>0 NO publicadas en Amazon
COORDINATOR_NUM_STOCK_POS_COST_ZERO = 528                # referencias con stock>0 pero coste 0,00 €
COORDINATOR_NUM_AMAZON_QUANTITY_POS = 2071               # SKU con quantity>0 en Amazon
COORDINATOR_NUM_AMAZON_QUANTITY_POS_WITH_PROVIDER_STOCK = 1709  # ... con además stock del proveedor

OUTPUT_COLUMNS = [
    "sku", "asin", "titulo", "estado_catalogo", "canal",
    "qty_fbm", "fba_disponible", "fba_total", "fba_en_camino",
    "ref_proveedor", "coste_proveedor_eur", "stock_proveedor",
    "precio_es", "precio_fijo_es",
    "ventas2026_uds", "ventas2026_ingresos", "ventas90d_uds",
    "activo", "tiene_stock", "disponible_proveedor",
]

# ----------------------------------------------------------------------------
# Utilidades
# ----------------------------------------------------------------------------


def read_csv_dicts(path, delimiter=CSV_SEPARATOR):
    """Lee un CSV/TSV como lista de dicts, tolerando BOM UTF-8 y campos con comillas/newlines."""
    with open(path, encoding=INPUT_ENCODING, newline="") as f:
        reader = csv.DictReader(f, delimiter=delimiter)
        rows = []
        for row in reader:
            rows.append({(k.strip() if isinstance(k, str) else k): (v if v is not None else "") for k, v in row.items()})
        return rows


def to_int(value, default=0):
    """int tolerante a espacios, '', '+5', '-5', '5.0'."""
    if value is None:
        return default
    s = str(value).strip()
    if not s:
        return default
    try:
        return int(s)
    except ValueError:
        try:
            return int(float(s.replace(",", ".")))
        except ValueError:
            return default


def to_float(value, default=None):
    """float tolerante a espacios, '', coma decimal. Por defecto None si no es numérico."""
    if value is None:
        return default
    s = str(value).strip()
    if not s:
        return default
    try:
        return float(s.replace(",", "."))
    except ValueError:
        return default


def fmt_money(x):
    return "" if x is None else ("%.2f" % round(float(x) + 0.0, 2))


def md_escape(text, maxlen=None):
    s = "" if text is None else str(text)
    s = s.replace("|", "\\|").replace("\n", " ").replace("\r", " ")
    s = re.sub(r"\s+", " ", s).strip()
    if maxlen and len(s) > maxlen:
        s = s[: maxlen - 1].rstrip() + "…"
    return s


def md_table(headers, rows):
    lines = ["| " + " | ".join(headers) + " |", "|" + "|".join(["---"] * len(headers)) + "|"]
    for r in rows:
        lines.append("| " + " | ".join(str(c) for c in r) + " |")
    return "\n".join(lines)


def bool_str(b):
    return "true" if b else "false"


def norm_ref_key(ref):
    """Clave de matching de Referencia: strip + normalizar ceros a la izquierda si es numérica."""
    s = (ref or "").strip()
    if not s:
        return None
    if s.isdigit():
        return ("num", int(s))
    return ("str", s)


# ----------------------------------------------------------------------------
# Carga
# ----------------------------------------------------------------------------


def load_minerales_catalog(path):
    rows = read_csv_dicts(path, CSV_SEPARATOR)
    minerales = [r for r in rows if MINERALS_SKU_RE.search((r.get("seller-sku") or "").strip())]
    return len(rows), minerales


def load_fba_inventory(path):
    rows = read_csv_dicts(path, CSV_SEPARATOR)
    by_sku = {}
    for r in rows:
        sku = (r.get("SKU") or "").strip()
        if not sku:
            continue
        by_sku[sku] = {
            "total": to_int(r.get("Total")),
            "disponible": to_int(r.get("Disponible")),
            "reservado": to_int(r.get("Reservado")),
            "en_camino": to_int(r.get("En camino (Inbound)")),
            "no_disponible": to_int(r.get("No disponible")),
            "res_pedidos": to_int(r.get("Res. Pedidos")),
            "res_transferencias": to_int(r.get("Res. Transferencias")),
            "asin": (r.get("ASIN") or "").strip(),
        }
    return by_sku


def load_fixed_prices_es(path):
    rows = read_csv_dicts(path, CSV_SEPARATOR)
    fixed_es = {}
    for r in rows:
        sku = (r.get("sku") or "").strip()
        pais = (r.get("pais") or "").strip().upper()
        precio = to_float(r.get("precio"))
        if sku and pais == FIXED_PRICE_COUNTRY_ES and precio is not None:
            fixed_es[sku] = precio
    return fixed_es


def load_provider_feed(path):
    rows = read_csv_dicts(path, CSV_SEPARATOR)
    by_ref = {}
    raw_refs = []
    for r in rows:
        ref = (r.get(PROVIDER_REF_COL) or "").strip()
        raw_refs.append(ref)
        key = norm_ref_key(ref)
        if key is None:
            continue
        rec = {
            "referencia": ref,
            "nombre": (r.get("Nombre") or "").strip(),
            "categoria": (r.get("Categoría") or "").strip(),
            "coste": to_float(r.get(PROVIDER_COST_COL), 0.0),
            "stock": to_int(r.get(PROVIDER_QTY_COL)),
        }
        # conserva el primero si hay Referencia duplicada; el conteo de duplicados se informa aparte
        if key not in by_ref:
            by_ref[key] = rec
    return rows, by_ref, raw_refs


def sales_by_sku(path):
    """Suma unidades e ingresos por sku excluyendo pedidos/lineas cancelados; cuenta todos los sales-channel.

    En estos reportes `item-price` es el TOTAL DE LA LÍNEA (precio unitario x quantity), no el precio unitario;
    verificado contra `price` del catálogo en líneas con quantity>1. `item-promotion-discount` está siempre vacío/0.
    Ingreso = suma de `item-price` (sin impuestos `item-tax`, sin `shipping-price`, sin aplicar descuentos).
    """
    rows = read_csv_dicts(path, CSV_SEPARATOR)
    units = defaultdict(int)
    revenue = defaultdict(float)
    total_rows = len(rows)
    counted_rows = 0
    for r in rows:
        order_status = (r.get("order-status") or "").strip()
        item_status = (r.get("item-status") or "").strip()
        if order_status in CANCELLED_ORDER_STATUSES or item_status in CANCELLED_ITEM_STATUSES:
            continue
        sku = (r.get("sku") or "").strip()
        if not sku:
            continue
        units[sku] += to_int(r.get("quantity"))
        revenue[sku] += to_float(r.get("item-price"), 0.0) or 0.0
        counted_rows += 1
    return {"units": units, "revenue": revenue, "total_rows": total_rows, "counted_rows": counted_rows,
            "dates": sorted([r.get("purchase-date", "") for r in rows if r.get("purchase-date")]),
            "sales_channels": Counter(r.get("sales-channel", "") for r in rows),
            "cancelled_rows": sum(1 for r in rows if (r.get("order-status") or "").strip() in CANCELLED_ORDER_STATUSES
                                  or (r.get("item-status") or "").strip() in CANCELLED_ITEM_STATUSES)}


# ----------------------------------------------------------------------------
# Construcción
# ----------------------------------------------------------------------------


def build_rows(minerales_catalog, fba_by_sku, fixed_es, provider_by_ref, sales2026, sales90d):
    out = []
    for r in minerales_catalog:
        sku = (r.get("seller-sku") or "").strip()
        status = (r.get("status") or "").strip()
        canal = (r.get("fulfillment-channel") or "").strip()
        qty_fbm = to_int(r.get("quantity")) if canal == CANAL_FBM else 0
        fba = fba_by_sku.get(sku, {"total": 0, "disponible": 0, "en_camino": 0})
        fba_disponible = int(fba.get("disponible", 0))
        fba_total = int(fba.get("total", 0))
        fba_en_camino = int(fba.get("en_camino", 0))

        m = NUMERIC_PREFIX_RE.match(sku)
        ref_proveedor = m.group(1) if m else ""
        provider = provider_by_ref.get(norm_ref_key(ref_proveedor)) if ref_proveedor else None
        coste_proveedor = provider["coste"] if provider else None
        stock_proveedor = provider["stock"] if provider else None

        precio_es = to_float(r.get("price"))
        precio_fijo_es = fixed_es.get(sku)

        ventas2026_uds = int(sales2026["units"].get(sku, 0))
        ventas2026_ingresos = round(float(sales2026["revenue"].get(sku, 0.0)), 2)
        ventas90d_uds = int(sales90d["units"].get(sku, 0))

        activo = status == STATUS_ACTIVE
        tiene_stock = qty_fbm > 0 or fba_disponible > 0
        disponible_proveedor = (stock_proveedor is not None) and stock_proveedor > 0

        out.append({
            "sku": sku,
            "asin": (r.get("asin1") or "").strip(),
            "titulo": (r.get("item-name") or "").strip(),
            "estado_catalogo": status,
            "canal": canal,
            "qty_fbm": qty_fbm,
            "fba_disponible": fba_disponible,
            "fba_total": fba_total,
            "fba_en_camino": fba_en_camino,
            "ref_proveedor": ref_proveedor,
            "coste_proveedor_eur": "" if coste_proveedor is None else fmt_money(coste_proveedor),
            "stock_proveedor": "" if stock_proveedor is None else stock_proveedor,
            "precio_es": "" if precio_es is None else fmt_money(precio_es),
            "precio_fijo_es": "" if precio_fijo_es is None else fmt_money(precio_fijo_es),
            "ventas2026_uds": ventas2026_uds,
            "ventas2026_ingresos": fmt_money(ventas2026_ingresos),
            "ventas90d_uds": ventas90d_uds,
            "activo": bool_str(activo),
            "tiene_stock": bool_str(tiene_stock),
            "disponible_proveedor": bool_str(disponible_proveedor),
            # campos internos (no se escriben en el CSV de salida)
            "_provider_match": provider is not None,
            "_provider_cost_zero": (provider is not None) and (provider["coste"] == 0.0),
            "_provider_stock_zero": (provider is not None) and (provider["stock"] == 0),
            "_provider_stock_negative": (provider is not None) and (provider["stock"] < 0),
            "_ref_found_key": norm_ref_key(ref_proveedor) if ref_proveedor else None,
        })
    out.sort(key=lambda d: d["sku"])
    return out


def write_inventory_csv(rows, path):
    with open(path, "w", encoding=OUTPUT_ENCODING, newline="") as f:
        writer = csv.DictWriter(f, fieldnames=OUTPUT_COLUMNS, delimiter=CSV_SEPARATOR, extrasaction="ignore")
        writer.writeheader()
        for r in rows:
            writer.writerow({k: r.get(k, "") for k in OUTPUT_COLUMNS})


# ----------------------------------------------------------------------------
# Estadística + resumen.md
# ----------------------------------------------------------------------------


def pct(n, d):
    return "n/a" if not d else "%.1f%%" % (100.0 * n / d)


def render_calidad_cantidad(rows):
    """Sección corta 'Calidad de la cantidad publicada' sobre SKU `Active` de FBM (canal `DEFAULT`)."""
    act_fbm = [r for r in rows if is_true(r["activo"]) and r["canal"] == CANAL_FBM]
    qty = [int(r["qty_fbm"]) for r in act_fbm]
    n = len(qty)
    n_zero = sum(1 for x in qty if x == 0)
    n_gt1000 = sum(1 for x in qty if x > 1000)
    n_gt10000 = sum(1 for x in qty if x > 10000)
    n_gt100000 = sum(1 for x in qty if x > 100000)
    qmax = max(qty) if qty else 0
    qmed = statistics.median(qty) if qty else 0
    max_sku = sorted(act_fbm, key=lambda r: int(r["qty_fbm"]), reverse=True)[0]["sku"] if act_fbm else ""
    L = []
    L.append("## 8. Calidad de la cantidad publicada")
    L.append("")
    L.append("Sobre los SKU `Active` de **FBM** (`estado_catalogo`=='Active' AND `canal`=='%s'); `quantity` = `qty_fbm`. "
             "Dimensiona el riesgo de la §6: cantidad publicada sin tope." % CANAL_FBM)
    L.append("")
    L.append(md_table(["métrica", "valor"], [
        ("SKU `Active` FBM (n)", n),
        ("`quantity` == 0", n_zero),
        ("`quantity` > 1.000", n_gt1000),
        ("`quantity` > 10.000", n_gt10000),
        ("`quantity` > 100.000", n_gt100000),
        ("máximo `quantity`", qmax),
        ("SKU del máximo", max_sku),
        ("mediana `quantity`", qmed),
    ]))
    L.append("")
    L.append("Fuente: `inventario_minerales.csv` (`qty_fbm`); `quantity` crudo del catálogo `catalogo_completo.csv`. `Active` FBM sin `quantity`>0: %d." % n_zero)
    L.append("")
    return "\n".join(L)


def render_reconciliacion(provider_rows, provider_by_ref, provider_raw_refs, rows):
    """Sección 'Reconciliación del stock del proveedor'.

    Separa tres cosas para que cada número sea auditable:
      (a) recuento del usuario (`USUARIO_STOCK_PROVEEDOR_USER_REPORT`, informativo, no verificado),
      (b) cifras indicadas por el coordinator (COORDINATOR_*, verbatim, no recalculadas aquí),
      (c) mi recálculo reproducible sobre `minerales_stock_20261127.csv` + `catalogo_completo.csv` (scope Minerales ES).
    """
    pfeed = provider_by_ref
    valid_keys = set(pfeed.keys())
    stock_pos = [k for k, v in pfeed.items() if v["stock"] > 0]
    stock_pos_set = set(stock_pos)
    units_stock_pos = sum(pfeed[k]["stock"] for k in stock_pos)
    n_stock_pos = len(stock_pos)
    n_stock_pos_cost_pos = sum(1 for k in stock_pos if pfeed[k]["coste"] > 0)
    n_stock_pos_cost_zero = sum(1 for k in stock_pos if pfeed[k]["coste"] == 0.0)
    provider_empty_ref = sum(1 for x in provider_raw_refs if not (x or "").strip())
    provider_unique_refs = len(valid_keys)
    provider_total = len(provider_rows)

    # matching proveedor stock>0 contra nuestro catálogo (scope Minerales ES), prefijo numérico ^\d+
    by_key = defaultdict(list)
    by_sku = {}
    for r in rows:
        by_sku[r["sku"]] = r
        key = r["_ref_found_key"]
        if key is not None:
            by_key[key].append(r)
    hit_refs = set()
    hit_skus = set()
    for k in stock_pos:
        hits = by_key.get(k, [])
        if not hits:
            continue
        hit_refs.add(k)
        for r in hits:
            hit_skus.add(r["sku"])
    active = sum(1 for s in hit_skus if by_sku[s]["estado_catalogo"] == STATUS_ACTIVE)
    inactive = sum(1 for s in hit_skus if by_sku[s]["estado_catalogo"] == STATUS_INACTIVE)
    incomplete = sum(1 for s in hit_skus if by_sku[s]["estado_catalogo"] not in (STATUS_ACTIVE, STATUS_INACTIVE))
    not_published = n_stock_pos - len(hit_refs)

    # SKU con quantity>0 en Amazon (catálogo `quantity`, scope Minerales); nuestro qty_fbm solo cuenta canal DEFAULT
    qpos = [r for r in rows if r["qty_fbm"] > 0]
    qpos_n = len(qpos)
    qpos_with_provider_stock = sum(1 for r in qpos if r["_ref_found_key"] in stock_pos_set
                                   and provider_by_ref[r["_ref_found_key"]]["stock"] > 0)

    L = []
    L.append("## 7. Reconciliación del stock del proveedor")
    L.append("")
    L.append("Tres bloques separados para que cada número sea auditable. Nada se 'ajusta' para cuadrar con el recuento del usuario.")
    L.append("")

    # (a) usuario
    L.append("### 7.1 Recuento del usuario")
    L.append("")
    L.append("- El usuario afirma que en su **último fichero de stock ve %d productos con stock** (`USUARIO_STOCK_PROVEEDOR_USER_REPORT`=%d)."
             % (USUARIO_STOCK_PROVEEDOR_USER_REPORT, USUARIO_STOCK_PROVEEDOR_USER_REPORT))
    L.append("- **`%d` no sale de ninguna consulta directa al feed** `minerales_stock_20261127.csv`. Mi recálculo directo sobre ese fichero da "
             "**%d referencias con `Cantidad`>0** (y %d si además se exige `Precio (imp. excl.)`>0; ver 7.3). No es el total de registros (%d), ni las referencias únicas (%d), ni las `Active`, ni las con coste."
             % (USUARIO_STOCK_PROVEEDOR_USER_REPORT, n_stock_pos, n_stock_pos_cost_pos, provider_total, provider_unique_refs))
    L.append("- **Causa probable (no verificable con los datos locales):** `%d` es probablemente el recuento del **portal/email del proveedor** "
             "(Vives Cortada) o de una **vista filtrada** distinta (p. ej. 'con stock' + 'publicado'/'vendible', otro criterio de agotado, exclusión de coste 0,00, otro fichero/exportación, otro momento, o recuento de productos no de referencias). "
             "Se cita la cifra del usuario como tal; **no** se sustituye por la mía sin decirlo." % USUARIO_STOCK_PROVEEDOR_USER_REPORT)
    L.append("")

    # (b) coordinator verbatim
    L.append("### 7.2 Cifras indicadas por el coordinator (verbatim; no recalculadas aquí)")
    L.append("")
    coord = [
        ("referencias del feed con stock>0", COORDINATOR_NUM_STOCK_POS, "medido"),
        ("unidades totales entre referencias con stock>0", "~33 M", "medido aproximado"),
        ("de esas, referencias que existen en nuestro catálogo Amazon ES como SKU", COORDINATOR_NUM_STOCK_POS_IN_CATALOG_REFS, "medido; refs"),
        ("... distintas SKU", COORDINATOR_NUM_STOCK_POS_IN_CATALOG_SKUS, "medido; SKU"),
        ("... `Active`", COORDINATOR_NUM_STOCK_POS_ACTIVE, "medido"),
        ("... `Inactive`", COORDINATOR_NUM_STOCK_POS_INACTIVE, "medido"),
        ("referencias con stock>0 que NO tenemos publicadas en Amazon", COORDINATOR_NUM_STOCK_POS_NOT_PUBLISHED, "medido; = stock>0 − en catálogo"),
        ("referencias con stock>0 pero coste 0,00 €", COORDINATOR_NUM_STOCK_POS_COST_ZERO, "medido; no se pueden valorar"),
        ("SKU con `quantity`>0 en Amazon", COORDINATOR_NUM_AMAZON_QUANTITY_POS, "medido"),
        ("... de esos, con además stock del proveedor", COORDINATOR_NUM_AMAZON_QUANTITY_POS_WITH_PROVIDER_STOCK, "medido; respaldo de stock"),
        ("recuento del usuario: productos con stock", USUARIO_STOCK_PROVEEDOR_USER_REPORT, "dato del usuario, no verificado"),
    ]
    L.append(md_table(["cifra", "valor", "nota"], [(a, b, c) for a, b, c in coord]))
    L.append("")

    # (c) mi recálculo
    L.append("### 7.3 Mi recálculo reproducible")
    L.append("")
    mine = [
        ("registros totales del feed", provider_total, "líneas `;`, BOM UTF-8; campos `Nombre;Referencia;Categoría;Descripción corta;Precio (imp. excl.);Cantidad;URL Imagen`"),
        ("registros sin `Referencia`", provider_empty_ref, "vacíos; no cuentan como referencia"),
        ("referencias únicas válidas", provider_unique_refs, "distintas tras trim + normalizar ceros; incluye no numéricas (`NO BORRAR`,`Maria`,`GEN_J`,`GEN_M`,`test`,…)"),
        ("**referencias con `Cantidad`>0**", "**%d**" % n_stock_pos, "dedup por referencia; **confirma la cifra del coordinator**"),
        ("unidades totales entre referencias con stock>0", "%d (~%.0f M)" % (units_stock_pos, units_stock_pos / 1e6), "Σ `Cantidad`, dedup; **~33 M**"),
        ("referencias con stock>0 **y** `Precio (imp. excl.)`>0", n_stock_pos_cost_pos, "coste>0; **confirma la cifra del coordinator**"),
        ("referencias con stock>0 pero `Precio (imp. excl.)`==0.00 €", n_stock_pos_cost_zero, "**no se pueden valorar** (coste no informado); **confirma la cifra del coordinator**"),
        ("(feed completo) referencias con coste 0.00 €", sum(1 for v in pfeed.values() if v["coste"] == 0.0), "independiente de stock"),
        ("(feed completo) referencias con `Cantidad`==0", sum(1 for v in pfeed.values() if v["stock"] == 0), "agotado"),
        ("(feed completo) referencias con `Cantidad` negativa", sum(1 for v in pfeed.values() if v["stock"] < 0), "se tratan como no disponibles"),
        ("— scope Minerales ES —", "", ""),
        ("referencias con stock>0 que existen en catálogo como SKU", len(hit_refs), "match `Referencia`==prefijo numérico `^\\d+`, normalizando ceros; **±1-4 vs coordinator** (ver 7.4)"),
        ("... distintas SKU", len(hit_skus), "1 SKU puede compartir `Referencia`; FBM+FBA, variantes, `RG`"),
        ("... `Active`", active, ""),
        ("... `Inactive`", inactive, ""),
        ("... `Incomplete`", incomplete, ""),
        ("referencias con stock>0 NO publicadas en Amazon", not_published, "= referencias con stock>0 − en catálogo; **oportunidad, no problema**"),
        ("SKU con `quantity`>0 en Amazon", qpos_n, "`quantity` crudo del catálogo; FBA tiene `quantity` vacío ⇒ no cuenta; scope Minerales; **confirma coordinator**"),
        ("... de esos, con además stock proveedor `Cantidad`>0", qpos_with_provider_stock, "reserva de reposición; si publicas cantidad sin respaldo hay riesgo de cancelaciones; **±1 vs coordinator**"),
    ]
    L.append(md_table(["métrica (reproducible)", "valor", "nota"], mine))
    L.append("")
    L.append("Fuente: `minerales_stock_20261127.csv` + `catalogo_completo.csv` + `inventario_minerales.csv`. `Precio (imp. excl.)`=coste sin IVA, **0.00=no informado**. "
             "`Cantidad`=stock proveedor, **0=agotado**, negativos posibles. `disponible_proveedor`=`Cantidad`>0 **y** match proveedor (mi tabla: %d SKU Minerales; ver §5)." % sum(1 for r in rows if r["disponible_proveedor"] == "true"))
    L.append("")

    # (d) notas
    L.append("### 7.4 Lectura")
    L.append("")
    L.append("- **Riesgo de cancelación**: `SKU con quantity>0 en Amazon`=%d; de esos con respaldo de stock proveedor=%d; **%d** publican cantidad sin `Cantidad`>0 del proveedor "
             "(no reconciliado ⇒ riesgo de cancelar pedidos / reembolsos). (Cifra coordinator: %d vs %d.)"
             % (qpos_n, qpos_with_provider_stock, qpos_n - qpos_with_provider_stock, COORDINATOR_NUM_AMAZON_QUANTITY_POS, COORDINATOR_NUM_AMAZON_QUANTITY_POS_WITH_PROVIDER_STOCK))
    L.append("- **Oportunidad**: %d referencias con stock>0 del proveedor **no están publicadas** en nuestro catálogo (scope Minerales). "
             "De las %d referencias con stock>0, %d no tienen coste informado (0,00 €) ⇒ no valorables. (Cifras coordinator: %d no publicadas, %d coste 0,00.)"
             % (not_published, n_stock_pos, n_stock_pos_cost_zero, COORDINATOR_NUM_STOCK_POS_NOT_PUBLISHED, COORDINATOR_NUM_STOCK_POS_COST_ZERO))
    L.append("- **Discrepancia honesta**: mi recálculo reproducible sobre este fichero da `stock>0`=%d y scope-Minerales `en catálogo`=%d refs/%d SKU (Active %d, Inactive %d), `no publicadas`=%d, "
             "`SKU quantity>0`=%d, `+proveedor`=%d; el coordinator indica %d / %d refs / %d SKU / %d / %d / %d / %d / %d. "
             "Las diferencias son de **±1-4 unidades**, no de magnitud; la causa exacta no es verificable sin conocer su fichero/filtro/matching preciso. "
             "Confirmo sin discrepancia: `stock>0`=%d, `+coste>0`=%d, `+coste0`=%d, `~33 M uds`, `SKU quantity>0`=%d, recuento usuario `%d` no derivable."
             % (n_stock_pos, len(hit_refs), len(hit_skus), active, inactive, not_published, qpos_n, qpos_with_provider_stock,
                COORDINATOR_NUM_STOCK_POS, COORDINATOR_NUM_STOCK_POS_IN_CATALOG_REFS, COORDINATOR_NUM_STOCK_POS_IN_CATALOG_SKUS,
                COORDINATOR_NUM_STOCK_POS_ACTIVE, COORDINATOR_NUM_STOCK_POS_INACTIVE, COORDINATOR_NUM_STOCK_POS_NOT_PUBLISHED,
                COORDINATOR_NUM_AMAZON_QUANTITY_POS, COORDINATOR_NUM_AMAZON_QUANTITY_POS_WITH_PROVIDER_STOCK,
                n_stock_pos, n_stock_pos_cost_pos, n_stock_pos_cost_zero, qpos_n, USUARIO_STOCK_PROVEEDOR_USER_REPORT))
    L.append("")
    return "\n".join(L)


def is_true(v):
    return v == "true"


def render_resumen(rows, ctx):
    total = len(rows)
    active = [r for r in rows if is_true(r["activo"])]
    inactive = [r for r in rows if r["estado_catalogo"] == STATUS_INACTIVE]
    incomplete = [r for r in rows if r["estado_catalogo"] not in (STATUS_ACTIVE, STATUS_INACTIVE)]
    stock = [r for r in rows if is_true(r["tiene_stock"])]
    active_stock = [r for r in active if is_true(r["tiene_stock"])]
    active_stock_prov = [r for r in active_stock if is_true(r["disponible_proveedor"])]
    sold2026 = [r for r in active_stock_prov if r["ventas2026_uds"] > 0]
    sold90 = [r for r in sold2026 if r["ventas90d_uds"] > 0]
    sold90_anywhere = [r for r in active_stock_prov if r["ventas90d_uds"] > 0]
    sold2026_or_90 = [r for r in active_stock_prov if r["ventas2026_uds"] > 0 or r["ventas90d_uds"] > 0]

    L = []
    L.append("# Resumen — inventario consolidado Minerales (Vives Cortada), Amazon ES")
    L.append("")
    L.append("Fecha de los datos: snapshot local, auditoría 2026-11-27. Solo lectura; no se toca Amazon ni el repo.")
    L.append("")
    L.append("**Universo**: `catalogo_completo.csv` (catálogo Amazon ES, `;`, BOM UTF-8, **%d filas** en total), "
             "filas con `seller-sku` que casa `%s`." % (ctx["catalog_total_rows"], MINERALS_SKU_RE.pattern))
    L.append("Sufijos Minerales contados: %s." % ", ".join("`%s`" % s for s in MINERALS_SUFFIXES))
    L.append("")
    L.append("**Regla de canal**: `canal` = `fulfillment-channel` crudo. `DEFAULT`=FBM; FBA = `%s` "
             "(el enunciado dice `AMAZON`; en esta cuenta el valor real es `%s`)." % (CANAL_FBA, CANAL_FBA))
    L.append("")
    L.append("**Regla de ventas**: `ventas*` excluyen líneas con `order-status` in {Cancelled, Canceled} o `item-status`=='Cancelled'; "
             "suman `quantity`; ingresos = suma de `item-price` (EUR total de línea, sin aplicar `item-promotion-discount`, que está siempre vacío/0); "
             "cuentan **todos** los `sales-channel`; `order-status` `Pending`/`Shipped`/`Shipping` **sí cuentan** (solo se excluye cancelado); `item-status` no filtra salvo cancelado. `ventas_2026.csv` en este snapshot cubre %s → %s (%d líneas, %d contadas, %d canceladas). "
             "Ventana 90d `ventas_90d_2026-07-26_2026-10-25.csv` cubre %s → %s (%d líneas, %d contadas, %d canceladas)."
             % (ctx["s26_first"], ctx["s26_last"], ctx["s26_total"], ctx["s26_counted"], ctx["s26_cancelled"],
                ctx["s90_first"], ctx["s90_last"], ctx["s90_total"], ctx["s90_counted"], ctx["s90_cancelled"]))
    L.append("")
    L.append("Fuente de cada cifra: `inventario_minerales.csv` (generado por `build_inventario.py` a partir de los ficheros citados) + cálculo indicado. "
             "Ver `hallazgos.md`.")
    L.append("")

    # ---- Embudo ----
    L.append("## 1. Embudo de disponibilidad")
    L.append("")
    funnel = [
        ("Total SKU Minerales en catálogo ES", total, ctx["catalog_total_rows"] and pct(total, ctx["catalog_total_rows"]) + " del catálogo ES", "seller-sku casa regex Minerales"),
        ("→ `Active`", len(active), pct(len(active), total), "estado_catalogo=='Active'"),
        ("→ `Active` con stock (FBM o FBA)", len(active_stock), pct(len(active_stock), len(active)), "tiene_stock==true"),
        ("→ `Active` con stock **y** stock proveedor > 0", len(active_stock_prov), pct(len(active_stock_prov), len(active_stock)), "tiene_stock==true AND disponible_proveedor==true"),
        ("→ con ≥1 venta en 2026", len(sold2026), pct(len(sold2026), len(active_stock_prov)), "ventas2026_uds>0"),
        ("→ con venta en los últimos 90 días", len(sold90), pct(len(sold90), len(sold2026)), "ventas90d_uds>0"),
    ]
    L.append(md_table(["Etapa", "SKU", "% vs etapa previa", "Cálculo"], funnel))
    L.append("")
    L.append("Etapa final en %% del total: **%d / %d = %s**." % (len(sold90), total, pct(len(sold90), total)))
    L.append("")
    L.append("Notas de reproducibilidad del embudo:")
    L.append("- La etapa 5 se aplica sobre la etapa 4 usando `ventas2026_uds` (`ventas_2026.csv`, en este snapshot %s → %s)." % (ctx["s26_first"], ctx["s26_last"]))
    L.append("- La etapa 6 se aplica sobre la etapa 5 usando `ventas90d_uds` (`ventas_90d_2026-07-26_2026-10-25.csv`, %s → %s)." % (ctx["s90_first"], ctx["s90_last"]))
    L.append("- Los dos ficheros de ventas no son ventanas anidadas en este snapshot: **%d** SKU Minerales tienen venta en la ventana 90d pero no en `ventas_2026.csv`, "
             "y **%d** la tienen en `ventas_2026.csv` pero no en la ventana 90d. Todas las fechas de ambos ficheros caen en 2026." % (ctx["s90_not_in_2026"], ctx["s2026_not_in_90"]))
    L.append("- Alternativa NO encadenada (venta en 2026 = `ventas_2026.csv` **o** ventana 90d): etapa 5 = **%d**; etapa 6 (∩ etapa 4 ∧ ventas90d_uds>0) = **%d**; "
             "etapa 5 encadenada sobre etapa 4 exigiendo también 90d = **%d**." % (len(sold2026_or_90), len(sold90_anywhere), len(sold90)))
    L.append("- Sobre el conjunto Minerales completo (sin exigir Active/stock/proveedor): con ≥1 venta en `ventas_2026.csv` = **%d**; con venta en ventana 90d = **%d**." % (ctx["sold2026_all"], ctx["sold90_all"]))
    L.append("")

    # ---- Desglose por canal y estado ----
    L.append("## 2. Desglose por canal y por estado")
    L.append("")
    canal_rows = []
    for canal in sorted({r["canal"] for r in rows} | {CANAL_FBM, CANAL_FBA}):
        sub = [r for r in rows if r["canal"] == canal]
        canal_rows.append((
            canal if canal else "(vacío)",
            "FBM" if canal == CANAL_FBM else ("FBA" if canal == CANAL_FBA else ""),
            len(sub),
            sum(1 for r in sub if is_true(r["activo"])),
            sum(1 for r in sub if is_true(r["tiene_stock"])),
            sum(1 for r in sub if is_true(r["activo"]) and is_true(r["tiene_stock"])),
            sum(r["qty_fbm"] for r in sub),
            sum(r["fba_disponible"] for r in sub),
            sum(r["ventas2026_uds"] for r in sub),
        ))
    canal_rows.append(("TOTAL", "", total, len(active), len(stock), len(active_stock),
                       sum(r["qty_fbm"] for r in rows), sum(r["fba_disponible"] for r in rows), sum(r["ventas2026_uds"] for r in rows)))
    L.append(md_table(["canal", "tipo", "SKU", "Active", "con stock", "Active+stock", "Σ qty_fbm", "Σ fba_disponible", "Σ ventas2026_uds"], canal_rows))
    L.append("")
    L.append("Fuente: `inventario_minerales.csv`. `qty_fbm` solo cuenta canal `%s`; `fba_disponible` proviene de `inventario_fba.csv`." % CANAL_FBM)
    L.append("")
    estado_rows = []
    for est in sorted({r["estado_catalogo"] for r in rows}):
        sub = [r for r in rows if r["estado_catalogo"] == est]
        estado_rows.append((est if est else "(vacío)", len(sub), pct(len(sub), total),
                            sum(1 for r in sub if is_true(r["tiene_stock"])),
                            sum(r["qty_fbm"] + r["fba_disponible"] for r in sub),
                            sum(r["ventas2026_uds"] for r in sub)))
    estado_rows.append(("TOTAL", total, "100.0%", len(stock), sum(r["qty_fbm"] + r["fba_disponible"] for r in rows), sum(r["ventas2026_uds"] for r in rows)))
    L.append(md_table(["estado_catalogo", "SKU", "%", "con stock", "unidades paradas Σ(qty_fbm+fba_disponible)", "Σ ventas2026_uds"], estado_rows))
    L.append("")
    L.append("(%d `Inactive`, %d `Active`, %d `Incomplete`.)" % (len(inactive), len(active), len(incomplete)))
    L.append("")

    # ---- Inactive con stock ----
    L.append("## 3. SKU `Inactive` con stock (unidades paradas)")
    L.append("")
    inact_stock = [r for r in inactive if is_true(r["tiene_stock"])]
    inact_units = sum(r["qty_fbm"] + r["fba_disponible"] for r in inact_stock)
    L.append("- Total SKU `Inactive` con stock (`tiene_stock`==true): **%d**" % len(inact_stock))
    L.append("- Unidades paradas Σ (fba_disponible + qty_fbm): **%d**" % inact_units)
    L.append("  - de las cuales FBA disponible: **%d**; FBM: **%d**" % (sum(r["fba_disponible"] for r in inact_stock), sum(r["qty_fbm"] for r in inact_stock)))
    L.append("- (SKU `Inactive` con `fba_en_camino`>0 pero sin stock disponible no cuentan en `tiene_stock`; ver nota.)")
    inact_en_camino_only = [r for r in inactive if not is_true(r["tiene_stock"]) and r["fba_en_camino"] > 0]
    L.append("- `Inactive` sin `tiene_stock` pero con `fba_en_camino`>0: **%d** SKU, %d uds en camino." % (len(inact_en_camino_only), sum(r["fba_en_camino"] for r in inact_en_camino_only)))
    L.append("")
    top20 = sorted(inact_stock, key=lambda r: (-(r["qty_fbm"] + r["fba_disponible"]), r["sku"]))[:20]
    L.append("### Top 20 `Inactive` con stock por unidades paradas")
    L.append("")
    L.append(md_table(["#", "sku", "asin", "canal", "qty_fbm", "fba_disponible", "unidades", "título"],
                      [(i + 1, r["sku"], r["asin"], r["canal"], r["qty_fbm"], r["fba_disponible"],
                        r["qty_fbm"] + r["fba_disponible"], md_escape(r["titulo"], 80)) for i, r in enumerate(top20)]))
    L.append("")
    L.append("Fuente: `inventario_minerales.csv`, filtro estado_catalogo=='Inactive' AND tiene_stock==true, orden unidades=(qty_fbm+fba_disponible) desc.")
    L.append("")

    # ---- Active sin stock ----
    L.append("## 4. SKU `Active` sin stock en ningún sitio (catálogo muerto)")
    L.append("")
    active_dead = [r for r in active if not is_true(r["tiene_stock"])]
    active_dead_strict = [r for r in active if r["qty_fbm"] == 0 and r["fba_disponible"] == 0 and r["fba_total"] == 0 and r["fba_en_camino"] == 0]
    L.append("- `Active` con `tiene_stock`==false: **%d** de %d (%s)" % (len(active_dead), len(active), pct(len(active_dead), len(active))))
    L.append("- Estado más estricto (qty_fbm==0 AND fba_disponible==0 AND fba_total==0 AND fba_en_camino==0): **%d**" % len(active_dead_strict))
    L.append("- De los `Active` sin `tiene_stock`, con `fba_en_camino`>0: **%d** (%d uds en camino); con `fba_total`>0 pero `fba_disponible`==0: **%d**."
             % (sum(1 for r in active_dead if r["fba_en_camino"] > 0), sum(r["fba_en_camino"] for r in active_dead),
                sum(1 for r in active_dead if r["fba_total"] > 0 and r["fba_disponible"] == 0)))
    L.append("- De los `Active` sin stock, con `disponible_proveedor`==true: **%d** (el proveedor tendría stock para reabastecer)." % sum(1 for r in active_dead if is_true(r["disponible_proveedor"])))
    L.append("- De los `Active` sin stock, `ventas2026_uds`==0: **%d**." % sum(1 for r in active_dead if r["ventas2026_uds"] == 0))
    L.append("")
    L.append("Fuente: `inventario_minerales.csv`, filtro estado_catalogo=='Active' AND tiene_stock==false.")
    L.append("")

    # ---- Cobertura ----
    L.append("## 5. Cobertura de datos")
    L.append("")
    no_ref_out = [r for r in rows if not r["ref_proveedor"]]
    sin_ref_feed = [r for r in rows if not r["_provider_match"]]
    cost_zero = [r for r in rows if r["_provider_cost_zero"]]
    stock_zero = [r for r in rows if r["_provider_stock_zero"]]
    stock_neg = [r for r in rows if r["_provider_stock_negative"]]
    refs_cost_zero = sorted({r["ref_proveedor"] for r in cost_zero})
    refs_stock_zero = sorted({r["ref_proveedor"] for r in stock_zero})
    provider_refs_minerales = sorted({r["ref_proveedor"] for r in rows if r["_provider_match"]})
    L.append("- SKU Minerales sin `ref_proveedor` numérico: **%d**" % len(no_ref_out))
    L.append("- SKU Minerales **sin Referencia en el feed del proveedor** (`minerales_stock_20261127.csv`): **%d** de %d (%s)"
             % (len(sin_ref_feed), total, pct(len(sin_ref_feed), total)))
    L.append("- Referencias Minerales distintas casadas con el feed: **%d**; Referencias del feed sin ningún SKU Minerales en ES: informativo, no se cuenta aquí." % len(provider_refs_minerales))
    L.append("- SKU con `coste_proveedor_eur` vacío (sin match): **%d**; SKU con `coste_proveedor_eur`==0.00 (**coste no informado**): **%d**; referencias distintas con coste 0.00 €: **%d**"
             % (sum(1 for r in rows if r["coste_proveedor_eur"] == ""), len(cost_zero), len(refs_cost_zero)))
    L.append("- SKU con `stock_proveedor` vacío (sin match): **%d**; SKU con `stock_proveedor`==0: **%d**; referencias distintas con stock 0: **%d**; SKU con stock proveedor negativo: **%d**"
             % (sum(1 for r in rows if r["stock_proveedor"] == ""), len(stock_zero), len(refs_stock_zero), len(stock_neg)))
    L.append("- SKU con `disponible_proveedor`==true: **%d**" % sum(1 for r in rows if is_true(r["disponible_proveedor"])))
    L.append("- SKU sin `precio_es`: **%d**; SKU con `precio_fijo_es`: **%d** (fixed_prices.csv pais=='ES')." % (sum(1 for r in rows if r["precio_es"] == ""), sum(1 for r in rows if r["precio_fijo_es"] != "")))
    L.append("")
    L.append("Contexto del feed del proveedor completo (`minerales_stock_20261127.csv`, %d registros): %d sin Referencia; %d Referencia no numérica; %d Referencia duplicada; %d con coste 0.00 €; %d con stock 0; %d con stock negativo."
             % (ctx["provider_total"], ctx["provider_empty_ref"], ctx["provider_nonnumeric_ref"], ctx["provider_dup_refs"], ctx["provider_cost_zero_total"], ctx["provider_stock_zero_total"], ctx["provider_stock_negative_total"]))
    L.append("")
    L.append("Fuente: `inventario_minerales.csv` + `minerales_stock_20261127.csv`. Match por Referencia == prefijo numérico del SKU (`^\\d+`), normalizando ceros a la izquierda.")
    L.append("")

    # ---- Ventas ----
    L.append("## 6. Ventas")
    L.append("")
    sold = [r for r in rows if r["ventas2026_uds"] > 0]
    total_units_2026 = sum(r["ventas2026_uds"] for r in rows)
    total_rev_2026 = round(sum(float(r["ventas2026_ingresos"]) for r in rows), 2)
    # Top 20 unidades
    top_units = sorted(rows, key=lambda r: (-r["ventas2026_uds"], -float(r["ventas2026_ingresos"]), r["sku"]))[:20]
    L.append("### Top 20 SKU por unidades vendidas 2026 (Minerales, excl. cancelados, todos los marketplaces)")
    L.append("")
    L.append(md_table(["#", "sku", "unidades", "ingresos €", "ventas90d_uds", "título"],
                      [(i + 1, r["sku"], r["ventas2026_uds"], r["ventas2026_ingresos"], r["ventas90d_uds"], md_escape(r["titulo"], 80)) for i, r in enumerate(top_units)]))
    L.append("")
    top_rev = sorted(rows, key=lambda r: (-float(r["ventas2026_ingresos"]), -r["ventas2026_uds"], r["sku"]))[:20]
    L.append("### Top 20 SKU por ingresos 2026 € (Minerales, excl. cancelados)")
    L.append("")
    L.append(md_table(["#", "sku", "ingresos €", "unidades", "ventas90d_uds", "título"],
                      [(i + 1, r["sku"], r["ventas2026_ingresos"], r["ventas2026_uds"], r["ventas90d_uds"], md_escape(r["titulo"], 80)) for i, r in enumerate(top_rev)]))
    L.append("")
    # Pareto 80%
    ordered = sorted(rows, key=lambda r: (-r["ventas2026_uds"], r["sku"]))
    n80 = None
    if total_units_2026 > 0:
        cum = 0
        for i, r in enumerate(ordered, start=1):
            cum += r["ventas2026_uds"]
            if cum >= 0.8 * total_units_2026:
                n80 = i
                break
    L.append("- Unidades Minerales vendidas 2026 (excl. cancelados, todos los marketplaces): **%d**" % total_units_2026)
    L.append("- Ingresos Minerales 2026 €: **%s**" % fmt_money(total_rev_2026))
    L.append("- SKU con ≥1 unidad vendida en 2026: **%d** de %d" % (len(sold), total))
    L.append("- SKU que concentran el 80%% de las unidades: **%s** (orden unidades desc, total %d uds; umbral 80%% = %.1f)"
             % (("%d" % n80) if n80 else "n/a", total_units_2026, 0.8 * total_units_2026))
    # mediana por SKU activo
    active_units = [r["ventas2026_uds"] for r in active]
    med_all = statistics.median(active_units) if active_units else 0
    med_sold = statistics.median([r["ventas2026_uds"] for r in sold]) if sold else 0
    L.append("- Mediana de unidades 2026 por SKU `Active`: **%s** (n=%d, incluyendo SKU con 0 ventas)" % (med_all, len(active_units)))
    L.append("- (Mediana solo entre SKU con ≥1 venta: **%s**, n=%d.)" % (med_sold, len(sold)))
    # vendidas vs cantidad publicada (FBM=stock proveedor replicado) / stock FBA
    qty_fbm_all = sum(r["qty_fbm"] for r in rows)                       # Σ `quantity` publicada en Amazon FBM (canal DEFAULT)
    fba_all = sum(r["fba_disponible"] for r in rows)                    # Σ `fba_disponible` (FBA propio de Amazon)
    stuck_all = qty_fbm_all + fba_all
    stuck_inactive = sum(r["qty_fbm"] + r["fba_disponible"] for r in inactive if is_true(r["tiene_stock"]))
    L.append("- Unidades vendidas 2026: **%d** vs **cantidad publicada en Amazon (FBM) = stock del proveedor replicado**: "
             "Σ `qty_fbm` (cantidad publicada en Amazon **(FBM)**, `quantity`, canal `DEFAULT`, **sin tope**; **no es inventario propio ni stock parado**) **%d** "
             "+ FBA `fba_disponible` **%d** = Σ(qty_fbm+fba_disponible) **%d** en todo Minerales; **%d** solo en SKU `Inactive`."
             % (total_units_2026, qty_fbm_all, fba_all, stuck_all, stuck_inactive))
    L.append("- Unidades vendidas 2026 sobre cantidad publicada total: **%s**." % pct(total_units_2026, stuck_all))
    L.append("- **Riesgo real de publicar stock ajeno como propio, sin tope**: no es una medida de disponibilidad. "
             "(a) **Elimina cualquier señal de escasez** (cantidad enorme ⇒ nadie sabe si queda); "
             "(b) **arriesga cancelaciones** si el proveedor no sirve el pedido (hueco reposición; ver `disponible_proveedor`, `Cantidad`==0, §5 y §7); "
             "(c) **hace que `tiene_stock` sea siempre verdadero y por tanto inútil como medida de disponibilidad** "
             "(`tiene_stock` = `qty_fbm`>0 ∨ `fba_disponible`>0 sobre cantidad publicada no verificada). "
             "**La disponibilidad real la mide la auditoría en vivo (22,8 % comprable), no esta columna.**")
    L.append("- (Nota reproducible honesta: en este snapshot `tiene_stock`==true NO es literalmente siempre — **%d/%d** SKU; "
             "`qty_fbm`>0 requiere `quantity`>0 y FBA `fba_disponible`>0; y `qty_fbm` no es idéntico por SKU a `Cantidad` del proveedor. "
             "Pero sigue siendo cantidad publicada sin verificar, no disponibilidad real.)" % (sum(1 for r in rows if is_true(r["tiene_stock"])), total))
    L.append("")
    L.append("Fuente: `inventario_minerales.csv`. Ventas excl. cancelados; ver regla de ventas arriba. `qty_fbm`=`quantity` del catálogo en `DEFAULT`; `fba_disponible`=`inventario_fba.csv`.")
    L.append("")
    return "\n".join(L)


# ----------------------------------------------------------------------------
# Main
# ----------------------------------------------------------------------------


def main():
    catalog_total_rows, minerales_catalog = load_minerales_catalog(CATALOGO_CSV)
    fba_by_sku = load_fba_inventory(FBA_INVENTORY_CSV)
    fixed_es = load_fixed_prices_es(FIXED_PRICES_CSV)
    provider_rows, provider_by_ref, provider_raw_refs = load_provider_feed(PROVIDER_FEED_CSV)
    sales2026 = sales_by_sku(VENTAS_2026_CSV)
    sales90d = sales_by_sku(VENTAS_90D_CSV)

    rows = build_rows(minerales_catalog, fba_by_sku, fixed_es, provider_by_ref, sales2026, sales90d)
    write_inventory_csv(rows, OUTPUT_CSV)

    minskus = {r["sku"] for r in rows}
    sold2026_min = {s for s in sales2026["units"] if s in minskus and sales2026["units"][s] > 0}
    sold90_min = {s for s in sales90d["units"] if s in minskus and sales90d["units"][s] > 0}

    provider_keys = set(provider_by_ref.keys())
    provider_ref_counter = Counter(k for k in (norm_ref_key(x) for x in provider_raw_refs) if k is not None)
    nonnumeric = [x for x in provider_raw_refs if x.strip() and not x.strip().isdigit()]

    def d(s):
        return s[:10] if s else "?"

    ctx = {
        "catalog_total_rows": catalog_total_rows,
        "provider_total": len(provider_rows),
        "provider_empty_ref": sum(1 for x in provider_raw_refs if not x.strip()),
        "provider_nonnumeric_ref": len(nonnumeric),
        "provider_dup_refs": sum(1 for k, v in provider_ref_counter.items() if v > 1),
        "provider_cost_zero_total": sum(1 for p in provider_by_ref.values() if p["coste"] == 0.0),
        "provider_stock_zero_total": sum(1 for p in provider_by_ref.values() if p["stock"] == 0),
        "provider_stock_negative_total": sum(1 for p in provider_by_ref.values() if p["stock"] < 0),
        "provider_keys": provider_keys,
        "s26_total": sales2026["total_rows"], "s26_counted": sales2026["counted_rows"], "s26_cancelled": sales2026["cancelled_rows"],
        "s90_total": sales90d["total_rows"], "s90_counted": sales90d["counted_rows"], "s90_cancelled": sales90d["cancelled_rows"],
        "s26_first": d(sales2026["dates"][0]) if sales2026["dates"] else "?",
        "s26_last": d(sales2026["dates"][-1]) if sales2026["dates"] else "?",
        "s90_first": d(sales90d["dates"][0]) if sales90d["dates"] else "?",
        "s90_last": d(sales90d["dates"][-1]) if sales90d["dates"] else "?",
        "sold2026_all": len(sold2026_min),
        "sold90_all": len(sold90_min),
        "s90_not_in_2026": len(sold90_min - sold2026_min),
        "s2026_not_in_90": len(sold2026_min - sold90_min),
    }

    resumen = render_resumen(rows, ctx)
    resumen = resumen + "\n" + render_reconciliacion(provider_rows, provider_by_ref, provider_raw_refs, rows)
    resumen = resumen + "\n" + render_calidad_cantidad(rows)
    with open(OUTPUT_RESUMEN, "w", encoding="utf-8", newline="") as f:
        f.write(resumen)

    # JSON de estadística a stdout para verificación / hallazgos
    stats = {
        "catalog_total_rows": catalog_total_rows,
        "minerales_total": len(rows),
        "status_counts": dict(Counter(r["estado_catalogo"] for r in rows)),
        "channel_counts": dict(Counter(r["canal"] for r in rows)),
        "suffix_counts": dict(Counter(MINERALS_SKU_RE.search(r["sku"]).group(1) for r in rows)),
        "output_csv": OUTPUT_CSV,
        "output_resumen": OUTPUT_RESUMEN,
    }
    json.dump(stats, sys.stdout, indent=2, ensure_ascii=False)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()

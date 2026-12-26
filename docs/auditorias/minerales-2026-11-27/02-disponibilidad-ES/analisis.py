#!/usr/bin/env python3
"""
Análisis reproducible de disponibilidad real en Amazon.es (proveedor Minerales / Vives Cortada).

Entradas (solo lectura):
  - audit-ES.csv          salida sin editar de `npm run listing:audit` (scripts/audit-active.ts),
                          columnas: SKU;ASIN;Estado;Comprable;Errores;Avisos;Familia;Titulo
  - catalogo_completo.csv catálogo (;, BOM): seller-sku, status, quantity, fulfillment-channel, asin1
  - inventario_fba.csv    stock FBA (;): SKU;ASIN;FNSKU;Nombre;Total;Disponible;...

Canales de fulfillment en catalogo_completo.csv: DEFAULT = FBM; AMAZON_EU = FBA.

Clasificación mutuamente excluyente de NO comprables (orden de prioridad, ver `clasificar`):
  (c) sin oferta/desconocido : SKU `NO DEVUELTO` (Amazon ya no lo conoce) o SKU desconocido en catálogo/inventario
  (b) error contenido/precio/otro : no comprable con al menos un issue severity=ERROR (`Errores` no vacío)
  (a) sin stock : no comprable sin error, pero sin stock (FBA disponible=0 y cantidad FBM=0)
  (c) sin oferta/desconocido : no comprable sin error y CON stock -> sin oferta activa / DISCOVERABLE

Stock:
  stock_fba  = inventario_fba.Disponible > 0 para ese SKU (fulfillable; ver runbook `watch:inactive-fba`)
  stock_fbm  = catalogo.quantity > 0 y canal no FBA (DEFAULT)
  has_stock  = stock_fba or stock_fbm
  unidades   = Disponible FBA + cantidad FBM

Reactivables con stock : SKU `Inactive` en el catálogo Y has_stock. Ranking por `unidades` desc.

Salida: `resumen.md` (tablas) + recuentos por stdout. No modifica ninguna entrada.
"""

from __future__ import annotations

import csv
import os
import re
import sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))

# Sufijos de SKU del proveedor Minerales (Vives Cortada); el prefijo numérico es la Referencia del proveedor.
MINERALES_RE = re.compile(r"(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$", re.IGNORECASE)

FBA_CHANNEL = "AMAZON_EU"   # catalogo fulfillment-channel para FBA
FBM_CHANNEL = "DEFAULT"     # catalogo fulfillment-channel para FBM (merchant)

CAUSA_SIN_STOCK = "a_sin_stock"
CAUSA_ERROR = "b_error_contenido_precio_otro"
CAUSA_SIN_OFERTA = "c_sin_oferta_desconocido"


def find_repo_root(start: str) -> str:
    d = start
    for _ in range(8):
        if os.path.exists(os.path.join(d, "catalogo_completo.csv")):
            return d
        nd = os.path.dirname(d)
        if nd == d:
            break
        d = nd
    return start


def read_csv(path: str):
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f, delimiter=";"))


def num(x) -> int:
    try:
        return int(round(float(str(x or "0").strip().replace(",", "."))))
    except (ValueError, TypeError):
        return 0


def norm_status(s: str) -> str:
    return (s or "").strip() or "(sin estado)"


def load_catalog(path: str) -> dict[str, dict]:
    cat: dict[str, dict] = {}
    for row in read_csv(path):
        sku = (row.get("seller-sku") or "").strip()
        if not sku:
            continue
        rec = {
            "sku": sku,
            "status": norm_status(row.get("status")),
            "quantity": num(row.get("quantity")),
            "channel": (row.get("fulfillment-channel") or "").strip(),
            "asin": (row.get("asin1") or "").strip(),
            "name": (row.get("item-name") or "").strip(),
        }
        prev = cat.get(sku)
        if prev is None or (rec["status"] == "Active" and prev["status"] != "Active"):
            cat[sku] = rec
    return cat


def load_fba_inventory(path: str) -> dict[str, dict]:
    inv: dict[str, dict] = {}
    for row in read_csv(path):
        sku = (row.get("SKU") or "").strip()
        if not sku:
            continue
        inv[sku] = {
            "total": num(row.get("Total")),
            "disponible": num(row.get("Disponible")),
            "reservado": num(row.get("Reservado")),
            "inbound": num(row.get("En camino (Inbound)")),
            "no_disponible": num(row.get("No disponible")),
            "res_pedidos": num(row.get("Res. Pedidos")),
            "asin": (row.get("ASIN") or "").strip(),
        }
    return inv


def stock_info(sku: str, cat: dict, inv: dict) -> dict:
    c = cat.get(sku, {})
    channel = (c.get("channel") or "").strip()
    iv = inv.get(sku, {})
    fba_units = iv.get("disponible", 0)          # FBA fulfillable
    fba_total = iv.get("total", 0)
    is_fba_channel = channel == FBA_CHANNEL
    # cantidad FBM solo para canal merchant (no FBA)
    fbm_units = 0 if is_fba_channel else c.get("quantity", 0)
    if not is_fba_channel:
        fbm_units = max(fbm_units, 0)
    has_fba = fba_units > 0
    has_fbm = fbm_units > 0
    return {
        "fba_disponible": fba_units,
        "fba_total": fba_total,
        "fbm_qty": fbm_units,
        "channel": channel or "(sin canal)",
        "has_fba": has_fba,
        "has_fbm": has_fbm,
        "has_stock": has_fba or has_fbm,
        "units": fba_units + fbm_units,
    }


def clasificar(row: dict, cat: dict, inv: dict, stock: dict) -> str:
    sku = (row.get("SKU") or "").strip()
    estado = (row.get("Estado") or "").strip()
    errores = (row.get("Errores") or "").strip()
    no_devuelto = estado == "NO DEVUELTO"
    unknown = (sku not in cat) and (sku not in inv)
    # (c) sin oferta / desconocido primero: Amazon no conoce el SKU o no hay registro
    if no_devuelto or unknown:
        return CAUSA_SIN_OFERTA
    # (b) error de contenido / precio / otro: Amazon marca issue severity=ERROR
    if errores:
        return CAUSA_ERROR
    # (a) sin stock: sin error pero nada que vender
    if not stock["has_stock"]:
        return CAUSA_SIN_STOCK
    # (c) sin oferta / desconocido: sin error y con stock, pero no comprable -> sin oferta activa
    return CAUSA_SIN_OFERTA


def md_table(headers, rows) -> str:
    out = ["| " + " | ".join(headers) + " |", "|" + "|".join(["---"] * len(headers)) + "|"]
    for r in rows:
        out.append("| " + " | ".join(str(c) for c in r) + " |")
    return "\n".join(out)


def pct(n: int, d: int) -> str:
    return f"{(100.0 * n / d):.1f}%" if d else "—"


def main() -> None:
    audit_path = os.path.join(HERE, "audit-ES.csv")
    repo_root = find_repo_root(HERE)
    catalog_path = os.path.join(repo_root, "catalogo_completo.csv")
    fba_path = os.path.join(repo_root, "inventario_fba.csv")

    if not os.path.exists(audit_path):
        sys.exit(f"No encuentro {audit_path} — ejecuta antes la auditoría (npm run listing:audit).")

    audit = read_csv(audit_path)
    cat = load_catalog(catalog_path)
    inv = load_fba_inventory(fba_path)

    total = len(audit)
    no_devuelto = [r for r in audit if (r.get("Estado") or "").strip() == "NO DEVUELTO"]
    api_returned = total - len(no_devuelto)
    buyable = [r for r in audit if (r.get("Comprable") or "").strip() == "Sí"]
    not_buyable = [r for r in audit if (r.get("Comprable") or "").strip() != "Sí"]

    # catálogo status cross-ref
    def cat_status(r):
        return cat.get((r.get("SKU") or "").strip(), {}).get("status", "(desconocido)")

    # --- errores por código (sobre todos los SKU, como la herramienta; códigos separados por espacio) ---
    error_count = Counter()
    error_example = {}
    warn_count = Counter()
    for r in audit:
        sku = (r.get("SKU") or "").strip()
        for code in (r.get("Errores") or "").split():
            error_count[code] += 1
            error_example.setdefault(code, sku)
        for code in (r.get("Avisos") or "").split():
            warn_count[code] += 1

    # --- clasificación de no comprables ---
    cause_count = Counter()
    cause_by_status = defaultdict(Counter)
    status_tot = Counter()
    status_buyable = Counter()
    nb_status = Counter()
    # stock cross-tab para no comprables
    nb_stock = Counter()

    for r in audit:
        sku = (r.get("SKU") or "").strip()
        st = cat_status(r)
        status_tot[st] += 1
        if (r.get("Comprable") or "").strip() == "Sí":
            status_buyable[st] += 1

    stock_by_sku = {}
    for r in not_buyable:
        sku = (r.get("SKU") or "").strip()
        st = cat_status(r)
        s = stock_info(sku, cat, inv)
        stock_by_sku[sku] = s
        cause = clasificar(r, cat, inv, s)
        cause_count[cause] += 1
        cause_by_status[st][cause] += 1
        nb_status[st] += 1
        nb_stock["has_stock" if s["has_stock"] else "sin_stock"] += 1
        nb_stock["has_fba" if s["has_fba"] else "no_fba"] += 1
        nb_stock["has_fbm" if s["has_fbm"] else "no_fbm"] += 1

    # --- reactivables: SKU Inactive (catálogo) con stock ---
    reactivables = []
    # evaluar sobre TODOS los SKU Inactive del catálogo auditados
    for r in audit:
        sku = (r.get("SKU") or "").strip()
        if cat.get(sku, {}).get("status") != "Inactive":
            continue
        s = stock_info(sku, cat, inv)
        if not s["has_stock"]:
            continue
        reactivables.append({
            "sku": sku,
            "asin": (r.get("ASIN") or "").strip() or cat.get(sku, {}).get("asin", ""),
            "buyable": (r.get("Comprable") or "").strip() == "Sí",
            "estado_amazon": (r.get("Estado") or "").strip() or "(sin estado)",
            "errores": (r.get("Errores") or "").strip(),
            "cat_status": "Inactive",
            "fba_disponible": s["fba_disponible"],
            "fba_total": s["fba_total"],
            "fbm_qty": s["fbm_qty"],
            "channel": s["channel"],
            "units": s["units"],
            "titulo": (r.get("Titulo") or "").strip(),
        })
    reactivables.sort(key=lambda x: (-x["units"], -x["fba_disponible"], x["sku"]))

    # --- ¿Inactive en catálogo tienen stock? (métrica 5) ---
    inactive_total = 0
    inactive_with_stock = 0
    inactive_with_fba = 0
    inactive_with_fbm = 0
    for r in audit:
        sku = (r.get("SKU") or "").strip()
        if cat.get(sku, {}).get("status") != "Inactive":
            continue
        inactive_total += 1
        s = stock_info(sku, cat, inv)
        inactive_with_stock += 1 if s["has_stock"] else 0
        inactive_with_fba += 1 if s["has_fba"] else 0
        inactive_with_fbm += 1 if s["has_fbm"] else 0

    # ---------------- resumen.md ----------------
    L = []
    L.append("# Resumen — disponibilidad real en Amazon.es (proveedor Minerales / Vives Cortada)")
    L.append("")
    L.append(f"Fuente: `audit-ES.csv` (salida sin editar de `scripts/audit-active.ts`, solo lectura) · "
             f"`catalogo_completo.csv` · `inventario_fba.csv`. Proveedor: SKU con sufijo "
             f"`VC/VCI/VCT/VCFBA/VCIFBA/RGVC/RGVCFBA`. Fecha del análisis: reproducible con `python3 analisis.py`.")
    L.append("")
    L.append("> Convenciones: **Comprable** = Amazon `summary.status` contiene `BUYABLE`. "
             "**NO DEVUELTO** = `searchListingsItems` no devuelve el SKU (Amazon ya no lo conoce). "
             "**Catálogo** = `status` en `catalogo_completo.csv`. **FBA** = `inventario_fba.csv`. "
             "**Stock FBA** = `Disponible` (fulfillable) > 0. **Cantidad FBM** = `quantity` > 0 en canal no-FBA. "
             "Canal `AMAZON_EU` = FBA; `DEFAULT` = FBM.")
    L.append("")
    L.append("### Metodología — bug de `--match` en `audit-active.ts` y universo real auditado")
    L.append("")
    L.append("- **Bug verificado (`backend/scripts/audit-active.ts` línea 75):** `--match` se aplica al campo "
             "**`item-name`**, NO al `seller-sku`. Con `--match=\"(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$\"` "
             "sólo se auditarían ~97 fichas cuyo **título** acaba en VC/VCT/etc., no los 7.969 SKU del proveedor. "
             "El lector CSV del script es `split(\";\")` sin comillas + `split(/\\r?\\n/)`, y el `catalogo_completo.csv` "
             "original tiene campos citados con `;`/`\"`, por lo que un filtrado ingenuo pierde ~145 SKU Minerales.")
    L.append("- **Auditoría lanzada UNA sola vez, solo lectura, sobre el universo exacto:** copia filtrada del catálogo "
             "en `.audit-input/catalogo_completo.csv`, SKU seleccionados por el sufijo regex del proveedor con parseo "
             "CSV correcto, cwd=`.audit-input`, `--status=all`, **sin `--match`**, `DOTENV_CONFIG_PATH=<backend>/.env`, "
             "`--out=audit-ES.csv`. Universo real auditado: **7.969 SKU** (`Active` 1.903 + `Inactive` 6.054 + "
             "`Incomplete` 12); la propia herramienta confirma `7969 SKU · 399 llamadas`. `audit-ES.csv` es salida "
             "**sin editar**. No se ha repetido la auditoría ni modificado ningún fichero del repo.")
    L.append("")

    # 1) embudo
    L.append("## 1. Embudo de comprabilidad")
    L.append("")
    funnel = [
        ("SKU en universo auditado (CSV)", total, "100%"),
        ("SKU devueltos por la API de Amazon", api_returned, pct(api_returned, total)),
        ("`NO DEVUELTO` (Amazon no conoce el SKU)", len(no_devuelto), pct(len(no_devuelto), total)),
        ("Comprables (BUYABLE)", len(buyable), pct(len(buyable), total)),
        ("No comprables", len(not_buyable), pct(len(not_buyable), total)),
    ]
    L.append(md_table(["Paso", "SKU", "% del universo"], funnel))
    L.append("")
    L.append(f"- **% comprables ES** = {pct(len(buyable), total)} del total auditado "
             f"({len(buyable)}/{total}); {pct(len(buyable), api_returned)} de los {api_returned} devueltos por la API "
             f"(criterio de la propia herramienta).")
    L.append(f"- No comprables = {len(not_buyable)}; `NO DEVUELTO` = {len(no_devuelto)}.")
    L.append("")

    # embudo por estado de catálogo
    L.append("### Embudo por estado de catálogo")
    L.append("")
    rows = []
    for st in sorted(status_tot, key=lambda s: -status_tot[s]):
        tot = status_tot[st]; b = status_buyable.get(st, 0)
        rows.append((st, tot, b, tot - b, pct(b, tot)))
    L.append(md_table(["Estado catálogo", "Auditados", "Comprables", "No comprables", "% comprables"], rows))
    L.append("")

    # 2) errores por código top 15
    L.append("## 2. Errores por código (severity=ERROR) — top 15")
    L.append("")
    L.append(f"SKU con al menos un error: {sum(1 for r in audit if (r.get('Errores') or '').strip())}. "
             f"Códigos distintos: {len(error_count)}. Un SKU puede tener varios códigos; el conteo es por aparición. "
             f"Ejemplo = un SKU con ese código.")
    L.append("")
    rows = [(code, n, error_example.get(code, "")) for code, n in error_count.most_common(15)]
    L.append(md_table(["Código", "Conteo", "SKU ejemplo"], rows))
    L.append("")
    if warn_count:
        L.append(f"Avisos (severity=WARNING) distintos: {len(warn_count)}; top 10: "
                 + ", ".join(f"{c}={n}" for c, n in warn_count.most_common(10)) + ".")
        L.append("")

    # 3) no comprables por causa
    L.append("## 3. No comprables por causa (cruce con catálogo + stock FBA)")
    L.append("")
    L.append("Regla mutuamente excluyente (prioridad c-desconocido → b-error → a-sin-stock → c-sin-oferta):")
    L.append("")
    L.append("- **(a) sin stock**: no comprable, sin issue ERROR, sin stock FBA disponible ni cantidad FBM > 0.")
    L.append("- **(b) error de contenido/precio/otro**: no comprable con ≥1 issue severity=ERROR (`Errores` no vacío).")
    L.append("- **(c) sin oferta/desconocido**: `NO DEVUELTO`, SKU desconocido, o no comprable sin error pero sin oferta activa (p. ej. DISCOVERABLE).")
    L.append("")
    nb = len(not_buyable)
    causa_label = {
        CAUSA_SIN_STOCK: "(a) sin stock",
        CAUSA_ERROR: "(b) error contenido/precio/otro",
        CAUSA_SIN_OFERTA: "(c) sin oferta/desconocido",
    }
    rows = [(causa_label[c], cause_count.get(c, 0), pct(cause_count.get(c, 0), nb))
            for c in (CAUSA_SIN_STOCK, CAUSA_ERROR, CAUSA_SIN_OFERTA)]
    L.append(md_table(["Causa", "No comprables", "% no comprables"], rows))
    L.append("")
    L.append(f"Cruce de stock sobre no comprables (no excluyente): con stock={nb_stock['has_stock']}, "
             f"sin stock={nb_stock['sin_stock']}; con FBA disponible={nb_stock['has_fba']}; con FBM>0={nb_stock['has_fbm']}.")
    L.append("")

    # 4) no comprables por causa y estado de catálogo
    L.append("### No comprables por causa × estado de catálogo")
    L.append("")
    statuses = sorted(set(list(status_tot.keys()) + list(nb_status.keys())))
    rows = []
    for st in statuses:
        c = cause_by_status.get(st, Counter())
        if sum(c.values()) == 0:
            continue
        rows.append((st, nb_status.get(st, 0),
                     c.get(CAUSA_SIN_STOCK, 0), c.get(CAUSA_ERROR, 0), c.get(CAUSA_SIN_OFERTA, 0)))
    L.append(md_table(["Estado catálogo", "No comprables", "(a) sin stock", "(b) error", "(c) sin oferta/desconocido"], rows))
    L.append("")

    # 5) reactivables con stock
    L.append("## 4. Reactivables con stock — SKU `Inactive` en catálogo con stock FBA o FBM > 0")
    L.append("")
    L.append(f"SKU `Inactive` auditados: {inactive_total}. Con stock FBA o FBM > 0: **{inactive_with_stock}** "
             f"(FBA disponible={inactive_with_fba}; FBM cantidad>0={inactive_with_fbm}). "
             f"De éstos, no comprables hoy: {sum(1 for x in reactivables if not x['buyable'])}. "
             f"Total reactivables con stock listado = {len(reactivables)}.")
    L.append("")
    L.append("### Top 25 por unidades (unidades = FBA disponible + cantidad FBM)")
    L.append("")
    rows = []
    for x in reactivables[:25]:
        rows.append((x["sku"], x["asin"], x["units"], x["fba_disponible"], x["fbm_qty"], x["channel"],
                     "Sí" if x["buyable"] else "NO", x["estado_amazon"], x["errores"] or "—",
                     (x["titulo"][:60] + "…") if len(x["titulo"]) > 60 else x["titulo"]))
    L.append(md_table(["SKU", "ASIN", "Unidades", "FBA disp.", "FBM qty", "Canal", "Comprable",
                       "Estado Amazon", "Errores", "Título"], rows))
    L.append("")

    out = "\n".join(L) + "\n"
    out_path = os.path.join(HERE, "resumen.md")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(out)

    # ---------------- stdout recuentos ----------------
    print(f"total_auditado={total} api_returned={api_returned} no_devuelto={len(no_devuelto)} "
          f"comprables={len(buyable)} no_comprables={len(not_buyable)} "
          f"pct_comprables={pct(len(buyable), total)} pct_comprables_api={pct(len(buyable), api_returned)}")
    print("errores_top15=" + ", ".join(f"{c}:{n}" for c, n in error_count.most_common(15)))
    print("causas=" + ", ".join(f"{k}:{cause_count.get(k, 0)}" for k in (CAUSA_SIN_STOCK, CAUSA_ERROR, CAUSA_SIN_OFERTA)))
    print("por_estado_catalogo=" + ", ".join(f"{k}:tot{status_tot[k]}/buy{status_buyable.get(k,0)}" for k in sorted(status_tot)))
    print(f"inactive_total={inactive_total} inactive_con_stock={inactive_with_stock} "
          f"inactive_fba={inactive_with_fba} inactive_fbm={inactive_with_fbm} reactivables={len(reactivables)}")
    print(f"resumen_md={out_path}")

    # volcado de reactivables (reproducible) SIN crear ficheros extra si no se pide; solo stdout
    print("top25=" + "; ".join(f"{x['sku']}:{x['units']}" for x in reactivables[:25]))


if __name__ == "__main__":
    main()

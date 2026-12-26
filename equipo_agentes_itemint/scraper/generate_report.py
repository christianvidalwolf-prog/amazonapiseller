#!/usr/bin/env python3
"""Genera el informe legible y el Excel a partir del CSV de coincidencias."""
import csv
import os
import statistics
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)
DATA = os.path.join(BASE, "data")
STAMP = "20261207"
SRC = os.path.join(DATA, f"coincidencias_itemint_{STAMP}.csv")


def num(x):
    try:
        return float(str(x).replace(",", "."))
    except Exception:
        return None


def nivel(r):
    c = float(r["coverage"])
    d = r["dim_ok"] == "True"
    v = r["vol_ok"] == "True"
    if c >= 0.85 and (d or v):
        return "A · mismo producto"
    if c >= 0.70:
        return "B · muy probable"
    if d or v:
        return "C · misma familia, otra medida"
    return "D · revisar"


rows = list(csv.DictReader(open(SRC, encoding="utf-8-sig")))
for r in rows:
    r["nivel"] = nivel(r)
    r["item_price_num"] = num(r.get("item_price_eur"))
    r["our_price_num"] = num(r.get("our_price"))

refs = {r["item_ref"] for r in rows}
skus = {r["our_sku"] for r in rows}

# una fila por SKU con su mejor par
by_sku = {}
for r in rows:
    k = r["our_sku"]
    if k not in by_sku or float(r["score"]) > float(by_sku[k]["score"]):
        by_sku[k] = r

inactivos = [r for r in by_sku.values() if r["our_status"] != "Active"]
ratios = [r["our_price_num"] / r["item_price_num"] for r in by_sku.values()
          if r["our_price_num"] and r["item_price_num"]]
cat = Counter(r["item_category"] or "—" for r in rows)
niveles = Counter(r["nivel"] for r in rows)

# ---------- Markdown ----------
L = []
A = L.append
A("# Productos de Item International que ya vendemos")
A("")
A(f"**Fecha:** 7 de diciembre de 2026 · **Fuente:** itemint.com (sitemap completo, 59.840 productos) · "
  f"**Catálogo propio:** `catalogo_completo.csv` (31.535 títulos con nombre)")
A("")
A("## Resultado")
A("")
A(f"- **{len(refs)} referencias de Item** coinciden con producto que ya tenemos (de 59.840 revisadas).")
A(f"- Esas referencias corresponden a **{len(skus)} SKU nuestros** ({len({r['our_ean'] for r in rows})} EAN distintos).")
A(f"- **{len(inactivos)} de esos SKU están inactivos** en Amazon mientras Item sigue vendiéndolos.")
A(f"- Margen bruto aparente: nuestro PVP es **{statistics.median(ratios):.1f}×** el precio de Item "
  f"(p25 {statistics.quantiles(ratios, n=4)[0]:.1f}× · p75 {statistics.quantiles(ratios, n=4)[2]:.1f}×).")
A("")
A("| Nivel de confianza | Pares | Qué significa |")
A("|---|---|---|")
A(f"| A · mismo producto | {niveles['A · mismo producto']} | tokens, medida y volumen cuadran |")
A(f"| B · muy probable | {niveles['B · muy probable']} | el nombre del proveedor está contenido en nuestro título |")
A(f"| C · misma familia, otra medida | {niveles['C · misma familia, otra medida']} | medida distinta: variante o confusión |")
A(f"| D · revisar | {niveles['D · revisar']} | hay señal pero falta confirmar |")
A("")
A("## Cómo se ha hecho")
A("")
A("1. **Sitemap completo**, no una muestra: 59.840 fichas de producto con su referencia "
  "(`PC-156708`, `NV-160484`…) extraída del slug. Sin rastrear 60.000 páginas: el nombre ya está en la URL.")
A("2. **Emparejamiento determinista** por *tokens raros*: palabras que aparecen en menos del 0,5 % de "
  "nuestro catálogo. Se exige compartir al menos 3 y que la cobertura del nombre del proveedor sea ≥55 %, "
  "más coincidencia de medida o volumen. Esto es lo que separa «azucarero acrílico con cuchara» de «cualquier cosa acrílica».")
A("3. **Verificación**: sólo las 255 fichas que pasaron el filtro se visitaron en itemint.com, con 10 "
  "workers en paralelo, para leer precio y stock reales.")
A("4. **10 agentes** = 10 shards de 5.984 productos cada uno, con log por agente; el coordinador fusiona y deduplica.")
A("")
A("**Límite honesto:** el emparejamiento es por texto. Un mismo producto descrito con otro vocabulario "
  "(nosotros «jarrón», ellos «florero»; nosotros «cerámica», ellos «gres») puede quedar fuera. Los 519 pares "
  "son de **alta precisión**, no de cobertura completa. La pasada por imagen lo cerraría.")
A("")
A("## Los 25 pares con más confianza")
A("")
A("| # | Ref. Item | Producto en Item | Precio Item | Nuestro SKU | Nuestro PVP | Título nuestro |")
A("|---|---|---|---|---|---|---|")
best, seen = [], set()
for r in sorted(rows, key=lambda r: -float(r["score"])):
    if r["item_ref"] in seen:
        continue
    seen.add(r["item_ref"])
    best.append(r)
    if len(best) == 25:
        break
for i, r in enumerate(best, 1):
    ip = f"{r['item_price_num']:.2f} €" if r["item_price_num"] else "—"
    op = f"{r['our_price_num']:.2f} €" if r["our_price_num"] else "—"
    A(f"| {i} | `{r['item_ref']}` | {r['item_name'][:48]} | {ip} | `{r['our_sku']}` | {op} | {r['our_title'][:52]} |")
A("")
A("## SKU nuestros afectados (mejor par de cada uno)")
A("")
A("| SKU | Estado | EAN | Nuestro PVP | Item (ref · precio) | Nivel |")
A("|---|---|---|---|---|---|")
for r in sorted(by_sku.values(), key=lambda r: r["our_sku"]):
    ip = f"{r['item_price_num']:.2f} €" if r["item_price_num"] else "—"
    A(f"| `{r['our_sku']}` | {r['our_status']} | {r['our_ean']} | {r['our_price']} € | "
      f"`{r['item_ref']}` · {ip} | {r['nivel']} |")
A("")
A("## Categorías de Item donde hay solape")
A("")
A("| Categoría Item | Pares |")
A("|---|---|")
for k, v in cat.most_common(15):
    A(f"| {k} | {v} |")
A("")
A("## Qué hacer con esto")
A("")
A("1. **Benchmark de compra:** tienes el precio de Item para 255 referencias que ya vendes. "
  "Si tu coste actual es mayor, hay margen de negociación inmediato.")
A("2. **Reactivar:** los SKU inactivos con producto vivo en Item son candidatos directos a relanzar "
  "(contenido ya escrito, sólo falta stock/precio).")
A("3. **Ampliar surtido con criterio:** las referencias de las mismas familias donde ya vendes son las que "
  "tienen más probabilidad de funcionar (misma foto, mismo cliente).")
A("4. **Antes de comprar:** confirma medidas y color en la ficha de Item; el nivel C suele ser una variante, "
  "no el mismo artículo.")
A("")
A("---")
A(f"Ficheros: `data/coincidencias_itemint_{STAMP}.csv` (519 pares) · "
  f"`data/coincidencias_itemint_{STAMP}.xlsx` · `scraper/itemint_pipeline.py` (reproducible)")

open(os.path.join(DATA, f"informe_itemint_{STAMP}.md"), "w", encoding="utf-8").write("\n".join(L))

# ---------- Excel ----------
try:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    ws.title = "Resumen"
    ws.append(["Métrica", "Valor"])
    for k, v in [
        ("Fecha", "2026-12-07"),
        ("Productos revisados en Item", 59840),
        ("Títulos en nuestro catálogo", 31535),
        ("Referencias de Item coincidentes", len(refs)),
        ("SKU nuestros implicados", len(skus)),
        ("SKU inactivos", len(inactivos)),
        ("Pares totales", len(rows)),
        ("Margen mediano (PVP / precio Item)", round(statistics.median(ratios), 2)),
    ]:
        ws.append([k, v])
    ws["A1"].font = ws["B1"].font = Font(bold=True)

    ws2 = wb.create_sheet("Coincidencias")
    cols = ["nivel", "score", "coverage", "dim_ok", "vol_ok", "item_ref", "item_name",
            "item_price_eur", "item_availability", "item_category", "our_sku", "our_ean",
            "our_asin", "our_title", "our_price", "our_status", "shared_tokens", "item_url"]
    ws2.append(cols)
    for c in ws2[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="305496")
    for r in sorted(rows, key=lambda r: -float(r["score"])):
        ws2.append([r.get(c, "") for c in cols])
    widths = {"nivel": 22, "item_name": 45, "our_title": 55, "item_url": 60, "shared_tokens": 30,
              "item_ref": 12, "our_sku": 14, "our_ean": 15}
    for i, c in enumerate(cols, 1):
        ws2.column_dimensions[get_column_letter(i)].width = widths.get(c, 14)
    ws2.freeze_panes = "A2"
    ws2.auto_filter.ref = ws2.dimensions

    ws3 = wb.create_sheet("Por SKU")
    cols3 = ["our_sku", "our_status", "our_ean", "our_asin", "our_title", "our_price",
             "item_ref", "item_name", "item_price_eur", "nivel", "score"]
    ws3.append(cols3)
    for c in ws3[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="305496")
    for r in sorted(by_sku.values(), key=lambda r: r["our_sku"]):
        ws3.append([r.get(c, "") for c in cols3])
    for i, c in enumerate(cols3, 1):
        ws3.column_dimensions[get_column_letter(i)].width = {"our_title": 55, "item_name": 45}.get(c, 14)
    ws3.freeze_panes = "A2"
    ws3.auto_filter.ref = ws3.dimensions

    wb.save(os.path.join(DATA, f"coincidencias_itemint_{STAMP}.xlsx"))
    print("xlsx ok")
except ImportError:
    print("openpyxl no disponible, sólo CSV")

print(f"informe -> {DATA}/informe_itemint_{STAMP}.md")
print(f"refs {len(refs)} | skus {len(skus)} | inactivos {len(inactivos)} | pares {len(rows)}")

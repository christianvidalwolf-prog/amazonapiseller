# -*- coding: utf-8 -*-
"""Genera el Excel de variantes Bandeja Melamina (grp_bandeja__melamina_01).

Adjunta SKU existentes a un nuevo Parent — Amazon los agrupa retroactivamente
sin crear listings nuevos (ver amazon-variant-grouper FASE 4/5).
"""
import csv
import openpyxl

PLANTILLA = "/Users/christianvidalwolf/.claude/skills/synced/19cca0d4-0c7a-4289-85b6-41d34084aa92_7e6b7ca0-6e5e-4457-ab2f-b12d0b95bb35/amazon-variant-grouper/references/plantilla_cabecera.xlsx"
CATALOGO = "/Users/christianvidalwolf/orca/amazonapiseller/catalogo_completo.csv"
SALIDA = "/Users/christianvidalwolf/orca/amazonapiseller/variantes_bandeja_melamina.xlsx"

PARENT_SKU = "grp_bandeja__melamina_01"
PARENT_TITLE = ("Bandeja de Servir de Melamina Diseño Decorativo, 38-40,5 cm "
                "Rectangular u Ovalada con Asas para Cocina, Mesa y Aperitivos")

# SKU -> color_name (nombre de variante, único, máx 50)
CHILDREN = {
    "2297103DCI": "Aperitivo Floral Verde 38 cm",
    "2297110DCI": "Zahara 40,5 cm",
    "2297116DCI": "Cuadros Vichy Azul 40,5 cm",
    "2297123DCI": "Hojas Verde 40,5 cm",
    "2297124DCI": "Ovalada Puntos Negros 38 cm",
    "2297126DCI": "Ovalada Rayas 38 cm",
    "2297133DCI": "Reyes Magos Rectangular 40,5 cm",
    "2297134DCI": "Reyes Magos Navidad 40,5 cm",
    "2297140DCI": "Navidad Papá Noel 40,5 cm",
    "2297147DCI": "Navidad Árbol 40,5 cm",
    "2297148DCI": "Frase Motivadora 40,5 cm",
    "2297149DCI": "Vichy 40,5 cm",
    "2297150DCI": "Croissant 40,5 cm",
    "2297152DCI": "Flores 40,5 cm",
    "2297153DCI": "Rayas Florales 40,5 cm",
    "2297156DCI": "Burger 40,5 cm",
    "2297158DCI": "Café 40,5 cm",
    "2297159DCI": "Teckel 40,5 cm",
}

# Títulos reales desde el catálogo
titles = {}
with open(CATALOGO, encoding="utf-8-sig") as f:
    r = csv.reader(f, delimiter=";")
    next(r)
    for row in r:
        titles[row[3]] = row[0]

missing = [s for s in CHILDREN if s not in titles]
assert not missing, f"SKUs ausentes en catálogo: {missing}"

wb_ref = openpyxl.load_workbook(PLANTILLA)
ws_ref = wb_ref["Plantilla"]

wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Plantilla"
for row in ws_ref.iter_rows(min_row=1, max_row=3, values_only=True):
    ws.append(list(row))

parent_row = [""] * 423
parent_row[2] = "HOME_BED_AND_BATH"
parent_row[3] = PARENT_SKU
parent_row[13] = PARENT_TITLE
parent_row[44] = "Parent"
parent_row[47] = "Color"
ws.append(parent_row)

for sku, color_name in CHILDREN.items():
    child_row = [""] * 423
    child_row[2] = "HOME_BED_AND_BATH"
    child_row[3] = sku
    child_row[13] = titles[sku]
    child_row[44] = "Child"
    child_row[45] = PARENT_SKU
    child_row[47] = "Color"
    child_row[74] = color_name
    ws.append(child_row)

wb.save(SALIDA)

# Validaciones FASE 5
titles_used = [titles[s] for s in CHILDREN]
validations = {
    "color_name únicos": len(set(CHILDREN.values())) == len(CHILDREN),
    "color_name ≤50": all(len(c) <= 50 for c in CHILDREN.values()),
    "títulos ≤200": all(len(t) <= 200 for t in titles_used),
    "parent incluida": True,
}
print("VALIDACIONES:", validations)
print(f"Grupos: 1 | Products: {len(CHILDREN)} | Singletons: 0")
print(f"Filas totales: 3 + 1 + {len(CHILDREN)} = {3 + 1 + len(CHILDREN)}")
print("Guardado en", SALIDA)

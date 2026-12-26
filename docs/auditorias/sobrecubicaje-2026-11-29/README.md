# Auditoría de sobrecubicaje FBA — Signes y DCasa (2026-11-29)

## Qué responde

¿Qué productos de **Signes** y **DCasa** tenemos en los almacenes FBA de Amazon con **medidas que no cuadran** con las del feed diario del proveedor, y cuánto nos está costando la diferencia de tarifa?

## Resultado en una línea

De **60 SKUs FBA** de estos dos proveedores, **5 están claramente sobrecubizados** y **2 son probables**. El sobrecoste estimado es de **13,15 € en los últimos 90 días** (~52,60 €/año). El problema no es el importe: es que hay **12 SKUs sin medidas completas en el feed** y **9 sin Fee Preview en ES** (listings inactivos), que impiden auditarlos.

## Entregables

| Fichero | Contenido |
|---|---|
| `informe_sobrecubicaje_signes_dcasa.xlsx` | Informe completo con 6 hojas (Resumen, Alertas, Comparativa, Sin datos, Errores de feed, Metodología) |
| `alertas_sobrecubicaje.csv` | Solo las alertas ALTA/MEDIA |
| `comparativa_todos.csv` | Los 60 SKUs con todas las columnas |
| `sin_medidas_feed.csv` | SKUs sin medidas de feed o sin Fee Preview ES |

## Equipo de agentes

| Agente | Función | Salida |
|---|---|---|
| Orquestador (opencode) | Diseño del cruce, reglas de banda/tarifa, generación del Excel | Informe + scripts |
| Agente 1 — Feeds | Calidad de los feeds Signes/DCasa: encoding, unidades, nulos, duplicados | Informe de calidad (CP850 en Signes, 99,6 % / 92,6 % completitud) |
| Agente 2 — Amazon | Calidad del Fee Preview: bandas, tarifas, medidas imposibles, peso volumétrico | 167 filas / 34 SKUs con peso volumétrico >3× el real |

## Fuentes

- **Feed Signes**: `~/Stock/signes_stock.csv` (5.599 productos, CP850, `;`). Medidas en cm; `Peso neto` en gramos con `.` de miles (`1.290` = 1290 g).
- **Feed DCasa**: `~/Stock/DataWeb20261128.csv` (7.084 productos, UTF-8, `;`). `LARGO/ANCHO/ALTO` cm; `PESO` kg.
- **Medidas de Amazon**: informe `GET_FBA_ESTIMATED_FBA_FEES_TXT_DATA` (Fee Preview) del marketplace **ES**, descargado el 29-11-2026 con `backend/scripts/ops/fetch-fee-preview.ts`. Es la fuente autoritativa de lo que Amazon mide y tarifa (`longest-side`, `median-side`, `shortest-side`, `item-package-weight`, `product-size-weight-band`, `expected-domestic-fulfilment-fee-per-unit`).
- **Inventario FBA live**: `backend/scripts/ops/fetch-fba-inventory.ts` (3.985 SKUs, 277 con stock).
- **Ventas**: `ventas_2026.csv` (pedidos no cancelados) para ponderar el impacto.

## Método

1. Se identifica el proveedor por el sufijo del SKU: `SG…FBA` → Signes; `DC/DCA/DCASA/DCI…FBA` → DCasa.
2. Se cruza el código del feed (`SG-10632`, `253285`) con el SKU de Amazon.
3. Se comparan las **3 medidas ordenadas** y el peso. Se añade **+1 cm por dimensión y +5 % de peso** como margen de embalaje (el feed da medida de producto; Amazon mide el paquete).
4. Se recalcula la banda de tamaño con el **Rate Card Europa, efectiva 2-nov-2026, columna ES** (sobres, paquetes, gran tamaño y categorías seleccionadas) y el recargo del 2 %.
5. Diagnóstico:
   - `SOBRECUBICAJE_CONFIRMADO`: Amazon asigna una banda superior a la que corresponden las medidas del feed y la tarifa baja al corregir.
   - `SOBRECUBICAJE_PROBABLE`: misma banda o salto menor, pero volumen Amazon ≥2× y la tarifa baja.
   - `REVISAR_SOBRECUBICAJE`: volumen anómalo sin impacto claro.
   - `INFRACUBICAJE_AMAZON`: Amazon mide menos que el feed (riesgo de recargo futuro).
   - `FEED_DUDOSO`: el feed trae una medida/peso poco fiables.
   - `SIN_MEDIDAS_FEED` / `SIN_FEE_PREVIEW_ES`: no auditable.
6. Impacto = (tarifa actual − tarifa estimada corregida) × unidades vendidas (90 días / 2026).

## Alertas principales

| Severidad | SKU | Medidas feed | Medidas Amazon | Vol. × | Banda Amazon → feed | Sobrecoste/ud |
|---|---|---|---|---|---|---|
| ALTA | `43037SGFBA` | 30×14×1 cm · 85 g | 32,4×21,5×7,5 cm · 360 g | 12,4× | Paquete pequeño → Sobre ligero | 1,00 € |
| ALTA | `10632SGFBA` | 13×2,5×0,5 cm · 32 g | 13,8×11×3,6 cm · 420 g | 33,6× | Sobre grande → Sobre ligero | 0,77 € |
| ALTA | `50507SGFBA` | 22×22×4 cm · 1,1 kg | 26×25,8×7 cm · 1,05 kg | 2,4× | Paquete estándar → Paquete pequeño | 0,65 € |
| MEDIA | `50477SGFBA` | 6,5×4,5×1,8 cm · 95 g | 14,7×10×4,4 cm · 90 g | 12,3× | Sobre extragrande → Sobre grande | 0,26 € |
| MEDIA | `16725SGRFBA` | 15×15×6 cm · 262 g | 15×15×15 cm · 230 g | 2,5× | Paquete estándar → Paquete pequeño | 0,26 € |
| MEDIA | `70506SGFBA` | 22×18,5×6 cm · 625 g | 25×25×11 cm · 500 g | 2,8× | Paquete pequeño | 0,26 € |
| MEDIA | `24003SGFBA` | 18×16×13 cm · 485 g | 40×19,3×16,3 cm · 450 g | 3,4× | Paquete estándar | 0,13 € |
| MEDIA | `291949DCIFBA` | 41×20×20 cm · 1,17 kg | 29×21×20 cm · 400 g | 0,74× | Paquete estándar (infra-cubaje) | −0,56 € |

## Incidencias de datos (no de tarifa)

- **Signes**: 16 filas con alguna dimensión a 0, 4 con medidas >200 cm (muebles), 10 con peso 0. El campo `Peso neto` mezcla formato de miles y decimales; se normaliza leyendo `Peso neto: X grs` de la descripción (0 discrepancias en 1.169 filas verificadas).
- **DCasa**: 406 filas (5,7 %) con alguna dimensión a 0, 299 con las 3 a cero; 140 con peso 0. Las cintas decorativas de 400 cm son un dato real, no un error.
- **SKUs FBA sin fila ES en Fee Preview** (9): `10127SGFBA`, `10168SG`, `24465SG`, `255012DCIFBA`, `40202SGIFBA`, `43057SG`, `5878SG`, `62157RGSGFBA`, `79067SG`. Tienen stock o ventas pero el listing no está activo en FBA ES: revisar.
- **SKUs con stock y sin medidas en el feed** (12): sobre todo variantes `SGRFBA`/`SGRGFBA` y referencias descatalogadas.

## Limitaciones

- El feed da medidas de **producto**; Amazon mide el **paquete**. El margen de +1 cm/+5 % reduce falsos positivos, pero no elimina la duda: antes de reclamar, verifica el embalaje real.
- La tarifa corregida es una **estimación** con el Rate Card ES. Para cobrar la diferencia hay que solicitar **remedición FBA** y esperar la nueva tarifa.
- Solo se analiza el marketplace **ES**. Si el SKU solo está en DE/FR/IT, aparece como `SIN_FEE_PREVIEW_ES`.
- Las ventas salen de `ventas_2026.csv`; no descuentan devoluciones.

## Reproducir

```bash
cd backend
npx tsx scripts/ops/fetch-fee-preview.ts ES
npx tsx scripts/ops/fetch-fba-inventory.ts ES
python3 scripts/ops/fba-overcubage-report.py
```

El script es de solo lectura: no modifica listings, precios ni stock.

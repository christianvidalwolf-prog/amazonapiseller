# Auditoría y arreglo multui-país de listings FBA — 2026-12-12

714 listings FBA de España revisados en **ES / DE / FR / IT** con `scripts/ops/scan-fba-multipais.ts`
(estado real de Amazon, stock FBA, precios, errores). Informes por agente en `agente-*.md` y escaneos
`scan-2026-12-12.*`, `after-*.csv`, `final-2026-12-12.*`.

## Resultado

| País | No existía (antes → ahora) | Comprables | Con stock y no comprable |
|---|---|---|---|
| ES | 1 → 1 | 334 → 333 | 2 |
| DE | **34 → 11** | 320 → 319 | 11 |
| FR | **19 → 7** | 319 → 318 | 11 |
| IT | **36 → 9** | 313 → 312 | 16 |

- **45 ofertas creadas** en DE/FR/IT (réplica FBA ampliada a DISCOVERABLE) y **48 precios sincronizados**
  a la regla DE = ES, FR/IT = ES + 2 €.
- **0 problemas de precio máximo/mínimo** y **0 issues 18155**: el `enforce:price-bounds` solo corrigió
  8 mínimos con céntimos de desfase.
- **17 ofertas creadas a mano** (90220 de baterías/peligrosidad y fichas completas en DE/FR/IT) añadidas al
  estado gestionado de la réplica para que sigan el precio de ES.
- Descripción ES de `30626TDFBA` limpiada de texto de IA («Gemini ha dicho»).

## Bugs corregidos en la réplica (`replicate-fba-offers.ts`)

1. Solo replicaba ofertas cuando el FBA de ES era `BUYABLE`; los `DISCOVERABLE` quedaban sin oferta en DE/FR/IT.
   Nueva variable `FBA_REPLICATION_CREATE_DISCOVERABLE=1` (activada en la ejecución de hoy).
2. El PATCH de precio enviaba `productType: "PRODUCT"`; Amazon devolvía `ACCEPTED` pero no lo aplicaba.
   Ahora usa el `productType` real del listing (verificado en vivo con `308995DCIFBA` y `310787DCIFBA`).
3. No respetaba `fixed_prices.csv` al calcular el precio objetivo; ahora esas filas prevalecen.

## Pendiente manual (requiere Seller Central)

| SKU | País | Motivo |
|---|---|---|
| 22212051CLMFBA | ES/DE/FR/IT | 100390: subir documentación `ps_dv_sandproducts_*` (plazo vencido 7-dic; 15 uds) |
| 1162VCFBA | ES | 18570: autorización de marca `MINE` (4 uds) |
| 2293716DCIFBA | DE/FR/IT | 18369/18299: restricción de categoría/marca |
| 271033CLMFBA · 2776698CLMFBA | DE/IT | 18570: autorización de marca `Mineral Import` |
| 290911CLMFBA | DE/IT | 8541/13013: GTIN del catálogo DE pertenece a otro producto |
| 7752VCFBA | DE/FR/IT | 19098: GTIN no coincide con la marca |
| 17549SGFBA · 22092SGFBA · 5745SGFBA · 2776439CLMFBA | IT | 18146: marcas en imágenes/texto |
| 1266VCFBA | IT | 18967: seguridad del producto |
| 23862SGFBA | DE/IT | 5886: ASIN genérico restringido |
| 40205MDFBA | IT | 18653: logo Fournier en imágenes |
| 30052MDFBA | FR | Categoría `CIGARETTE_CASE` restringida |
| 13439VCFBA · 1700VCFBA | FR | Ficha de joyería FR exige atributos que no existen en ES (department, clasp_type…) |
| 299533CLMFBA | DE/FR/IT | Variación con contenido/GPSR incompleto; sigue DISCOVERABLE |
| 2714410CLMFBA | ES | 18555: precio 149,50 € marcado como «más alto de lo esperado» (decisión de precio) |
| 1293VCFBA | ES/DE/FR/IT | 8541: marca ES `Mineral Import` vs catálogo `Vives Cortada` (no bloquea la venta) |
| 30626TDFBA · 32060BLTDFBA · 32060WHTDFBA | DE/FR/IT | En revisión 100521 hasta 48 h tras crear ficha completa |

## Verificación

`final-2026-12-12.json` (escaneo de cierre). Los listings en revisión 100521 y las fichas nuevas pueden tardar
hasta 48 h; re-ejecutar el escáner el 2026-12-14 para confirmar.

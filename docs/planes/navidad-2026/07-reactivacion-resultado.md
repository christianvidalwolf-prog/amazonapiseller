# 07 · Reactivación de los 19 SKU top-2025: auditoría en vivo

**Ejecutado:** 2026-11-08 · **Solo lectura** (`listing:status` + `fulfillment_availability` en Amazon ES) · **Nada escrito en Amazon.**

---

## 0. El hallazgo que cambia la tarea

Los 19 SKU **ya están publicados**: los 19 devuelven `DISCOVERABLE` en vivo. El estado `Inactive` venía del listing report del **2026-09-24** (45 días de antigüedad) y ya no es real.

Pero solo **4 son `BUYABLE`**. El bloqueo no es el listing: es **stock, oferta o documentación**. Reactivar no crea inventario.

| Situación | SKU | Qué significa |
|---|---:|---|
| **Ya venden** | 4 | `BUYABLE` hoy: 2 FBA con stock + 2 FBM con 99 uds publicadas |
| **Bloqueado por Amazon** | 1 | 99 uds en stock, pero error **100390** (documentación de juguetes) |
| **En tránsito a FBA** | 1 | 6 uds inbound; se activa al recibirse |
| **Sin stock** | 13 | No hay unidades ni en FBA ni en almacén: no se puede vender |

---

## 1. Detalle por SKU

| SKU | ASIN | Estado Amazon | Qty Amazon | Stock almacén | FBA disp. | Veredicto | Acción |
|---|---|---|---:|---:|---:|---|---|
| `40071MDFBA` | B074PCMGRD | **BUYABLE** | — | 0 | 1 | Vende (1 ud) | Reponer |
| `41647RGMDFBA` | B0BW9RWTRF | **BUYABLE** | — | 0 | 3 | Vende (3 uds) | Reponer |
| `2182970CLM` | B08WR8PXHQ | **BUYABLE** | 99 | ≥99 | 0 | Vende (FBM) | Nada |
| `2776759CLM` | B09X8LF1L3 | **BUYABLE** | 99 | ≥99 | 0 | Vende (FBM) | Nada |
| `3041248CLM` | B0D47T5M9B | DISCOVERABLE | 99 | ≥99 | 0 | **Bloqueado**: 100390 | Documentación en Seller Central |
| `255013CLMFBA` | B0CPKGC1S4 | DISCOVERABLE | — | 0 | 6 inbound | Espera recepción | Nada (llega solo) |
| `27394SGFBA` | B0BVMTX9V1 | DISCOVERABLE | 0 | 0 | 0 | Sin stock | Reponer (54 uds 2025) |
| `253253CLMFBA` | B07THFWD1Z | DISCOVERABLE | 0 | 0 | 0 | Sin stock + error variación 100898 | Reponer y corregir variación |
| `3041311DCFBA` | B0G5LFKWMC | DISCOVERABLE | — | 0 | 0 | Sin stock | Usar variante `B0HKPFHF6F` (23 uds) |
| `21821167CLMFBA` | B0DLBQXGTT | DISCOVERABLE | — | 0 | 0 | Sin stock | Reponer |
| `2574106CLMFBA` | B0D47QYF55 | DISCOVERABLE | — | 0 | 0 | Sin stock | Reponer |
| `22212803CLM` | B0BHF7LWJ4 | DISCOVERABLE | 0 | 0 | 0 | Sin stock | Reponer |
| `288448CLMFBA` | B0BHF4ZX5H | DISCOVERABLE | — | 0 | 0 | Sin stock | Reponer |
| `21821146CLM` | B0D47TSWS7 | DISCOVERABLE | 0 | 0 | — | Sin stock | Reponer (14 uds 2025) |
| `2786183CLMFBA` | B09X84SXK2 | DISCOVERABLE | — | 0 | 0 | Sin stock | Reponer |
| `253254CLM` | B07TFBJJ7Z | DISCOVERABLE | 0 | 0 | 0 | Sin stock | Reponer |
| `2546175CLM` | B0BHF44B11 | DISCOVERABLE | 0 | 0 | 0 | Sin stock | Reponer |
| `2182105CLMFBA` | B0F1NFV56Z | DISCOVERABLE | — | 0 | 0 | Sin stock | Reponer |
| `306355CLM` | B0D47RP6RJ | DISCOVERABLE | 0 | 0 | 0 | Sin stock | Reponer (25 uds 2025) |
| `40205MDFBA` | B00K3XLF76 | DISCOVERABLE | — | 0 | 0 | Sin stock | Reponer |

*(La tabla incluye los SKU FBM equivalentes cuando el SKU FBA no tenía variante FBM; por eso aparecen 20 filas para 19 SKU.)*

---

## 2. Qué queda realmente anunciable hoy

| Bloque | Unidades | Comentario |
|---|---:|---|
| Carta Reyes `3041311DCIFBA` / B0HKPFHF6F | **23 FBA** | El único ASIN navideño con stock FBA real (55 totales, 32 reservadas) |
| 10 adyacentes FBA del plan (N5) | **61 FBA** | Salvamanteles, bandejas y manta de Papá Noel |
| Buzón de Reyes (FBM) | **21** | Contador real por debajo del tope 99 |
| 2 FBM ya comprables | **≥99 cada uno** | `2182970CLM` y `2776759CLM`; el 99 es tope, no inventario verificado |
| 4 SKU reactivados comprables | **4 + FBM** | 1 ud + 3 uds + los dos FBM anteriores |

**Techo realista:** ~110 uds FBA verificadas + 2 SKU FBM con ≥99 (sin verificar). A un ticket medio de 18–25 €, son **2.000–3.500 €** de ventas potenciales, no los 3.882 € del escenario N1. La diferencia es reposición, no presupuesto.

---

## 3. Qué implica para el plan de 60 €/día

1. **La puerta G0 no puede ser “19 reactivados”.** Con 13 SKU sin stock y 1 bloqueado por documentación, el criterio correcto es: **los 6 ASIN a anunciar con stock verificado y Buy Box**, no 10 listings.
2. **El presupuesto no será el límite:** con ~110 uds FBA, las campañas NAV se quedarán por debajo de los 25 €/día de gasto. Es correcto: no se fuerza gasto; se repone.
3. **3041248CLM es la prioridad de documentación:** 99 uds en stock y 43 vendidas en nov-dic 2025. Sin el documento `ps_toys_dv_es`, no se vende.
4. **255013 se activa solo** cuando entren las 6 uds a FBA.
5. **Los precios siguen pendientes de OK** (no formaban parte de la reactivación). Aviso: `2182105CLM` a 28,50 € **no es aplicable** mientras el FBA esté a 31,45 €, porque el suelo FBM (1,05× FBA) lo subiría a 33,02 €.

---

## 4. Siguiente decisión

| Opción | Qué implica |
|---|---|
| **A · Reponer los 6 SKU con demanda** (recomendada) | Taza 54 uds, azucarero 46, cartas Reyes, felpudo 25, adorno 14, posavasos 15. Sin stock no hay Navidad que anunciar |
| B · Anunciar solo lo comprable | 6 ASIN / ~110 uds FBA + 2 FBM; gasto real 10–15 €/día, no 25 |
| C · Ambas | Arrancar B ya y reponer en paralelo para escalar en F2 (27-nov) |

> **No se ha escrito nada en Amazon.** La reactivación como acción de listing es innecesaria: los listings están vivos. Lo que falta es stock, documentación y Buy Box.

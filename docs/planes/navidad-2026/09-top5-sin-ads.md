# 09 · Top 5 de ventas en ES (60 días) con stock y sin publicidad

**Ventana:** 2026-09-10 → 2026-11-09 · **Mercado:** Amazon.es · **Corte:** 2026-11-09
**Fuentes:** `ventas_2026.csv` + `ventas_90d_2026-07-26_2026-10-25.csv` (dedup por `order-item-id`), `inventario_fba.csv` y `Stock Web 20261109.csv` (stock), API de Ads ES (17 campañas `ENABLED`, 76 SKU).

**Criterios:** unidades vendidas en 60 días · stock actual > 0 (FBA disponible o almacén FBM) · ASIN **no presente en ninguna campaña `ENABLED`** (exclusión por ASIN, no por SKU, para cubrir variantes FBA/FBM).

---

## 1. Top 5 por unidades (dato bruto)

| # | SKU | ASIN | Uds | Pedidos | Ingresos | PVP medio | Stock | Publicidad |
|---|---|---|---:|---:|---:|---:|---:|---|
| 1 | `2182968CLM` | B08WRF48LW | **30** | **1** | 427,50 € | 14,25 € | 99 FBM | Sin campaña |
| 2 | `291146CLM` | B0F1N8QTSS | **19** | 15 | **876,73 €** | 46,14 € | 99 FBM | Sin activa · **N5 pausada (19-nov)** |
| 3 | `2684314CLM` | B0BHF3D2H6 | **13** | 13 | 195,11 € | 15,01 € | 99 FBM | Sin campaña |
| 4 | `257468CLMFBA` | B0BHF5BZ6G | **11** | 11 | 219,21 € | 19,93 € | **4 FBA** | Sin campaña |
| 5 | `37052SGI` | B0HJMFTTY5 | **10** | **1** | 162,00 € | 16,20 € | 65 FBM | Sin campaña |

> **Aviso:** el nº 1 (30 uds) y el nº 5 (10 uds) son **un solo pedido** cada uno (mayorista/B2B). El nº 3 y el nº 4 son demanda retail real (13 y 11 pedidos). Ordenar por unidades sin mirar pedidos sobrevalora los pedidos únicos.

---

## 2. Top 5 por demanda real (≥ 3 pedidos)

| # | SKU | ASIN | Uds | Pedidos | Ingresos | PVP medio | Stock | Publicidad |
|---|---|---|---:|---:|---:|---:|---:|---|
| 1 | `291146CLM` | B0F1N8QTSS | 19 | 15 | 876,73 € | 46,14 € | 99 FBM | Sin activa · **N5 pausada** |
| 2 | `2684314CLM` | B0BHF3D2H6 | 13 | 13 | 195,11 € | 15,01 € | 99 FBM | Sin campaña |
| 3 | `257468CLMFBA` | B0BHF5BZ6G | 11 | 11 | 219,21 € | 19,93 € | **4 FBA** | Sin campaña |
| 4 | `284526CLMFBA` | B0F1TCTRGM | 10 | 10 | 129,64 € | 12,96 € | 11 FBA | Sin activa · **N5 pausada** |
| 5 | `2684319CLM` | B0BHF4VZCL | 9 | 9 | 130,63 € | 14,51 € | 99 FBM | Sin campaña |

**Siguientes:** `12890VCFBA` (9/8, 1 FBA), `3041335CLM` (7/4, cartas Olentzero), `306356CLM` (7/7, felpudo Feliz Navidad).

---

## 3. Lectura para Ads

1. **`291146CLM` (bandeja mimbre 70×50, 46,14 €)**: 19 uds, 15 pedidos, 876,73 €. Es el mejor candidato por ticket y constancia. Ojo: su ASIN ya está en **N5 (pausada, se activa el 19-nov)**; no duplicar. Si se quiere anunciar antes, añadirlo a una exacta existente y no crear otra campaña con el mismo ASIN.
2. **`2684314CLM` (dispensador jabón, 15,01 €)**: 13 pedidos, stock 99 FBM, sin ninguna campaña. Candidato limpio para AUTO/manual.
3. **`257468CLMFBA` (juego de baño, 19,93 €)**: 11 pedidos, pero **solo 4 uds FBA**. No escalar: se agota en días. Anunciar solo si se repone o si el FBM tiene stock.
4. **`284526CLMFBA`**: ya en N5; no tocar hasta el 19-nov.
5. **`2684319CLM` (dispensador pizarra, 14,51 €)**: 9 pedidos, 99 FBM, sin campaña.
6. **Estacionales fuera del top 5:** `3041335CLM` (cartas Olentzero, 7 uds/4 pedidos) y `306356CLM` (felpudo Feliz Navidad, 7/7) sí encajan en la campaña NAV aunque no entren en el top por volumen.

---

## 4. Límites del dato

- **FBM 99 = tope de la plantilla**, no inventario verificado. Los "99" de `2182968CLM`, `291146CLM`, `2684314CLM`, `2684319CLM` significan "≥99" según el almacén, no una cifra exacta.
- **Stock FBA exacto:** `257468CLMFBA` 4 uds; `284526CLMFBA` 11 uds.
- **Publicidad:** se excluyó todo ASIN presente en las 17 campañas `ENABLED` (76 SKU). `284526CLMFBA` tuvo 555 impresiones en 30 días desde `SP AUTO | ES | Marcos y Felpudos` (pausada), no desde una campaña activa.
- **Ventas:** `item-price` de Amazon es el total de la línea, no el precio unitario; los ingresos se calculan como `item-price − promoción`, sin multiplicar por unidades.
- **Ventana:** 60 días hasta el 9-nov; los dos primeros días de septiembre no están en ninguno de los dos ficheros, así que la ventana real es 2026-09-10 → 2026-11-09.

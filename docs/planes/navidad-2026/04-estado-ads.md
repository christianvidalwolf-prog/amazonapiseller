# 04 · Estado de Amazon Ads ES al 2026-11-08 y huecos para Navidad/Reyes

**Perfil ES:** `762549976728574` · **Fecha de corte:** 2026-11-08 · **Objetivo ACoS:** 22 % (límite 25 %)

**Ventanas de datos usadas (todas explícitas):**

| Fuente | Ventana / fecha del dato | Nota |
|---|---|---|
| `advertising:campaigns` (Supabase) | snapshot **2026-11-08 11:41:56 UTC**, métricas 30 d | 268 campañas SP |
| `ads:report:campaigns` / `placements` / `advertisedProducts` / `searchTerms` | **2026-10-07 → 2026-11-05** (generado 2026-11-08 11:06–11:08 UTC) | informe SP de Amazon |
| `advertising:profitability` | **2026-10-07 → 2026-11-05** (generado 2026-11-08 11:41:58) | 168 SKU |
| `ads:margins` | generado **2026-11-08 11:23** | 168 SKU con tarifas |
| `ads:context` | generado **2026-11-08 11:39** | stock/Buy Box por SKU |
| `ads:changelog` | último cambio **2026-11-03** | 10 registros |
| `Stock Web 20261108.csv` (`~/Stock`) | **2026-11-08 07:04** | stock por SKU; **tope 99/SKU** |
| `catalogo_completo.csv` | listing report **2026-09-24 19:17** | 41 días de antigüedad |
| `costs:products:0000…0196` | Sellerboard, sin fecha de corte visible | 32.246 SKU con coste |
| `informes-ads/2026-11-0X.html` | ventana móvil 30 d terminada en D-3 | 8 informes |

> **Regla de oro respetada:** todas las cifras de configuración son de snapshots fechados. Lo que exige bulk file del día está aislado en la sección final *No verificable sin bulk*.

---

## 1. Campañas actuales

### 1.1 Estructura de la cuenta (ES)

`advertising:campaigns` (2026-11-08 11:41:56): **268 campañas**, **todas `sponsoredProducts`**; 15 `enabled`, 221 `paused`, 32 `archived`. 99 AUTO / 169 MANUAL.

| Concepto | Valor | Fuente |
|---|---:|---|
| Presupuesto activo/día (15 campañas `enabled`) | **39,31 €** | `advertising:campaigns` |
| Presupuesto activo/día según informe diario | **42,12 €** | `2026-11-08.html` |
| Presupuesto de las 268 (incl. pausadas) | 1.719,93 € | `advertising:campaigns` |
| Gasto 30 d (campañas hoy activas) | **234,76 €** | `advertising:campaigns` |
| Ventas 30 d (campañas hoy activas) | **750,21 €** | `advertising:campaigns` |
| ACoS 30 d (campañas hoy activas) | **31,3 %** | `advertising:campaigns` |
| Gasto 30 d (cuenta completa) | **468,92 €** | `ads:report:campaigns` |
| Ventas 30 d (cuenta completa) | **1.350,36 €** | `ads:report:campaigns` |
| **ACoS 30 d (cuenta completa)** | **34,73 %** | `ads:report:campaigns` |
| Clics / impresiones / pedidos | 2.460 / 368.363 / 74 | `ads:report:campaigns` |

⚠️ **Discrepancia de 2,81 €/día** entre el presupuesto del snapshot (39,31 €) y el del informe diario (42,12 €). El informe es de las 11:07 y el snapshot de las 11:41; no se puede resolver sin bulk. Se cita el snapshot como fuente primaria.

### 1.2 Campañas activas (15) — veredicto vs 22 %

Ordenadas por presupuesto. Ventana 2026-10-07 → 2026-11-05.

| Campaña | Estado | Presup./día | Gasto | Ventas | ACoS | Clics | Veredicto vs 22 % |
|---|---|---:|---:|---:|---:|---:|---|
| PF \| ES \| BINGO \| MANUAL \| EXACTA | enabled | 8,44 € | 15,65 € | 0,00 € | — | 41 | ✗ sin ventas (41 clics) |
| PF \| ES \| BINGO \| AUTO | enabled | 5,35 € | 25,47 € | 25,95 € | 98,2 % | 78 | ✗ muy por encima |
| PF \| ES \| AUTO \| Hogar y cocina | enabled | 5,00 € | 89,95 € | 327,10 € | 27,5 % | 579 | ✗ (5,5 pp sobre objetivo) |
| PF \| ES \| AUTO \| Varios | enabled | 5,00 € | 57,90 € | 246,01 € | 23,5 % | 322 | ~ en banda 22-25 % |
| PF \| ES \| SP-3041311 \| Exact | enabled | 2,50 € | 2,49 € | 0,00 € | — | 8 | ✗ sin ventas |
| PF \| ES \| MANUAL \| ASIN | enabled | 2,25 € | 5,07 € | 42,66 € | 11,9 % | 31 | ✓ |
| PF \| ES \| SP-3041311 \| Auto | enabled | 2,00 € | 0,04 € | 0,00 € | — | 1 | — sin datos |
| PF \| ES \| SP-3041311 \| Phrase | enabled | 1,50 € | 1,41 € | 0,00 € | — | 6 | ✗ sin ventas |
| PF \| ES \| BINGO \| MANUAL \| ASIN | enabled | 1,27 € | 0,70 € | 0,00 € | — | 2 | — sin datos |
| PF \| ES \| AUTO \| Moda | enabled | 1,00 € | 1,91 € | 11,39 € | 16,8 % | 16 | ✓ |
| PF \| ES \| AUTO \| Salud y cuidado personal | enabled | 1,00 € | 9,63 € | 47,85 € | 20,1 % | 99 | ✓ |
| PF \| ES \| MANUAL \| EXACTA | enabled | 1,00 € | 23,42 € | 49,25 € | 47,6 % | 124 | ✗ más del doble |
| PF \| ES \| MARCA | enabled | 1,00 € | 0,60 € | 0,00 € | — | 3 | — sin datos |
| PF \| ES \| SP-3041311 \| Marca | enabled | 1,00 € | 0,00 € | 0,00 € | — | 0 | — sin datos |
| PF \| ES \| SP-3041311 \| ASIN | enabled | 1,00 € | 0,52 € | 0,00 € | — | 2 | — sin datos |
| **TOTAL** | | **39,31 €** | **234,76 €** | **750,21 €** | **31,3 %** | **1.312** | **✗ 9,3 pp sobre objetivo** |

Fuente: `advertising:campaigns` (snapshot 2026-11-08 11:41:56), métricas 30 d de la misma ventana que `ads:report:campaigns`.

**Lectura por bloques (gasto 30 d, campañas activas):**

| Bloque | Campañas | Presup./día | Gasto | Ventas | ACoS |
|---|---:|---:|---:|---:|---:|
| AUTO categorías (`Hogar y cocina`, `Varios`, `Salud`, `Moda`) | 4 | 12,00 € | 159,39 € | 632,35 € | **25,2 %** |
| MANUAL (`EXACTA`, `ASIN`, `MARCA`) | 3 | 4,25 € | 29,09 € | 91,91 € | **31,7 %** |
| Familia BINGO (4 campañas) | 4 | 16,06 € | 41,82 € | 25,95 € | **161,2 %** |
| Familia SP-3041311 (5 campañas) | 5 | 8,00 € | 4,46 € | 0,00 € | sin ventas |

**La familia BINGO consume el 17,8 % del gasto activo y devuelve 1,6 % de las ventas.** SP-3041311 tiene 5 campañas y 8,00 €/día de presupuesto para un solo producto con 0 ventas en 30 días.

### 1.3 Campañas pausadas que sí gastaron en la ventana (13)

`advertising:campaigns` + `ads:report:campaigns`. **234,16 € de gasto y 600,15 € de ventas (ACoS 39,0 %)** — es decir, **el 49,9 % del gasto de la ventana salió de campañas que hoy están apagadas**.

| Campaña | Estado hoy | Gasto | Ventas | ACoS | Clics |
|---|---|---:|---:|---:|---:|
| FBA sellers | paused | 110,08 € | 243,83 € | 45,1 % | 408 |
| SP AUTO \| ES \| Decoracion Hogar | paused | 48,65 € | 95,45 € | 51,0 % | 234 |
| SP AUTO \| ES \| Marcos y Felpudos | paused | 18,64 € | 81,46 € | 22,9 % | 157 |
| SP AUTO \| ES \| Juegos y Ocio | paused | 17,50 € | 100,13 € | 17,5 % | 90 |
| SP AUTO \| ES \| Cocina y Bano | paused | 12,05 € | 57,84 € | 20,8 % | 120 |
| 39195 AUTO | paused | 9,29 € | 0,00 € | — | 41 |
| SP MANUAL EXACTA \| ES \| Winners Semana1 | paused | 5,13 € | 0,00 € | — | 32 |
| SP MANUAL EXACTA \| ES \| Winners Semana2 | paused | 4,98 € | 9,08 € | 54,8 % | 20 |
| SP AUTO \| ES \| Minerales y Cristales | paused | 4,15 € | 0,00 € | — | 31 |
| PF \| ES \| SP-40973 \| Auto | paused | 2,52 € | 0,00 € | — | 10 |
| PF \| ES \| SP-40973 \| Phrase | paused | 0,80 € | 0,00 € | — | 3 |
| SP MANUAL EXACTA \| ES \| Winners FBA Auto | paused | 0,23 € | 12,36 € | 1,9 % | 1 |
| PF \| ES \| MANUAL \| EXACTA \| SQP \| B0F1TYC1BW | paused | 0,14 € | 0,00 € | — | 1 |

`FBA sellers` (110,08 €, ACoS 45,1 %) y `SP AUTO | ES | Decoracion Hogar` (48,65 €, ACoS 51,0 %) son **el 34 % del gasto total de la ventana** y ambas están pausadas: la mayor fuga de la cuenta ya está cortada, pero también explica por qué el gasto diario se ha desplomado.

---

## 2. Resumen por placement

`ads:report:placements:762549976728574` · **2026-10-07 → 2026-11-05** · 100 filas agregadas.

| Placement | Gasto | Ventas | ACoS | Clics | Impresiones | Pedidos | CPC | % del gasto |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Top of Search** | 102,47 € | 420,08 € | **24,39 %** | 409 | 11.296 | 21 | 0,25 € | 21,9 % |
| Other on-Amazon (resto de búsqueda) | 204,72 € | 729,56 € | 28,06 % | 1.054 | 97.032 | 40 | 0,19 € | 43,7 % |
| **Detail Page (fichas de producto)** | 161,42 € | 200,72 € | **80,42 %** | 986 | 259.203 | 13 | 0,16 € | 34,4 % |
| Off Amazon | 0,31 € | 0,00 € | — | 11 | 832 | 0 | 0,03 € | 0,1 % |
| **TOTAL** | **468,92 €** | **1.350,36 €** | **34,73 %** | 2.460 | 368.363 | 74 | 0,19 € | 100 % |

**Hallazgos:**

1. **Top of Search es el único placement cerca del objetivo** (24,4 %) y recibe solo el **3,1 % de las impresiones** (11.296 de 368.363) y el 21,9 % del gasto. Es el placement con **mejor ACoS y mayor CPC**: hay margen para subir modificador, no presupuesto.
2. **Detail Page destruye valor: 80,4 % de ACoS y el 34,4 % del gasto** (161,42 € para 200,72 € de ventas). El 70 % de las impresiones (259.203) se sirven ahí.
3. Por campaña, la fuga en ficha de producto está concentrada:
   - `FBA sellers`: 28,24 € en Detail Page con **ACoS 245 %** (11,53 € de ventas).
   - `PF | ES | MANUAL | EXACTA`: 18,75 € en Detail Page con **ACoS 112 %**.
   - Estas dos solas son **46,99 € de gasto** con 30,28 € de retorno en 30 días.
4. `PF | ES | AUTO | Hogar y cocina` gasta 36,58 € en Detail Page a ACoS 45 % y solo 8,18 € en Top of Search a ACoS 13 %. Mismo patrón en `Varios` (15,14 € en ficha sin ventas).

Fuente: `ads:report:placements:762549976728574`; desglose por campaña = mismo informe agrupado por `campaignName` × `placementClassification`.

---

## 3. SKUs navideños: anunciados vs no anunciados

### 3.1 Universo navideño detectado

No existía `01-catalogo-navidad.csv` al cerrar este informe, así que el universo se construyó por **términos de núcleo en el título** sobre `catalogo_completo.csv` (2026-09-24), con validación manual: `navidad`, `navideñ*`, `reyes`/`reyes magos`, `papá noel`, `belén`/`pesebre`, `adviento`, `nochebuena`, `santa claus`, `muñeco de nieve`, `espumillón`, `christmas`/`xmas`, `árbol de navidad`.

| Métrica | Valor | Fuente |
|---|---:|---|
| Listings navideños en catálogo (cualquier estado) | 1.584 | `catalogo_completo.csv` |
| **Listings navideños `Active`** | **393** (391 ASIN únicos) | idem |
| Con stock > 0 hoy | 325 | `Stock Web 20261108.csv` |
| **Anunciados en la ventana** | **2 ASIN** | `ads:report:advertisedProducts` |
| **NO anunciados** | **389 ASIN** | cruce anterior |
| Canal de fulfillment del universo navideño | **391 FBM / 2 FBA** | `catalogo_completo.csv` |

> El catálogo activo completo tiene 10.250 listings, de los que solo 203 son FBA. **Navidad es una operación FBM casi al 100 %**: sin badge Prime, sin competir en igualdad de condiciones en la campaña de mayor conversión del año.

### 3.2 Ya anunciados (2 ASIN) — y ambos sin stock FBA

| SKU | ASIN | Producto | Gasto 30 d | Ventas 30 d | ACoS | Stock FBA (`ads:context`) |
|---|---|---|---:|---:|---:|---|
| 21821148CLMFBA | B0D47SWXGT | Buzón Decorativo Carta Reyes Magos 23×13×26 cm | 5,55 € | 34,71 € | 16,0 % | **0 uds** (`SIN_STOCK`), 21 uds en la variante FBM `21821148CLM` |
| 27368SGFBA | B0BNXYXYBH | Figura Arcángel San Gabriel 32 cm (Navidad/Religiosas/Belén) | 1,57 € | 78,93 € | 2,0 % | **0 uds** (`SIN_STOCK`), WOC 0,0 |

Ambos son **rentables por encima de objetivo** (16,0 % y 2,0 %) y **ambos están sin stock FBA**, con `woc = 0`. Cada clic que se paga hoy en esos dos anuncios está comprando conversión FBM o nada.

### 3.3 No anunciados (389 ASIN) — el hueco

Cruce `catalogo_completo.csv` (2026-09-24) ∩ `Stock Web 20261108.csv` (2026-11-08 07:04) ∩ `costs:products` (Sellerboard).

| Métrica | Valor | Nota |
|---|---:|---|
| ASIN navideños activos no anunciados | **389** | |
| Con stock > 0 hoy | **325** (345 con dato) | 44 sin registro en Stock Web |
| **Unidades disponibles** | **≥ 28.506 uds** | **suelo**: `Stock Web` topa a 99 uds/SKU (359 de 389 están exactamente a 99; el máximo del fichero es 99) |
| Valor del stock a PVP | **581.975 €** | stock × `price` del listing report |
| SKUs con coste cargado | 313 de 389 | `costs:products:*` |
| SKUs con coste **y** stock | **257** | |
| Margen bruto mediano | **9,48 €/ud · 67,9 % sobre PVP** | `PVP / 1,21 − landedCost` (**sin** comisión Amazon ni envío) |
| Margen bruto total potencial del stock | **276.780 €** | misma base |
| SKUs con margen bruto negativo | **0** | |

**Reparto por familia (389 ASIN no anunciados):**

| Familia | ASIN | Uds (suelo) |
|---|---:|---:|
| Bolsas y papel de regalo | 178 | 13.352 |
| Calcetines y textil (jerséis, gorros, mantas) | 72 | 6.151 |
| Cajas y packaging | 43 | 3.542 |
| Adornos y figuras | 59 | 3.213 |
| Otros | 14 | 994 |
| Menaje y mesa | 11 | 989 |
| Belenes y religioso | 8 | 200 |
| Juguetes y otros | 4 | 65 |

**Top 10 por oportunidad (margen bruto × stock):**

| SKU | ASIN | PVP | Coste | Margen bruto | % s/ PVP | Stock | Producto |
|---|---|---:|---:|---:|---:|---:|---|
| 2847613CLM | B0G2JMX4SS | 217,65 € | 69,80 € | 110,08 € | 50,6 % | 99 | Juego 15 Cajas Reyes Magos de Papel |
| 2847739CLM | B0G2JNCG9V | 217,65 € | 69,80 € | 110,08 € | 50,6 % | 58 | Juego 15 Cajas Kraft Navidad ×2 Modelos |
| 2847442CLM | B0F1TW16Z7 | 111,55 € | 34,90 € | 57,29 € | 51,4 % | 99 | Juego 15 Cajas Cartón Reyes Magos |
| 2847723CLM | B0G2JM4Y2Q | 89,95 € | 19,90 € | 54,44 € | 60,5 % | 99 | Juego 6 Cajas Regalo Reyes Magos ×2 |
| 2847601CLM | B0F1TZDX7J | 217,65 € | 69,80 € | 110,08 € | 50,6 % | 44 | Juego 15 Cajas Navidad ×2 55×44×18 |
| 2847744CLM | B0G2JNRN69 | 67,45 € | 19,90 € | 35,84 € | 53,1 % | 99 | Juego 6 Cajas Navidad ×2 Modelos |
| 2847434CLM | B0F1TXCP3V | 111,55 € | 34,90 € | 57,29 € | 51,4 % | 54 | Juego 15 Cajas Navidad 55×44×18 |
| 40300SGI | B0HJMDDXFN | 16,30 € | 4,72 € | 8,75 € | 53,7 % | 99 | Bola de Navidad ×4 Modelos Resina |
| 34918SGRI | B0GXGHH4RH | 79,60 € | n/d | n/d | — | 99 | Conjunto 4 Ángeles Resina 10 cm |
| 21821147CLM | B0D47RLQ93 | 20,05 € | 4,17 € | 12,40 € | 61,8 % | 99 | Set ×3 Figuras Reyes Magos 16 cm |

Fuente: `catalogo_completo.csv` (PVP, 2026-09-24) + `Stock Web 20261108.csv` (stock, 2026-11-08) + `costs:products:0000…0196` (coste). "n/d" = SKU sin coste cargado en Sellerboard.

### 3.4 ¿Se está comprando tráfico navideño?

`ads:report:searchTerms` (2026-10-07 → 2026-11-05, 1.800 términos):

- **46 términos navideños (2,6 %)** · **11,40 € de gasto** · 49 clics · 60,74 € de ventas · **ACoS 18,8 %**.
- El único término navideño que convierte es `reyes magos` (2 clics, 0,54 € → 34,71 €, ACoS 2 %), servido por `PF | ES | AUTO | Varios`: **4,7 % del gasto navideño genera el 57,1 % de las ventas navideñas**.
- El resto son términos de la familia SP-3041311 (`carta para los reyes magos`, `sobre reyes magos`, `tarjeta reyes magos`, `carta reyes y papanoel`) con **1 clic y 0 ventas cada uno** → por debajo del umbral de 8 clics de la spec §2: **no se puede tocar**.
- **Ningún término navideño alcanza 8 clics** en toda la ventana. La cuenta está pagando 468,92 € en 30 días y dedica **2,4 % a intención navideña** en la semana en que arranca la temporada.

---

## 4. Salud y capacidad de inversión

### 4.1 Radiografía de rentabilidad

`advertising:profitability` · **2026-10-07 → 2026-11-05** · 168 SKU · cobertura de coste 98,7 %.

| Veredicto | SKU | Gasto | Ventas | ACoS |
|---|---:|---:|---:|---:|
| **leak** | **111** | **385,49 €** | 483,57 € | **79,7 %** |
| profitable | 27 | 77,30 € | 866,79 € | **8,9 %** |
| idle | 26 | 0,00 € | 0,00 € | — |
| no_cost | 4 | 6,13 € | 0,00 € | — |
| **TOTAL** | **168** | **468,92 €** | **1.350,36 €** | **34,73 %** |

- **`profitAfterAds` = −137,54 €** y `leakLoss` = −340,63 € (`totals`).
- **96 de los 111 leaks no vendieron nada** y quemaron **235,44 €**.
- **El 82,2 % del gasto está en SKUs con veredicto `leak`.** Los 27 rentables generan el 64,2 % de las ventas con el 16,5 % del gasto.

**Banderas de riesgo (`flags`):**

| Bandera | SKU | Gasto implicado | Lectura |
|---|---:|---:|---|
| `SIN_STOCK` | 47 | 153,07 € | anuncios pagando por producto no comprable |
| `STOCK_NO_VERIFICADO` | 18 | 67,97 € | sin dato fiable de stock FBA |
| `RIESGO_ROTURA` | 8 | 30,17 € | |
| `SIN_BUY_BOX` | 6 | 67,96 € | |
| `ROTURA_INMINENTE` | 2 | 9,91 € | |
| `alpha = 0` (sin margen tras Ads) | **50** | **204,15 €** | 43,5 % del gasto no deja beneficio |

**Top 10 leaks por gasto:**

| SKU | ASIN | Gasto | Ventas | ACoS | Objetivo | Flags |
|---|---|---|---:|---:|---:|---:|---|
| 40973MD | B0FX2ZVG3F | 45,14 € | 25,95 € | 173,9 % | 15,0 % | `SIN_BUY_BOX`, `STOCK_NO_VERIFICADO` |
| 284533CLMFBA | B07THDFDM8 | 27,69 € | 80,43 € | 34,4 % | 22,2 % | `STOCK_MEDIO` |
| 31442SGFBA | B0D4R7724M | 20,75 € | 52,08 € | 39,8 % | 13,3 % | `RIESGO_ROTURA` |
| 291440CLMFBA | B07XSMQFBG | 19,35 € | 0,00 € | — | 20,4 % | `SIN_STOCK` |
| 29878SGFBA | B0CC3P6YDX | 14,70 € | 0,00 € | — | 20,1 % | — |
| 43037SGFBA | B01BD4Z3C6 | 11,37 € | 77,67 € | 14,6 % | 30,5 % | — |
| 299529CLMFBA | B0BHF4LZH7 | 11,34 € | 0,00 € | — | 25,6 % | — |
| 40813MDFBA | B07QDZQ8BZ | 9,97 € | 0,00 € | — | 24,5 % | `SIN_STOCK` |
| 40973MDFBA | B0FX2ZVG3F | 9,57 € | 49,42 € | 19,4 % | 10,9 % | `SIN_BUY_BOX`, `SIN_STOCK` |
| 83577SGFBA | B005JTKZDY | 9,47 € | 0,00 € | — | 26,1 % | — |

> `40973MD` + `40973MDFBA` son el **mismo ASIN** (B0FX2ZVG3F) con dos SKU: **54,71 € de gasto, 75,37 € de ventas, sin Buy Box y sin stock verificado**. Es la mayor fuga individual de la cuenta.

### 4.2 Roturas: el techo real del gasto

`ads:context` (2026-11-08 11:39), 168 SKU anunciados:

- **65 de 168 SKUs anunciados tienen `fulfillable = 0`** (38,7 %).
- **Stock FBA total sumado: 395 unidades** para toda la cuenta ES.
- 47 SKU marcados `SIN_STOCK`, 6 `SIN_BUY_BOX`, 45 con `buyBox = null` (no verificable).

Con 395 unidades en FBA, cualquier subida de inversión se convierte en clics hacia fichas sin stock en días, no en semanas.

### 4.3 Margen de maniobra

**Eficiencia actual de las campañas activas** (`advertising:campaigns`, ventana 30 d):

| Métrica | Valor |
|---|---:|
| CPC real | 0,1789 € (234,76 € / 1.312 clics) |
| CVR | 3,35 % (44 pedidos / 1.312 clics) |
| Ticket medio | 17,05 € (750,21 € / 44) |
| Ventas por clic | 0,572 € |
| ACoS resultante | **31,3 %** |

**Cuánto falta para el 25 %:** con el CPC y ticket actuales, para ACoS 25 % hacen falta **0,716 € de ventas por clic**, es decir **+25,1 %** de CVR×ticket. No es un problema de presupuesto: es de conversión y de stock.

**Presupuesto disponible:**

| Concepto | Valor |
|---|---:|
| Presupuesto activo/día | 39,31 € |
| Gasto real/día (234,76 € / 30) | **7,83 €** |
| **Capacidad de presupuesto sin usar** | **31,48 €/día (80,1 %)** |

**Conclusión de capacidad:** el presupuesto **no es la restricción** (se usa el 20 %). Las restricciones son, por orden:
1. **Stock FBA** — 65 de 168 SKU a cero, 395 unidades totales.
2. **Eficiencia** — ACoS 31,3 % frente a 22 %; sin tocar CVR/ticket, cada euro extra a la eficiencia actual empeora el ACoS.
3. **Surtido anunciado** — 168 SKU de 10.250 listings activos; **389 ASIN navideños con stock y ≈0 anunciados**.

**Arithmetic de referencia (no previsión):**
- Si se pausan los 111 leaks: gasto 83,43 € / ventas 866,79 € → **ACoS 9,63 %**.
- ACoS de equilibrio mediano de los 164 SKU con tarifas (`ads:margins`): **28,1 %** (p25-p75: 21,6 %–34,8 %). El objetivo del 22 % está **por debajo** del equilibrio del SKU mediano: hay SKUs donde el 22 % ya pierde dinero.
- `targetAcos` mediano que calcula el sistema: **18,23 %** — más exigente que el 22 % nominal.

### 4.4 Tendencia (informes diarios 2026-11-01 → 2026-11-08, ES)

Ventana móvil 30 d terminada en D-3. La columna "gasto/ventas" es el **acumulado de 30 días**, no el gasto del día.

| Informe | Ventana | ACoS ES | Gasto | Ventas | Presup. activo | Beneficio tras Ads | Productos con pérdidas |
|---|---|---:|---:|---:|---:|---:|---|
| 2026-11-01 | 09-30 → 10-29 | 33,4 % | 161,14 € | 482,78 € | 39,63 € | −19,68 € | 59 (89,48 €) |
| 2026-11-02 | 10-01 → 10-30 | 33,8 % | 171,13 € | 506,53 € | 37,88 € | −43,90 € | 62 (133,68 €) |
| 2026-11-03 | 10-02 → 10-31 | 31,9 % | 178,40 € | 558,94 € | 34,54 € | −38,70 € | 63 (138,69 €) |
| 2026-11-04 | 10-03 → 11-01 | 31,1 % | 190,14 € | 611,26 € | 42,12 € | −38,10 € | 65 (148,00 €) |
| 2026-11-05 | 10-04 → 11-02 | 30,6 % | 202,22 € | 661,05 € | 42,12 € | −46,06 € | 68 (154,34 €) |
| 2026-11-06 | 10-05 → 11-03 | 32,0 % | 213,75 € | 667,63 € | 42,12 € | −56,58 € | 67 (164,48 €) |
| 2026-11-07 | 10-06 → 11-04 | 32,6 % | 225,53 € | 691,64 € | 42,12 € | −62,87 € | 66 (174,05 €) |
| **2026-11-08** | 10-07 → 11-05 | **31,8 %** | **238,22 €** | **750,21 €** | **42,12 €** | **−68,47 €** | **67 (178,56 €)** |

**Tendencia:** el ACoS mejora 1,6 pp en 8 días (33,4 % → 31,8 %) pero **el beneficio tras publicidad empeora 48,79 €** (−19,68 € → −68,47 €) porque el gasto crece +47,8 % y las pérdidas por producto crecen +99,6 % (89,48 € → 178,56 €). **Se está comprando volumen a costa de margen.** Los otros mercados están peor: DE 52,7 %, FR 32,6 %, IT 33,2 % al 2026-11-08 (mismo informe).

### 4.5 Últimos cambios registrados

`ads:changelog:762549976728574` (10 registros, último 2026-11-03):

| Fecha | Entidad | Acción | Detalle |
|---|---|---|---|
| 2026-10-25 | CAMPAIGN_LAUNCH ×4 | applied | SP-40973 Marca/Phrase/Exact/Auto (B0FX2ZVG3F) creadas en pausa y activadas (1,00–3,00 €/día) |
| 2026-10-31 | CAMPAIGN_LAUNCH | applied | B0CW6M5LDL · salamandra pared · 31612SG — 1,00 €/día, puja 0,20 € · revisión 2026-11-14 |
| 2026-11-03 | HARVEST_PRODUCT_TARGET | approved | B0B7XZNR5Z @ 0,36 € (baseline: 27 clics, 4,51 € gasto, 42,66 € ventas, ACoS 10,57 %) · revisión 2026-11-17 |

⚠️ **Las 4 campañas SP-40973 lanzadas el 2026-10-25 acumulan 3,32 € de gasto y 0 ventas** en la ventana, y su ASIN está `SIN_BUY_BOX` + `STOCK_NO_VERIFICADO`: se lanzaron campañas sobre un producto que no podía venderse.

---

## 5. Riesgos

| # | Riesgo | Evidencia | Magnitud |
|---|---|---|---|
| **1** | **Stock FBA agotado en el 38,7 % de lo anunciado** | `ads:context` 2026-11-08 11:39: 65/168 SKU con `fulfillable = 0`; 395 uds totales | 153,07 € de gasto en SKU `SIN_STOCK` en 30 d |
| **2** | **El 82,2 % del gasto está en SKU `leak`** | `advertising:profitability`: 111 SKU, 385,49 €, ACoS 79,7 % | `profitAfterAds` −137,54 € |
| **3** | **Navidad sin anunciar: 389 ASIN con stock, 2 anunciados** | `advertisedProducts` ∩ catálogo navideño | ≥28.506 uds paradas, 581.975 € a PVP |
| **4** | **Navidad sin FBA** | `catalogo_completo.csv`: 391 de 393 listings navideños son FBM | sin Prime en el pico de conversión |
| **5** | **Los 2 anuncios navideños activos no tienen stock FBA** | `ads:context`: `SIN_STOCK`, `woc = 0` en B0D47SWXGT y B0BNXYXYBH | 7,12 € de gasto ya pagado |
| **6** | **Detail Page a ACoS 80,4 %** | `ads:report:placements`: 161,42 € / 200,72 € | 34,4 % del gasto |
| **7** | **Sin Buy Box en SKU con gasto alto** | `SIN_BUY_BOX` 6 SKU / 67,96 €; `40973MD` 45,14 € a ACoS 174 % | 67,96 € |
| **8** | **Tráfico navideño no capturado** | `searchTerms`: 46 términos, 2,6 %, 11,40 €, ningún término con ≥8 clics | 2,4 % del gasto en intención navideña |
| **9** | **BINGO: 4 campañas, 161 % ACoS** | `advertising:campaigns` | 41,82 € de gasto → 25,95 € de ventas |
| **10** | **Datos de stock de Navidad poco fiables** | `catalog.quantity` y `Stock Web` topan a 99 uds/SKU (359 de 389 a 99) | 28.506 uds es un **suelo**, no el total |

---

## 6. No verificable sin bulk

Sin un **bulk file de Amazon Ads del 2026-11-08** no se puede afirmar, y este informe **no afirma**:

1. **Composición exacta de los `ad groups`** — qué ASIN/SKU hay dentro de cada uno. `ads:report:advertisedProducts` solo prueba que un SKU recibió impresiones en la ventana; no dice si sigue dentro del grupo hoy.
2. **Negativas existentes** — ni a nivel de campaña ni de ad group, ni su match type. `advertising:keywords:harvest` solo contiene *propuestas* (0 en esta ejecución: 1.685 términos con "evidencia insuficiente", umbral ≥50 clics).
3. **Presupuestos y pujas en tiempo real** — el snapshot (39,31 €/día) y el informe diario (42,12 €/día) difieren en 2,81 €/día sin forma de resolverlo.
4. **Estado de campañas Sponsored Brands y Sponsored Display** — los 4 informes y el snapshot `advertising:campaigns` contienen **únicamente `sponsoredProducts`** (268/268). No se puede concluir que no existan SB/SD en la cuenta, solo que no están en estos datos.
5. **Pujas por keyword y modificadores por placement** — el informe da CPC derivado (`cost/clicks`), no la puja configurada. El modificador de Top of Search es una hipótesis, no un dato.
6. **Estructura de productos (parent/child) y variaciones** — varios ASIN aparecen con dos SKU (`40973MD` / `40973MDFBA`, mismo B0FX2ZVG3F); sin bulk no se sabe cuál está activo en cada grupo.
7. **Portfolio y campañas multi-mercado** — el snapshot es del perfil ES (`762549976728574`); no se puede verificar si alguna campaña ES pertenece a un portfolio compartido.
8. **Estado real del catálogo navideño hoy** — el listing report es del **2026-09-24**; los 393 `Active` son de esa fecha. ASIN creados después (varios `B0G…`/`B0H…` del top de oportunidad) pueden no estar reflejados.
9. **Stock real de los 389 ASIN navideños** — `Stock Web` topa a 99; el stock físico por encima de 99 no es visible. Las 28.506 unidades son un mínimo.
10. **Margen neto por SKU navideño** — `costs:products` da el coste, pero **no hay tarifa de comisión ni coste de envío FBM por SKU** para los no anunciados. El margen del 67,9 % es **bruto** (PVP sin IVA − coste) y sobreestima el ACoS de equilibrio real.

---

## 7. Resumen ejecutivo

- **Presupuesto activo: 39,31 €/día** en 15 campañas (`advertising:campaigns`), de los que solo se gastan **7,83 €/día** → **31,48 €/día sin usar**.
- **ACoS actual: 34,73 %** de cuenta completa y **31,3 %** de las campañas activas, frente a objetivo 22 % / límite 25 % (`ads:report:campaigns`, 2026-10-07 → 2026-11-05). El beneficio tras publicidad es **−137,54 €**.
- **389 ASIN navideños/Reyes activos con stock (≥28.506 uds) no están anunciados**; solo 2 lo están, y ambos sin stock FBA. En 30 días la cuenta ha dedicado **11,40 € (2,4 % del gasto)** a términos de intención navideña.
- El problema no es presupuesto: es **stock (65/168 SKU a cero), eficiencia (Detail Page al 80,4 % de ACoS) y surtido (168 SKU anunciados de 10.250 activos)**.

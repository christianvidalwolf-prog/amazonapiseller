# 01 · Catálogo Navidad y Reyes 2026 (Amazon.es) — inventario, stock y evidencia de venta

**Corte:** 2026-11-08 · **Ámbito:** perfil ES (`762549976728574`) · **Fichero de datos:** `01-catalogo-navidad.csv` (1.717 filas, una por ASIN)

| Fuente | Fecha del dato | Uso |
|---|---|---|
| `catalogo_completo.csv` (listing report ES) | **2026-09-28** (snapshot local) | título, estado, precio, canal, `quantity` |
| `inventario_fba.csv` / `inventario_fba_con_stock.csv` | 2026-11-08 | stock FBA (Total/Disponible/Inbound) |
| `/Users/christianvidalwolf/AMAZON AWS SP-API/ventas_2025.csv` | 2026-09-20 (datos 2025) | uds ES nov-dic 2025 |
| `ventas_2026.csv` + `ventas_90d_2026-07-26_2026-10-25.csv` | 2026-11-08 / 2026-10-25 | uds ES 26-jul → 08-nov-2026 (unión deduplicada) |
| `devoluciones_2026.csv` (TSV) | 2026-11-08 (datos 01-09 → 06-11-2026) | tasa de devolución |
| `ads:margins:762549976728574` (Supabase) | 2026-11-08 11:23 UTC | `feesTotal` + `landedCost` → margen |
| `costs:products:0000…0196` (Supabase) | 2026-11-08 | coste de compra Sellerboard (sin fees) |
| `otros_vendedores_ES_2026-11-05.csv` | 2026-11-05 | competencia / Buy Box |

> **Nota de reproducibilidad:** `ventas_2026.csv` e `inventario_fba.csv` fueron refrescados por un job programado a las **13:08 del 2026-11-08**, a mitad del análisis. Todos los cálculos usan esa copia congelada (13:08) de ambos ficheros, más `ventas_90d_2026-07-26_2026-10-25.csv` sin cambios. Si el job vuelve a ejecutarse, los totales de ventas 2026 variarán en unas pocas unidades.

---

## 0. Resumen en seis líneas

1. **1.750 SKU / 1.717 ASIN** entran en el inventario: **1.599 núcleo** (existen solo por Navidad/Reyes) y **118 adyacentes** operables (de 3.786 candidatos).
2. Tiers: **A = 10** (solo **2 núcleo**), **B = 0**, **C = 721**, **D = 986**.
3. **El catálogo navideño no está en FBA:** de 1.599 ASIN núcleo solo **12 tienen SKU FBA creado** y **1 tiene unidades (7 uds en total)**. El resto es FBM, y **855 declaran `quantity = 99`**, el valor por defecto del listing, no stock verificado.
4. **La demanda es pequeña pero real:** 241 uds ES en nov-dic 2025 (39 ASIN) y 135 uds en jul-nov 2026 (48 ASIN). El **70 % de las uds de nov-dic 2025** (169 de 241) está en **19 ASIN hoy Inactive o sin stock**.
5. **No hay margen calculable:** `ads:margins` solo cubre **15 de 1.717 ASIN**. Hay coste de compra para 1.359 (techo de margen calculable), **4 con coste > precio (nunca rentables)** y **358 sin ningún coste**.
6. **Sin datos de competencia:** 0 de los 26 ASIN de `otros_vendedores_ES_2026-11-05.csv` coinciden con el catálogo navideño.

---

## 1. Regla de inclusión y exclusión (aplicada sobre `item-name`, título normalizado)

Normalización: minúsculas, tildes eliminadas (NFD), todo lo no alfanumérico → espacio, y **coincidencia por palabra completa** (`\b`). Motivo: sin límites de palabra, `reno` capturaba *renovación* (367 falsos positivos) y `carbon` capturaba *carbono/carboncillo*.

### 1.1 Núcleo — el producto existe por Navidad/Reyes
Se aplica sobre el **título** (no la descripción) para evitar el reclamo de ficha. Términos: `navidad`/`navideño/a`, `papá noel`/`santa claus`, `árbol de navidad`, `bolas` (con contexto navideño), `adorno navideño`, `guirnalda` (con contexto navideño), `calcetín` (con contexto navideño), `muérdago`, `acebo`, `trineo`, `reno`, `duende`/`elfo`, `estrella` (con contexto), `belén`/`pesebre`/`portal de belén`, `nacimiento` (con contexto), `adviento`, `villancico`, `cascanueces`, `nochebuena`/`nochevieja`/`fin de año`/`12 uvas`, `confeti` (fin de año), `reyes magos`/`rey mago`/`carta a los reyes`/`buzón real`, `carbón` (con `reyes`/`saco`/`chimenea`).

**Exclusiones explícitas (falsos positivos comprobados uno a uno):**
- **Reclamo de ocasión en joyería/minerales.** `Joyería`, `plata de ley`, `piedras preciosas`, `colgante/pulsera/pendiente`, `mineral`, `en bruto`, `chakra` + `Navidad` ⇒ fuera, salvo que el título lleve además un sustantivo inequívocamente navideño. Caso real descartado: *«Colgante Óvalo de Rodocrosita… Joyería Espiritual, Belén, Atracción de Amor»*.
- **`santa` suelto** ⇒ fuera (*Hierba Santa*, *Santa Bárbara*, *Santa Muerte*). Solo `santa claus`.
- **`nacimiento`** ⇒ fuera si no va con `navidad`/`belén`/`pesebre`/`figura` (capturaba bolsas de regalo de nacimiento de bebé).
- **`carbón`** ⇒ fuera sin contexto de Reyes (capturaba incienso, sahumerios, pórfido).
- **`calcetín` genérico** ⇒ fuera sin contexto navideño (176 calcetines normales).
- **`guirnalda`/`luces` sin Navidad** ⇒ tratadas como adyacente de fiesta, no como núcleo.

### 1.2 Adyacente — sirve todo el año, se beneficia de la campaña
Familias del brief: `papel de regalo`, `bolsas de papel/regalo`, `lazos`, `cintas`, `etiquetas`, `tarjetas`, `sobres`, `cajas/embalaje`, `saco de regalo`, `amigo invisible`; `velas`/`portavelas`/`candelabro`; `mantel`/`individual`/`salvamantel`/`servilleta`; `bandeja`/`copa`/`vaso`/`plato`/`fuente`/`jarra`; `centro de mesa`; `juego de mesa`/`puzzle`; `guirnalda`/`luces LED` de fiesta.

**Exclusiones:** menaje de baño (`juego de baño`, `dispensador`, `jabón`, `ducha`) que entraba por «vaso»; `caja de regalo` cuando es el **packaging** de otro producto (`taza`, `mug`, `set de regalo`); `figura`/`colgante`/`adorno` genéricos (6.854 títulos de bisutería, minerales y decoración que no son Navidad).

**Recorte de operatividad:** de 3.871 SKU / 3.786 ASIN adyacentes que pasan el filtro de texto, solo se incluyen los **129 SKU / 118 ASIN con listing `Active` y (stock FBA > 0 o ventas ES 2025/2026)**. Los 3.668 ASIN adyacentes restantes son homeware genérico sin stock ni ventas: no se pueden anunciar y no aportan a la campaña.

### 1.3 Exclusiones estructurales
- **428 SKU `PARENT-*`** (padres de variación, sin oferta propia ni precio): fuera del inventario.
- **923 filas adicionales del catálogo comparten ASIN** con otro SKU (30.681 ASIN distintos para 31.604 filas). Se agrupa **una fila por ASIN** (unidad de decisión de Ads) y se listan los hermanos en `notas`. Ver §7.

---

## 2. Conteos por categoría

Categorías **excluyentes** (una por ASIN, por prioridad Reyes → Papá Noel → Elfo → Belén → Fin de año → familia de producto). Las etiquetas de ocasión **no** son excluyentes: 1.346 ASIN llevan «Navidad» en el título, 296 «Reyes Magos», 268 «Papá Noel», 122 «Elfo/Duende», 107 «Calcetín», 93 «Bolas», 46 «Estrella», 30 «Nacimiento», 26 «Fin de año», 25 «Guirnalda», 15 «Reno», 9 «Cascanueces», 7 «Adviento», 4 «Muérdago/Acebo».

### 2.1 Núcleo — 1.621 SKU / 1.599 ASIN

| Categoría | ASIN | Uds N-D 2025 | Uds 2026 | Con stock ≥5 | Active |
|---|---:|---:|---:|---:|---:|
| `nav_reyes` | 296 | 164 | 75 | 202 | 200 |
| `nav_decoracion` | 349 | 53 | 26 | 181 | 180 |
| `nav_envoltorio` | 308 | 18 | 19 | 189 | 189 |
| `nav_papanoel` | 268 | 4 | 6 | 152 | 150 |
| `nav_elfo` | 118 | 1 | 0 | 91 | 89 |
| `nav_textil_mesa` | 84 | 0 | 0 | 10 | 10 |
| `nav_menaje` | 61 | 1 | 6 | 17 | 17 |
| `nav_belen` | 34 | 0 | 3 | 19 | 19 |
| `nav_iluminacion` | 31 | 0 | 0 | 15 | 15 |
| `nav_velas` | 26 | 0 | 0 | 3 | 3 |
| `nav_fin_de_ano` | 24 | 0 | 0 | 7 | 7 |
| **Total** | **1.599** | **241** | **135** | **886** | **879** |

Lectura: **Reyes Magos es la línea comercialmente más viva** (164 uds en nov-dic 2025 y 75 en 2026: el **68 %** de las uds núcleo de nov-dic 2025), lo que empuja la campaña a **enero**, fuera del corte del 16-12 del brief. La decoración y el envoltorio aportan volumen de catálogo pero casi ninguna venta. Hay además **44 ASIN con motivos catalanes** (*Caga Tió*, *Bon Nadal*, *Tió de Nadal*): nicho local real, no confundir con error de segmentación.

### 2.2 Adyacente — 129 SKU / 118 ASIN operables

| Categoría | ASIN | Uds N-D 2025 | Uds 2026 |
|---|---:|---:|---:|
| `ady_menaje` | 52 | 28 | 113 |
| `ady_textil_mesa` | 29 | 67 | 143 |
| `ady_iluminacion` | 13 | 9 | 35 |
| `ady_velas` | 11 | 3 | 16 |
| `ady_envoltorio` | 10 | 0 | 22 |
| `ady_ocio` | 2 | 1 | 55 |
| `ady_mesa` | 1 | 0 | 1 |
| **Total** | **118** | **108** | **385** |

Los adyacentes venden **más que el núcleo** en la ventana 2026 (385 vs 135 uds) y casi lo mismo en navidades (108 vs 241). Son los que hoy sostienen la operación: manteles individuales, salvamanteles, bandejas y el *Bingo 90*.

---

## 3. Tiers

| Tier | Criterio (precedencia) | Núcleo | Adyacente | Total |
|---|---|---:|---:|---:|
| **A** | stock ≥5 **y** margen >0 **y** ventas 2025-ND o 2026 | 2 | 8 | **10** |
| **B** | stock ≥5 **y** margen >0 **y** sin ventas | 0 | 0 | **0** |
| **C** | stock < 5 (no se puede anunciar; reponer o retirar) | 713 | 8 | **721** |
| **D** | stock ≥5 **y** (margen ≤0 **o** sin `feesTotal` en `ads:margins`) | 884 | 102 | **986** |

La precedencia es deliberada: **el stock manda** (no se anuncia lo que no se puede enviar), después el coste, después la demanda. Por eso un producto sin coste y sin stock cae en C, no en D: la acción inmediata es stock, no coste.

**`B = 0` no es un error:** ningún producto con stock y margen calculable está a cero ventas. Y `D = 986` **no es un veredicto económico**: los 986 son *sin datos de fees* (`ads:margins`), no *no rentables*. Ver §5.

**Pre-A (los que se convertirían en A al cargar fees):** **56 ASIN núcleo** con stock ≥5, ventas demostradas y **techo de margen positivo** (`precio/1,21 − coste > 0`). Ahí está el plan real; hoy no se pueden declarar A porque falta `feesTotal`.

---

## 4. Los 30 mejores

Selección: **los 10 ASIN de tier A + los 20 con más demanda demostrada del resto**. (El CSV va ordenado por potencial, como pide el brief; esta tabla prioriza además la demanda para que se vean los que hoy están apagados.)

**Solo 15 ASIN del inventario tienen margen completo** (10 están en esta tabla), así que la columna mezcla: cifra en negrita = margen real (`ads:margins`); `s/c (techo X)` = sin `feesTotal`, con coste de compra conocido y techo de margen `precio/1,21 − coste`; sin techo = sin coste conocido.

`Stock` = FBA real si existe; si no, `quantity` FBM del catálogo. El asterisco **`*` marca los 99 por defecto** (no verificado).

| # | SKU | ASIN | Producto | Cat | Precio | Stock | Uds N-D 25 | Uds 26 | Margen | BEA | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 21821148CLMFBA | B0D47SWXGT | Buzón Decorativo para Carta Reyes Magos de Navidad, Decorac… | reyes | 42,00 | 99* | 11 | 1 | **12,12** | 28,9% | A |
| 2 | 284533CLMFBA | B07THDFDM8 | Salvamantel Mimbre Redondo 20 cm / Mantel Individual / Resi… | textil_mesa | 9,99 | 99* | 32 | 26 | **3,39** | 37,7% | A |
| 3 | 305441CLMFBA | B09X8GRD8N | Salvamantel Cerámica Madera Panot Barcelona Gris 20 cm | textil_mesa | 19,99 | 99* | 10 | 10 | **5,60** | 28,0% | A |
| 4 | 305439CLMFBA | B09X8GT12M | Salvamantel Cerámica Madera Flores Naranjas Diseño Rústico … | textil_mesa | 18,00 | 99* | 1 | 1 | **5,96** | 33,1% | A |
| 5 | 40973MDFBA | B0FX2ZVG3F | Bingo 90 Profesional: Juego de Mesa 21x21x21cm, Tablero Met… | ocio | 28,50 | 45 | 1 | 54 | **5,23** | 19,4% | A |
| 6 | 284526CLMFBA | B0F1TCTRGM | Mantel Individual 30x30cm Alga Trenzada - Salvamanteles - P… | textil_mesa | 12,99 | 99* | 1 | 24 | **2,81** | 21,6% | A |
| 7 | 308642CLMFBA | B0DLBQQFTP | Bandeja de Cocina de Metal 40x28 cm Panot Barcelona | menaje | 15,95 | 99* | 1 | 1 | **1,92** | 15,0% | A |
| 8 | 27368SGFBA | B0BNXYXYBH | Figura Decorativa Arcángel San Gabriel, Resina, 32 cm, Esta… | belen | 95,50 | 43 | 0 | 2 | **18,29** | 19,1% | A |
| 9 | 27585SGRGFBA | B0CC3GK4C9 | Salvamantel de Cerámica Redondo Diseño Hidraulico Azul, Mod… | textil_mesa | 12,85 | 156 | 0 | 1 | **2,67** | 20,8% | A |
| 10 | 293534DC | B09X1RKXC3 | Vaciabolsillos Cuadrado Mimbre 20x20 cm, Marron, Organizado… | menaje | 22,65 | 99* | 0 | 1 | **4,13** | 18,2% | A |
| 11 | 3041248CLM | B0D47T5M9B | Set de 2 Carta con Sobre para Escribir Lista Regalos Reyes … | reyes | 11,50 | 99* | 49 | 0 | s/c (techo 9,01) | — | D |
| 12 | 3041311CLMFBA | B0G5LFKWMC | Set de 2 Carta con Sobre para Escribir Lista Regalos Reyes … | reyes | 10,95 | 0 | 29 | 0 | s/c (techo 8,56) | — | C |
| 13 | 306355CLMFBA | B0D47RP6RJ | Felpudo Antideslizante Entrada Puerta de Casa Fibra de Coco… | decoracion | 23,89 | 0 | 25 | 0 | s/c (techo 15,79) | — | C |
| 14 | 2182970CLM | B08WR8PXHQ | Posavasos de Madera Juego 4 Unidades Panot Barcelona 10 cm,… | menaje | 15,75 | 99* | 17 | 7 | s/c (techo 10,32) | — | D |
| 15 | 21821146CLMFBA | B0D47TSWS7 | Set de x3 Adorno de Árbol Navidad Colgante Reyes Magos en E… | reyes | 18,45 | 0 | 14 | 0 | s/c (techo 12,28) | — | C |
| 16 | 306356CLM | B0D47R4ZQG | Felpudo Antideslizante Entrada Puerta de Casa Fibra de Coco… | decoracion | 21,25 | 99* | 11 | 7 | s/c (techo 13,01) | — | D |
| 17 | 306779CLM | B0DLBP843P | Par de Calcetines x2 Modelos Talla Unica 42-47 Modelo Reyes… | reyes | 15,75 | 99* | 11 | 4 | s/c (techo 10,12) | — | D |
| 18 | 2776797CLMFBA | B0BHF31B85 | Mug Taza Cerámica Reyes Magos 350ml – 3 Diseños Inspirados … | reyes | 19,99 | 0 | 10 | 0 | s/c (techo 14,52) | — | C |
| 19 | 309715CLM | B0D47VK81X | Set de 20 Servilletas de Papel para Fiesta Reyes Magos Navi… | reyes | 9,15 | 0 | 9 | 0 | s/c (techo 6,81) | — | C |
| 20 | 284525CLM | B0F1TGDSF4 | Mantel Individual 40x40 cm Alga Trenzada Resistente Ecológi… | textil_mesa | 19,90 | 99* | 6 | 8 | s/c (techo 14,20) | — | D |
| 21 | 306347CLMFBA | B0D47QCRVB | Felpudo Antideslizante Entrada Puerta de Casa Fibra de Coco… | reyes | 23,95 | 99* | 6 | 3 | s/c (techo 15,24) | — | D |
| 22 | 27593RGSG | B0BVMT4XSB | Salvamantel Cuadrado Diseño Hidraulico Colorido, Modelo Sur… | textil_mesa | 12,60 | 103 | 5 | 6 | s/c (techo 7,99) | — | D |
| 23 | 2182972CLMFBA | B08WRM13YL | Tapa Contador Panot Barcelona 45 cm, Cuadro Cubre Cuadro El… | iluminacion | 45,00 | 99* | 5 | 6 | s/c (techo 27,29) | — | D |
| 24 | 306328CLM | B0F1TDRRLP | Felpudo Antideslizante Bon Nadal 40x70 CM Entrada Puerta Ho… | decoracion | 21,25 | 99* | 5 | 1 | s/c (techo 13,01) | — | D |
| 25 | 2889132CLMFBA | B0BHF3GB6Q | Set de x3 Bolígrafo de Navidad, Escribir Carta a Reyes Mago… | reyes | 13,95 | 0 | 5 | 0 | s/c (techo 10,68) | — | C |
| 26 | 304352CLM | B0F1YMKWHM | Set de 3 Vasos de Cristal de Reyes Magos de Navidad, Decora… | reyes | 27,15 | 0 | 5 | 0 | s/c (techo 15,69) | — | C |
| 27 | 304197CLM | B0F1TW34CS | Set de 4 Cajas Planas Pequeñas para Embalaje Fácil de Regal… | envoltorio | 9,35 | 99* | 4 | 0 | s/c (techo 6,94) | — | D |
| 28 | 304198CLM | B0F1TXK28Z | Set de 4 Cajas Planas para Embalaje Fácil de Regalos Caga T… | envoltorio | 9,95 | 99* | 4 | 0 | s/c (techo 7,23) | — | D |
| 29 | 2889193CLM | B0D47QP72R | Set de Iman Nevera de Goma Pesebre de Belén de Navidad con … | reyes | 17,15 | 0 | 4 | 0 | s/c (techo 10,92) | — | C |
| 30 | 304153CLM | B0F1YKD7B3 | Set de 4 Sobres de Papel Craft Marrón para Embalaje Fácil d… | reyes | 7,75 | 0 | 4 | 0 | s/c (techo 5,61) | — | C |

**Aviso sobre el nº 8:** es una **estatua religiosa** que el listing etiqueta «Navidad… Belén». Está en el inventario porque el título reivindica la ocasión, pero comercialmente no es un producto navideño y no debe encabezar la campaña por su margen (18,29 €).

**Lo que dice la tabla:** **9 de los 30 están a cero de stock y 8 de ellos son de Reyes**; 12 de los 30 son de Reyes; 21 de 30 tienen stock ≥5 (casi todos por el `99` sin verificar). La demanda de la campaña pasada está intacta y el stock no: antes de tocar presupuestos de Ads hay que **reactivar y reponer**.

---

## 5. Economía unitaria (y por qué casi todo es D)

Fórmula aplicada (brief §2): `margen = precio/(1+IVA) − feesTotal − landedCost`; `BEA = margen / precio_con_IVA × 100`. IVA 21 % (`vatRate` del snapshot).

| Cobertura | ASIN | Comentario |
|---|---:|---|
| Margen completo (`ads:margins`) | **15** | 13 adyacentes + 2 núcleo |
| Coste de compra conocido, **sin `feesTotal`** (`costs:products`) | **1.359** | techo de margen calculable: `precio/1,21 − coste` |
| **Techo ≤ 0** (coste ≥ precio/1,21) | **4** | **no reponer, no anunciar nunca** |
| Sin coste ni techo | **358** | ni coste de compra |

Los 4 inviables probados (no dependen de fees):

| SKU | Precio | Coste | Techo margen | Producto |
|---|---:|---:|---:|---|
| 2915235CLM | 25,95 | 31,95 | **−10,50** | Set 2 Portavelas Farolito Dorado |
| 30512332CLM | 23,65 | 32,50 | **−12,95** | Manta Polar Doble Faz Rojo |
| 22212888CLM | 3,85 | 4,35 | **−1,17** | Colgante Bola Cristal con Flor |
| 2915287CLM | 4,85 | 4,48 | **−0,47** | Bola de Nieve Musical Papá Noel |

Los cuatro están además a stock 0: **no reponerlos aunque vuelva la demanda**.

Margen y BEA de referencia de los 15 calculables: margen entre 0,22 € y 18,29 €; BEA entre **1,3 % y 37,7 %**. Cualquier puja con ACoS objetivo 22 % solo tiene sentido por encima de ~25 % de BEA: eso deja fuera a los dos de BEA 1,3 % y 2,0 % (lámparas de lava y taza mapamundi).

---

## 6. Alertas de stock

**6.1 No hay inventario FBA en Navidad.** De 1.599 ASIN núcleo, **12 tienen SKU FBA creado y solo 1 tiene unidades (7 en total)**. Anunciar en Prime sin stock FBA = Buy Box perdida y ACoS quemado.

**6.2 `quantity = 99` no es stock.** 855 ASIN núcleo (53 %) declaran exactamente 99 unidades en FBM. Ese valor aparece en **6.769 listings** del catálogo y es el tope por defecto de la plantilla, no inventario contado. Los tiers A/C de esos ASIN dependen de un dato sin verificar: **confirmar stock físico antes de subir presupuesto**.

**6.3 La demanda de 2025 está apagada.** Los **19 ASIN núcleo que vendieron en nov-dic 2025 y hoy no pueden vender** (todos `Inactive`) suman **169 uds, el 70 % del total nov-dic 2025**:

| SKU | Uds N-D 25 | Estado | Stock | Techo margen | Producto |
|---|---:|---|---:|---:|---|
| 3041248CLMFBA | 49 | Inactive | 99* | 8,56 | Set 2 Cartas + Sobre Reyes |
| 3041311CLMFBA | 29 | Inactive | 0 | 8,56 | Set 2 Cartas + Sobre Reyes |
| 306355CLMFBA | 25 | Inactive | 0 | 15,79 | Felpudo Puerta Navidad |
| 21821146CLMFBA | 14 | Inactive | 0 | 12,28 | Set 3 Adornos Árbol Reyes |
| 2776797CLMFBA | 10 | Inactive | 0 | 14,52 | Mug Reyes Magos 350 ml |
| 309715CLM | 9 | Inactive | 0 | 6,81 | Servilletas Papel Fiesta |
| 306347CLMFBA | 6 | Inactive | 99* | 15,24 | Felpudo Puerta Navidad |
| 2889132CLMFBA | 5 | Inactive | 0 | 10,68 | Set 3 Bolígrafos Navidad |
| 304352CLM | 5 | Inactive | 0 | 15,69 | Set 3 Vasos Cristal Reyes |
| 2889193CLM | 4 | Inactive | 0 | 10,92 | Set Imán Nevera Pesebre |
| 304153CLM | 4 | Inactive | 0 | 5,61 | Set 4 Sobres Papel Craft |

(los 8 restantes están en el CSV como `tier=C`, con `notas` «sin stock FBA ni FBM declarado»; de los 19, solo 2 declaran 99 FBM: `3041248CLMFBA` y `306347CLMFBA`)

**6.4 Desequilibrio por ocasión.** 296 ASIN son de Reyes (164 uds en nov-dic 2025 y 75 en la ventana 2026), pero el corte de campaña es **16-12-2026**: Reyes se juega del 26-12 al 05-01. Si el plan de Ads termina el 16-12, se abandona la línea que más vende.

**6.5 Devoluciones.** Solo 10 SKU tienen ≥10 uds vendidas en la ventana 2026 (mínimo para calcular tasa). Media 3,7 %; máximo **19,2 %** en `284533CLMFBA` (salvamantel mimbre) y 10,0 % en `305441CLMFBA`. Muestra demasiado pequeña para conclusiones: el resto es `n/d`.

---

## 7. ASIN duplicados FBA/FBM (29 casos)

El patrón del catálogo es un SKU FBM (base) y otro FBA (sufijo `FBA`) **sobre el mismo ASIN**, ambos listados. Ejemplos verificados:

| ASIN | SKU FBM | SKU FBA | Nota |
|---|---|---|---|
| B0D47SWXGT | 21821148CLM | 21821148CLMFBA + 21421148CLMFBA | 3 SKU sobre un ASIN |
| B07THDFDM8 | 284533CLM | 284533CLMFBA | FBA con 14 uds |
| B09X8GRD8N | 305441CLM | 305441CLMFBA | FBA con 6 uds |
| B09X8GT12M | 305439CLM | 305439CLMFBA | FBA con 2 uds |

En el CSV se emite **una fila por ASIN**: `sku` es el SKU de referencia: el que tiene margen calculado en `ads:margins` (para que precio y margen sean del mismo SKU); si no lo hay, el FBA con stock; si no, la oferta con stock declarado. `notas` lista todos los hermanos con su canal y su stock. Consecuencia práctica: **29 de los 1.717 ASIN tienen dos o tres ofertas propias compitiendo en la misma ficha**; conviene decidir cuál se anuncia y pausar la otra para no duplicar el gasto.

---

## 8. Qué no se pudo verificar

1. **Fees por SKU (el bloqueo principal).** `ads:margins` solo tiene 168 SKU en total y **15 del inventario navideño**. Sin `feesTotal` no hay margen ni BEA reales: 982 de los 986 tier D lo son por falta de dato, no por economía. Ruta: cargar costes+fees de los **56 ASIN pre-A** (§3) y recalcular.
2. **Stock FBM.** El catálogo es un listing report, no un inventario: los 855 ASIN con `99` no tienen stock confirmado. `inventario_fba.csv` no cubre ofertas FBM.
3. **Ventas 2026 completas.** No existe fichero 2026 anterior al 26-jul; `uds_es_2026` es en realidad **26-jul → 08-nov-2026** (unión deduplicada de `ventas_2026.csv` y el 90 d: 2.331 líneas únicas, 2.646 uds ES). No comparable con el año 2025 completo.
4. **Antigüedad del catálogo.** `catalogo_completo.csv` es del **2026-09-28**: precios, estados y `quantity` pueden haber cambiado en 6 semanas.
5. **Competencia.** 26 ASIN en `otros_vendedores_ES_2026-11-05.csv`, **0 coincidencias** con el inventario. No se puede afirmar nada de Buy Box o precio de terceros en Navidad.
6. **Devoluciones.** El fichero cubre **01-09 → 06-11-2026** (100 líneas). No hay devoluciones de la campaña de Navidad 2025: la tasa de diciembre es desconocida.
7. **Rentabilidad histórica de la campaña 2025.** Sin datos de Ads de nov-dic 2025 en los snapshots: no se puede decir si la Navidad pasada fue rentable.
8. **`costs:products`** es un volcado Sellerboard sin campo de marketplace poblado; se asume coste ES (97 % de los SKU del catálogo ES). Puede haber coste de otro mercado.

---

## 9. Notas de calidad del CSV

- Una fila por **ASIN** (1.717). Los 1.750 SKU aparecen en `sku` + `notas`.
- `stock_fba` = unidades FBA reales (0 si la oferta es FBM). El stock FBM declarado va en `notas`; `99` se marca «tope/por defecto, no verificado».
- `margen_unitario` = `sin coste` cuando el SKU no está en `ads:margins` (regla del brief), aunque se conozca el coste de compra: en ese caso `notas` da coste y techo de margen.
- `break_even_acos` = `n/d` cuando no hay margen; `dev_rate` = `n/d` con <10 uds vendidas en la ventana 2026.
- En **7 ASIN** el snapshot `ads:margins` se calculó a un precio distinto del precio de catálogo vigente; `notas` lo dice (`margen calculado a precio X (catálogo Y)`) y el margen mostrado corresponde a ese precio, no al de la columna `precio_es`.
- `precio_es` vacío en 12 ASIN `Incomplete` (sin precio publicado).
- Orden del fichero: **potencial (`uds nov-dic 2025 × margen`) descendente**; después uds nov-dic 2025, uds 2026, stock y tier. Los ASIN sin margen calculable quedan con potencial 0 y se ordenan entre sí por demanda.

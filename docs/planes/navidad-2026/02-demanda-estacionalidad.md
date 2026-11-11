# 02 · Demanda y estacionalidad Navidad / Reyes 2026 — Amazon.es

**Agente 2** · corte de datos **2026-11-08** · solo lectura (no se ha escrito nada en Amazon) · entregables: este documento y `02-demanda-estacionalidad.csv`.

---

## 0. Resumen ejecutivo

- **Estacionalidad real 2025** (`ventas_2025.csv`, Amazon.es, sin cancelados, 7.443 líneas / 8.417 uds): media ene–oct **661 uds/mes**, noviembre **772** → índice **1,17×**, diciembre **1.035** → índice **1,57×**. El uplift de diciembre sobre la media es **+57 %**.
- **La semana pico de 2025 fue S50 (8–14 dic) con 253 uds**, seguida de S49 (1–7 dic, 215) y S51 (15–21 dic, 266 en 7 días). El 22–28 dic cae a 224 y el 29–31 a 77: **el negocio se cierra el 21 de diciembre**, no el 24.
- **Ritmo 2026**: 766 uds en los últimos 28 días (2026-10-12 → 2026-11-08) = **27,4 uds/día**, frente a 22,3 uds/día en la misma ventana de 2025 → **+23 % interanual** (mismo periodo, misma fuente).
- **Proyección 2026-11-09 → 2026-12-16: ≈1.286 uds** (método de ratio estacional, §4), es decir **+24 %** sobre lo que se vendería manteniendo el ritmo actual de 27,4 uds/día durante 38 días.
- **El problema no es la demanda, es el catálogo**: de los **40 SKUs que más vendieron en nov–dic 2025**, **30 están `Inactive`** hoy en `catalogo_completo.csv` y **23 no han vendido ni una unidad en los últimos 28 días**. Los ganadores de la Navidad pasada están apagados.
- **Cobertura de stock**: solo **141 SKUs** tienen stock FBA > 0 (`inventario_fba.csv`, 727 uds en total). **235 SKUs (771 uds proyectadas, 60 % del total)** no tienen registro de stock FBA: son FBM o paneuropeos → cobertura **no calculable**.
- **Precio**: en el Top 40 el precio actual está de media **+9,8 %** por encima del precio real de venta de dic-2025 (ponderado por unidades). Los 8 SKUs con mayor subida **vendieron 0 uds en los últimos 28 días**. Señal de elasticidad, no prueba causal.

---

## 1. Fuentes, ventanas y convenciones

| Dato | Fichero / snapshot | Ventana | Filas usadas |
|---|---|---|---|
| Pedidos 2025 | `/Users/christianvidalwolf/AMAZON AWS SP-API/ventas_2025.csv` | 2025-01-01 → 2025-12-31 | 7.443 líneas ES no canceladas |
| Pedidos 2026 | `ventas_2026.csv` | 2026-09-16 → 2026-11-08 | 1.094 líneas ES no canceladas |
| Ventana 90 d | `ventas_90d_2026-07-26_2026-10-25.csv` | 2026-07-26 → 2026-10-25 | 1.956 líneas ES (solo contraste) |
| Catálogo | `catalogo_completo.csv` | listing report ES | 31.604 filas / 12.613 `Active` |
| Stock FBA | `inventario_fba.csv` | snapshot | 3.967 SKUs, 220 con stock > 0 (727 uds) |
| Márgenes | `ads:margins:762549976728574` (Supabase) | generado 2026-11-08T11:17Z | 168 SKUs |
| Contexto stock/BuyBox | `ads:context:762549976728574` | 2026-11-08T11:34Z | 168 SKUs |
| Search terms | `ads:report:searchTerms:762549976728574` | 2026-10-07 → 2026-11-05 | 1.800 filas |
| Harvest / negativas | `advertising:keywords:harvest` | 2026-10-07 → 2026-11-05 | harvest vacío, 4 negativas propuestas |

**Convención numérica**: el CSV usa **punto decimal** (brief §3). Este documento, por legibilidad en español, usa **coma decimal y punto de millares**.

**Filtros aplicados**: `sales-channel == Amazon.es`, `order-status != Cancelled`, `quantity > 0`. Unidades = suma de `quantity` (no número de pedidos). Para pasar de pedidos a unidades: dic-2025 son 1.015 pedidos y 1.035 unidades.

**Precio**: `item-price` es el total de la línea **con IVA** (coherente con `price` de `ads:margins`, ambos brutos); el precio unitario neto es `(item-price − item-promotion-discount) / quantity`. En **diciembre 2025 no hubo ni una unidad vendida con descuento de ítem** (0 de 1.035 uds; en todo 2025 solo el 4,6 % de las unidades llevó promo), así que el precio de venta real de dic-2025 **es el precio de tarifa**: cualquier diferencia con el precio actual es una subida/cambio de tarifa, no un descuento retirado.

---

## 2. Estacionalidad real 2025

### 2.1 Curva mensual (Amazon.es, unidades)

| Mes | Uds | Índice vs media ene–oct |
|---|---:|---:|
| 2025-01 | 645 | 0,98 |
| 2025-02 | 622 | 0,94 |
| 2025-03 | 681 | 1,03 |
| 2025-04 | 717 | 1,08 |
| 2025-05 | 683 | 1,03 |
| 2025-06 | 557 | 0,84 |
| 2025-07 | 615 | 0,93 |
| 2025-08 | 687 | 1,04 |
| 2025-09 | 750 | 1,13 |
| 2025-10 | 653 | 0,99 |
| 2025-11 | 772 | **1,17** |
| 2025-12 | 1035 | **1,57** |
| **Media ene–oct** | **661** | 1,00 |

Lectura: el año es **plano** (557–750 uds/mes, sin tendencia) y el pico es **exclusivamente dic (1,57×)** más un noviembre casi normal (1,17×). No hay pico de Black Friday comparable al de diciembre: el 11-nov-2025 sí aparece como día suelto fuerte (**55 uds**, el segundo día más alto del año, `ventas_2025.csv`).

### 2.2 Patrón semanal intra-diciembre 2025

| Semana ISO | Fechas | Uds | % del mes |
|---|---|---:|---:|
| S49 | 1–7 dic | 215 | 21 % |
| S50 | 8–14 dic | 253 | 24 % |
| S51 | 15–21 dic | 266 | 26 % |
| S52 | 22–28 dic | 224 | 22 % |
| S1 | 29–31 dic | 77 | 7 % |

Días sueltos más altos de dic-2025: **1 dic (49)**, **8 dic (44)**, 21 dic (43), 18 dic (42), 14 dic (42), 23 dic (39). El 1 y el 8 de diciembre de 2025 cayeron en lunes (Cyber Monday y puente de la Constitución): el patrón mezcla **campaña** y **fin de semana**, no solo cuenta atrás navideña.

Consecuencia operativa: entre el 1 y el 9 de diciembre se venden **293 uds (28 % del mes)**. Lo que no esté activo y con stock el 10 de diciembre llega tarde a ese 28 % y a la semana pico; la ventana útil termina el 21.

### 2.3 Familias navideñas detectables por nombre

Detección por regex sobre `product-name` (normalizado sin acentos). Las familias **se solapan** (un "adorno de árbol de Navidad" cuenta en `navidad`, en `bolas/árbol` y en `adorno`).

| Familia | SKUs | Activos hoy | Nov-25 | Dic-25 | Media ene–oct | Índice dic | Uds 28 d 2026 | Proy. 2026 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| navidad (nombre) | 76 | 54 | 77 | 145 | 4,3 | 33,72 | 90 | 161,8 |
| reyes magos | 45 | 29 | 51 | 113 | 2,4 | 47,08 | 53 | 95,3 |
| nadal / olentzero / nochebuena | 15 | 14 | 12 | 11 | 0,3 | 36,67 | 35 | 62,9 |
| belén / pesebre | 3 | 2 | 4 | 0 | 0,2 | n/d | 0 | 0,0 |
| papel de regalo | 11 | 10 | 1 | 2 | 0,4 | 5,00 | 9 | 16,2 |
| bolas / árbol de navidad | 6 | 4 | 5 | 12 | 0,8 | 15,00 | 12 | 21,6 |
| calcetín | 9 | 7 | 14 | 12 | 0,1 | 120,00 | 5 | 9,0 |
| santa / papá noel | 6 | 5 | 1 | 3 | 0,0 | n/d | 6 | 10,8 |
| adorno (sin contexto navideño) | 89 | 56 | 20 | 39 | 42,6 | 0,92 | 54 | 89,8 |
| contexto regalo | 174 | 118 | 142 | 174 | 83,5 | 2,08 | 78 | 126,2 |

**El conjunto navideño estricto** (navidad/navideñ + reyes/magos + nadal/olentzero + belén + calcetín + papel de regalo + bolas/árbol): **102 SKUs, 75 activos, 93 uds en nov-25 y 163 en dic-25**, con una base de solo 4,6 uds/mes → índice dic **35×**. En 2026 ya lleva **120 uds en 28 días** y se le proyectan **216 uds** hasta el 16-dic.

> **Aviso de muestra pequeña.** Los índices de familia (35×, 47×, 120×) se calculan sobre bases de 0,1–4,6 uds/mes. Un índice de 120× significa "vendía 0,1 al mes y en diciembre vendió 12", no un patrón robusto. Solo son utilizables como **dirección** (estos productos son casi exclusivamente navideños), nunca como factor de multiplicación aplicado unidad a unidad.

El "adorno genérico" (sin contexto navideño) tiene índice **0,92**: confirma que **"adorno" a secas no es Navidad** — son adornos de pared, lagartos, etc. Cualquier plan que meta adornos genéricos en la campaña navideña está sobre-invirtiendo.

---

## 3. Velocidad actual 2026

- Base: **766 uds / 28 días** (2026-10-12 → 2026-11-08) = **27,4 uds/día** agregadas, sobre 1.094 líneas ES (`ventas_2026.csv`).
- Misma ventana de 2025 (2025-10-12 → 2025-11-08): **624 uds / 28 d = 22,3 uds/día**. Crecimiento interanual de la ventana: **+23 %**.
- **Tendencia reciente**: los 14 días finales (26-oct → 8-nov) hacen **401 uds** frente a **365** en los 14 anteriores (12-oct → 25-oct) = **+9,9 %**. La serie mensual es irregular, no una rampa limpia: 25,9 uds/día en la segunda mitad de septiembre, 21,4 uds/día en octubre completo, 28,5 uds/día en los 8 primeros días de noviembre (todo `ventas_2026.csv`).
- Ventana de contraste 90 d (`ventas_90d_2026-07-26_2026-10-25.csv`): 2.217 uds ES en 92 días = 24,1 uds/día. Coherente con la velocidad actual; no se usa para la proyección para no solapar ventanas.

---

## 4. Proyección 2026-11-09 → 2026-12-16

### 4.1 Método (ratio estacional, no "media × índice")

Para cada SKU:

```
ratio_sku   = uds_2025(2025-11-09 .. 2025-12-16) / uds_2025(2025-10-12 .. 2025-11-08)
proyeccion  = (uds_2026_ult28d / 28) × 28 × ratio_sku
            = uds_2026_ult28d × ratio_sku
```

Es decir: **se traslada la forma de la temporada 2025 a la velocidad que el SKU tiene hoy**, en lugar de aplicar el índice dic/media anual. Motivos:

1. La velocidad de 2026 (oct–nov) **ya contiene parte del impulso estacional**; usar el índice contra la media anual lo contaría dos veces (ese método da 1.831 uds, un 42 % más: está sobreestimado).
2. El ratio entre dos ventanas contiguas del mismo año **cancela el nivel** del SKU (popularidad, precio, surtido) y deja solo la forma estacional.
3. Ratio de cartera 2025 = **1,80** (1.122 uds en la ventana objetivo / 624 uds en la ventana base). Se aplica a los SKUs sin historia suficiente (`< 3 uds` en la ventana base 2025), que son **370 de los 395 SKUs con proyección > 0,5 uds**.
4. El ratio por SKU se **trunca a 12×** para evitar proyecciones absurdas. Con los datos actuales **ningún SKU llega al tope** (el máximo es 11,3×), así que el truncado no altera ninguna cifra; queda como salvaguarda.

**Resultado: ≈1.286 uds** entre el 9-nov y el 16-dic de 2026 (38 días), es decir **33,8 uds/día** de media en la ventana.

### 4.2 Calendario semanal esperado (S46–S51)

Reparto de la proyección según la forma diaria real de 2025 en la misma ventana:

| Semana | Fechas 2026 | Uds 2025 equiv. | % | Proyección 2026 |
|---|---|---:|---:|---:|
| S46 | 9–15 nov | 170 | 15 % | **195** |
| S47 | 16–22 nov | 147 | 13 % | **168** |
| S48 | 23–29 nov | 226 | 20 % | **259** |
| S49 | 30 nov – 6 dic | 218 | 19 % | **250** |
| S50 | 7–13 dic | 244 | 22 % | **280** |
| S51 | 14–16 dic | 117 | 10 % | **134** |
| | **Total** | **1.122** | 100 % | **1286** |

Puntos de decisión: **S48 (Black Friday, 23–29 nov)** y **S50 (7–13 dic)** son las dos semanas grandes; **S49 arranca el 30-nov**, que es cuando el CPA suele subir. Si un SKU no está activo y con stock el 23-nov, se juega el 71 % de la ventana (S48–S51).

### 4.3 Límites del método (leer antes de usar las cifras)

- **2026 puede no repetir 2025.** El ratio asume que la *forma* de la temporada se repite; si el surtido cambió (30 de los 40 mejores SKUs de 2025 están inactivos), el ratio histórico de esos SKUs **no es aplicable** y se sustituye por el de cartera. Un SKU nuevo sin historia 2025 recibe el ratio de cartera aunque su producto no sea navideño.
- **Alineación por fecha, no por día de la semana.** 2025-11-09 fue domingo y 2026-11-09 es lunes. La forma semanal (domingo fuerte, etc.) queda desfasada 1 día. Sobre totales de 6 semanas el efecto es pequeño; sobre una semana suelta puede mover ±5 %.
- **La ventana base es de 28 días**, elegida por disponibilidad del fichero, no por optimalidad. Con 28 días un SKU con 3 uds tiene una velocidad estimada con mucha varianza (para 3 eventos, el IC95 de Poisson va de ~0,6 a ~8,8, es decir el triple de ancho que la estimación). Los SKUs con `uds_ult28d_2026 ≤ 3` deben leerse como "orden de magnitud", no como previsión.
- **No hay corrección por precio, Ads ni disponibilidad.** La proyección es demanda *observada* a precio actual y con el nivel de Ads actual. Si el plan sube pujas o baja precios (§6), la cifra se queda corta; si se queda sin stock, se queda larga.
- **La Navidad de 2025 no tuvo promociones** (0 uds con descuento en dic). Si en 2026 se hace BF o cupones, el ratio 2025 subestima el efecto promoción.
- **Reyes 2026 (5–6 ene) queda fuera de la ventana** del encargo (corte 16-dic). En 2025 los días 29–31 dic hicieron 77 uds más allá del corte del 16-dic; hay una cola de Reyes real que este plan no cubre.

---

## 5. Top 20 por unidades nov–dic 2025 (índice y margen)

| # | SKU | Producto | Nov-25 | Dic-25 | Media/mes | Índice dic | Uds 28 d 2026 | Margen € | Estado catálogo |
|---:|---|---|---:|---:|---:|---:|---:|---:|---|
| 1 | `27394SGFBA` | ROCKING GIFTS Taza Mug Té Tisana 330ML con Tapa y Filtro I | 14 | 40 | 4,2 | 9,5 | 0 | n/d | Inactive |
| 2 | `253253CLMFBA` | Home Gadgets Azucarero Cocina con Tapa Original Acrilico c | 16 | 30 | 16,6 | 1,8 | 0 | n/d | Inactive |
| 3 | `3041248CLMFBA` | Set de 2 Carta con Sobre para Escribir Lista Regalos Reyes | 20 | 23 | 0,0 | n/d | 0 | n/d | Inactive |
| 4 | `40071MDFBA` | Madelcar Tapete Poker 50x50 cm | 30 | 0 | 0,0 | n/d | 0 | n/d | Inactive |
| 5 | `284533CLMFBA` | ROCKING GIFTS Salvamantel Mimbre Redondo 20 cm / Mantel In | 17 | 13 | 9,2 | 1,4 | 10 | 3,39 | Active |
| 6 | `3041311DCFBA` | Set de 2 Carta con Sobre para Escribir Lista Regalos Reyes | 0 | 29 | 0,0 | n/d | 0 | n/d | Inactive |
| 7 | `21821167CLMFBA` | ROCKING GIFTS Vaciabolsillos Bandeja Rectangular Hojas 30x | 15 | 12 | 9,3 | 1,3 | 0 | n/d | Inactive |
| 8 | `255013CLMFBA` | Globo Terráqueo Vintage 12,5 cm diametro: Explora el Mundo | 5 | 15 | 3,0 | 5,0 | 2 | n/d | Inactive |
| 9 | `2574106CLMFBA` | ROCKING GIFTS Juego de Baño Cerámica Verde Agua (2 Piezas) | 8 | 8 | 3,0 | 2,7 | 0 | n/d | Inactive |
| 10 | `253256CLMFBA` | Deco Line Salero Acrilico 10 cm | 7 | 9 | 9,3 | 1,0 | 2 | 4,05 | Active |
| 11 | `2827192CLMFBA` | Vidal Regalos Neceser Viaje Estuche Algodon y Poliester Pa | 12 | 3 | 0,9 | 3,3 | 3 | n/d | Active |
| 12 | `288448CLMFBA` | ROCKING GIFTS Bandeja vaciabolsillos Cuadrada PANOT Gris C | 5 | 10 | 1,8 | 5,6 | 0 | n/d | Inactive |
| 13 | `22212803CLMFBA` | Revistero de Polipiel Plegable Marrón - Cesta con Asas de  | 5 | 10 | 3,6 | 2,8 | 1 | n/d | Inactive |
| 14 | `2182970CLMFBA` | ROCKING GIFTS Posavasos de Madera Juego 4 Unidades Panot B | 7 | 8 | 1,9 | 4,2 | 3 | 4,87 | Inactive |
| 15 | `2546175CLMFBA` | ROCKING GIFTS Estropajero de Ceramica con Estropajo 14 cm | 11 | 3 | 1,9 | 1,6 | 0 | n/d | Inactive |
| 16 | `308653CLMFBA` | ROCKING GIFTS Caja Costurero Metal Cuadrado Costura 17x17  | 6 | 8 | 1,2 | 6,7 | 3 | 5,66 | Active |
| 17 | `2776759CLMFBA` | ROCKING GIFTS Mug Taza Cerámica 350ML Panot Barcelona Gris | 2 | 12 | 3,7 | 3,2 | 2 | 3,30 | Inactive |
| 18 | `21821146CLM` | Set de x3 Adorno de Árbol Navidad Colgante Reyes Magos en  | 5 | 9 | 0,8 | 11,2 | 0 | n/d | Inactive |
| 19 | `41647RGMDFBA` | ROCKING GIFTS Cubilete de Cuero con Forro de Fieltro y 5 D | 6 | 8 | 5,7 | 1,4 | 1 | n/d | Inactive |
| 20 | `2786183CLMFBA` | ROCKING GIFTS Organizador Tela Colgante Pared 4 Bolsillos  | 4 | 10 | 2,7 | 3,7 | 0 | n/d | Inactive |

El Top 40 acumula **679 uds nov–dic 2025** de las 1.807 del catálogo ES en esos dos meses (**38 %**). La concentración es alta: los 10 primeros hacen 311 uds.

**Los tres primeros del ranking están inactivos hoy**:

- `27394SGFBA` — Taza con caja de regalo, **54 uds nov–dic-25**, índice dic **9,5×**, `Inactive`, 0 uds en 28 d.
- `253253CLMFBA` — Azucarero con tapa, **46 uds**, índice 1,8×, `Inactive`, 0 uds en 28 d.
- `3041248CLMFBA` — Set de 2 cartas para los Reyes Magos, **43 uds**, **0 uds ene–oct 2025** (producto 100 % estacional), `Inactive`, 0 uds en 28 d.

**Matiz importante sobre `3041248CLMFBA` / `3041311DCFBA`**: son el mismo producto (set de 2 cartas para los Reyes Magos) bajo dos SKUs, ambas inactivas, pero existe la variante **`3041311DCIFBA` activa, con 23 uds en stock y 6 uds vendidas en 28 días**. Es decir: parte de la demanda no se ha perdido, se ha movido a otra variante. Antes de reactivar hay que decidir qué SKU es el canónico para no partir el stock ni el ranking.

Es el hallazgo central: **el catálogo que ganó la Navidad de 2025 está despublicado**, y con él se ha ido también la demanda de 2026. Reactivar + reponer esos SKUs es, con los datos disponibles, la acción de mayor retorno esperado de toda la operación (Agentes 1/3/4).

---

## 6. Dónde empujar: Top 20 por demanda proyectada 2026

Filtrado a `status = Active` y proyección ≥ 3 uds, ordenado por unidades proyectadas. `Nav` = familia navideña estricta.

| # | SKU | Producto | Uds 28 d | Proy. 9-nov→16-dic | Stock | Cobertura (d) | Margen € | Riesgo | Nav |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | `291146CLM` | Bandeja Planchar Mimbre Rectangular 70x50 cm Resiste | 13 | 23 | 3 | 5 | n/d | ALTO |  |
| 2 | `3041490DCI` | ROCKING GIFTS Tarjeta Felicitación Tió de Nadal x4 c | 11 | 20 | sin dato | — | n/d | SIN_DATO_STOCK | sí |
| 3 | `2430207CLM` | ROCKING GIFTS Escobillero WC Metal/Madera Tapa Natur | 10 | 18 | sin dato | — | n/d | SIN_DATO_STOCK |  |
| 4 | `2597375CLM` | Vidal Regalos Marco de Fotos 20 x 25 cm Portafotos M | 10 | 18 | sin dato | — | n/d | SIN_DATO_STOCK |  |
| 5 | `310787DCI` | Plaid Algodón Verde 130x170 cm Manta con Flecos / Ma | 7 | 13 | sin dato | — | n/d | SIN_DATO_STOCK |  |
| 6 | `306356CLM` | ROCKING GIFTS Felpudo Antideslizante Entrada Puerta  | 7 | 13 | sin dato | — | n/d | SIN_DATO_STOCK | sí |
| 7 | `21821250DCI` | Pinzas Reyes Magos x6 Madera Decorativas 5x6,5 cm | 7 | 13 | sin dato | — | n/d | SIN_DATO_STOCK | sí |
| 8 | `3041335CLM` | ROCKING GIFTS Juego De 2 Cartas Con Sobre Olentzero  | 7 | 13 | sin dato | — | n/d | SIN_DATO_STOCK | sí |
| 9 | `62207SG` | Termometro Galileo 44 cm | 6 | 11 | 0 | 0 | n/d | ROTURA_YA |  |
| 10 | `304194CLM` | Set de 4 Sobres Pequeños para Embalaje Fácil de Rega | 6 | 11 | sin dato | — | n/d | SIN_DATO_STOCK | sí |
| 11 | `2297147DCI` | Bandeja Melamina Navidad 40,5x28,7 cm / Bandeja de s | 6 | 11 | sin dato | — | n/d | SIN_DATO_STOCK | sí |
| 12 | `284533CLMFBA` | ROCKING GIFTS Salvamantel Mimbre Redondo 20 cm / Man | 10 | 9 | 13 | 54 | 3,39 | BAJO |  |
| 13 | `260244CLM` | ROCKING GIFTS Reloj Adhesivo Efecto Madera 60 cm | 5 | 9 | sin dato | — | n/d | SIN_DATO_STOCK |  |
| 14 | `23481727DCI` | Individual Plástico Rayas x3 120x50 cm / Set x3 de i | 5 | 9 | sin dato | — | n/d | SIN_DATO_STOCK |  |
| 15 | `2597714DCI` | ROCKING GIFTS Bola Adorno Navidad Caga Tió Plástico  | 5 | 9 | sin dato | — | n/d | SIN_DATO_STOCK | sí |
| 16 | `40202SGI` | Figura San Rafael Arcángel Resina 14 cm Decoración / | 5 | 9 | 2 | 8 | n/d | ALTO |  |
| 17 | `31263MD` | ROCKING GIFTS Caja 150 Filtros 9mm Aktiv White Eleph | 5 | 9 | sin dato | — | n/d | SIN_DATO_STOCK |  |
| 18 | `291950DCI` | Lámpara de Mesa Cerámica Rayas Negras 45 cm / Lámpar | 5 | 9 | sin dato | — | n/d | SIN_DATO_STOCK |  |
| 19 | `255012DCI` | Globo Terráqueo Decorativo Vintage Madera 25 cm / Bo | 5 | 9 | sin dato | — | n/d | SIN_DATO_STOCK |  |
| 20 | `34419SGI` | Tazas Bruja x4 Modelos Porcelana con Tapa 11,5 cm /  | 5 | 9 | sin dato | — | n/d | SIN_DATO_STOCK |  |

### 6.1 Top 10 a empujar (recomendación del Agente 2)

Dos bloques: primero los **navideños** (su demanda es casi toda de esta ventana), después los **regalo genérico** (aprovechan el pico pero no dependen de él). Dentro de cada bloque, por unidades proyectadas.

| # | SKU | Producto | Proy. | Stock / cobertura | Margen € | Acción propuesta |
|---:|---|---|---:|---|---:|---|
| 1 | `3041490DCI` | ROCKING GIFTS Tarjeta Felicitación Tió de Nada | 20 | sin dato | n/d | FBM sin dato de stock → confirmar capacidad de envío antes de subir pujas |
| 2 | `3041335CLM` | ROCKING GIFTS Juego De 2 Cartas Con Sobre Olen | 13 | sin dato | n/d | FBM sin dato; nicho Olentzero (País Vasco) con competencia casi nula |
| 3 | `21821250DCI` | Pinzas Reyes Magos x6 Madera Decorativas 5x6,5 | 13 | sin dato | n/d | FBM sin dato; regalo de bajo ticket, revisar precio y stock del proveedor |
| 4 | `2297147DCI` | Bandeja Melamina Navidad 40,5x28,7 cm / Bandej | 11 | sin dato | n/d | FBM sin dato; bandeja de servir, ticket medio y buen margen potencial |
| 5 | `3041311DCIFBA` | Carta para los Reyes Magos x2 con Sobre 21x29, | 11 | 23 uds / 81 d | n/d | **23 uds / 81 d de cobertura** → el único navideño ya listo para escalar |
| 6 | `2597714DCI` | ROCKING GIFTS Bola Adorno Navidad Caga Tió Plá | 9 | sin dato | n/d | FBM sin dato; adorno Caga Tió (Cataluña), producto de catálogo cultural |
| 7 | `291146CLM` | Bandeja Planchar Mimbre Rectangular 70x50 cm R | 23 | 3 uds / 5 d | n/d | **3 uds / 5 d de cobertura** → reponer es la palanca #1 del catálogo |
| 8 | `2597375CLM` | Vidal Regalos Marco de Fotos 20 x 25 cm Portaf | 18 | sin dato | n/d | FBM sin dato; marco de fotos, regalo clásico de ticket medio |
| 9 | `310787DCI` | Plaid Algodón Verde 130x170 cm Manta con Fleco | 13 | sin dato | n/d | FBM sin dato; manta 130×170, ticket alto y uso invernal |
| 10 | `284533CLMFBA` | ROCKING GIFTS Salvamantel Mimbre Redondo 20 cm | 9 | 13 uds / 54 d | 3,39 | **13 uds / 54 d** y margen conocido → el único con margen y stock verificados |

**Por qué estos y no los del §5**: los del §5 son los que *vendieron* en 2025; la mayoría están inactivos y sin stock, y reactivarlos no depende de este plan (Agentes 1/3/4). Los de esta tabla son los que **hoy tienen demanda observada y ficha activa**, es decir, donde el presupuesto de Ads de las próximas 5 semanas sí puede mover unidades.

> Aviso: **6 de los 10 no tienen stock verificable** (FBM). Invertir en Ads ahí sin confirmar capacidad de envío es el error más caro posible en diciembre: se paga el clic y se cancela el pedido.

---

## 7. Riesgo de rotura antes del 16-dic

Cobertura = `stock disponible / (proyección / 38 días)`. Un SKU con cobertura < 38 días **se queda sin stock dentro de la ventana** si la proyección se cumple.

| Riesgo | SKUs | Uds proyectadas | Significado |
|---|---:|---:|---|
| `ROTURA_YA` | 88 | 254 | stock FBA = 0 con demanda activa |
| `ALTO` (< 14 d) | 10 | 77 | se agota en menos de 2 semanas |
| `MEDIO` (14–38 d) | 17 | 49 | se agota dentro de la ventana |
| `BAJO` (> 38 d) | 48 | 133 | cubre toda la campaña |
| `SIN_DATO_STOCK` | 235 | 771 | FBM o sin registro FBA → **no verificable** |

### 7.1 Top 5 con riesgo real (por unidades proyectadas en riesgo)

1. **`62207SG`** — Termometro Galileo 44 cm · proy. **11 uds** · stock 0 (agotado) · cobertura 0,0 d · margen n/d.
2. **`2182970CLMFBA`** — ROCKING GIFTS Posavasos de Madera Juego 4 Unidades Panot B · proy. **8 uds** · stock 0 (agotado) · cobertura 0,0 d · 4,87 €.
3. **`2676107CLM`** — ROCKING GIFTS Salero de Cocina de Ceramica con Tapa de Mad · proy. **7 uds** · stock 0 (agotado) · cobertura 0,0 d · margen n/d.
4. **`291146CLM`** — Bandeja Planchar Mimbre Rectangular 70x50 cm Resistente Al · proy. **23 uds** · stock 3 uds · cobertura 4,9 d · margen n/d.
5. **`305442CLMFBA`** — ROCKING GIFTS Set de 4 Posavasos de cerámica Decorativos c · proy. **9 uds** · stock 2 uds · cobertura 8,4 d · 6,30 €.

**El riesgo agregado más serio no es la rotura puntual, es la falta de dato**: 235 SKUs con 771 uds proyectadas (**60 % de la demanda**) no tienen stock verificable en `inventario_fba.csv`. En los últimos 28 días, **662 de las 1.094 líneas ES son `Merchant`** (FBM): la mayoría del negocio se envía desde proveedor, y de eso no hay inventario que leer. Cualquier afirmación del tipo "hay stock suficiente" sobre esos SKUs es una invención.

---

## 8. Precio y elasticidad

Comparativa en el **Top 40** (precio de tarifa actual en `catalogo_completo.csv` vs precio unitario neto realmente cobrado en dic-2025, sin promos ese mes):

- **38 de 40** tienen precio actual comparable. Delta ponderado por unidades de dic-2025: **+9,8 %**.
- **10 SKUs subieron > 5 %**; **2 bajaron > 5 %**.
- De los 10 que subieron, **8 vendieron 0 uds en los últimos 28 días** y 8 están inactivos (los dos hechos van juntos: inactivo ⇒ 0 ventas, así que **no se pueden separar los efectos**). Los 5 mayores incrementos:

| SKU | Producto | Precio dic-25 | Precio actual | Δ | Uds 28 d 2026 | Estado |
|---|---|---:|---:|---:|---:|---|
| `2182105CLM` | ROCKING GIFTS Caja Limpiazapatos con Reposapié | 28,50 € | 198,05 € | +594,9 % | 0 | Inactive |
| `21821146CLM` | Set de x3 Adorno de Árbol Navidad Colgante Rey | 15,50 € | 19,37 € | +25,0 % | 0 | Inactive |
| `306355CLM` | ROCKING GIFTS Felpudo Antideslizante Entrada P | 20,91 € | 25,08 € | +19,9 % | 0 | Inactive |
| `253253CLMFBA` | Home Gadgets Azucarero Cocina con Tapa Origina | 12,93 € | 15,00 € | +16,0 % | 0 | Inactive |
| `40205MDFBA` | Fournier Baraja Poker Plástico Profesional EPT | 23,20 € | 26,00 € | +12,1 % | 0 | Inactive |

**Interpretación honesta**: la asociación es fuerte (subir precio → 0 ventas) pero **no es causal demostrable** — esos SKUs también están inactivos, que por sí solo explica el 0. Lo que sí se puede afirmar: **no hay ninguna evidencia de que la subida de precio haya funcionado**, y en 4 casos (`40071MDFBA` +36,9 %, `21821146CLM` +25,0 %, `306355CLM` +19,9 %, `40205MDFBA` +12,1 %) el producto estaba en el Top 40 de nov–dic 2025 y hoy vende cero.

**A qué precio volver** (recomendación, sujeto a validación de margen por el Agente 4):

- **Volver al precio de dic-2025** en los SKUs estacionales puros que se reactiven: `27394SGFBA` 16,00 → **14,55 €**; `253253CLMFBA` 15,00 → **12,93 €**; `3041248CLMFBA` ya está a 10,95 € (sin cambio); `21821146CLM` 19,37 → **15,50 €**; `40071MDFBA` 12,95 → **9,46 €**.
- **No tocar** los SKUs con margen ya ajustado y venta corriente (`284533CLMFBA` 9,99 € con 3,39 € de margen; `253256CLMFBA` 15,00 € con 4,05 €).
- **Corregir el dato, no el precio**: `2182105CLM` figura a **198,05 €** frente a 28,50 € de dic-2025 (+594 %). Es un error de catálogo, no una decisión de pricing; hay que arreglarlo antes de mirar cualquier métrica de ese SKU.
- Con ACoS objetivo 22 % (brief §1.7), el **break-even ACoS** de cada SKU necesita el margen unitario; `ads:margins` solo cubre **168 de los 1.421 SKUs** con venta en 2025. Para los 1.301 restantes **el margen no está disponible** y no se puede decidir puja con criterio: es la limitación de datos más importante de este plan.

---

## 9. Señales de búsqueda con temática navideña

Fuente: `ads:report:searchTerms:762549976728574`, ventana **2026-10-07 → 2026-11-05** (30 días). 1.800 filas totales; **67 con temática regalo/decoración** y **30 estrictamente navideñas/reyes**.

**Ninguna query navideña llega a 8 clics agregados.** El máximo es 2 clics. Por la regla del brief (§1.2) **no se puede concluir rendimiento, ni crear exactas, ni subir pujas** con esta evidencia: solo se permite un -5 % plano. La tabla es informativa, no una recomendación de puja.

| Query | Keyword origen | Clics | Impr. | Coste | Ventas 7 d | Pedidos |
|---|---|---:|---:|---:|---:|---:|
| buzon reyes magos | `close-match` | 2 | 37 | 0,34 € | 0,00 € | 0 |
| reyes magos | `close-match` | 2 | 36 | 0,54 € | 34,71 € | 1 |
| calendario adviento | `loose-match` | 1 | 234 | 0,26 € | 0,00 € | 0 |
| reyes magos | `sobre reyes magos` | 1 | 112 | 0,44 € | 0,00 € | 0 |
| navidad decoración | `close-match` | 1 | 24 | 0,27 € | 0,00 € | 0 |
| sobre reyes magos | `sobre reyes magos` | 1 | 22 | 0,45 € | 0,00 € | 0 |
| carta reyes magos | `carta reyes magos` | 1 | 20 | 0,15 € | 0,00 € | 0 |
| buzon navidad | `close-match` | 1 | 13 | 0,27 € | 0,00 € | 0 |
| cartas para reyes magos | `cartas reyes magos` | 1 | 13 | 0,18 € | 0,00 € | 0 |
| figura santa muerte | `loose-match` | 1 | 6 | 0,20 € | 0,00 € | 0 |
| carta para los reyes magos | `carta reyes magos` | 1 | 4 | 0,31 € | 0,00 € | 0 |
| calendario de adviento perfumes | `loose-match` | 1 | 3 | 0,26 € | 0,00 € | 0 |
| santa muerte | `loose-match` | 1 | 3 | 0,19 € | 0,00 € | 0 |
| tarjeta reyes magos | `sobre reyes magos` | 1 | 3 | 0,29 € | 0,00 € | 0 |
| buzon reyes magos | `substitutes` | 1 | 2 | 0,12 € | 0,00 € | 0 |

Lo señalable sin violar el umbral:

- **`calendario adviento` tiene 234 impresiones y 1 clic** (coste 0,26 €). Es el mayor desajuste impresiones/clic de toda la muestra navideña: o el anuncio no encaja con lo que busca la query, o el precio/la imagen no convence. Merece revisión de listing (Agente 1), no de puja.
- **`reyes magos` (close-match) es la única query navideña con venta: 2 clics, 34,71 € de ventas 7 d, 1 pedido.** Ticket alto para 2 clics → es una señal de intención fuerte, pero **con 2 clics no es evidencia**; hay que acumular ≥ 8 antes de actuación.
- El resto son **1 clic por query**, con coste 0,01–0,54 €. El bloque de "carta/cartas para los reyes magos" aparece **10 veces con keywords distintas** (`carta reyes`, `cartas reyes magos`, `sobre reyes magos`, `carta para los reyes`…) generando 1 clic cada una (10 clics en total): hay **canibalización de exactas** y el presupuesto se reparte. Sin 8 clics, la única acción admitida es consolidar la estructura (Agente 3), no pujar.
- `advertising:keywords:harvest` viene **vacío** (0 propuestas) y `negatives` tiene 4 propuestas y 1.701 términos con gasto y cero ventas (425,55 € de gasto sin venta). Es el estado real del snapshot del 2026-11-05; **cualquier afirmación sobre negativas existentes requiere el bulk file del día**, que no se ha usado aquí.

---

## 10. Límites del dato (resumen)

1. **Sin bulk file del día** no se puede afirmar qué ASIN hay en cada ad group, qué negativas existen ni presupuestos. Todo lo de §9 es histórico de informe, no estado de cuenta.
2. **Margen disponible solo para 168 SKUs** (`ads:margins`, 2026-11-08). Los 1.301 SKUs restantes con venta no tienen margen: no se puede calcular break-even ACoS ni rentabilidad por unidad.
3. **Stock solo de FBA ES** (`inventario_fba.csv`): 220 SKUs con stock > 0, 727 uds totales. El 60 % de la demanda proyectada es FBM/paneuropeo sin dato de inventario.
4. **Muestras pequeñas por todas partes**: el negocio ES hace ~27 uds/día repartidas en ~1.700 SKUs (0,016 uds/día/SKU). El SKU mediano vende **0,17 uds/mes** (mediana de los 1.421 SKUs con venta en 2025). Cualquier índice estacional por SKU con menos de ~12 uds/año es ruido.
5. **Diciembre 2025 = 1.035 uds**: base estadística suficiente para el agregado, insuficiente para desagregar por SKU con confianza.
6. **La estacionalidad medida es de 2025 y de un solo año.** No hay serie 2023–2024 en los ficheros del brief: no se puede distinguir "estacionalidad estructural" de "lo que pasó en 2025".
7. **Reyes (5–6 ene) no está en la ventana** del encargo; en 2025 los días 29–31 dic (ya fuera de este corte) hicieron 77 uds que no se proyectan aquí.

---

*Generado el 2026-11-08 por el Agente 2. Fichero de datos: `02-demanda-estacionalidad.csv` (844 filas, separador `;`, UTF-8).*

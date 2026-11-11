# 03 · Universo de keywords Navidad y Reyes · Amazon.es

**Cuenta:** perfil ES `762549976728574` · **Fecha de corte:** 2026-11-08 · **Ventana de rendimiento:** 2026-10-07 → 2026-11-05 (30 días, `ads:report:searchTerms:762549976728574`, snapshot actualizado 2026-11-08 11:08 UTC).
**Fichero de datos:** `03-keywords-competencia.csv` (129 filas = 123 keywords + 6 candidatas a negativa; separador `;`, UTF-8, decimales con punto).

---

## 0. Los cuatro hallazgos que condicionan todo el plan

1. **No hay muestra suficiente en ninguna keyword navideña.** La keyword navideña con más clics de la cuenta tiene **6 clics** (`sobre reyes magos`). Con el umbral de 8 clics del brief (§2), **ninguna puede subir de puja ni graduarse con confianza alta**: 32 filas quedan en `baja` y 97 en `sin_evidencia`, **cero en `alta`**. Todo lo que hay aquí es, o un ajuste mínimo (-5 %), o una puja de arranque.
2. **Solo hay un ASIN navideño realmente anunciable hoy.** `3041311DCIFBA` / **B0HKPFHF6F** ("Carta para los Reyes Magos x2 con Sobre", 10,95 €): 55 u FBA totales, **23 disponibles**, 32 reservadas, Buy Box propio, WOC 16,43 semanas (`ads:context` y `inventario_fba.csv`, 2026-11-08). Es el único ASIN navideño con stock FBA > 0 además de un felpudo con 7 u.
3. **22 keywords se marcan "no pujar", pero casi nunca por falta de stock.** El almacén propio (Stock Web 2026-11-08) tiene 99 u de papel de regalo, peluches, imanes y platos de Reyes, y 21 u del buzón; lo que falla es el **listing**: el catálogo del 24/09 los da por `Inactive` y no se puede verificar su estado actual sin listing report del día. Los ceros reales son pocos (belén 21821142 = 0, vasos 304352 = 0, servilletas 309715 = 0) y los "no existe producto" son cuatro (calendario de adviento, corona, pajes, espumillón). El histórico de 2025 confirma que estos productos **sí venden** (buzón: 11 u y 424 € en nov-dic 2025; carta+sobre: 43 u y 471 €): el bloqueo es operativo, no de demanda.
4. **El hueco más grande es "taza navidad".** Según Brand Analytics SQP de Amazon.es (diciembre 2025, dato real de marketplace): **50.270 búsquedas y 413 pedidos** en el mes. Nuestro ASIN de taza recibió **13 impresiones y 1 clic**. Es la única keyword del universo con demanda de mercado verificada a esa escala, y la cuenta está prácticamente ausente.

---

## 1. Metodología

### 1.1 Fuentes y qué aporta cada una

| Fuente | Fecha del dato | Uso | Etiqueta en el CSV |
|---|---|---|---|
| `ads:report:searchTerms:762549976728574` | 2026-10-07 → 2026-11-05 | clics, coste, ventas 7 d, pedidos, CPC real y ACoS **reales de la cuenta** | `cuenta: ads:report:searchTerms` |
| `ads:report:campaigns` + `ads:report:advertisedProducts` | misma ventana | qué campaña/ad group sirvió cada término y qué ASIN tenía cargado | (en `notas`) |
| Brand Analytics SQP ES (`sqp:metrics:A1RKKUPIHCS9HS`) | meses 10/2025 → 10/2026 | volumen de búsqueda real de Amazon.es para queries donde aparecen nuestros ASIN | `cuenta: Brand Analytics SQP` |
| `advertising:profitability` + `ads:context` + `ads:margins` | 2026-11-08 | ACoS objetivo por SKU, break-even, Buy Box, WOC | (en `acos_objetivo` y `notas`) |
| `ventas_2025.csv` / `ventas_2026.csv` | nov-dic 2025 y 16/09→08/11/2026 | qué SKU navideños venden de verdad (pedidos orgánicos) | `cuenta: ventas_2025/2026` |
| `Stock Web 20261108.csv` (`~/Stock`) | 2026-11-08 07:04 | stock del **almacén propio** por SKU (FBM); ojo: **tope 99**, un 99 significa "≥99" | (en `notas` de "no pujar") |
| `inventario_fba.csv` | 2026-11-08 | stock **FBA** real por SKU | (en `notas`) |
| `catalogo_completo.csv` | listing report **24/09/2026** (fichero del 28/09) | existencia del producto, PVP, estado de listing | (en `notas`, con la fecha) |
| Vocabulario de mercado ES | — | keywords sin histórico propio | `estimación mercado (sin volumen verificado)` |
| `otros_vendedores_ES_2026-11-05.csv` | 2026-11-05 | competencia | ver §5 |

**Regla de separación:** toda fila con `clics > 0` o con cita SQP es **dato de cuenta**. Todo lo demás es **estimación de vocabulario**: la expresión existe en el mercado español, pero **no hay volumen ni rendimiento verificados**. No se ha inventado ninguna cifra de búsquedas.

### 1.2 Cálculo de métricas

- `CPC real = coste / clics`, agregado por **texto de keyword**, no por query suelta (lección 2026-07-22).
- `ACoS = coste / ventas` a nivel de **keyword agregada**. Sin ventas se escribe `n/d`, nunca 0 %.
- `ACoS objetivo` = 22 % (regla de marca ES), salvo el buzón `B0D47SWXGT`, que tiene `targetAcos` 18,76 % en `advertising:profitability`.
- **No se usa el ACoS de una query concreta para juzgar la keyword.**

### 1.3 Reglas de puja aplicadas (y cuántas filas caen en cada una)

| Caso | Regla | Filas |
|---|---|---:|
| `puja_actual` | **`n/d (sin bulk)`**: sin bulk file del día no se conoce la puja real (brief §1, regla 1) | 129 |
| ≥ 8 clics y ACoS > objetivo | `CPC × (objetivo/ACoS)`, tope ±25 % (máx. +20 % en subidas, 1,50 €) | **0** |
| ≥ 8 clics y 0 pedidos | recorte al tope -25 % | **0** |
| 4-7 clics, 0 pedidos | solo **-5 % plano** | 1 |
| 1-3 clics en keyword **existente** | **observar**: puja propuesta = CPC real como referencia, sin movimiento | 5 |
| Query real **sin keyword propia** | **crear exacta** con puja = CPC observado × 0,85 (descuento de arranque) | 9 |
| 0 clics, sin histórico | **puja de arranque** = CPC de referencia del clúster × 0,85 (suelo 0,10 €, techo 1,50 €) | 85 |
| Producto sin stock, sin listing verificado o inexistente | **0,00 € — no pujar** | 22 |
| Query con conversión pero < 8 clics | **observar y no subir** (la regla lo prohíbe aunque el ACoS sea 2,8 %) | 1 |
| Candidatas a negativa | **no negativizar aún** (bajo umbral) | 6 |

CPC de referencia por clúster, calculado **solo** con keywords propias con clics reales:

| Clúster | CPC referencia | Puja de arranque (×0,85) |
|---|---|---|
| Belén-Reyes | 0,280 € (mediana de 6 keywords) | **0,24 €** |
| Regalo | 0,295 € (mediana de 4 queries) | **0,25 €** |
| Decoración | 0,260 € (mediana de 3 queries) | **0,22 €** |
| Papelería | 0,336 € (anclaje: intención de compra idéntica a "sobre reyes magos") | **0,29 €** |
| Producto propio | 0,310 € (mediana de 3 queries) | **0,26 €** |

> La puja de arranque **no es una optimización**: es un punto de entrada con un 15 % de descuento sobre el CPC observado para no entrar por encima del mercado mientras no haya datos propios.

---

## 2. Tabla por clúster

| Clúster | Keywords | Con clics | Clics 30 d | Coste | Ventas | Pedidos | CPC medio (pond.) | ACoS | Puja media | "No pujar" |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Regalo | 25 | 5 | 5 | 1,53 € | 0,00 € | 0 | 0,306 € | n/d | 0,25 € | 0 |
| Decoración | 27 | 2 | 2 | 0,53 € | 0,00 € | 0 | 0,265 € | n/d | 0,22 € | 8 |
| Belén / Reyes | 29 | 17 | 30 | 7,36 € | 34,71 € | 1 | 0,245 € | **21,2 %** | 0,25 € | 14 |
| Papelería de regalo | 18 | 0 | 0 | 0,00 € | 0,00 € | 0 | — | — | 0,29 € | 0 |
| Producto propio | 24 | 0 | 0 | 0,00 € | 0,00 € | 0 | — | — | 0,26 € | 0 |
| *Negativas (candidatas)* | *6* | *6* | *38* | *13,81 €* | *0,00 €* | *0* | *0,363 €* | *n/d* | *—* | *6* |
| **Total** | **129** | **30** | **75** | **23,23 €** | **34,71 €** | **1** | **0,310 €** | **66,9 %** | **0,26 €** | **22** |

Lectura: el gasto navideño de los últimos 30 días es **23,23 €**. La cuenta **no está compitiendo en Navidad todavía**; lo que existe es un piloto de cuatro campañas alrededor de un solo ASIN (`PF | ES | SP-3041311 | Exact / Phrase / ASIN / Auto`) con 17 clics y 0 pedidos.

El ACoS agregado del 66,9 % está dominado por dos cosas que **no son navideñas o no tienen producto comprable**: 13,81 € de queries sobre productos con listing no verificado o inexistente (buzones, pegatinas, calendario de adviento de perfumes) y `bingo juego de mesa adulto` (33 clics, 12,38 €, 0 pedidos). El clúster Belén-Reyes aislado, con la única venta del periodo, está en **21,2 %** — dentro del objetivo del 22 %.

---

## 3. Top 25 por prioridad

Orden = encaje producto-keyword × evidencia × ticket. Salvo donde se indica, todas apuntan a **B0HKPFHF6F**.

| # | Keyword | Clúster | Match | Clics | CPC real | Puja prop. | Confianza | Acción |
|---:|---|---|---|---:|---:|---:|---|---|
| 1 | sobre reyes magos | Belén-Reyes | EXACTA | 6 | 0,332 € | **0,32 €** | baja | bajar -5 % (única con ≥4 clics) |
| 2 | carta para los reyes magos | Belén-Reyes | EXACTA | 2 | 0,405 € | **0,34 €** | baja | crear exacta (CPC propio × 0,85) |
| 3 | cartas reyes magos | Belén-Reyes | EXACTA | 2 | 0,340 € | **0,34 €** | baja | observar |
| 4 | carta a los reyes magos | Belén-Reyes | EXACTA | 1 | 0,260 € | **0,26 €** | baja | observar |
| 5 | carta para los reyes | Belén-Reyes | FRASE | 1 | 0,300 € | **0,30 €** | baja | observar |
| 6 | carta reyes magos | Belén-Reyes | EXACTA | 3 | 0,157 € | **0,16 €** | baja | observar (CPC más barato del clúster) |
| 7 | carta reyes | Belén-Reyes | EXACTA | 1 | 0,200 € | **0,20 €** | baja | observar; vigilar canibalización con #6 |
| 8 | sobres para cartas de reyes magos | Belén-Reyes | EXACTA | 1 | 0,010 € | **0,10 €** | baja | crear exacta (intención = producto; suelo técnico) |
| 9 | reyes magos | Belén-Reyes | EXACTA | 3 | 0,327 € | **0,33 €** | baja | **observar, NO subir**: 34,71 € y ACoS 2,8 %, pero 3 clics < 8 |
| 10 | carta reyes y papanoel | Belén-Reyes | FRASE | 1 | 0,300 € | **0,26 €** | baja | crear exacta (sirve a Reyes y a Papá Noel) |
| 11 | taza navidad | Producto propio | EXACTA | 0 | — | **0,26 €** | baja (SQP) | crear exacta · **50.270 búsquedas/mes** (dic-2025) |
| 12 | tazas navideñas | Producto propio | EXACTA | 0 | — | **0,26 €** | baja (SQP) | crear exacta (plural de #11) |
| 13 | papel de regalo reyes magos | Papelería | EXACTA | 0 | — | **0,29 €** | sin_evidencia | crear exacta (7 SKU activos, 9,50-12,45 €) |
| 14 | papel de regalo navidad | Papelería | EXACTA | 0 | — | **0,29 €** | sin_evidencia | crear exacta |
| 15 | papel de regalo | Papelería | EXACTA | 0 | — | **0,29 €** | sin_evidencia | crear exacta (103 SKU activos: es categoría propia) |
| 16 | bolsas de regalo navidad | Papelería | EXACTA | 0 | — | **0,29 €** | sin_evidencia | crear exacta |
| 17 | lazos para regalos | Papelería | EXACTA | 0 | — | **0,29 €** | sin_evidencia | crear exacta |
| 18 | etiquetas regalo | Papelería | EXACTA | 0 | — | **0,29 €** | sin_evidencia | crear exacta (77 SKU con "etiqueta") |
| 19 | peluche reyes magos | Belén-Reyes | EXACTA | 0 | — | **0,24 €** | sin_evidencia | crear exacta (B0HKNH67XT, 16,40 €, FBM) |
| 20 | calcetines reyes magos | Belén-Reyes | EXACTA | 0 | — | **0,24 €** | sin_evidencia | crear exacta (11 u nov-dic 2025) |
| 21 | bolsa reyes magos | Belén-Reyes | EXACTA | 0 | — | **0,24 €** | sin_evidencia | crear exacta (B0HKNH46VG, 6 u en 2026) |
| 22 | iman reyes magos | Belén-Reyes | EXACTA | 0 | — | **0,24 €** | sin_evidencia | crear exacta (ticket bajo, puja contenida) |
| 23 | regalos para gente espiritual | Regalo | FRASE | 1 | 0,240 € | **0,20 €** | baja | crear exacta (encaje con minerales/incienso) |
| 24 | regalo original marido | Regalo | FRASE | 1 | 0,240 € | **0,20 €** | baja | crear exacta |
| 25 | taza papa noel | Producto propio | EXACTA | 0 | — | **0,26 €** | sin_evidencia | crear exacta (3 SKU activos, 15,40 €) |

Fuera del top 25 pero con la misma lógica: `felpudo navidad` (11 u nov-dic 2025), `bandeja navidad` (5 u en 2026), `guirnalda navidad`, `servilletas navidad`, `vela navideña`, `regalo brujula` (CPC 0,39 €, el más caro del clúster Regalo).

**Ninguna puja propuesta supera 0,34 €.** No es timidez: es el resultado de aplicar el descuento de arranque sobre CPC reales de 0,16-0,41 €. Si el plan se ejecuta, el primer ajuste real llegará cuando alguna keyword pase de 8 clics.

---

## 4. Negativas propuestas

**Resultado: 0 negativas ejecutables hoy.** Ninguna query navideña cumple los umbrales del brief (exacta: ≥15 clics **Y** ≥2,50 €; frase: ≥8 clics **Y** ≥0,70 €) y ninguna es idéntica al texto de su keyword.

| Query | Clics | Coste | % del umbral de frase | Por qué se propone | Decisión |
|---|---:|---:|---:|---|---|
| tarjeta reyes magos | 1 | 0,29 € | 12,5 % | Intención **felicitación**, no carta: producto distinto | no negativizar aún |
| tarjetas navideñas reyes magos | 1 | 0,30 € | 12,5 % | Idem; entra por la frase `sobre reyes magos` | no negativizar aún |
| decoracion arbol reyes magos | 1 | 0,30 € | 12,5 % | Intención **decoración de árbol**; el ASIN servido es una carta | no negativizar aún |
| pegatinas reyes magos | 1 | 0,28 € | 12,5 % | Producto distinto (pegatinas) | no negativizar aún |
| calendario de adviento perfumes | 1 | 0,26 € | 12,5 % | Irrelevante total | no negativizar aún |
| *(contexto, fuera de ámbito)* bingo juego de mesa adulto | 33 | 12,38 € | — | Mayor fuga con 0 pedidos de la cuenta | **tampoco negativizar**: el motor la descarta porque la probabilidad de 0 ventas por azar es 60,7 % (`advertising:keywords:harvest`) |

**Duplicados:** el snapshot `advertising:keywords:harvest` (2026-11-08) tiene **0 propuestas** y **0 términos navideños** entre sus 50 entradas de evidencia insuficiente, así que no hay solapamiento. **No se pueden comprobar las negativas activas de la cuenta** sin bulk file (el snapshot `account-health:negatives:ES` es feedback de clientes, no keywords).

**Recomendación estructural** (§3.2-B del protocolo): en cuanto `tarjeta*` o `decoracion arbol*` lleguen a 8 clics y 0,70 €, negativa de **frase** en `PF | ES | SP-3041311 | Phrase` y exacta en `Exact`. El riesgo real no es el gasto (0,30 €) sino que el ASIN de carta puntúe para consultas de tarjeta y decoración y contamine el CTR.

---

## 5. Competencia

`otros_vendedores_ES_2026-11-05.csv` contiene **26 ASIN** y **ninguno es navideño** (cristales, mesas plegables, saleros, figuras de resina).

> **Precio de competencia, Buy Box ajeno y número de terceros: `no disponible` para todos los ASIN de Navidad y Reyes.** No se ha estimado ningún precio de Amazon ajeno.

Lo único verificable del entorno es la demanda (SQP) y nuestro propio precio: la carta+sobre a **10,95 €** y la taza de Reyes a **23,95 €** (Inactive) compiten en un mercado donde `taza navidad` mueve 15.053 clics al mes.

---

## 6. Limitaciones (qué no se puede afirmar con estos datos)

1. **Sin bulk file no hay estado de cuenta.** No se conocen puja actual, presupuesto, match type real, negativas activas ni qué ASIN hay en cada ad group. Todo `puja_actual` es `n/d` y toda comparación es contra CPC real, no contra la puja.
2. **El catálogo está desfasado (listing report del 24/09/2026).** Marca como `Inactive` listings que hoy pueden estar vivos: `B0HKPFHF6F` no aparece en el catálogo y sin embargo se anuncia con Buy Box. Los estados de listing deben revalidarse antes de ejecutar cualquier "no pujar".
3. **Hay dos inventarios y ninguno basta solo.** FBA (`inventario_fba.csv`) solo cubre listings `AMAZON_EU`: ahí el único navideño con stock es B0HKPFHF6F (23 disponibles). El almacén propio (`Stock Web`, 08/11) sí tiene unidades de casi todo el catálogo navideño, pero **con tope 99** (un 99 es "≥99") y sin decir qué listing está activo. Un "no pujar" puede significar tres cosas distintas y todas están escritas en `notas`: cero real, listing inactivo, o producto inexistente.
4. **No hay histórico de Ads de diciembre 2025.** El snapshot de search terms cubre 30 días. El comportamiento navideño pasado se reconstruye con **pedidos orgánicos** (`ventas_2025.csv`), que no distinguen tráfico de pago.
5. **SQP es parcial por diseño:** solo devuelve queries donde nuestros ASIN recibieron impresiones. `taza navidad` aparece porque rozamos la query; otros términos navideños grandes pueden no aparecer aunque existan.
6. **La atribución de `reyes magos` no es verificable:** vendió 34,71 € desde un ad group AUTO con 5 ASIN distintos. No se sabe qué producto convirtió, así que su ACoS (2,8 %) no se usa para subir nada.
7. **97 de 129 filas son vocabulario de mercado, no evidencia.** Se marcan `sin_evidencia` y su puja es de arranque. No deben leerse como optimización ni como previsión de rendimiento.

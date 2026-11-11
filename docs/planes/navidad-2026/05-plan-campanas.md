# 05 · Plan de campañas Amazon Ads ES · Navidad y Reyes 2026

> **Actualización 2026-11-08 (decisión del usuario):** no se pausa ninguna campaña y se amplía el presupuesto. Las secciones **§5.2 (pausas), §5.5 (cuadre), §8 (escenarios) y §13 (decisiones)** quedan sustituidas por `06-escenario-presupuesto-ampliado.md`. El resto (catálogo, keywords, negativas, KPIs y checklist) sigue vigente.

**Agente 5 (síntesis)** · **Corte de datos:** 2026-11-08 · **Cuenta:** perfil ES `762549976728574`
**Ventana del plan:** **2026-11-09 → 2026-12-16 (38 días)** · extensiones: 17–21 dic y cola Reyes 26 dic → 5 ene
**Objetivo declarado:** ACoS 22 % · **límite duro 25 %** · ACoS cuenta hoy **34,73 %** (`ads:report:campaigns`, 2026-10-07 → 2026-11-05)

> Este documento **no ejecuta nada**. Todas las campañas se crean **EN PAUSA** y se activan por olas (spec §10.6). Ninguna cifra de configuración (pujas actuales, negativas existentes, composición de ad groups) se afirma sin bulk file: está aislado en §11.

---

## 0. Resumen

Se reasigna el presupuesto existente (**39,31 €/día** de tope, de los que solo se gastan **7,83 €/día**) en lugar de pedir más dinero. El gasto se mueve de los SKUs `leak` (82,2 % del gasto, ACoS 79,7 %) a un clúster navideño dimensionado sobre **stock verificado**, con pujas topadas por el CPC que soporta el margen de cada tramo de ticket. Escenario base: **20,00 €/día de gasto real, 760 € en 38 días, ≈3.120 € de ventas atribuidas y ACoS 24,4 %** — dentro del límite del 25 % y por debajo del ACoS de equilibrio mediano (28,1 %). El cuello de botella no es el presupuesto: son **3 ASIN navideños con stock FBA real** y **30 de los 40 SKUs top de 2025 inactivos**.

---

## 1. Diagnóstico (5 bullets) y decisión estratégica

1. **El presupuesto no es la restricción, la ejecución sí.** Tope activo 39,31 €/día; gasto real 7,83 €/día (**20 % de uso**, `advertising:campaigns`). Hay **31,48 €/día de capacidad sin usar** y a la vez **82,2 % del gasto en SKUs `leak`** con `profitAfterAds = −137,54 €` (`advertising:profitability`). Añadir dinero al sistema actual solo compra más pérdida.
2. **El stock verificado es casi inexistente en Navidad.** De 1.599 ASIN núcleo, solo **3 SKU FBA tienen unidades disponibles: 32 uds** (`inventario_fba.csv`, 2026-11-08 — ver §2). Los 389 ASIN "con stock" son **stock FBM declarado** con tope 99, no inventario contado. Ninguna campaña se dimensiona sobre esos 28.506.
3. **La demanda de 2025 está despublicada.** 30 de los 40 SKUs top de nov–dic 2025 están `Inactive` y 23 no han vendido nada en 28 días (`02-demanda-estacionalidad`). Reactivar esos listings mueve más unidades que cualquier subida de puja: 169 de las 241 uds núcleo de nov–dic 2025 (70 %) están en 19 ASIN apagados.
4. **La cuenta no compite en Navidad.** 46 términos navideños, 11,40 € de gasto (**2,4 % del total**), **ninguna keyword navideña llega a 8 clics** (máx. 6: `sobre reyes magos`). `taza navidad` mueve **50.270 búsquedas/mes** en SQP dic-2025 con **13 impresiones** nuestras.
5. **El placement caro es la ficha, no la búsqueda.** Top of Search: ACoS **24,4 %** con 3,1 % de impresiones. Detail Page: ACoS **80,4 %** con 34,4 % del gasto (`ads:report:placements`). Subir pujas sin tocar placement es comprar más ficha a 0,80 € de coste por euro vendido.

### Decisión estratégica (3 movimientos, en este orden)

| # | Decisión | Por qué | Magnitud |
|---|---|---|---|
| **D1** | **Reasignar, no añadir.** Pausar BINGO (3 campañas, 15,06 €/día, ACoS 161,2 %) y la familia SP-3041311 (5 campañas, 8,00 €/día, 0 ventas) → **23,06 €/día de tope liberado** dentro del mismo envelope de 39,31 €. | El gasto ya existe; se mueve de 79,7 % a ≤28 % de ACoS. No requiere aprobación de presupuesto nuevo. | −23,06 €/día de tope inútil, +25,06 €/día a navidad |
| **D2** | **Reactivar antes de pujar.** F0 (9–11 nov) es una puerta dura: sin listings activos, stock confirmado y precio corregido, **no se escala**. | 70 % de las uds de 2025 están en ASIN apagados; cada clic en un listing inactivo es dinero perdido. | 19 SKU a reactivar, 10 mínimo |
| **D3** | **Concentrar en stock verificado y topa la puja por ticket.** El volumen se busca en el tramo ≥40 € (buzón 42 €, cajas 67–217 €), donde el CPC sostenible es 0,30–0,96 €; el tramo 8–16 € se defiende solo con long-tail barato (0,10–0,18 €). | A 0,31 € de CPC y 10,95 € de ticket, el ACoS sale 100–155 %: es aritmética, no opinión (§3). | 10 ASIN FBA verificados + 6 ASIN FBM con stock contado |

---

## 2. Resolución del conflicto de stock (A1 vs A4): qué es stock y qué es un campo

El brief enfrenta dos cifras. Se resuelve con las dos fuentes primarias, no con la media.

### 2.1 Verificación directa (`inventario_fba.csv`, snapshot 2026-11-08)

| Universo | ASIN | Filas FBA en inventario | Con `Total > 0` | Con `Disponible > 0` | **Uds disponibles** |
|---|---:|---:|---:|---:|---:|
| Núcleo navideño | 1.599 | 26 (21 ASIN) | 3 | 3 | **32** |
| Adyacente operable | 118 | — | — | 16 | 72 |
| **Total inventario navideño** | **1.717** | 26 | 3 | 19 | **104** |

**Los 3 SKU FBA del núcleo con stock real:**

| SKU | ASIN | Producto | Total | **Disponible** | Estado catálogo | Uds N-D 2025 |
|---|---|---|---:|---:|---|---:|
| `3041311DCIFBA` | **B0HKPFHF6F** | Carta Reyes Magos ×2 con sobre, 10,95 € | 55 | **23** | Active | 29 (variante) |
| `306347CLMFBA` | B0D47QCRVB | Felpudo antideslizante Navidad, 23,95 € | 7 | **7** | Inactive | 6 |
| `306968CLMFBA` | B0D47SYTM2 | (núcleo, decoración) | 2 | **2** | — | 0 |

> **Corrección a A1:** A1 dice "12 SKU FBA y 1 con 7 uds". El recuento directo da **26 filas FBA / 21 ASIN, 3 con unidades (64 totales, 32 disponibles)**. A3 identifica el mismo ASIN de 23 uds más el felpudo de 7; se le escapa el tercero (2 uds). **Cifra vigente: 3 ASIN / 32 uds disponibles.**

### 2.2 Los tres niveles de evidencia (usar siempre esta separación)

| Nivel | Definición | Volumen | Fuente | ¿Se puede dimensionar Ads? |
|---|---|---|---|---|
| **A · FBA verificado** | Unidades en `inventario_fba.csv` con `Disponible > 0` | **3 ASIN / 32 uds** (núcleo) + **16 ASIN / 72 uds** (adyacente) | `inventario_fba.csv` 2026-11-08 | **Sí** |
| **B · FBM declarado con contador real** | Unidades en `Stock Web 20261108.csv` con valor **< 99** (por debajo del tope ⇒ es un conteo, no el default) | Buzón `21821148CLM` **21 uds**; 306347 (7); varios < 99 | `~/Stock/Stock Web 20261108.csv` 07:04 | **Sí, con reserva** (sin Prime) |
| **C · FBM declarado en el tope** | `Stock Web = 99` o `catalog.quantity = 99` | **667 de 1.187 ASIN** del inventario con registro están exactamente a 99; 667 = 56 % | idem + `catalogo_completo.csv` | **No.** Es el techo de plantilla |
| **D · No verificado** | Sin registro en ninguna fuente | **530 de 1.717 ASIN** | — | **No** |

### 2.3 Por qué los "389 ASIN con ≥28.506 uds" de A4 no son stock

- A4 suma `quantity`/Stock Web de los 389 ASIN no anunciados; **359 de 389 están exactamente a 99** (04 §3.3). Un campo que vale 99 en el 56 % del catálogo es un **valor por defecto**, no un inventario.
- 28.506 uds es por tanto un **suelo aritmético** (99 × 359 ≈ 35.541 menos los que están por debajo), **no** unidades contadas. Se cita como "≥28.506 declaradas", nunca como stock.
- **Regla del plan:** el dimensionamiento de §6 y §8 usa **32 + 72 uds FBA verificadas + 21 uds FBM contadas del buzón**. Todo lo demás queda en la cola de verificación (F0) y **no** justifica presupuesto.

### 2.4 Qué campañas quedan condicionadas a verificación

| Campaña | Condición bloqueante | Se activa |
|---|---|---|
| `PF \| ES \| NAV \| EXACTA \| Taza` | Listing de taza (`27394SGFBA` / `2776797CLMFBA`) Active **y** stock contado > 0. Hoy: `Inactive`, 0 stock | F2 como pronto |
| `PF \| ES \| NAV \| ASIN \| Competencia` | Lista de ASIN competidores. **No disponible** (0 de 26 ASIN de `otros_vendedores` son navideños) | Bloqueada |
| `PF \| ES \| NAV \| FRASE \| Reyes` | Buzón con stock FBM > 5 uds confirmado (hoy 21) | F1 si F0 OK |
| `PF \| ES \| NAV \| EXACTA \| Envoltorio` | Al menos 3 SKU de papel/bolsas/cajas con stock < 99 confirmado | F1 o F2 |
| Cajas de regalo 67–217 € (grupo `CajasRegalo`) | Confirmar que las 99/58/54/44 son reales: son el **único tramo con CPC sostenible alto** | F2 |
| Cola Reyes (26 dic → 5 ene) | Disponibilidad de la línea Reyes tras el 16-dic | 26-dic |

---

## 3. Eficiencia real: CPC, CVR y el CPC que soporta el margen

### 3.1 Derivación (dato de cuenta, no estimación)

Fuente: `ads:report:campaigns:762549976728574`, ventana **2026-10-07 → 2026-11-05** (30 d), y `advertising:campaigns` (snapshot 2026-11-08 11:41:56) para el subconjunto de campañas hoy activas.

| Métrica | Cálculo | Cuenta completa | Solo campañas activas |
|---|---|---:|---:|
| Gasto | — | 468,92 € | 234,76 € |
| Ventas | — | 1.350,36 € | 750,21 € |
| Clics / pedidos | — | 2.460 / 74 | 1.312 / 44 |
| **CPC** | gasto / clics | **0,1906 €** | **0,1789 €** |
| **CVR** | pedidos / clics | **3,01 %** | **3,35 %** |
| **AOV** (ticket) | ventas / pedidos | **18,25 €** | **17,05 €** |
| Ventas por clic | ventas / clics | 0,549 € | 0,572 € |
| **ACoS** | gasto / ventas | **34,73 %** | **31,3 %** |

**Comprobación:** 0,1906 / 0,549 = 34,7 % ✓ · 0,1789 / 0,0277… = 31,3 % ✓

### 3.2 Cuánta conversión falta (y por qué el problema no es la puja)

`ventas_por_clic_necesarias = CPC / ACoS_objetivo`

| Objetivo | Ventas/clic necesarias | CVR necesaria (AOV 18,25) | CVR actual | Brecha |
|---|---:|---:|---:|---:|
| **22 %** | 0,1906 / 0,22 = **0,866 €** | **4,75 %** | 3,01 % | **+57,8 %** |
| **25 %** (límite) | 0,1906 / 0,25 = **0,762 €** | **4,18 %** | 3,01 % | **+38,8 %** |

> No hace falta bajar pujas para llegar al 25 %: hacen falta ~+39 % de CVR. Y eso solo se consigue con **listing activo + stock + precio competitivo** (F0), no con Ads. Por eso F0 es puerta y no una tarea más.

### 3.3 CPC sostenible por tramo de ticket (`CPC_max = PVP × CVR_tramo × ACoS_objetivo`)

| Tramo | PVP | CVR supuesta | ACoS obj. | **CPC máx.** | Ejemplos |
|---|---|---:|---:|---:|---|
| **T1 bajo** | 8–16 € | 6,0 % | 22 % | **0,11 – 0,21 €** | carta 10,95 → **0,14 €**; tarjeta Tió 8,60 → 0,11 €; calcetines 15,75 → 0,21 € |
| **T2 medio** | 16–45 € | 4,5 % | 22 % | **0,16 – 0,45 €** | buzón 42,00 → **0,42 €**; taza Reyes 23,95 → 0,24 €; bandeja 15,40 → 0,15 € |
| **T3 alto** | 67–218 € | 2,0 % | 22 % | **0,30 – 0,96 €** | juego 6 cajas 67,45 → 0,30 €; 15 cajas 111,55 → 0,49 €; 15 cajas ×2 217,65 → 0,96 € |

> **Consecuencia que corrige A3:** las pujas de arranque de `03` (0,24–0,34 €) son correctas como *referencia de mercado* (CPC observado × 0,85) pero **no son sostenibles sobre un ticket de 8–16 €**. Sobre 10,95 €, una puja de 0,32 € implica CVR ≥ 13,3 % para cerrar a 22 %. Por eso §6 aplica `puja = min(puja_arranque_A3; CPC_máx_tramo)` y marca cada fila con su origen.

---

## 4. Fases y puertas de decisión

| Fase | Fechas | Días | Objetivo | Gasto/día | Puerta de salida |
|---|---|---:|---|---:|---|
| **F0 · Cimientos** | 9–11 nov | 3 | Reactivar listings top-2025, verificar stock, corregir precios, asegurar Buy Box, campañas de marca | ≤8,00 € (run-rate actual) | **G0** (11-nov 18:00) |
| **F1 · Descubrimiento** | 12–26 nov | 15 | AUTO + exactas del clúster Reyes sobre stock verificado; reasignar desde `leak` | 20,00 € | **G1** (26-nov) |
| **F2 · Black Friday / Cyber Monday** | 27 nov – 3 dic | 7 | BF (27-nov) y CM (30-nov): subir modificador ToS, no la puja base | 25,00 € | **G2** (3-dic) |
| **F3 · Pico y última milla** | 4–16 dic | 13 | S50 (7–13 dic, 280 uds proyectadas) + cierre 16-dic | 20,00 € | **G3** (10-dic) → **G4** (16-dic) |
| *Extensión* | 17–21 dic | 5 | S51 (266 uds en 2025 en 15–21 dic): la demanda se cierra el 21-dic, no el 24 | 20,00 € | **G5** (21-dic) |
| *Cola Reyes* | 26 dic – 5 ene | 11 | Línea Reyes (164 uds nov–dic 2025 = 68 % del núcleo): se juega en enero | 8,00 € | **G6** (5-ene) |

> **Cuadre de fases:** 3×8 + 15×20 + 7×25 + 13×20 = **759 € ≈ 760 €** del escenario base (19,97 €/día de media).

### Las 6 puertas (binarias, sin interpretación)

| Puerta | Fecha | Condición para pasar | Si NO se cumple |
|---|---|---|---|
| **G0** | **11-nov** | **≥10 de los 19 ASIN top-2025 reactivados** y los 3 ASIN a anunciar con **stock confirmado y precio corregido** y Buy Box propia | **Se cancela el escalado**: se ejecuta solo el escenario conservador (10 €/día). No se crean las 6 campañas NAV |
| **G1** | **26-nov** | Clúster NAV con **≥200 clics** y **CVR ≥ 3,5 %** y **ACoS ≤ 35 %** (el techo del tramo: BEA mediano 28,1 %, +25 % de tolerancia de rampa) | Se recorta presupuesto NAV a la mitad y se mantiene base en 15 €/día |
| **G2** | **3-dic** | ACoS rodante **7 d ≤ 25 %** de cuenta | 25–30 % → bajar puja 15 % en las 3 peores entidades y congelar ToS. **>30 % → volver a conservador** |
| **G3** | **10-dic** | Cada ASIN anunciado con **cobertura ≥ 14 días** al ritmo real de los últimos 7 días | Se corta a los 5 ASIN con mejor ACoS y se pausa el resto (nunca dejar un anuncio sin stock) |
| **G4** | **16-dic** | ACoS de fase ≤ 25 % y stock ≥ 7 días | Cierre limpio: pausar todo excepto la cola Reyes |
| **G5** | **21-dic** | Demanda cayendo (uds/día < 15) | Apagar la extensión el 21 aunque quede presupuesto: **después del 21 no hay conversión** |

---

## 5. Arquitectura de campañas

Convención de nombres: `PF | ES | NAV | <TIPO> | <TEMA>` (spec §10.3; separador ` | `, nombres de ad group saneados a letras/números).
Todas se crean **en pausa**. Presupuestos = **tope**; el gasto esperado es distinto (§8).

### 5.1 Campañas existentes que se mantienen (7)

| Campaña | Tipo | Tope hoy | **Tope plan** | Gasto esp. base | ACoS 30 d hoy | Acción |
|---|---|---:|---:|---:|---:|---|
| `PF \| ES \| AUTO \| Varios` | AUTO | 5,00 € | **5,00 €** | 2,60 € | 23,5 % | mantener (banda 22–25 %) |
| `PF \| ES \| AUTO \| Hogar y cocina` | AUTO | 5,00 € | **3,50 €** | 1,60 € | 27,5 % | bajar tope −30 % |
| `PF \| ES \| AUTO \| Salud y cuidado personal` | AUTO | 1,00 € | **1,00 €** | 0,45 € | 20,1 % | mantener |
| `PF \| ES \| AUTO \| Moda` | AUTO | 1,00 € | **1,00 €** | 0,35 € | 16,8 % | mantener |
| `PF \| ES \| MANUAL \| ASIN` | Manual ASIN | 2,25 € | **2,25 €** | 1,40 € | 11,9 % | mantener (mejor ACoS de la cuenta) |
| `PF \| ES \| MANUAL \| EXACTA` | Manual exacta | 1,00 € | **0,50 €** | 0,20 € | 47,6 % | bajar tope −50 % |
| `PF \| ES \| MARCA` | Manual marca | 1,00 € | **1,00 €** | 0,25 € | s/d (3 clics) | mantener |
| **Subtotal** | | **16,25 €** | **14,25 €** | **6,85 €** | 31,3 % | |

### 5.2 Campañas que se pausan el 2026-11-09 (8) — liberan 23,06 €/día de tope

| Campaña | Tope | Gasto 30 d | Ventas | ACoS | Motivo |
|---|---:|---:|---:|---:|---|
| `PF \| ES \| BINGO \| MANUAL \| EXACTA` | 8,44 € | 15,65 € | 0,00 € | — | 41 clics, 0 ventas |
| `PF \| ES \| BINGO \| AUTO` | 5,35 € | 25,47 € | 25,95 € | 98,2 % | 4,5× el objetivo |
| `PF \| ES \| BINGO \| MANUAL \| ASIN` | 1,27 € | 0,70 € | 0,00 € | — | 2 clics |
| `PF \| ES \| SP-3041311 \| Exact` | 2,50 € | 2,49 € | 0,00 € | — | ASIN sin stock; 5 campañas para 1 SKU muerto |
| `PF \| ES \| SP-3041311 \| Auto` | 2,00 € | 0,04 € | 0,00 € | — | idem |
| `PF \| ES \| SP-3041311 \| Phrase` | 1,50 € | 1,41 € | 0,00 € | — | idem |
| `PF \| ES \| SP-3041311 \| Marca` | 1,00 € | 0,00 € | 0,00 € | — | idem |
| `PF \| ES \| SP-3041311 \| ASIN` | 1,00 € | 0,52 € | 0,00 € | — | idem |
| **Subtotal** | **23,06 €** | **46,28 €** | **25,95 €** | **178,3 %** | |

> Se pausan, **no se archivan** (spec §10.6). Se sustituyen por `NAV | EXACTA | Reyes`, que apunta al ASIN vivo (`3041311DCIFBA` / B0HKPFHF6F) en lugar de al inactivo.

### 5.3 Campañas nuevas (6) — activas desde F1

| # | Campaña | Tipo | Objetivo | **Tope/día** | Gasto esp. base | Puja arranque | ASIN | KW/targets | Fase | Condición de pausa |
|---|---|---|---:|---:|---:|---|---:|---:|---|---|
| N1 | `PF \| ES \| NAV \| AUTO \| Reyes` | AUTO | Descubrir queries navideñas y ASIN de competencia | **4,00 €** | 2,40 € | 0,24 cerca / 0,14 amplia / 0,24 sustitutos / complementos en pausa | 3 | 4 cláusulas | F1 12-nov | ACoS > 45 % con ≥15 clics **o** 0 pedidos con ≥25 clics |
| N2 | `PF \| ES \| NAV \| EXACTA \| Reyes` | Manual exacta | Capturar intención Reyes por tramo de ticket | **6,00 €** | 4,50 € | 0,14 (Carta) / 0,30 (Buzón) | 3 | 9 | F1 12-nov | AG Carta: ACoS > 50 % con ≥12 clics. AG Buzón: ACoS > 35 % con ≥15 clics |
| N3 | `PF \| ES \| NAV \| FRASE \| Reyes` | Manual frase | Explorar variantes y sinónimos con orden | **2,50 €** | 1,60 € | 0,20 | 3 | 6 | F1 14-nov | 0 pedidos con ≥20 clics o ACoS > 45 % |
| N4 | `PF \| ES \| NAV \| EXACTA \| Envoltorio` | Manual exacta | Papel, bolsas, cajas y lazos (la familia con más stock declarado) | **3,00 €** | 2,00 € | 0,14 (papel/bolsas) / 0,45 (cajas ≥67 €) | 6 | 9 | F1 16-nov | ACoS > 40 % con ≥15 clics por grupo |
| N5 | `PF \| ES \| NAV \| AUTO \| FBA verificado` | AUTO | Anunciar solo lo que tiene stock FBA real (los 10 ASIN con ≥2 uds) | **4,00 €** | 2,20 € | 0,19 (nivel B, spec §10.3) | 10 | 4 cláusulas | F1 19-nov | Igual que N1 |
| N6 | `PF \| ES \| NAV \| MARCA` | Manual exacta | Defender marca propia en queries navideñas | **1,00 €** | 0,45 € | 0,15 | 4 | 3 | F2 27-nov | ACoS > 30 % con ≥15 clics |
| | **Subtotal nuevas** | | | **20,50 €** | **13,15 €** | | | | | |

### 5.4 Campañas condicionadas (no se activan sin la condición de §2.4) — 4,56 €/día de tope reservado

| # | Campaña | Tope | Condición de activación | Fase |
|---|---|---:|---|---|
| N7 | `PF \| ES \| NAV \| EXACTA \| Taza` | 1,50 € | Taza `27394SGFBA` (54 uds nov–dic-2025) **Active** y stock > 0. `taza navidad`: 50.270 búsq./mes (SQP dic-2025) | F2 |
| N8 | `PF \| ES \| NAV \| ASIN \| Competencia` | 1,06 € | Lista de ASIN competidores (**hoy no disponible**) | F3 |
| N9 | *Reserva flex* (sin campaña) | 2,00 € | Se reasigna a la mejor campaña por ACoS el 10-dic o se usa para la cola Reyes | F3 / 26-dic |

### 5.5 Cuadre de presupuesto

| Bloque | Tope/día | Gasto esp. base |
|---|---:|---:|
| Mantenidas (7) | 14,25 € | 6,85 € |
| Nuevas activas (6) | 20,50 € | 13,15 € |
| **Activas 9-nov → 16-dic** | **34,75 €** | **20,00 €** (57,6 % de uso) |
| Condicionadas (N7–N9) | 4,56 € | 0,00 € |
| **Total envelope** | **39,31 €** | **20,00 €** |

**Cuadre comprobado:** 34,75 + 4,56 = **39,31 €/día** = tope activo actual (`advertising:campaigns` 2026-11-08). **Cero presupuesto incremental.** Y 23,06 €/día de tope pausado + 1,99 €/día de recorte a Hogar/EXACTA = **25,05 €** ≈ los 25,06 € de tope nuevo (0,01 € de redondeo).

> **Cómo leer `05-plan-campanas.csv`:** el presupuesto vive en la fila con `entidad=campaign`. Las filas `keyword` / `auto` / `asin` / `negativa` llevan `presupuesto_dia = 0.00` **a propósito** (heredan el tope de su campaña): no sumar esa columna sin filtrar por `entidad=campaign`. Las 8 campañas pausadas también van a `0.00` porque su tope sale del plan — el tope actual queda en `notas`.

---

## 6. Keywords y pujas

### 6.1 Las 10 prioritarias (de `03-keywords-competencia.csv`)

Regla aplicada: **`puja = min(puja_arranque_A3; CPC_máx_tramo)`**. Ninguna es "optimización": todas nacen **sin evidencia** (0–6 clics < 8) y se marcan como tales.

| # | Keyword | Match | Clúster | Clics 30 d | CPC real | Puja A3 (arranque) | **Puja a aplicar** | Tramo / CPC máx | ASIN | Etiqueta |
|---:|---|---|---|---:|---:|---:|---:|---|---|---|
| 1 | `sobre reyes magos` | EXACTA | Belén-Reyes | 6 | 0,332 € | 0,32 € | **0,14 €** | T1 (10,95 → 0,14) | B0HKPFHF6F | sin evidencia (<8 clics) |
| 2 | `carta para los reyes magos` | EXACTA | Belén-Reyes | 2 | 0,405 € | 0,34 € | **0,14 €** | T1 | B0HKPFHF6F | sin evidencia |
| 3 | `cartas reyes magos` | EXACTA | Belén-Reyes | 2 | 0,340 € | 0,34 € | **0,14 €** | T1 | B0HKPFHF6F | sin evidencia |
| 4 | `carta a los reyes magos` | EXACTA | Belén-Reyes | 1 | 0,260 € | 0,26 € | **0,14 €** | T1 | B0HKPFHF6F | sin evidencia |
| 5 | `carta para los reyes` | FRASE | Belén-Reyes | 1 | 0,300 € | 0,30 € | **0,14 €** | T1 | B0HKPFHF6F | sin evidencia |
| 6 | `carta reyes magos` | EXACTA | Belén-Reyes | 3 | 0,157 € | 0,16 € | **0,14 €** | T1 | B0HKPFHF6F | sin evidencia |
| 7 | `carta reyes` | EXACTA | Belén-Reyes | 1 | 0,200 € | 0,20 € | **0,14 €** | T1 | B0HKPFHF6F | sin evidencia |
| 8 | `sobres para cartas de reyes magos` | EXACTA | Belén-Reyes | 1 | 0,010 € | 0,10 € | **0,10 €** | T1 (suelo) | B0HKPFHF6F | sin evidencia |
| 9 | `reyes magos` | EXACTA | Belén-Reyes | 3 | 0,327 € | 0,33 € | **0,33 €** | T2 (42,00 → 0,42) | **B0D47SWXGT** | sin evidencia, **no subir** (3 clics, aunque ACoS 2,8 %) |
| 10 | `taza navidad` | EXACTA | Producto propio | 0 | n/d | 0,26 € | **0,16 €** | T2 (23,95 → 0,24) | taza | **condicionada** a stock (N7) |

**Por qué la #9 sí conserva 0,33 € y las demás no:** es la única que se sirve sobre el **buzón de 42,00 €** (21 uds contadas en almacén, 11 uds vendidas en nov–dic 2025, ACoS histórico 16,0 % con 5,55 € de gasto). A ese ticket, 0,33 € soporta 22 % de ACoS con CVR 3,6 %.

### 6.2 Resto de keywords que se crean (todas con puja de arranque, marcadas `sin_evidencia`)

| Campaña / grupo | Keywords | Match | Puja |
|---|---|---|---:|
| N1 AUTO Reyes | *(4 cláusulas automáticas: cerca 0,24 / amplia 0,14 / sustitutos 0,24 / complementos en pausa)* | auto | — |
| N2 `Buzon` | `buzon reyes magos`, `buzón reyes magos`, `buzon navidad`, `buzon de papa noel`, `buzon carta reyes magos` | EXACTA | **0,30 €** |
| N2 `Carta` | las **7 exactas** de §6.1 (1–4, 6–8) | EXACTA | 0,10–0,14 € |
| N3 Frase Reyes | `buzón reyes`, `carta reyes y papanoel`, `carta a los reyes`, `sobre para carta reyes`, `buson navideño de carton` | FRASE | **0,20 €** |
| N4 `Papel` | `papel de regalo`, `papel de regalo navidad`, `papel de regalo reyes magos`, `bolsas de regalo navidad`, `lazos para regalos`, `etiquetas regalo` | EXACTA | **0,14 €** |
| N4 `CajasRegalo` | `cajas de regalo navidad`, `cajas navideñas`, `caja madera regalo` | EXACTA | **0,45 €** |
| N5 FBA verificado | *(AUTO sobre 10 ASIN FBA: 284533CLMFBA, 284526CLMFBA, 27585SGRGFBA, 284531CLMFBA, 3051320CLMFBA, 29307SGRFBA, 2676186CLMFBA, 291146CLMFBA, 308642CLMFBA, 306968CLMFBA)* | auto | 0,19 € |
| N6 Marca | `rocking gifts navidad`, `rocking gifts reyes`, `rocking gifts` | EXACTA | 0,15 € |

**Keywords de A3 que se descartan deliberadamente:** el clúster `Regalo` genérico (25 kw, 0–1 clics, sin ASIN navideño que las soporte) y todo `sin_evidencia` de Decoración sin producto con stock verificado. Crear 85 keywords sin producto detrás es la forma más rápida de quemar 39 €/día sin vender.

### 6.3 Lo que NO se toca (y por qué)

| Situación | Regla | Aplicación |
|---|---|---|
| Cualquier keyword navideña con < 8 clics | Solo **−5 % plano** o puja de arranque etiquetada | 128 de 129 filas de `03` |
| `reyes magos` (3 clics, ACoS 2,8 %) | **No subir**: la regla lo prohíbe aunque el ACoS sea bueno | Se queda en 0,33 € |
| `sobre reyes magos` (6 clics) | Con <8 clics la keyword **existente** solo admite **−5 %** (0,332 → 0,315 €). Los 0,14 € son **puja de arranque de la keyword nueva** en `NAV \| EXACTA \| Reyes`, limitada por margen, no un recorte de la actual | No se toca la keyword existente sin el bulk del día; la nueva entra a 0,14 € |
| Entidades cambiadas hace < 14 días | En maduración (spec §9.6) | B0B7XZNR5Z (aprobada 2026-11-03) no se toca hasta 2026-11-17 |

---

## 7. Negativas: hoy no hay ninguna ejecutable

**Resultado de `03`:** **0 negativas ejecutables**. Ninguna query navideña cumple **exacta ≥15 clics Y ≥2,50 €** o **frase ≥8 clics Y ≥0,70 €** (lección 2026-07-22: umbrales con **Y**, no con **O**). Y ninguna candidata es idéntica al texto de su keyword (regla anti-autobloqueo).

| Candidata | Clics | Coste | % del umbral de frase (0,70 €) | Decisión hoy |
|---|---:|---:|---:|---|
| `tarjeta reyes magos` | 1 | 0,29 € | 41 % | **no ejecutar** |
| `tarjetas navideñas reyes magos` | 1 | 0,30 € | 43 % | **no ejecutar** |
| `decoracion arbol reyes magos` | 1 | 0,30 € | 43 % | **no ejecutar** |
| `pegatinas reyes magos` | 1 | 0,28 € | 40 % | **no ejecutar** |
| `calendario de adviento perfumes` | 1 | 0,26 € | 37 % | **no ejecutar** |
| `bingo juego de mesa adulto` | 33 | 12,38 € | — | **no ejecutar**: el motor descarta negar (P(0 ventas)=60,7 %); además la campaña BINGO se pausa entera |

### Criterio y fechas de revisión

| Fecha | Qué se revisa | Criterio de ejecución |
|---|---|---|
| **2026-11-19** (semanal, spec §5) | Search Term Report 7–14 d de las 6 campañas NAV | Negativa **exacta** si ≥15 clics **Y** ≥2,50 € **Y** 0 pedidos **Y** texto ≠ keyword. Negativa **de frase** si ≥8 clics **Y** ≥0,70 € **Y** la intención es de otra familia (`tarjeta*`, `decoracion arbol*`) |
| **2026-11-26** (G1) | Igual, con ≥2 semanas acumuladas | Se ejecutan las que crucen umbral. Estimación: con 60 clics/día en NAV, en 14 días habrá **~840 clics**; es probable que 3–6 términos crucen |
| **2026-12-03** (G2) | Revisión de aislamiento: al crear exactas, negativa en AUTO/FRASE de origen | Solo si origen y destino están en campañas distintas (lección 2026-07-22) |
| **2026-12-16** (G4) | Cierre | Se congelan negativas; no se ejecutan después del cierre |

> **No se inventa ninguna negativa hoy.** El criterio no es "gasta y no vende": es `P(0 ventas) < 5 %` **y** gasto > beneficio de una unidad (spec §7.4). Con 1 clic por término no hay señal, y negar por azar bloquea tráfico que sí convierte.

---

## 8. Presupuesto: 3 escenarios (9-nov → 16-dic, 38 días)

Modelo determinista sobre los drivers de §3. Cada escenario cambia **cuánto se gasta** y **a qué CPC/CVR se compra**, no la fórmula.

### 8.1 Supuestos por escenario (explícitos)

| Driver | Conservador | **Base** | Agresivo |
|---|---:|---:|---:|
| Tope/día | 25,00 € | **39,31 €** | 55,00 € |
| **Gasto real/día** | **10,00 €** | **20,00 €** | **30,00 €** |
| CPC medio (existentes / NAV) | 0,19 / 0,21 | **0,19 / 0,21** | 0,21 / 0,27 |
| CVR (existentes / NAV) | 3,9 % / 3,9 % | **4,2 % / 4,8 %** | 4,2 % / 4,8 % |
| AOV (existentes / NAV) | 17,50 / 17,50 | **17,50 / 18,50** | 17,50 / 18,50 |
| Justificación del CPC agresivo | — | CPC +0 % vs observado 0,1906 | **+31,7 % sobre 0,1906**: se compran subastas de ToS y amplia en el pico |

### 8.2 Resultado

| Métrica | Conservador | **Base** | Agresivo |
|---|---:|---:|---:|
| Gasto total 38 d | **380 €** | **760 €** | **1.140 €** |
| Clics | 1.929 | **3.749** | 4.543 |
| Pedidos atribuidos | 75 | **172** | 209 |
| **Ventas ad atribuidas** | **1.317 €** | **3.120 €** | **3.814 €** |
| **ACoS resultante** | **28,9 %** | **24,4 %** | **29,9 %** ⚠️ |
| AOV medio | 17,50 € | 18,16 € | 18,21 € |
| Beneficio tras Ads vs BEA 28,1 % | **−11 €** | **+115 €** | **−69 €** |
| ¿Cumple el límite 25 %? | ❌ no | ✅ **sí** | ❌ **no** |

**Cálculo mostrado (base):**
- Existentes: 6,85 €/d ÷ 0,19 = 36,1 clics/d × 4,2 % = 1,52 pedidos/d × 17,50 € = 26,5 €/d
- NAV: 13,15 €/d ÷ 0,21 = 62,6 clics/d × 4,8 % = 3,01 pedidos/d × 18,50 € = 55,6 €/d
- Total: 98,7 clics/d × 38 = **3.749 clics**; 4,53 pedidos/d × 38 = **172 pedidos**; 82,1 €/d × 38 = **3.120 €**
- ACoS = 760 / 3.120 = **24,4 %** · CPC medio 0,203 € · CVR 4,58 %

**Beneficio tras Ads:** `ventas × (BEA − ACoS)`. Con el **ACoS de equilibrio mediano de 28,1 %** de los 164 SKU con tarifas (`ads:margins`, 04 §4.3):
- Base: 3.120 × (0,281 − 0,244) = **+115 €** → frente a **−137,54 €** actuales.
- Conservador: 1.317 × (0,281 − 0,289) = **−11 €**
- Agresivo: 3.814 × (0,281 − 0,299) = **−69 €**

> Aviso de rigor: 28,1 % es el BEA mediano de los SKU **con tarifas cargadas**. Los ASIN navideños casi no tienen `feesTotal` (15 de 1.717), así que el BEA real de la línea navideña es **desconocido**. El signo del beneficio es indicativo, no una cuenta de resultados.

### 8.3 Sensibilidad del escenario base (CVR es la única variable que importa)

| CVR vs supuesto | Pedidos | Ventas | ACoS | Veredicto |
|---|---:|---:|---:|---|
| ×0,75 (3,4 %) | 129 | 2.340 € | **32,5 %** | Gate G2 dispara: volver a conservador |
| ×0,85 (3,9 %) | 146 | 2.652 € | **28,7 %** | Por encima del límite: recortar pujas −15 % |
| **×1,00 (4,58 %)** | **172** | **3.120 €** | **24,4 %** | **Plan en objetivo** |
| ×1,15 (5,3 %) | 198 | 3.588 € | **21,2 %** | En objetivo 22 %: se puede escalar a agresivo el 10-dic |

### 8.4 Por qué el agresivo se rechaza hoy (y qué lo desbloquearía)

El agresivo **supera el límite del 25 % con ACoS 29,9 %** y **destruye 69 €** de margen. No se autoriza como punto de partida. **Puerta:** solo se abre si en **G2 (3-dic)** el ACoS rodante de 7 días es **≤ 22 %** — en ese caso la CVR real habrá demostrado ≥ 5,3 % y el tramo caro se paga solo. Mientras tanto, el escalado se hace **subiendo presupuesto de las campañas que ya cumplen**, nunca subiendo pujas por encima del CPC máximo de §3.3.

### 8.5 Extensión y cola (fuera de los 760 €)

| Tramo | Fechas | Días | Gasto/día | Total | ACoS objetivo |
|---|---|---:|---:|---:|---:|
| Extensión S51 | 17–21 dic | 5 | 20,00 € | **100 €** | 25 % |
| Cola Reyes | 26 dic – 5 ene | 11 | 8,00 € | **88 €** | 22 % |
| **Total operación completa** | 9-nov → 5-ene | 54 | — | **948 €** | 24,2 % |

> La extensión se justifica con dato: en 2025 la semana 15–21 dic hizo **266 uds (26 % del mes)** y el 22–28 dic otras 224. Cerrar el 16-dic deja fuera el 22 % del mes. La cola Reyes se justifica porque **Reyes es el 68 % de las uds núcleo de nov–dic 2025** (164 de 241) y se juega del 26-dic al 5-ene.

---

## 9. KPIs y cadencia

### 9.1 Diario (5 minutos, antes de tocar nada)

| KPI | Fuente | Umbral verde | Acción si rojo |
|---|---|---|---|
| Gasto/día vs plan (20 €) | `ads:report:campaigns` | 16–24 € | <12 € 3 días → el tope no se usa: subir tope de la campaña con mejor ACoS, **nunca la puja** |
| ACoS rodante 7 d | idem | ≤ 25 % | >28 % → bajar puja −15 % en las 3 peores entidades |
| Pedidos/día | idem | ≥ 3,5 | 0 pedidos 2 días con ≥40 clics → revisar stock/Buy Box antes que pujas |
| Stock de cada ASIN anunciado | `inventario_fba.csv` + Stock Web | ≥ 14 días | **pausar el anuncio** (el guard automático ya lo hace, spec §11.2) |
| Buy Box propia | `ads:context` | propia | sin Buy Box → pausa inmediata (alpha = 0) |

### 9.2 Semanal (lunes, 30 min)

| Qué | Umbral / criterio |
|---|---|
| Search Term Report 7–14 d | Harvest si **≥8 clics Y ≥2 ventas**; negativa según §7 |
| Placement | ToS con ACoS < 22 % → modificador +10/+20 %. Detail Page > 40 % → bajar puja base −10 % y reforzar negativas de producto cuando existan |
| CVR por campaña NAV | < 3,5 % con ≥200 clics acumulados → **cortar**, no "dar más tiempo" |
| Rotación de presupuesto | Reasignar tope de la campaña con peor ACoS a la mejor, en pasos de 1 €/día |
| Listing | Cualquier ASIN anunciado `Inactive` o sin Buy Box → pausa + ticket de reactivación |

### 9.3 Umbrales de pausa (duros)

| Condición | Acción |
|---|---|
| ACoS > 30 % durante **7 días** consecutivos en una campaña | Pausar la campaña (no solo bajar puja) |
| **0 ventas con ≥ 8 clics** en una keyword | Bajar puja −5 % (no pausar: sigue bajo el umbral de decisión) |
| **0 ventas con ≥ 25 clics** en una keyword exacta | Bajar al mínimo técnico 0,10 € (casuística C del protocolo) |
| **0 ventas con ≥ 20 clics** en un ad group | Pausar el ad group |
| Stock 0 o sin Buy Box | Pausa inmediata, sin excepción |
| Beneficio tras Ads del SKU < 0 durante 14 días | Retirar el ASIN de la campaña |

### 9.4 Remanente de presupuesto sin gastar

El problema estructural de esta cuenta es que **no se gasta el 80 % del tope**. Regla de remanente:

1. **Nunca se sube la puja para forzar gasto.** Si una campaña no gasta, es porque no gana subastas a un CPC rentable. Subir la puja para gastar es exactamente cómo se llegó al ACoS 34,7 %.
2. **Si una campaña gasta < 50 % de su tope durante 3 días**, el tope se transfiere (1 €/día por paso) a la campaña con mejor ACoS y ≥ 15 clics.
3. **Si el conjunto gasta < 15 €/día al 26-nov (G1)**, el diagnóstico es de **listing/stock**, no de Ads: se congela el plan y se devuelve a F0. El remanente se queda sin gastar: es la respuesta correcta.
4. **Reserva flex (2,00 €/día)**: se libera el 10-dic a la mejor campaña o se usa para la cola Reyes. Si no se usa, no se gasta.
5. **Nada de presupuesto se traslada a los SKU `leak`.** Los 111 SKU con ACoS 79,7 % no reciben un euro adicional en este plan.

---

## 10. Riesgos y dependencias

| # | Riesgo | Evidencia (fuente, fecha) | Magnitud | Mitigación |
|---|---|---|---|---|
| **R1** | **Stock FBM no verificado** — 530 de 1.717 ASIN sin registro; 667 de 1.187 con registro están a 99 (tope) | `Stock Web 20261108.csv` 07:04; `catalogo_completo.csv` | **60 % de la demanda proyectada** (771 uds) sin dato | Solo se anuncia stock A/B (§2.2). Verificación física en F0 |
| **R2** | **30 de los 40 SKU top-2025 están `Inactive`** y 23 no venden en 28 d | `02-demanda-estacionalidad` §5 | 679 uds de 2025 (38 % del total) apagadas | Reactivación es la acción #1 de F0; G0 bloquea el escalado |
| **R3** | **Precio +9,8 %** vs precio real de dic-2025 (ponderado por uds) | `02` §8 | 8 de los 10 SKU que más subieron venden 0 | Volver al precio dic-2025 en los estacionales puros (lista en §12) |
| **R4** | **Rotura** — 88 SKU con `ROTURA_YA`, 395 uds FBA en toda la cuenta | `ads:context` 2026-11-08 11:39; `02` §7 | 254 uds proyectadas sin stock | G3 (10-dic) + guard automático de stock |
| **R5** | **Detail Page a ACoS 80,4 %** con 34,4 % del gasto | `ads:report:placements` | 161,42 € para 200,72 € | Moderador ToS, puja base contenida, negativas de producto cuando haya datos |
| **R6** | **Competencia sin datos** — 0 de 26 ASIN comparables son navideños | `otros_vendedores_ES_2026-11-05.csv` | N8 bloqueada; no se sabe el precio de terceros | No se estima. N8 queda en reserva |
| **R7** | **Sin bulk file del día** — pujas, negativas y composición de ad groups no verificables | `04` §6 | Toda la configuración es propuesta | **Primera tarea del checklist**: exportar bulk |
| **R8** | **Cajas de 67–217 € sin demanda demostrada** (0 uds en 2025 y 2026) | `01-catalogo-navidad.csv` | Es el único tramo con CPC sostenible alto | Presupuesto contenido (3,00 €/día) y corte a 15 clics sin pedidos |
| **R9** | **5 campañas de un solo SKU muerto** (SP-3041311, 8,00 €/día) | `advertising:campaigns` | 8,00 €/día de tope en 0 ventas | Se pausan el 9-nov y se sustituyen por N2 sobre el ASIN vivo |
| **R10** | **Doble oferta en 29 ASIN** (FBA + FBM sobre la misma ficha) | `01` §7 | Riesgo de pujar contra uno mismo | Un solo SKU por ASIN en cada ad group |

---

## 11. No verificable sin bulk file (2026-11-08)

No se afirma, y este plan **no puede** afirmar:

1. **Qué ASIN hay hoy en cada ad group** — `ads:report:advertisedProducts` solo prueba que un SKU recibió impresiones en la ventana.
2. **Qué negativas existen** (campaña/grupo, match type) — `advertising:keywords:harvest` viene vacío (0 propuestas).
3. **La puja configurada** de cada keyword — todo `puja_actual` es `n/d`; se compara contra CPC real, no contra puja.
4. **Presupuestos en tiempo real** — snapshot 39,31 €/día vs informe diario 42,12 €/día (2,81 €/día sin resolver).
5. **Si existen Sponsored Brands / Sponsored Display** — los 4 informes y el snapshot son 268/268 `sponsoredProducts`. No se concluye que no existan.
6. **El estado actual de los listings** — el listing report es del **2026-09-24** (41–45 días). Los 393 `Active` y los 30 `Inactive` son de esa fecha.
7. **Si las 99 uds de las cajas de regalo son reales** — es el supuesto más caro del plan (R8).

---

## 12. Checklist de ejecución

### F0 · 9–11 nov (puerta G0 el 11-nov 18:00)

| # | Tarea | Responsable | Fecha | Criterio de hecho |
|---:|---|---|---|---|
| 1 | **Exportar bulk file del día** y validar pujas/negativas reales | Ads | 9-nov 09:00 | Fichero guardado + diff contra este plan |
| 2 | Pausar las 8 campañas de §5.2 | Ads | 9-nov 10:00 | Estado `paused` verificado en bulk |
| 3 | Ajustar topes de Hogar (5,00→3,50) y EXACTA (1,00→0,50) | Ads | 9-nov 10:30 | Bulk refleja 14,25 €/día en las 7 mantenidas |
| 4 | **Reactivar los 19 SKU top-2025 inactivos** (mínimo 10) | Catálogo | 9–10 nov | ≥10 con estado `Active` |
| 5 | **Verificar stock físico** de los 10 ASIN a anunciar | Almacén | 10-nov | Conteo firmado; sustituye al "99" |
| 6 | **Corregir precios** de los 5 SKU de §12.1 | Pricing | 10-nov | Precio = dic-2025 en los estacionales puros |
| 7 | Verificar Buy Box propia de los 3 ASIN del clúster Reyes | Pricing | 10-nov | Buy Box propia en los 3 |
| 8 | Crear las 6 campañas NAV **en pausa** (ad groups, ASIN, keywords, pujas) | Ads | 11-nov | Creadas, 0 impresiones |
| 9 | Reporte de G0 al usuario | Agente 5 | 11-nov 18:00 | Go / No-go escrito |

### F1 · 12–26 nov

| # | Tarea | Responsable | Fecha |
|---:|---|---|---|
| 10 | Activar ola 1: N2 (EXACTA Reyes) + N1 (AUTO Reyes) | Ads | 12-nov |
| 11 | Activar ola 2: N3 (FRASE) + N4 (Envoltorio) | Ads | 14-nov / 16-nov |
| 12 | Activar ola 3: N5 (FBA verificado) | Ads | 19-nov |
| 13 | Revisión semanal de search terms (harvest/negativas) | Ads | 19-nov |
| 14 | Reasignar tope desde la peor campaña a la mejor | Ads | 19-nov y 26-nov |
| 15 | **Evaluación G1** | Agente 5 | 26-nov |

### F2 · 27 nov – 3 dic

| # | Tarea | Fecha |
|---:|---|---|
| 16 | Modificador Top of Search **+20 %** solo en campañas con ACoS ToS < 22 % | 27-nov (BF) |
| 17 | Activar N6 (MARCA) | 27-nov |
| 18 | Subir tope de las campañas que cumplen (25 €/día de gasto) | 30-nov (CM) |
| 19 | Evaluación G2 (ACoS rodante 7 d) | 3-dic |

### F3 · 4–16 dic

| # | Tarea | Fecha |
|---:|---|---|
| 20 | Activar N7 (Taza) si el listing está vivo | 4-dic |
| 21 | Evaluación G3 (cobertura de stock ≥ 14 d) | 10-dic |
| 22 | Liberar la reserva flex (2,00 €/día) a la mejor campaña | 10-dic |
| 23 | Cierre G4: pausar todo excepto cola Reyes | 16-dic |

### Extensiones

| # | Tarea | Fecha |
|---:|---|---|
| 24 | Extensión 17–21 dic (20 €/día) y G5 | 17–21 dic |
| 25 | Reactivar línea Reyes (26-dic → 5-ene, 8 €/día) y G6 | 26-dic |

### 12.1 Precios a corregir (de `02` §8, precio dic-2025)

| SKU | Producto | Hoy | Volver a | Nota |
|---|---|---:|---:|---|
| `21821146CLM` | Set 3 adornos árbol Reyes | 19,37 € | **15,50 €** | +25,0 %; 14 uds en 2025, 0 hoy |
| `306355CLM` | Felpudo Navidad | 25,08 € | **20,91 €** | +19,9 %; 25 uds en 2025 |
| `27394SGFBA` | Taza con caja de regalo | 16,00 € | **14,55 €** | 54 uds en 2025 (top-1); desbloquea N7 |
| `253253CLMFBA` | Azucarero con tapa | 15,00 € | **12,93 €** | 46 uds en 2025 |
| `40071MDFBA` | Tapete Poker | 12,95 € | **9,46 €** | +36,9 % |
| `2182105CLM` | Caja limpiazapatos | **198,05 €** | 28,50 € | **error de catálogo**, no decisión de precio |

---

## 13. Decisiones que requieren OK del usuario

| # | Decisión | Importe / alcance | Si no hay OK | Urgencia |
|---:|---|---|---|---|
| **1** | **Pausar las 8 campañas de §5.2** (BINGO + SP-3041311) | 23,06 €/día de tope; 46,28 € de gasto 30 d con 25,95 € de retorno | Se queda el tope donde está y **no hay envelope** para NAV: el plan no se ejecuta | **9-nov** |
| **2** | **Reactivar los 19 SKU top-2025** (10 mínimo) y **bajar 6 precios** (§12.1) | Riesgo de precio: −9,8 % de media ponderada en el Top 40 | G0 falla → escenario conservador (ACoS 28,9 %, −11 €) | **10-nov** |
| **3** | **Crear las 6 campañas NAV en pausa** con la arquitectura de §5.3 | 20,50 €/día de tope, 13,15 €/día de gasto esperado | No hay plan navideño; la cuenta sigue a 34,7 % de ACoS | **11-nov** |
| 4 | **Verificación física de stock** de los 10 ASIN (sustituir el "99") | ~1 hora de almacén | Solo se anuncia lo FBA verificado: 3 ASIN / 32 uds | 10-nov |
| 5 | **Aprobar el escenario base (20 €/día)** frente a conservador (10,00) o agresivo (30,00) | 760 € en 38 días | Base es el único dentro del límite del 25 % | 12-nov |
| 6 | **Ampliar a agresivo** solo si G2 (3-dic) da ACoS ≤ 22 % | +380 € (1.140 € vs 760 €) | Base se mantiene | 3-dic |
| 7 | **Comprar/reponer stock** de los 3 SKU con más rotación (buzón, carta, felpudo) | Por confirmar con almacén | El plan se queda en 32 uds FBA + 21 FBM | 10-nov |
| 8 | **Aprobar la extensión 17–21 dic (100 €) y la cola Reyes (88 €)** | 188 € | Se cierra el 16-dic y se pierde el 22 % del mes (S52) + el 68 % de la línea Reyes | 10-dic |

---

## 14. Trazabilidad de cifras

| Cifra | Valor | Fuente | Fecha |
|---|---:|---|---|
| Tope activo / gasto real / uso | 39,31 € / 7,83 € / 20 % | `advertising:campaigns` | 2026-11-08 11:41 |
| ACoS cuenta / activas | 34,73 % / 31,3 % | `ads:report:campaigns` | 2026-10-07→11-05 |
| CPC / CVR / AOV cuenta | 0,1906 € / 3,01 % / 18,25 € | idem (cálculo §3.1) | idem |
| Beneficio tras Ads | −137,54 € | `advertising:profitability` | 2026-10-07→11-05 |
| Gasto en SKU `leak` | 82,2 % (385,49 €, ACoS 79,7 %) | idem | idem |
| BEA mediano | 28,1 % | `ads:margins` (164 SKU) | 2026-11-08 11:23 |
| Placement ToS / Detail | 24,4 % / 80,4 % | `ads:report:placements` | 2026-10-07→11-05 |
| Stock FBA núcleo | 3 ASIN / 32 uds | `inventario_fba.csv` | 2026-11-08 |
| Stock FBM buzón | 21 uds | `Stock Web 20261108.csv` | 2026-11-08 07:04 |
| Uplift diciembre | 1,57× / 1.286 uds 9-nov→16-dic | `ventas_2025.csv` (02 §4) | 2025 / proy. 2026 |
| Cierre de demanda | 21-dic (S52 = 22 % del mes) | `ventas_2025.csv` (02 §2.2) | 2025 |
| `taza navidad` | 50.270 búsq./mes · 13 impr. nuestras | Brand Analytics SQP | dic-2025 |
| Pujas de referencia | 0,10–0,34 € | `03-keywords-competencia.csv` | 2026-10-07→11-05 |

**Lo que este plan NO afirma:** stock real por encima de 99 uds; precio de competidores; pujas o negativas activas; estado actual de los listings (dato de 2026-09-24); margen neto por SKU navideño (sin `feesTotal`); rentabilidad de la Navidad 2025 (no hay datos de Ads de nov–dic 2025).

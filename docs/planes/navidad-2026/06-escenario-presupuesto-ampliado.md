# 06 · Escenario de presupuesto ampliado, sin apagar campañas

**Decisión del usuario (2026-11-08):** aumentar presupuesto y **no pausar** ninguna campaña.
**Sustituye a:** §5.2 (pausas), §5.5 (cuadre), §8 (escenarios) y §13 (decisiones) de `05-plan-campanas.md`.
**Vigente:** todo lo demás del plan (catálogo, keywords, negativas, KPIs, checklist y calendario).

**Estado 2026-11-08:** opción C aprobada. 6 campañas NAV preparadas en `08-campanas-NAV-crear.xlsx` (pausa); la API de Ads da 401, se cargan por bulk. Reposición núcleo: 246 uds (`08-reposicion-prioritaria.csv`).

---

## 1. Qué cambia y qué no

| | v1 (plan original) | **v2 (esta versión)** |
|---|---|---|
| Campañas existentes | Pausar 8 (BINGO + SP-3041311) | **Las 15 siguen activas** |
| Presupuesto | 39,31 €/día (sin cambios) | **59,31 €/día (+20,00 €/día, +51 %)** |
| Gasto real esperado | 20,00 €/día | **24,70 €/día** (+16,87 €/día vs hoy) |
| Campañas nuevas | 6 NAV | **6 NAV + 2 condicionadas + reserva** (sin cambios) |
| ACoS de las activas | 31,3 % | **24,2 %** |
| Coste de no apagar | 0 € | **0,80 €/día (30 € en 38 días) en 3 campañas sin ventas** |

**Lo que NO se toca:** estructura de campañas, keywords, negativas, calendario y puertas. Solo cambia de dónde sale el dinero y cuánto se pone.

---

## 2. Cuadre del presupuesto v2

### 2.1 Campañas existentes — todas activas (11 filas; SP-3041311 agrupa sus 5 campañas)

| Campaña | Tope hoy | **Tope v2** | Gasto esp. | ACoS esp. | Acción |
|---|---:|---:|---:|---:|---|
| `PF \| ES \| AUTO \| Varios` | 5,00 € | **7,00 €** | 2,50 € | 23,5 % | +40 % tope (ganadora) |
| `PF \| ES \| AUTO \| Hogar y cocina` | 5,00 € | **6,00 €** | 3,20 € | 27,5 % | +20 % tope, vigilar |
| `PF \| ES \| AUTO \| Salud y cuidado personal` | 1,00 € | **1,50 €** | 0,50 € | 20,1 % | +50 % tope |
| `PF \| ES \| AUTO \| Moda` | 1,00 € | **1,50 €** | 0,35 € | 16,8 % | +50 % tope |
| `PF \| ES \| MANUAL \| ASIN` | 2,25 € | **3,50 €** | 1,20 € | 11,9 % | +56 % (mejor ACoS) |
| `PF \| ES \| MANUAL \| EXACTA` | 1,00 € | **0,75 €** | 0,60 € | 47,6 % | −25 % tope |
| `PF \| ES \| MARCA` | 1,00 € | **1,00 €** | 0,20 € | ~25 % | mantener |
| `PF \| ES \| BINGO \| AUTO` | 5,35 € | **4,00 €** | 0,70 € | ~70 % | **sigue activa**; −25 % puja |
| `PF \| ES \| BINGO \| MANUAL \| EXACTA` | 8,44 € | **4,00 €** | 0,40 € | **0 ventas** | **sigue activa**; −25 % puja |
| `PF \| ES \| BINGO \| MANUAL \| ASIN` | 1,27 € | **1,00 €** | 0,10 € | 0 ventas | mantener |
| `PF \| ES \| SP-3041311` (5 campañas) | 8,00 € | **4,00 €** | 0,30 € | 0 ventas | **siguen activas**; tope contenido |
| **Subtotal** | **39,31 €** | **34,25 €** | **10,05 €** | **25,1 %** | |

> Las 4 campañas con tope recortado **no se pausan**: siguen `enabled` y conservan su puja (salvo las dos BINGO, −25 %). El recorte de techo solo limita el daño máximo si Amazon les da más tráfico; hoy gastan 0,52–0,85 €/día, así que el efecto real es mínimo.

### 2.2 Campañas NAV — el incremento va aquí

| Campaña | Tope | Gasto esp. | ACoS esp. |
|---|---:|---:|---:|
| N1 `NAV \| AUTO \| Reyes` | 4,00 € | 2,40 € | 23,7 % |
| N2 `NAV \| EXACTA \| Reyes` | 6,00 € | 4,50 € | 23,7 % |
| N3 `NAV \| FRASE \| Reyes` | 2,50 € | 1,60 € | 23,7 % |
| N4 `NAV \| EXACTA \| Envoltorio` | 3,00 € | 2,00 € | 25,0 % |
| N5 `NAV \| AUTO \| FBA verificado` | 4,00 € | 2,20 € | 23,1 % |
| N6 `NAV \| MARCA` | 1,00 € | 0,45 € | 20,0 % |
| N7 `NAV \| EXACTA \| Taza` (condicionada) | 1,50 € | 0,90 € | 23,7 % |
| N8 `NAV \| ASIN \| Competencia` (condicionada) | 1,06 € | 0,60 € | 22,0 % |
| Reserva flex | 2,00 € | 0,00 € | — |
| **Subtotal** | **25,06 €** | **14,65 €** | **23,6 %** |

### 2.3 Total

| Bloque | Tope/día | Gasto esp. | Ventas esp. | ACoS |
|---|---:|---:|---:|---:|
| Existentes (15 activas) | 34,25 € | 10,05 € | 39,99 € | 25,1 % |
| NAV (6 + 2 condicionadas + reserva) | 25,06 € | 14,65 € | 62,16 € | 23,6 % |
| **Total** | **59,31 €** | **24,70 €** | **102,15 €** | **24,2 %** |

**38 días (9-nov → 16-dic):** gasto **939 €**, ventas atribuidas **3.882 €**, ACoS **24,2 %**, beneficio vs break-even mediano (28,1 %) **+152 €**.

---

## 3. La advertencia importante: el techo no es la palanca

Hoy la cuenta gasta **7,83 € de un techo de 39,31 € (20 %)**. Subir el techo a 60 € sin cambiar pujas ni targeting **no haría gastar más**: seguirías en ~8 €/día. Lo que activa el gasto es:

1. **6 campañas NAV nuevas** con keywords y ASIN que hoy no existen → ~14,65 €/día de gasto nuevo.
2. **Subir el techo de las 4 campañas rentables** (Varios, Salud, Moda, MANUAL ASIN) para que puedan comprar más tráfico → ~2,2 €/día más.
3. **Mantener las 15 activas** y contener las 3 que no venden con −25 % de puja, no con pausa.

Por eso el plan es “presupuesto + estructura”, no “más dinero al mismo piloto automático”.

---

## 4. Tres niveles de inversión (elige uno)

| Nivel | Techo/día | Gasto 38 d | Ventas 38 d | ACoS | Beneficio vs BEA | Cuándo |
|---|---:|---:|---:|---:|---:|---|
| **N1 · Recomendado** | **60 €** | **939 €** | **3.882 €** | **24,2 %** | **+152 €** | Arranque 9-nov |
| N2 · Ambicioso | 80 € | 1.281 € | 5.016 € | 25,5 % | +131 € | Solo si G1 (26-nov) da CVR ≥3,5 % y ACoS NAV ≤23 % |
| N3 · Máximo | 100 € | 1.547 € | 5.738 € | 27,0 % | +62 € | No recomendado: el euro incremental compra a 30–33 % de ACoS, por encima del break-even 28,1 % |

**Lectura:** a partir de ~60 €/día, cada euro extra rinde peor que el margen que protege. N2 tiene sentido **solo si la conversión mejora** (más Prime, mejor precio, ficha reactivada); si no, es comprar volumen con pérdida marginal. N3 queda descartado salvo que el usuario acepte explícitamente ACoS > 27 %.

---

## 5. Calendario de gasto por fase

| Fase | Fechas | Gasto/día | Techo/día | Puerta |
|---|---|---:|---:|---|
| F0 Cimientos | 9–11 nov | 8–10 € | 39,31 € | **G0 11-nov:** ≥10 listings reactivados + stock verificado + precio corregido |
| F1 Descubrimiento | 12–26 nov | 24–26 € | 59,31 € | **G1 26-nov:** ≥200 clics NAV, CVR ≥3,3 %, ACoS ≤26 % |
| F2 Black Friday / Cyber Monday | 27 nov–3 dic | 30–34 € | 80,00 € (solo si G1) | **G2 3-dic:** ACoS 7 d ≤25 % |
| F3 Pico y última milla | 4–16 dic | 25 € → 15 € tras el 12-dic | 59,31 € | **G3 10-dic:** cobertura ≥14 días por ASIN |
| Extensión S51 | 17–21 dic | 15 € | 39,31 € | **G4 21-dic:** apagar después |
| Cola Reyes | 26 dic–5 ene | 8 € | 25,06 € | **G5 5-ene** |

**Regla de oro del calendario:** el gasto se reduce después del **12-dic** aunque quede presupuesto; el 16-dic es el corte del usuario y el 21-dic el cierre real de conversión.

---

## 6. Riesgos de esta versión

| Riesgo | Impacto | Mitigación |
|---|---|---|
| ACoS modelado 24,2 % asume CPC 0,13–0,14 € y CVR 3,0 % | Cada +0,04 € de CPC sube ~7 pp el ACoS | Pujas topadas por margen; revisión semanal |
| Las 3 campañas sin ventas siguen activas | 0,80 €/día = **30 € en 38 días** sin retorno | Puja −25 % y techo contenido; si siguen a 0 el 26-nov, proponer pausa otra vez con el dato |
| Stock FBM sin verificar (`99` = tope de plantilla) | Clics hacia fichas sin stock | F0 obliga a verificación física de los 10 ASIN |
| Listings top-2025 inactivos | El plan pierde el 70 % de la demanda histórica | Reactivación como puerta G0, no como tarea opcional |
| Sin bulk file del día | Pujas/negativas actuales no verificables | Exportar bulk antes de aplicar; todo se crea en pausa |
| Subir techo no sube gasto por sí solo | Sensación de “no pasa nada” la primera semana | Medir gasto real, no techo; si el 26-nov gasta <15 €/día, el problema es listing/stock, no presupuesto |

---

## 7. Decisiones que necesito

| # | Decisión | Fecha | Bloquea |
|---|---|---|---|
| **1** | **Aprobar techo 60 €/día** (N1) frente a 80 € (N2) o 100 € (N3) | **9-nov** | Todo el plan |
| 2 | Reponer los 6 SKU con demanda (auditoría 8-nov: 4 ya comprables, 13 sin stock) y aprobar 5 precios | 10-nov | G0 |
| 3 | Verificar stock físico de los 10 ASIN a anunciar | 10-nov | N5 y N7 |
| 4 | Crear las 6 campañas NAV **en pausa** y activarlas por olas | 11-nov | F1 |
| 5 | Abrir N2 (80 €/día) solo si G1 cumple | 26-nov | F2 |
| 6 | Extensión 17–21 dic (≈100 €) + cola Reyes (≈88 €) | 10-dic | Cierre |

> **Nada de esto se aplica en Amazon todavía.** El plan se entrega con las campañas en pausa y requiere el bulk file del día para fijar pujas y negativas reales.

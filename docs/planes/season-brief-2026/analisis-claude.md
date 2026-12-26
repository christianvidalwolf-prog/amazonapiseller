# Análisis · Claude
Fecha de corte de los datos: 2026-11-17 (ventas) / 2026-11-08 (Ads) / 2026-11-05 (Buy Box). Todo read-only.

## Veredicto en 5 líneas
1. **El informe describe la marca CRAZE (juguetes: Squishy, Galupy, INKEE). Esta cuenta vende ROCKING GIFTS / Vidal Regalos (decoración, regalo, mineral).** Cero listings y cero ventas con "craze", "galupy", "squish" o "inkee" (catálogo ES, catálogo DE, ventas 2025 y 2026, stock FBA). Casi todo el diagnóstico de la p. 1 es por tanto **no verificable o fuera de alcance** con nuestros datos.
2. Lo único medible aquí contradice al informe: tickets <5 €, ausencia de calendarios de adviento y ACoS ya por encima del límite.
3. Las cifras externas (157.930 compras, 3,60 M€, −58 % Google, 85 % enlaces muertos, 0 A+) son plausibles pero **sin metodología, sin capturas y sin fuente exportable**.
4. De los 15 quick wins, 8 son de la tienda web (fuera de la cuenta Amazon) y 3 piden más gasto en Ads cuando el ACoS ya incumple el guardrail.
5. Es un documento de venta ("con acceso de lectura podemos empezar ya"). **No ceder acceso** hasta aclarar de qué cuenta/marca habla y recibir las pruebas.

## 1. Afirmaciones del informe: verificación
| # | Afirmación | Veredicto | Dato real | Fuente |
|---|---|---|---|---|
| 1 | "157,930 purchases · EUR 3.60m" en las 4 búsquedas | NO VERIFICABLE | Aritmética coherente (≈22,8 €/compra), pero son badges "comprado el mes pasado" de Amazon, que se muestran redondeados y por producto; sumarlos es una estimación, no una medición | Texto del informe |
| 2 | "CRAZE under 1 %" / "Not one CRAZE calendar on page 1" | NO VERIFICABLE | Una captura SERP de un día (29-oct), sin ASINs ni geografía. Nuestra cuenta no vende CRAZE | catálogos ES/DE (0 coincidencias) |
| 3 | "Even people searching for CRAZE: 9 % goes to CRAZE, 16 of 21 ads from others" | NO VERIFICABLE | Mezcla ranuras (76 %) con euros (91 %) sin explicar cómo se estiman los euros | Informe p. 1 |
| 4 | "craze: 18 of 22 ads · galupy: 14 of 21" | NO VERIFICABLE | Sin propietario de marca no hay Brand Analytics ni Ads de esas marcas aquí | — |
| 5 | "0 Premium A+ · 0 Brand Story on eight marketplaces" | MATIZADO | Existe biblioteca construida (`craze-adventskalender-*`, `craze-cavally-a-plus`, `craze-magic-dough-…-a-plus`). "Construido" ≠ "publicado"; lo segundo solo lo prueba Seller Central. Para ROCKING GIFTS no hay evidencia | `/Users/christianvidalwolf/A+/` |
| 6 | "Google −58 % visibility · 85 % dead old links" | NO VERIFICABLE | Necesita Search Console/Ahrefs de la web CRAZE. Ningún fichero local lo contiene. No es la web de esta cuenta (vidalregals.com) | — |
| 7 | "Pre-order app still active" | NO VERIFICABLE | Estado de una web el 29-oct; hoy no comprobable | — |
| 8 | "1 in 3 items under EUR 5" | **FALSO** para esta cuenta | Pedidos <5 €: **132 de 2.185 = 6,0 %**. Líneas con precio unitario <5 €: **7 de 2.105 = 0,3 %**. Tramos: 5–10 € 7,3 %; 10–20 € 34,7 %; 20–40 € 36,3 %; >40 € 15,6 % | `ventas_2026.csv` (16-sep→17-nov, 59.807 €) |
| 9 | "Squishy calendars… EUR 230,000 a month · 23 ad slots" | FUERA DE ALCANCE | No vendemos squishy ni juguetes | catálogos |
| 10 | "87 % of searches Oct–Dec; Nov 6,2×" | NO VERIFICABLE | Dato de Google Trends/Keyword Planner, no de la cuenta; "301.000" sin fuente | — |
| 11 | "Children's brand with at least EUR 850,000 on Amazon" | NO VERIFICABLE | Sin nombre ni prueba. Referencia: esta cuenta facturó **293.719 €** en 2025 (12.254 líneas) | `ventas_2025.csv` |
| 12 | "Purchases… last month" (frase "much of it is going past CRAZE") | MATIZADO | En nuestra cuenta: 0 ventas de "kalender/adviento"; 8 Adventskalender DE (47–200 €) **Inactive, stock 0** | `de_all_listing_report.tsv` |

Nota de contexto: lo único "adviento" vendido son 3 calendarios perpetuos de madera en 2026 (77,25 €) y 16 uds en 2025 (396 €): no es demanda de adviento infantil.

## 2. Los 15 quick wins, uno a uno
Prioridad = valor real para esta cuenta con sus datos (1 = primero). "Aplica" se refiere a la cuenta de ROCKING GIFTS.
| # | Quick win | ¿Aplica? | ¿Ya hecho? | Esfuerzo real | Efecto real | Prioridad |
|---|---|---|---|---|---|---|
| 1 | Fecha de entrega en vez de "Pre Order" | Solo web CRAZE | No verificable | Bajo | Medio si es cierto | 9 |
| 2 | Calendarios propios a búsquedas con Ads | No: no vendemos CRAZE; ACoS 30 d ES 31,8 %, DE 52,7 %, FR 32,6 %, IT 33,2 % (límite 25 %) | — | Alto (pujas ≤1,50 €) | Negativo mientras ACoS > límite | 15 |
| 3 | Recuperar búsquedas de marca | Parcial: ROCKING GIFTS sí. Buy Box en 26 ASIN vigilados: 18 terceros, 6 míos | No verificable | Medio | Medio | 4 |
| 4 | Emails de bienvenida | Web | No verificable | Bajo | Bajo-medio | 10 |
| 5 | Campaña Meta adulta | Web/Meta | — | Medio | Incierto; sin ROAS comparable | 12 |
| 6 | Barra de envío gratis | Web | — | Bajo | Bajo: ticket ya es 10–40 € en 71 % | 11 |
| 7 | Sets/add-ons y pedido mínimo | Sin base: <5 € es 6 % | — | Medio | Marginal | 14 |
| 8 | Entradas por edad/ocasión/presupuesto | Web, razonable | No verificable | Medio | Medio | 8 |
| 9 | Redirecciones 301 de enlaces viejos | Web; típico y barato | No verificable | Bajo | Alto si el 85 % es cierto | 3 |
| 10 | Reseñas visibles | Web | — | Bajo | Bajo-medio | 7 |
| 11 | Limpiar títulos y precios | Sí, pero ya hay reglas de precio (`fixed_prices.csv`, suelo FBM 1,05×FBA, límites min/max) | Parcial | Medio | Medio | 2 |
| 12 | Brand Story/A+ Premium/vídeo | Sí, hay material; publicación no verificable | Parcial (construido) | Medio-alto | Medio, pero la Navidad ya está en curso | 5 |
| 13 | Páginas más rápidas en móvil | Web | — | Medio | Medio | 6 |
| 14 | Solo compras como conversión en Ads | Sí, bueno en principio | No verificable | Bajo | Calidad de datos | 1 |
| 15 | TikTok/Instagram con creadores adultos | Marketing | — | Alto | Incierto | 13 |

Esfuerzo/efecto del informe: reconoce que "no es una medición". Sus puntos 2, 5 y 15 dependen del trend squishy, que no es nuestro catálogo.

## 3. Lo que el informe no ve (y debería)
Datos que solo da la cuenta:
- **Stock FBA**: 288 SKU con unidad, **656 disponibles** en total (`inventario_fba_con_stock.csv`). Anunciar sin stock quema presupuesto; el informe ya lo hace con adviento (8 listings DE a 0).
- **Rentabilidad Ads**: campañas nuevas ES con –68,47 € tras publicidad, 67 productos en pérdida por 178,56 € (`informes-ads/2026-11-08.html`). El informe sugiere más gasto sin ver márgenes.
- **Buy Box**: 18 de 26 ASIN con Buy Box de terceros (`otros_vendedores_ES_2026-11-05.csv`); ganar visibilidad sin Buy Box no vende.
- **Devoluciones**: 106 registros (1-sep→16-nov); motivo principal DAMAGED_BY_FC (23), después DEFECTIVE y QUALITY_UNACCEPTABLE (11 cada uno) (`devoluciones_2026.csv`).
- **Mix de países**: ES 59,7 % · DE 15,0 % (8.970 €) · FR 14,8 % · IT 9,0 %. Un informe centrado solo en Amazon.de ve el 15 %.
- **Estacionalidad real**: dic-2025 = 1.015 pedidos ES; nuestro pico es regalo/decoración, no adviento infantil.
- **Reglas de precio**: suelo, precio fijo, FBM/FBA, límites min/max. "Stays at or above retail" (#11) choca con la replicación DE/FR/IT y las reglas del feed diario.

## 4. Errores de razonamiento / señales de venta
- Cierra con "con acceso de lectura podemos empezar ya" y "ya mapeamos los detalles… se los damos a quien lo lleve": el detalle se retiene como cebo.
- Pide acceso a Seller Central para "confirmar todo en tus datos": la verificación debería ir antes, con capturas con fecha.
- Mezcla en una página hechos medidos (SERP del día), estimaciones (badges, euros) y opiniones (esfuerzo/efecto) sin etiquetarlos.
- "Compras" de badge = última 30 días por producto, no ventas de CRAZE ni de categoría; sumar badges de competidores cuenta ventas de otros como "demanda que pasa de largo".
- Foto de un solo día (29-oct), una sola geografía (Amazon.de), una captura de anuncios (patrocinados rotan).
- "At least EUR 850,000" sin marca: credencial no comprobable.
- Atribuye todo a "settings, content and campaigns… within days": simplista; sin coste, sin ROAS, sin cronograma.
- Nunca menciona stock, Buy Box, margen ni ACoS: sin esos datos, "más Ads" es una recomendación sin guardrail.

## 5. Qué haría yo primero
1. **Aclarar el sujeto**: pedir a behyped el ASIN/URL de cada afirmación y qué cuenta/marca es "CRAZE". Si es otro seller, no es nuestro informe. Coste: 0 €. Fuente: ni el catálogo ES ni el DE de esta cuenta tienen un solo producto CRAZE.
2. **Frenar gasto con ACoS > 25 %** antes de ampliar: DE 52,7 %, IT 33,2 %, FR 32,6 %, ES 31,8 % (30 d al 8-nov), con –68,47 € de beneficio tras Ads en campañas nuevas (`informes-ads/2026-11-08.html`).
3. **Mirar la Buy Box de los 18 ASIN en manos de terceros** antes de pagar visibilidad (`otros_vendedores_ES_2026-11-05.csv`), y publicar solo el A+ ya construido de los top sellers si Seller Central confirma que no está (no verificable aquí).

**Contratar / ceder acceso**: no ahora. Si se cede, solo lectura (Brand Analytics/Ads), con NDA, alcance por escrito y entregables con fecha. **Humo**: #7, #5, #15 como "alto efecto"; la cifra 3,60 M€ como argumento de demanda propia.

## 6. Fuentes consultadas
- `docs/planes/season-brief-2026/00-contexto-comun.md`, `brief-behyped-texto.txt` (2026-10-29)
- `ventas_2026.csv` (2026-09-16→11-17), `/Users/christianvidalwolf/AMAZON AWS SP-API/ventas_2025.csv` (año 2025)
- `catalogo_completo.csv` (ES), `de_all_listing_report.tsv` (DE)
- `inventario_fba_con_stock.csv`, `devoluciones_2026.csv` (1-sep→16-nov), `otros_vendedores_ES_2026-11-05.csv`
- `/Users/christianvidalwolf/AMAZON AWS SP-API/informes-ads/2026-11-08.html`
- `/Users/christianvidalwolf/A+/` (listado de carpetas, `craze-adventskalender-qc-report.md`)
- No usado: Supabase, Search Console, Brand Analytics (no disponibles); no se comprobó nada web en vivo.

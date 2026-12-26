# Análisis · Codex (verificación cuantitativa)

## Veredicto en 5 líneas

El informe mezcla métricas externas no auditables y hechos de cuenta.
2025: 11.382 pedidos, 292.224,02 €; ventana 2026: 1.908, 55.169,53 €.
Alemania: 18,5 % del revenue 2025 y 14,6 % en 2026.
DE tiene 7 Adventskalender explícitos, todos inactivos/0; activos ES/DE: 12.613/12.041.
Ads 8-nov: ACoS DE 52,7 %; no prueba oportunidad en calendario infantil.

## 1. Afirmaciones del informe: verificación

| # | Afirmación (cita literal corta) | Veredicto | Dato real | Fuente |
|---|---|---|---|---|
| 1 | “157,930 purchases / EUR 3.60m” para cuatro búsquedas | NO VERIFICABLE | No hay reporte de compras Amazon por consulta disponible; no equivale a pedidos CRAZE. | Informe, p.1; snapshots Ads no son ventas de categoría. |
| 2 | “48,760 purchases / EUR 1.03m” para “Adventskalender Kinder” | NO VERIFICABLE | Amazon Search Query Performance por esas consultas/categoría no está en los ficheros consultados. | Informe, p.1. |
| 3 | CRAZE “under 1%” / “CRAZE 0” | NO VERIFICABLE | No tenemos share of voice/ventas por esos términos. Sí: 0 pedidos enviados 2026 cuyo nombre incluya kalender/adventskalender (búsqueda literal del CSV); no demuestra cero ventas totales de mercado. | `ventas_2026.csv`, ventana 16-sep–17-nov. |
| 4 | Google: promedio anual 1; 87% búsquedas oct–dic; pico noviembre 301.000, 6,2× promedio | NO VERIFICABLE | No se facilitó serie, herramienta, país, tipo de concordancia ni fecha de extracción que permita replicar los valores. | Informe, p.1. |
| 5 | Squishy Adventskalender: 230.000 €/mes y 122.000 € el 18-oct; 23 slots | NO VERIFICABLE | No hay Ads/SQP para ese término; catálogo/pedidos propios no miden mercado ni slots publicitarios. | Informe, p.1. |
| 6 | Marca: 9 de 10 euros a terceros; 18/22 anuncios “craze”, 14/21 “galupy” | NO VERIFICABLE | Sin captura reproducible de búsqueda/fecha, gasto atribuible ni reporte de impresiones compartidas. | Informe, p.1. |
| 7 | “0 Premium A+ / 0 Brand Story” | MATIZADO | La biblioteca local incluye módulos A+ y Brand Story; esto prueba construcción, no publicación activa en marketplace. El estado publicado no se verificó en cuenta. | Biblioteca `/Users/christianvidalwolf/A+/`; informe p.1. |
| 8 | “−58% visibility”, “85% dead old links” | NO VERIFICABLE | No se aportaron series Search Console, analítica ni inventario de URLs/errores. | Informe, p.1. |
| 9 | “Pre-order app still active”; “Last chance” segundos tras welcome | NO VERIFICABLE | No se hizo auditoría web archivada ni medición de flujo en esta tarea. | Informe, p.1. |
| 10 | “1 in 3 items under EUR 5” | FALSO para CRAZE | En pedidos Amazon enviados 2026, 0,3% de líneas tienen importe <5 €; agregando líneas por pedido, 0,2% de pedidos queda bajo 5 €. En 2025: 0,6% líneas / 0,5% pedidos. | CSV 2025 y 2026; reglas de cálculo abajo. |
| 11 | “1,015 pedidos ES en diciembre 2025” (contexto de auditoría) | MATIZADO | CSV: 964 pedidos Amazon ES enviados y 20.210,76 € en diciembre; 1.015 no coincide usando pedido único, status Shipped y fecha de compra. | `ventas_2025.csv`. |
| 12 | Amazon.de listing Adventskalender y stock | MATIZADO | 27 títulos incluyen “kalender”; 7 incluyen “Advent” explícito. Los siete están Inactive, cantidad reportada 0, precios 47,10–200,05 €. El contexto común decía 8: corte/criterio arroja uno menos. | `de_all_listing_report.tsv` (listing report; fecha de copia no embebida). |
| 13 | Activos ES/DE | CONFIRMADO | ES 12.613/31.604 Active; DE 12.041/32.338. | `catalogo_completo.csv`, `de_all_listing_report.tsv`. |
| 14 | Ventas 2026 y cuota DE | MATIZADO | Ventana indicada: 1.908 pedidos únicos, 55.169,53 € de líneas enviadas. ES 59,7%; DE 14,6% (8.059,71 €); FR 15,1%; IT 9,0%; BE 1,5%; NL 0,1%. No anualizar: incluye 16-sep a 17-nov, noviembre parcial. | `ventas_2026.csv`. |
| 15 | “Amazon Europe” para recomendaciones de contenido | MATIZADO | Reporte Ads 8-nov: ACoS 30d ES 31,8%, DE 52,7%, FR 32,6%, IT 33,2%; gasto/ventas ads 30d respectivamente 238,22/750,21 €, 64,42/122,28 €, 106,59/326,69 €, 83,16/250,54 €. No es ACoS total de cuenta: el HTML lo rotula campañas nuevas. | `informes-ads/2026-11-08.html`. |

**Método:** pedidos Amazon `Shipped`, `item-price` (sin shipping/tax), deduplicados por `amazon-order-id`; excluye cancelados, pendientes y canal no Amazon. Ticket = revenue/pedido. Ventana 2026: 63 días, noviembre parcial.

| Periodo | Pedidos | Revenue | Ticket medio | <5 € pedidos / líneas | 20–<40 € pedidos | >40 € pedidos |
|---|---:|---:|---:|---:|---:|---:|
| 2025 completo | 11.382 | 292.224,02 € | 25,67 € | 0,5% / 0,6% | 33,0% | 12,7% |
| 16-sep–17-nov 2026 | 1.908 | 55.169,53 € | 28,91 € | 0,2% / 0,3% | 38,6% | 16,2% |

| Marketplace | 2025 pedidos / ventas | Sep–nov 2026 pedidos / ventas |
|---|---:|---:|
| ES | 7.305 / 164.877,63 € | 1.267 / 32.938,39 € |
| DE | 1.680 / 53.948,65 € | 257 / 8.059,71 € |
| FR | 1.337 / 43.376,13 € | 225 / 8.313,84 € |
| IT | 895 / 23.134,55 € | 147 / 4.968,31 € |
| BE | 105 / 3.193,26 € | 9 / 836,43 € |
| NL | 25 / 722,40 € | 2 / 52,85 € |

Ventas mensuales 2025 en € para ES/DE/FR/IT: ene 12.812,81/4.159,72/3.008,04/1.496,84; feb 12.217,81/4.558,40/3.859,36/1.571,68; mar 13.577,33/4.459,69/2.347,57/1.673,08; abr 13.460,94/3.869,36/1.999,21/1.650,79; may 13.445,49/3.696,65/2.383,63/1.522,22; jun 11.295,84/3.612,82/3.223,38/1.860,57; jul 12.786,77/4.961,49/2.416,79/1.354,04; ago 14.513,02/3.928,81/2.658,18/1.760,77; sep 14.009,43/4.669,79/4.152,32/2.249,67; oct 12.597,10/3.597,79/3.837,13/2.144,29; nov 13.950,33/5.317,02/3.995,58/2.738,90; dic 20.210,76/7.117,11/9.494,94/3.111,70. 2026 por mes (ES/DE/FR/IT): sep 8.359,49/2.309,40/1.488,27/1.501,19 €; oct 13.365,19/3.246,06/2.984,36/1.982,64 €; nov parcial 11.213,71/2.504,25/3.841,21/1.484,48 €.

## 2. Los 15 quick wins, uno a uno

| # | Quick win | ¿Aplica? / ¿hecho? | Esfuerzo y efecto verificable | Prioridad |
|---|---|---|---|---:|
| 1 | Checkout/prepedido calendario | No probado / no verificable | Auditar tienda; impacto desconocido | 15 |
| 2 | Ads calendarios | No: 7 DE inactivos/0 / no verificable | Reactivar y validar margen primero | 14 |
| 3 | Defender marca | Puede aplicar / sin snapshot de búsquedas | Share de impresiones y ventas no disponible | 8 |
| 4 | Emails bienvenida | Puede aplicar / no verificable | Revisar flujos; conversión no medida | 12 |
| 5 | Campaña social adultos | Hipótesis / no verificable | Test atribuido; sin dato de retorno | 13 |
| 6 | Barra envío gratis | Puede aplicar / no verificable | AOV Amazon 28,91 € no demuestra efecto web | 10 |
| 7 | Sets/pedido mínimo | Parcial / no verificable | Solo 0,2% pedidos <5 € en 2026 | 9 |
| 8 | Navegación por ocasión | Ajuste dudoso / no verificable | Auditar UX y demanda | 11 |
| 9 | Redirecciones | Puede aplicar / no verificable | 85% enlaces rotos no replicado | 7 |
| 10 | Reseñas tienda | Puede aplicar / no verificable | Requiere auditoría e integración | 6 |
| 11 | Títulos/precios calendario | Solo listings activos / DE inactivos | Resolver estado/stock; 7 listings a 0 | 2 |
| 12 | A+/Brand Story/vídeo | Sí / biblioteca existe, publicación no probada | Verificar por ASIN y marketplace | 4 |
| 13 | Velocidad móvil | Puede aplicar / no verificable | Medir Core Web Vitals antes de priorizar | 5 |
| 14 | Una conversión por canal | Sí / setup no verificable | Alinear eventos; evita doble conteo | 3 |
| 15 | TikTok/Instagram | Hipótesis / no verificable | Test; Squishy no prueba demanda CRAZE | 1 |

Prioridad orientativa: desbloquear listing/stock antes de gastar; esfuerzo/efecto de behyped son opinión, no medición.

## 3. Lo que el informe no ve (y debería)

Faltan Buy Box, devoluciones, stock FBA/FBM y rentabilidad neta por oferta. El reporte 8-nov da margen tras Ads de −68,47/−15,89/+2,36/+11,08 € (ES/DE/FR/IT). Snapshot ES 17-nov: últimos 7 días, 467,90 € gasto y 1.169,87 € ventas atribuidas (ACoS 40,0%); no comparar atribución Ads con revenue total.

## 4. Errores de razonamiento / señales de venta

- La ventana de 63 días (noviembre parcial) no permite anualizar ni probar aceleración; existe año completo 2025.
- “Compras por producto” no define si son unidades, pedidos o atribución a ficha; no equivale a pedidos únicos.
- Google mide interés, no ventas Amazon. Cuatro keywords tampoco representan el mercado, menos aún calendarios infantiles frente al catálogo CRAZE.
- Rankings, ads competidores, links rotos y checkout no incluyen capturas/método. El PDF termina ofreciendo servicios.

## 5. Qué haría yo primero (3 acciones, con cifra y fuente)

1. Investigar los 7 Adventskalender DE inactivos/0 y conciliar el octavo reportado; no anunciar sin oferta comprable (`de_all_listing_report.tsv`).
2. Revisar Ads DE: ACoS 52,7% vs límite 25%; 64,42 € gasto/122,28 € ventas en 30 días (`informes-ads/2026-11-08.html`).
3. Preparar stock para diciembre: ES 2025 tuvo 964 pedidos y 20.210,76 €, vs octubre 575 y 12.597,10 € (`ventas_2025.csv`).

## 6. Fuentes consultadas (ruta + fecha)

- Contexto e informe `docs/planes/season-brief-2026/`; informe 29-oct-2026.
- `/Users/christianvidalwolf/AMAZON AWS SP-API/ventas_2025.csv`; año natural por purchase-date.
- `ventas_2026.csv`; cobertura declarada 16-sep–17-nov-2026; incluye estados y líneas de pedido.
- `catalogo_completo.csv` ES y `de_all_listing_report.tsv` DE; snapshots locales sin fecha dentro del contenido.
- `/Users/christianvidalwolf/AMAZON AWS SP-API/informes-ads/2026-11-08.html`; datos Ads hasta 5-nov para ventana 30d.
- Supabase snapshots consultados solo lectura: `ads:report:campaigns:762549976728574` y perfiles país; `updated_at` 17-nov-2026.
- Reproducción (Python estándar): `csv.DictReader(open(path, encoding='utf-8-sig'), delimiter=';')`; filtrar Shipped y fecha; sumar `item-price`, agrupar por pedido, canal y mes. Listings: contar Active y filtrar títulos por `kalender`/`advent`. Ads: extraer KPI HTML o sumar `cost`, `sales7d`, `purchases7d` del snapshot.

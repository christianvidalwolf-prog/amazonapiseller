# Análisis · GLM (lectura de negocio: margen y euros)

## Veredicto en 5 líneas

El dinero **no está en Adventskalender**: facturamos **0 €** en esa categoría en 2025 (308.939 €) y en 2026 (64.215 €, 16-sep→17-nov). El TAM del informe (157.930 compras / 3,60 M€) es de calendarios de juguete con ticket medio **22,8 €**, mercado que no vendemos; nuestros 8 calendarios (47–200 €) están inactivos con stock 0, salvo el fieltro ES (activo, 99 u FBM, 0 ventas). La temporada monetizable es la del catálogo general: diciembre-2025 = **42.620 € (+76 % sobre la media mensual)**, con FR +144 % y ES +47 % de uplift, y 2026 **+26 %** vs 2025. La ofensiva DE no tiene caso: es el 14,9 % de la facturación, su uplift de diciembre (+32 %) es de los más flojos y su ACoS (52,7 %) ya supera el break-even. Restricción dura: **656 unidades FBA vendibles** en toda la cuenta.

## 1. Afirmaciones del informe: verificación

| # | Afirmación (cita literal corta) | Veredicto | Dato real | Fuente |
|---|---|---|---|---|
| 1 | "157,930 purchases / EUR 3.60m" en las 4 búsquedas grandes | **FUERA DE ALCANCE** | Ticket medio 22,8 € = juguete infantil. 0 ventas "kalender/advent" en 2025 y 2026. TAM real nuestro: **0 € histórico**; techo 2026 = fieltro ES, 99 u × 42,10 € = **4.168 € brutos** | `ventas_2025.csv`, `ventas_2026.csv` |
| 2 | "Adventskalender Kinder": 48.760 compras, "CRAZE 0" | **CONFIRMADO con matiz** | 0, y es de esperar: no existe ningún "Adventskalender Kinder" en catálogo. La página 1 que citan es de una categoría que no vendemos | `de_all_listing_report.tsv` |
| 3 | Squishy calendars, "EUR 230,000 a month" | **FUERA DE ALCANCE** | Tendencia de juguete; ningún squishy en catálogo ni en ventas | `catalogo_completo.csv` |
| 4 | "1 in 3 items under EUR 5" | **FALSO (en Amazon)** | 5,9 % de los pedidos <5 €; 39,6 % entre 20-40 €; 18,4 % >40 €. Ticket medio 2025: ES 22,63 €, DE 31,82 € | `ventas_2026.csv`, `ventas_2025.csv` |
| 5 | Calendarios de madera a "47–200 €" | **CONFIRMADO** | 8 listings: DE 47,10–200,05 €; ES 42,10–195,05 €. Dos con **título idéntico** y precios 200,05/60,35 € | `de_all_listing_report.tsv`, `catalogo_completo.csv` |
| 6 | "0 Premium A+ / 0 Brand Story" | **MATIZADO** | Hay biblioteca construida (`craze-adventskalender-*`); "publicado" solo se prueba en la cuenta: no verificable | `/Users/christianvidalwolf/A+/` |
| 7 | (Implícito) negocio capturable con campañas de calendario | **REFUTADO por stock** | 0 stock FBA en los 8 SKUs; el guardrail `alpha=0` (spec §9.1) pausa el anuncio sin stock o Buy Box | `inventario_fba_con_stock.csv`, spec §9.1 |

## 2. Los 15 quick wins, priorizados por € / esfuerzo

| # | Quick win | ¿Aplica? | ¿Ya hecho? | Esfuerzo | Efecto real (€) | Prioridad |
|---|---|---|---|---|---|---|
| 12 | Brand Story, Premium A+ y vídeos | Sí, top sellers | Biblioteca construida; publicación no verificable | Medio | Modesto, transversal: CVR de toda la temporada (dic-25: 42.620 €) | **1** |
| 3 | Defender búsquedas de marca (CRAZE, GALUPY) | Sí, DE/ES | Parcial: campañas MARCA en PF (spec §10.3) | Bajo | No verificable sin bulk; defensa barata | **2** |
| 11 | Limpiar títulos y precios de calendarios | Sí (8 listings) | No (títulos duplicados 200/60 €) | Bajo | **0 € en 2026** (sin stock); higiene 2027 | **3** |
| 1 | Fecha de entrega vs "Pre Order" | No verif. (shop) | ? | Medio | No medible (repo) | 4 |
| 9 | Redirecciones enlaces muertos | No verif. (shop/SEO) | No | Medio | No salva diciembre | 5 |
| 4 | Emails de bienvenida | No verif. (shop) | ? | Medio | No medible | 6 |
| 10 | Reseñas visibles en el shop | No verif. (shop) | ? | Bajo | No medible | 7 |
| 6 | Barra de envío gratis | No verif. (shop) | ? | Bajo | No medible | 8 |
| 8 | Entradas regalo por edad/presupuesto | No verif. (shop) | ? | Medio | No medible | 9 |
| 7 | Sets y pedido mínimo | Premisa falsa en Amazon (5,9 % <5 €) | — | Medio | ~0 € en Amazon | 10 |
| 13 | Páginas más rápidas (móvil) | No verif. (shop) | ? | Medio | No medible | 11 |
| 14 | Una métrica de conversión por canal | Sí (higiene) | Parcial (Ads mide pedidos) | Bajo | 0 € directo | 12 |
| 2 | Calendarios en las búsquedas donde se compra | **No en 2026**: 7/8 inactivos, 0 stock; el guard los pausaría | No | Alto | ~0 € 2026; solo el fieltro (4.168 € techo) | **13** |
| 5 | Campaña IG/FB a padres y abuelos | Audiencia equivocada (juguetes) | No | Alto | Ruido | **14** |
| 15 | TikTok "riding the squishy trend" | No vendemos squishy | No | Alto | **Ruido**: categoría inexistente | **15** |

Ruido aunque suene bien: **15, 5** y la mitad de la lista que es tienda online (#1, 4, 6, 8, 9, 10, 13), con ingresos no medibles con los datos del repo.

## 3. Lo que el informe no ve: economía y operación

- **Economía unitaria.** Margen antes de Ads mediano: **8,07 €/ud (ES, 145 SKUs)** y **8,49 € (DE, 133)**; break-even ACoS mediano **45,4 % ES / 45,8 % DE** (Supabase, 17-nov-2026). La madera cara soporta Ads: el calendario perpetuo (2915126CLMFBA, 25,75 €) deja 14,05 €/ud (BE 54,6 %); ítems de 90–190 € ruedan con BE 45–56 %. **El BE de los 8 calendarios de adviento no está en los datos** (nunca anunciados, sin coste cargado): no verificable. Guardrails: ACoS país ≤ 25 %, regulador al 22 % (§11); ACoS objetivo = 65 % del BE (§9.3); puja máx. 1,50 €; beneficio mínimo 3 €/ud.
- **Estado real de Ads.** ACoS 30 días (08-nov-2026): ES 31,8 % · DE 52,7 % · FR 32,6 % · IT 33,2 % — **los cuatro por encima del 25 %**. Puente de rentabilidad (16-oct→14-nov): beneficio tras Ads **negativo**, ES −191,66 € (gasto 467,90 €, 99 SKUs en fuga) y DE −33,26 € (92,68 €, ACoS 47,6 %). TACoS bajo (ES 2,3 %, DE 2,1 %): el canal es orgánico.
- **Stock y reactivación.** 288 SKUs, **656 u vendibles**, 287 inbound, solo 8 SKUs con ≥10 u. Navideño mejor stockeado: Cartas a los Reyes Magos (41 u, enero). Diciembre: 6 felpudos y 2 mantas. **Ningún calendario tiene FBA**; el fieltro declara 99 u FBM en ES (abierto 21-sep-2026). A 17-nov el adviento está en su tramo final (el informe: 87 % de búsquedas oct–dic): reactivar los 7 inactivos exige stock inexistente y envíos FBA tardíos — **no llega a tiempo para 2026**. Ejecutable ya: solo el fieltro ES.
- **Devoluciones.** 106 en sep–nov 2026 (≈4,9 % de pedidos), **cero de calendarios**. El riesgo de diciembre son los frágiles que sí vendemos: DAMAGED_BY_FC (23), DEFECTIVE (11), QUALITY_UNACCEPTABLE (11).

## 4. Errores de razonamiento / señales de venta

1. **TAM de otra categoría**: vende 3,6 M€ de juguete (ticket 22,8 €) a un vendedor de decoración de 47–200 €. Nuestra ventana real: 4.168 € brutos de techo.
2. **Confunde visibilidad con dinero**: ninguna de las 15 acciones menciona stock, margen, ACoS break-even, Buy Box ni devoluciones — lo que decide si una campaña gana o pierde.
3. **La estacionalidad que importa no es la del adviento**: los productos con "navidad" en el nombre fueron el **1,7 %** de la facturación 2025 (5.334 €); el pico de diciembre lo hacen lámparas de lava, Galileo, tazas y marcos.
4. **DE no es la mina**: 46.012 € en 2025 (14,9 %), 8.171 € en 2026 (12,7 %). Su uplift de diciembre (+32 %) es menor que ES (+47 %) y que **FR (+144 %: 9.762 € dic vs 3.998 € nov)**. Con ACoS DE en 52,7 % sobre un BE mediano de 45,8 %, cada euro extra en DE pierde dinero de media.
5. Documento comercial que pide acceso; su esfuerzo/efecto es "our assessment", no medición.

## 5. Qué haría yo primero (3 acciones, con cifra y fuente)

1. **Cero frentes nuevos de Ads hasta bajar del 25 %**: los 4 países están por encima (ES 31,8 / DE 52,7 / FR 32,6 / IT 33,2 %; `informes-ads/2026-11-08.html`) y el beneficio tras Ads es −191,66 € ES y −33,26 € DE (`advertising:profitability`, 17-nov). Dejar trabajar al regulador (§11).
2. **Única jugada adviento 2026 = fieltro ES**: cargar su coste (hoy sin margen → excluido de automatización, spec §10.1), publicar el A+ construido (`craze-adventskalender-*`) y un test en exacta "calendario de adviento" con puja ≤ 1,50 €. Techo: 4.168 € brutos.
3. **Diciembre se gana reponiendo el catálogo general**: dic-2025 = 42.620 € (+76 % vs media; FR +144 %) y 2026 va +26 % interanual (64.215 vs 50.915 €). Empujar hoy los envíos de los top-diciembre (lámparas lava, Galileo, tazas, marcos) es la acción con más € por esfuerzo.

## 6. Fuentes consultadas (ruta + fecha)

- Contexto y texto del informe: `docs/planes/season-brief-2026/00-contexto-comun.md`, `brief-behyped-texto.txt` (17-nov-2026)
- Ventas: `ventas_2026.csv` (16-sep→17-nov-2026), `/Users/christianvidalwolf/AMAZON AWS SP-API/ventas_2025.csv` (2025 completo)
- Catálogo y operación: `catalogo_completo.csv`, `de_all_listing_report.tsv`, `inventario_fba_con_stock.csv`, `devoluciones_2026.csv`, `otros_vendedores_ES_2026-11-05.csv` (17-nov-2026)
- Guardrails: `specs/advertising/advertising.spec.md` v1.9.0 (§3, §6, §9, §10, §11)
- Supabase (17-nov-2026): `advertising:profitability`, `advertising:profitability:DE`, `ads:margins:762549976728574` (ES), `ads:margins:1704713640776262` (DE)
- `/Users/christianvidalwolf/AMAZON AWS SP-API/informes-ads/2026-11-08.html` (ACoS 30 d por país)

# Análisis · deepseek (abogado del diablo)

## Veredicto en 5 líneas

1. El informe no mide nuestro mercado: mide "Adventskalender Kinder" (calendario de juguete), mientras nuestra ventana registra **0 unidades** de calendario de adviento y **3 líneas** de calendario perpetuo (77,25 €) sobre 2.234.
2. La tesis de fondo —"hay demanda estacional que se nos escapa"— **sobrevive**: dic-2025 facturó 40.650 € frente a 26.861 € en noviembre (+51 %).
3. Las cifras de visibilidad ("CRAZE under 1 %", "9 % goes to CRAZE", "0 Premium A+") son **no verificables**: un scraping de página 1 sin acceso a la cuenta no distingue causa de efecto.
4. Los 15 quick wins **no son ejecutables tal cual**: 9 son de tienda propia, 2 exigen stock inexistente y 1 exige subir pujas con el ACoS DE en **52,7 %** contra un objetivo del 22 %.
5. Cada afirmación dramática prepara la petición de acceso de lectura del final: diagnóstico y pitch van en el mismo párrafo.

## 1. Afirmaciones del informe: verificación

| # | Afirmación (cita literal corta) | Veredicto | Dato real | Fuente |
|---|---|---|---|---|
| 1 | "157,930 purchases · EUR 3.60m" (4 búsquedas de calendario) | FUERA DE ALCANCE | 0 uds de calendario de adviento vendidas 16-sep→17-nov; 3 líneas de calendario perpetuo = 77,25 € | `ventas_2026.csv` |
| 2 | "CRAZE under 1%" · "CRAZE 0" en página 1 | NO VERIFICABLE | 7 listings "Adventskalender" en DE, **todos Inactive y stock 0**, 47,10–200,05 €. Sin stock no hay ranking: mide nuestra inactividad, no nuestra cuota | `de_all_listing_report.tsv`, `inventario_fba_con_stock.csv` |
| 3 | "Squishy calendars · EUR 230,000 a month" | FUERA DE ALCANCE | **0** listings y **0** ventas con "squishy" | `de_all_listing_report.tsv`, `ventas_2026.csv` |
| 4 | "9% goes to CRAZE" · "16 of 21 ads" · "18 of 22 ads" | NO VERIFICABLE | SERP sin cuenta, no reproducible: cambia por hora, dispositivo, ubicación y personalización. Sin bulk de campañas de marca del 29-oct | — |
| 5 | "0 Premium A+ · 0 Brand Story" | MATIZADO (falso como "construido") | **11 directorios `aplus-premium-*`**, incl. `glime-adventskalender-2026.../aplus-premium-de`, `craze-magic-dough.../aplus-premium-de`. "Publicado" = no verificable | `/A+/` |
| 6 | "−58% visibility" · "85% dead old links" | NO VERIFICABLE | Sin Search Console ni crawl propio fechado | — |
| 7 | "1 in 3 items under EUR 5" | **FALSO** | **6,1 %** de líneas < 5 €; 35,8 % entre 20–40 €; ticket medio **27,38 €** | `ventas_2026.csv` |
| 8 | "87% of searches fall in October to December" | NO VERIFICABLE para su término / MATIZADO para nosotros | Nuestra estacionalidad existe, pero es la suya: dic-2025 40.650 € vs nov 26.861 € (+51 %) | `ventas_2025.csv` |

Método: por `ship-country` DE = 7.675 € (12,8 %); el contexto da 8.970 € (15,0 %). Diferencia de agregación, no de fichero.

## 2. Los 15 quick wins, uno a uno

| # | Quick win | ¿Aplica? | ¿Ya hecho? | Esfuerzo | Efecto | Prioridad |
|---|---|---|---|---|---|---|
| 1 | Delivery date en vez de "Pre Order" | No (tienda) | No verificable | Alto | Ajeno | 14 |
| 2 | Calendarios en búsquedas con Ads | **No**: 0 stock FBA en los 7 SKU DE y en el activo ES | No | Medio | **Negativo** (DE a 52,7 % ACoS) | 15 |
| 3 | Recuperar búsquedas de marca | Parcial | No verificable | Medio | Positivo si hay ASIN con stock | 2 |
| 4 | Reescribir emails de bienvenida | No (tienda) | No verificable | Medio | Ajeno | 13 |
| 5 | Campaña Navidad IG/FB a adultos | No verificable | No | Alto | Sin atribución | 12 |
| 6 | Barra de envío gratis | No (tienda) | No verificable | Medio | Ajeno | 11 |
| 7 | Sets, add-ons, pedido mínimo | No (tienda) | No verificable | Alto | Ajeno | 10 |
| 8 | Entradas de regalo por edad/ocasión | No (tienda) | No verificable | Alto | Ajeno | 9 |
| 9 | Redirects de links muertos | No (tienda) | No verificable | Bajo | Ajeno | 8 |
| 10 | Reseñas junto a precio/carrito | No (tienda) | No verificable | Medio | Ajeno | 7 |
| 11 | Limpiar títulos y precios de calendarios | **Parcial**: en DE no hay calendario activo que limpiar | No | Bajo | Marginal | 3 |
| 12 | Brand Story + Premium A+ + vídeos | Sí | **Parcial**: 11 proyectos construidos | Medio | Real si se publica | 1 |
| 13 | Páginas más rápidas en móvil | No (tienda) | No verificable | Alto | Ajeno | 6 |
| 14 | Solo purchases como conversiones | Sí, pero ya operamos así | Sí: ACoS 30 d por país ya calculado | Nulo | Nulo | 4 |
| 15 | Repostear en TikTok/Instagram | No verificable | No | Medio | Sin medición | 5 |

Solo **3 de 15** tocan Amazon (#2, #3, #12); **9 son de la tienda propia**, que no gestionamos desde este repo, y #14 ya está implementado. El informe lo admite sin decirlo: su unidad de medida ("effect: revenue in the season") mezcla dos negocios.

## 3. Lo que el informe no ve (y debería)

- **Stock.** Ningún SKU de calendario de adviento tiene stock FBA. El único activo en ES (fieltro gnomos, 42,10 €) va por Merchant con `quantity=99`. Sin stock no hay Buy Box, ni ranking, ni Ads: los quick wins de Amazon sobre calendarios son inejecutables.
- **ACoS real.** 2026-11-08: ES **31,8 %**, DE **52,7 %**, FR **32,6 %**, IT **33,2 %**; objetivo 22 %, límite duro 25 %. Los cuatro países están por encima del límite. "Meter calendarios en Ads" es añadir gasto a una cuenta que ya pierde en publicidad.
- **Break-even desconocido.** El protocolo (§1) exige pedir el margen antes de aplicar casuísticas. Sin margen, #2 y #3 no se dimensionan.
- **Buy Box.** `otros_vendedores_ES_2026-11-05.csv` no tiene **ni una fila** de calendario: no hay dato de competencia ni de Buy Box. El informe propone "win back" sin saber si perdemos la ficha.
- **Anuncios pausados por stock.** El sistema ya pausa por stock/Buy Box en los cuatro países: confirma la contradicción de anunciar lo que no se puede comprar.
- **Inactivos.** 20 de 26 listings "calendario" en ES están Inactive; el informe no ve ni devoluciones ni precios.

## 4. Errores de razonamiento / señales de venta

**a) Falacia de categoría.** El informe mide calendario de juguete infantil (48.760 compras/mes, precio de juguete). Nuestro catálogo DE tiene 7 calendarios: **cajas de madera para rellenar, 47,10–200,05 €**, todas inactivas y sin stock. No competimos en ese espacio de precio ni de intención. Con honestidad: **CRAZE sí vende calendarios de juguete en Amazon.de** (hay A+ para `craze-kuromi-adventskalender-b0h6n1zc66`, `craze-magic-ponys-b0d4mj83x6`, `craze-top-fashion-adventskalender-b0hkk1jlq5`), pero **ninguno de esos ASIN aparece** en `de_all_listing_report.tsv`, `catalogo_completo.csv` ni `ventas_2026.csv`. El argumento de categoría es, por tanto, más débil de lo que parece —la marca está en esa categoría— pero se refiere a **otra cuenta o catálogo**, no a este. Implicación: #2 y #11 apuntan a un surtido que este repositorio no controla.

**b) Falacia de atribución.** "CRAZE under 1 %" se presenta como diagnóstico de marketing, pero un scraping de página 1 no separa seis explicaciones, todas compatibles con el mismo dato: (i) no es estacional para nosotros; (ii) está **inactivo** —los 7 lo están—; (iii) está **sin stock**; (iv) la marca no está registrada en Brand Registry DE, luego no hay Sponsored Brands ni Brand Story; (v) 47–200 € queda fuera del rango de la query; (vi) los competidores compran los términos genéricos. Cualquiera de las seis produce "0 en página 1". El informe elige la que justifica contratarle. Igual con "9 % goes to CRAZE": sin bulk de campañas de marca, no verificable.

**c) Conflicto de interés.**
- *Diagnóstico*: "1 in 3 items under EUR 5" (falso: 6,1 %), "−58 % visibility" (no verificable), "0 Premium A+" (matizado).
- *Pitch*: "The good news: none of this needs a new shop or a new product", "most can be in place within days", "with read access we can start right away", "We have already mapped the details". El elogio ("the good news") precede a la petición de acceso; su credencial ("a children's brand with at least EUR 850,000") es no verificable y de un tercero.

**d) Coste de oportunidad.** Ejecutar 15 quick wins en plena Navidad, con **2 meses** de datos (16-sep→17-nov), sin márgenes ni stock, compite contra lo que sí mueve la aguja: corregir ACoS (DE 52,7 %), reactivar listings con stock y publicar el A+ ya construido.

**e) Error de tasa base.** Anualizar 2 meses en un negocio estacional: la ventana incluye el arranque de Navidad y no incluye enero. "87 % de las búsquedas en oct-dic" describe su término, no nuestro mix.

## 5. Qué haría yo primero (3 acciones, con cifra y fuente)

1. **Bajar ACoS DE de 52,7 % antes de añadir keywords.** Protocolo: fórmula con tope **−25 % por ciclo**, solo con **≥8 clics**; por debajo, **−5 % plano**. Objetivo 22 %, límite 25 %. Fuente: informe Ads 2026-11-08.
2. **Decidir los calendarios con dato, no con informe.** 7 SKU DE inactivos, stock 0, 47,10–200,05 €: o se repone y se reactivan, o se archivan. Fuente: `de_all_listing_report.tsv`, `catalogo_completo.csv`.
3. **Publicar el Premium A+ ya construido** (11 directorios) en los ASIN con stock, antes de encargar contenido nuevo. Fuente: `/A+/`.

## 6. Fuentes consultadas (ruta + fecha)

- `00-contexto-comun.md` — 2026-11-17 · `brief-behyped-texto.txt` — 29-oct-2026
- `de_all_listing_report.tsv` — 7 "Adventskalender", todos Inactive, stock 0
- `catalogo_completo.csv` — 26 "calendario" ES (6 Active / 20 Inactive)
- `ventas_2026.csv` — 2.234 líneas, 59.749 €, ticket 27,38 €, 6,1 % < 5 €
- `/Users/christianvidalwolf/AMAZON AWS SP-API/ventas_2025.csv` — dic-2025: 1.694 líneas / 40.650 €
- `inventario_fba_con_stock.csv` — sin stock FBA en ningún calendario de adviento
- `otros_vendedores_ES_2026-11-05.csv` — sin filas de calendario (Buy Box no verificable)
- `/Users/christianvidalwolf/AMAZON AWS SP-API/informes-ads/2026-11-08.html` — ACoS 30 d: ES 31,8 / DE 52,7 / FR 32,6 / IT 33,2 %
- `.../craze-b2mp-ads-optimization/references/protocolo_craze.md` — §1 break-even, §3 casuísticas
- `.../references/lecciones_aprendidas.md` — umbral 8 clics, tope −25 %, −5 % plano
- `/Users/christianvidalwolf/A+/` — 11 directorios `aplus-premium-*`; 0 de Brand Story

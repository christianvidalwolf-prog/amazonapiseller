# Familia de marcos de fotos propuesta para Cdiscount (padre + hijos)

Fecha del análisis: 2026-10-22. Solo lectura: no se ha escrito nada en Amazon ni en Cdiscount.
Datos de cada SKU en `marcos_candidatos.csv` (en esta misma carpeta).

## Fuentes cruzadas

| Fuente | Qué aporta |
|---|---|
| `catalogo_completo.csv` (raíz, informe de listings de Amazon ES) | SKU, título, ASIN, EAN (`product-id`), precio ES, estado |
| `~/Stock/DataWeb20261021.csv` (feed del proveedor dcasa, SKUs `*CLM` / `*DCI` / `*DC`) | **stock real** (`STOCK_DISPONIBLE`), EAN del proveedor, descripción del proveedor |
| `~/Stock/signes_stock.csv` (SKUs `*SG` / `*SGI`) | stock real y EAN de Signes |
| `~/Stock/STOCK AMZ.csv` (copia de STOCK AMZ del 22/10) | cantidad que el feed FBM envía a Amazon (en los SKUs CLM/DCI está topada a 99, así que no es el stock real) |
| `~/Stock/cdisc precio.xlsx` (archivo de ofertas Cdiscount que usa `update_cdisc_stock.py`) | stock y precio ya publicados en Cdiscount (solo hay 97 marcos; **ninguno de la familia propuesta está ya en Cdiscount**) |
| Amazon Catalog Items API (`GET /catalog/2022-04-01/items`, solo lectura) | URLs de imagen (800 px) por ASIN |

`cdiscount/productos_pendientes_cdiscount.csv` y `cdiscount/productos_ejemplo.csv` solo tienen productos de prueba (TEST001, PROD001…), sin ningún marco. `product_creator.py` lee las columnas `Sku, Ean, Name, Brand, Description, Price, Stock, Category, Images` de un CSV, y `main.py` / `cron_manager.py` lo buscan por defecto en `~/Stock/productos_pendientes*.csv`, que hoy no existe.

Búsqueda por título: `marco(s)`, `portafotos`, `porta fotos`, `portarretrato*`, `photo frame`, `picture frame`, `cadre`, `bilderrahmen`, `cornice`. Se exige además contexto de foto y se excluyen espejos, lienzos, relojes, percheros, pizarras y corchos. Resultado: **862 marcos en el catálogo de Amazon** (408 activos, 427 inactivos, 27 incompletos) y **20 portafotos más del feed de dcasa que no están en Amazon**, 882 filas en total. De los 862, 750 tienen un EAN-13 válido, 855 tienen imagen y 419 stock > 0 en el proveedor; **408 cumplen las tres condiciones**.

## Familia recomendada

**ROCKING GIFTS – Marco de Fotos Clásico de plástico efecto madera con filete dorado** (línea "Portafotos Vintage Bicolor" del proveedor dcasa, códigos 309413–309420).

- **Ejes de variación: tamaño × color.** 4 tamaños (10x15, 13x18, 15x20, 20x25 cm) × 2 colores (Marrón y Dorado, Verde y Beige) = **8 hijos**.
- **Padre** (sin EAN, no se puede comprar): `ROCKING GIFTS Marco de Fotos Clásico Efecto Madera con Filete Dorado`. SKU padre sugerido: `309413-PARENT-CLM`.

| Hijo SKU | EAN (ROCKING GIFTS) | Checksum EAN | ASIN | Color | Tamaño | Precio ES (€) | Stock real (dcasa) | Imagen principal |
|---|---|---|---|---|---|---|---|---|
| 309413CLM | 8435767720991 | OK (dígito control 1) | B0D47SDGBK | Marrón y Dorado | 10x15 | 12.85 | 876 | https://m.media-amazon.com/images/I/51xuatuCAML.jpg |
| 309414CLM | 8435767721189 | OK (9) | B0D47QWY9Q | Marrón y Dorado | 13x18 | 13.65 | 474 | https://m.media-amazon.com/images/I/51KgodrC5EL.jpg |
| 309415CLM | 8435767721400 | OK (0) | B0D47RPZGT | Marrón y Dorado | 15x20 | 15.45 | 426 | https://m.media-amazon.com/images/I/512oXfDc13L.jpg |
| 309416CLM | 8435767721592 | OK (2) | B0D47STGKG | Marrón y Dorado | 20x25 | 17.25 | 246 | https://m.media-amazon.com/images/I/51e6waNs33L.jpg |
| 309417CLM | 8435767721004 | OK (4) | B0D47QR4DV | Verde y Beige | 10x15 | 12.85 | 561 | https://m.media-amazon.com/images/I/41SMsvZb3iL.jpg |
| 309418CLM | 8435767721196 | OK (6) | B0D47SG29Q | Verde y Beige | 13x18 | 13.65 | 617 | https://m.media-amazon.com/images/I/5196bV2BcWL.jpg |
| 309419CLM | 8435767721417 | OK (7) | B0D47T8NVP | Verde y Beige | 15x20 | 15.45 | 556 | https://m.media-amazon.com/images/I/51xuVUZPc8L.jpg |
| 309420CLM | 8435767721608 | OK (8) | B0D47RLDRS | Verde y Beige | 20x25 | 17.25 | 336 | https://m.media-amazon.com/images/I/51ZWIuTirmL.jpg |

Los EAN se han comprobado con el checksum GS1 (pesos 1/3 sobre los 12 primeros dígitos). El proveedor tiene además su propio EAN para cada pieza (8435683270808 … 8435683270877, también válidos; columna `ean_proveedor` del CSV). En Cdiscount conviene usar **los EAN 8435767…**, que son los mismos que usa el listing de Amazon, con la marca ROCKING GIFTS.

Los precios son los de Amazon ES (todos los SKUs están activos en ES y en FBM). Antes de publicar falta aplicar la regla de precios de Cdiscount que se use (`cdisc precio.xlsx`). El stock que hay que enviar es el de dcasa, no el 99 del feed de Amazon.

### Por qué esta familia

1. **Es el mismo modelo de verdad.** Revisé las imágenes principales una a una: los 8 son el mismo perfil de moldura con filete dorado interior y la misma lámina de muestra, y lo único que cambia es el tamaño y el color del marco. El proveedor los da como una sola serie ("PORTAFOTOS … VINTAGE BICOLOR ORO / VERDE").
2. **Marca y EAN propios.** ROCKING GIFTS y el prefijo 8435767 son nuestros, así que podemos crear la ficha padre/hijo en Cdiscount sin chocar con fichas que ya existan de otros vendedores. Con las familias de marca del proveedor (CIAL LAMA, EAN 8435551…) ese choque sí es probable.
3. **Cumple todos los requisitos.** Los 8 hijos tienen EAN válido, stock real entre 246 y 876 unidades e imagen de 800 px. Ninguno aparece todavía en `cdisc precio.xlsx`.
4. **Precios escalonados con coherencia** (12.85 → 17.25 €, iguales en los dos colores), algo que ayuda a vender por variante.
5. **Prueba los dos ejes de Cdiscount** (taille + couleur) y no pasa de 8 hijos. Además se puede ampliar sin rehacer nada (ver más abajo).

### Riesgos y puntos a revisar

- **Solo hay una imagen única por hijo** (Amazon devuelve MAIN y PT01–PT04 con la misma URL). Cumple el requisito, pero conviene añadir una foto de ambiente si se tiene.
- **"Verde y Beige" es el nombre de Amazon**, pero en la foto se ve verde con filete dorado. En Cdiscount pondría `Vert` / `Marron` como color normalizado y el nombre comercial en el título.
- Las ventas en Amazon de esta serie son prácticamente nulas en `ventas_2026.csv`, así que la elección se basa en lo bien que encaja la familia y en el stock, no en la demanda.

### Ampliación posible (misma línea, mismo perfil)

| Color | SKUs | EAN válido | Stock real (mín–máx) | Nota |
|---|---|---|---|---|
| Gris Azulado | 309409–309412CLM | 4/4 | 180–852 | mismo perfil con filete; se puede añadir como 3.er color (12 hijos) |
| Gris (sin filete) | 309405–309408CLM | 4/4 | 678–1356 | perfil algo distinto (moldura lisa); mejor dejarlo fuera |
| "Marrón" (en la foto es oro liso) | 309421–309424CLM | 4/4 | 342–624 | otro perfil (plano, otra lámina) y nombre incoherente: no mezclar |
| "Gris" (en la foto es plata lisa) | 309425–309428CLM | 4/4 | 162–348 | otro perfil, y el mismo título que 309405–08: no mezclar |

## Alternativas (por orden de preferencia)

| # | Familia | SKUs | Eje | Hijos | EAN válido | Stock real | Comentario |
|---|---|---|---|---|---|---|---|
| A | ROCKING GIFTS Portafotos PP x4 Blanco / Negro (packs de 4) | 309433–309442DCI | tamaño (10x15, 13x18, 15x20, 20x25, A4) × color (blanco, negro) | 10 (o 5 por color) | 10/10 (8447777…) | blanco 468–1860, negro 180–792 | marca y EAN propios, mucho stock; es un pack x4 y pasa de 8 si se meten los dos colores |
| B | ROCKING GIFTS Marco de Fotos Individual Fino Oro | 2597635–2597638CLM | tamaño | 4 | 4/4 | 354–762 | un solo eje y muy limpio; solo 4 hijos |
| C | ROCKING GIFTS Portafotos PP Símil Bambú | 309456–309459DCI | tamaño | 4 | 4/4 | 960–2184 | el que más stock tiene; un solo eje |
| D | ROCKING GIFTS Marco Boho Rústico Marrón y Beige | 309401–309404CLM | tamaño | 4 | 4/4 | 636–1266 | ojo: 2758545–2758548CLM tienen el mismo título pero son otro código de proveedor, así que hay riesgo de confundirlos |
| E | CIAL LAMA Marco de Fotos Madera | 2597417, -418, -419, -420, -423, -437, -424, -425CLM | tamaño (10x15 … 40x50) | 8 | 8/8 (8435551…) | 96–545 | más tallas, pero la marca y el EAN son del proveedor, con riesgo de que ya exista ficha en Cdiscount; color desconocido |
| F | Vidal Regalos Marco Metálico Plateado | 2597372–2597375CLM | tamaño | 4 | 4/4 | 339–558 | precio incoherente (el 15x20 cuesta 13.65 y el 20x25 10.95) y marca antigua |

## Cómo se generó (para repetirlo)

Scripts de un solo uso que no están en el repo: se cruzaron las fuentes de la tabla de arriba con las expresiones regulares indicadas y se pidieron las imágenes con `searchCatalogItems` (`includedData=images`, ES), en lotes de 20 ASIN. Las columnas del CSV son estas:

- `stock` = stock real del proveedor cuando se conoce; si no, la cantidad del feed STOCK AMZ.
- `stock_amz_feed` = cantidad del feed STOCK AMZ.
- `stock_cdiscount` = stock en `cdisc precio.xlsx`.
- `ean_checksum_ok` = resultado de validar el EAN del listing.
- `fuente` = `catalogo_completo.csv` o `~/Stock/DataWeb20261021.csv (no en Amazon)`.

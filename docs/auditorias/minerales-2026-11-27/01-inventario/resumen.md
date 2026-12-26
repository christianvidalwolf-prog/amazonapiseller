# Resumen — inventario consolidado Minerales (Vives Cortada), Amazon ES

Fecha de los datos: snapshot local, auditoría 2026-11-27. Solo lectura; no se toca Amazon ni el repo.

**Universo**: `catalogo_completo.csv` (catálogo Amazon ES, `;`, BOM UTF-8, **31604 filas** en total), filas con `seller-sku` que casa `(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$`.
Sufijos Minerales contados: `RGVCFBA`, `RGVC`, `VCIFBA`, `VCFBA`, `VCT`, `VCI`, `VC`.

**Regla de canal**: `canal` = `fulfillment-channel` crudo. `DEFAULT`=FBM; FBA = `AMAZON_EU` (el enunciado dice `AMAZON`; en esta cuenta el valor real es `AMAZON_EU`).

**Regla de ventas**: `ventas*` excluyen líneas con `order-status` in {Cancelled, Canceled} o `item-status`=='Cancelled'; suman `quantity`; ingresos = suma de `item-price` (EUR total de línea, sin aplicar `item-promotion-discount`, que está siempre vacío/0); cuentan **todos** los `sales-channel`; `order-status` `Pending`/`Shipped`/`Shipping` **sí cuentan** (solo se excluye cancelado); `item-status` no filtra salvo cancelado. `ventas_2026.csv` en este snapshot cubre 2026-09-16 → 2026-11-17 (2254 líneas, 2103 contadas, 151 canceladas). Ventana 90d `ventas_90d_2026-07-26_2026-10-25.csv` cubre 2026-07-26 → 2026-10-25 (3162 líneas, 2967 contadas, 195 canceladas).

Fuente de cada cifra: `inventario_minerales.csv` (generado por `build_inventario.py` a partir de los ficheros citados) + cálculo indicado. Ver `hallazgos.md`.

## 1. Embudo de disponibilidad

| Etapa | SKU | % vs etapa previa | Cálculo |
|---|---|---|---|
| Total SKU Minerales en catálogo ES | 7969 | 25.2% del catálogo ES | seller-sku casa regex Minerales |
| → `Active` | 1903 | 23.9% | estado_catalogo=='Active' |
| → `Active` con stock (FBM o FBA) | 1887 | 99.2% | tiene_stock==true |
| → `Active` con stock **y** stock proveedor > 0 | 1604 | 85.0% | tiene_stock==true AND disponible_proveedor==true |
| → con ≥1 venta en 2026 | 104 | 6.5% | ventas2026_uds>0 |
| → con venta en los últimos 90 días | 86 | 82.7% | ventas90d_uds>0 |

Etapa final en % del total: **86 / 7969 = 1.1%**.

Notas de reproducibilidad del embudo:
- La etapa 5 se aplica sobre la etapa 4 usando `ventas2026_uds` (`ventas_2026.csv`, en este snapshot 2026-09-16 → 2026-11-17).
- La etapa 6 se aplica sobre la etapa 5 usando `ventas90d_uds` (`ventas_90d_2026-07-26_2026-10-25.csv`, 2026-07-26 → 2026-10-25).
- Los dos ficheros de ventas no son ventanas anidadas en este snapshot: **122** SKU Minerales tienen venta en la ventana 90d pero no en `ventas_2026.csv`, y **29** la tienen en `ventas_2026.csv` pero no en la ventana 90d. Todas las fechas de ambos ficheros caen en 2026.
- Alternativa NO encadenada (venta en 2026 = `ventas_2026.csv` **o** ventana 90d): etapa 5 = **175**; etapa 6 (∩ etapa 4 ∧ ventas90d_uds>0) = **157**; etapa 5 encadenada sobre etapa 4 exigiendo también 90d = **86**.
- Sobre el conjunto Minerales completo (sin exigir Active/stock/proveedor): con ≥1 venta en `ventas_2026.csv` = **173**; con venta en ventana 90d = **266**.

## 2. Desglose por canal y por estado

| canal | tipo | SKU | Active | con stock | Active+stock | Σ qty_fbm | Σ fba_disponible | Σ ventas2026_uds |
|---|---|---|---|---|---|---|---|---|
| AMAZON_EU | FBA | 224 | 56 | 58 | 40 | 0 | 160 | 163 |
| DEFAULT | FBM | 7745 | 1847 | 2071 | 1847 | 29539303 | 0 | 178 |
| TOTAL |  | 7969 | 1903 | 2129 | 1887 | 29539303 | 160 | 341 |

Fuente: `inventario_minerales.csv`. `qty_fbm` solo cuenta canal `DEFAULT`; `fba_disponible` proviene de `inventario_fba.csv`.

| estado_catalogo | SKU | % | con stock | unidades paradas Σ(qty_fbm+fba_disponible) | Σ ventas2026_uds |
|---|---|---|---|---|---|
| Active | 1903 | 23.9% | 1887 | 29401365 | 263 |
| Inactive | 6054 | 76.0% | 242 | 138098 | 78 |
| Incomplete | 12 | 0.2% | 0 | 0 | 0 |
| TOTAL | 7969 | 100.0% | 2129 | 29539463 | 341 |

(6054 `Inactive`, 1903 `Active`, 12 `Incomplete`.)

## 3. SKU `Inactive` con stock (unidades paradas)

- Total SKU `Inactive` con stock (`tiene_stock`==true): **242**
- Unidades paradas Σ (fba_disponible + qty_fbm): **138098**
  - de las cuales FBA disponible: **56**; FBM: **138042**
- (SKU `Inactive` con `fba_en_camino`>0 pero sin stock disponible no cuentan en `tiene_stock`; ver nota.)
- `Inactive` sin `tiene_stock` pero con `fba_en_camino`>0: **12** SKU, 44 uds en camino.

### Top 20 `Inactive` con stock por unidades paradas

| # | sku | asin | canal | qty_fbm | fba_disponible | unidades | título |
|---|---|---|---|---|---|---|---|
| 1 | 10343VCT | B0CV4FW16Q | DEFAULT | 45644 | 0 | 45644 | ROCKING GIFTS Fluorita Arco Iris en Bruto Grande 25-35kg - Cristal Natural para… |
| 2 | 9599VCI | B0GM8955LC | DEFAULT | 26789 | 0 | 26789 | ROCKING GIFTS Puntas Pulidas De Fluorita Arco Iris Mineral Natural 13.5cm para… |
| 3 | 9230VCT | B0CV4FDWFZ | DEFAULT | 20200 | 0 | 20200 | ROCKING GIFTS Pulsera de Malaquita Natural - Accesorio Elegante para Equilibrar… |
| 4 | 11625VC | B0CL3BTFHX | DEFAULT | 6895 | 0 | 6895 | ROCKING GIFTS Salvia Blanca con Sinuata Amarilla: Planta de Flores Perennes, At… |
| 5 | 2190VCI | B0GM8CR39H | DEFAULT | 5820 | 0 | 5820 | ROCKING GIFTS Shungit Cristalizado Calidad Extra Mineral 0.5-1cm Piedra Natural… |
| 6 | 1178VCI | B0GM8CZ57G | DEFAULT | 5360 | 0 | 5360 | ROCKING GIFTS Rodado Plano Jaspe Rojo Piedra Natural 3.5-5cm para Meditación En… |
| 7 | 15904VCI | B0GM872WVY | DEFAULT | 1593 | 0 | 1593 | ROCKING GIFTS Rodados Naturales De Ámbar 1-3cm Pequeños Extra para Curación, Ma… |
| 8 | 5408VC | B088HK6HGM | DEFAULT | 953 | 0 | 953 | Pendientes de Turmalina en Bruto - Baño de Plata Minerales y Cristales, Belleza… |
| 9 | 4535VCI | B0DFZV2M85 | DEFAULT | 911 | 0 | 911 | ROCKING GIFTS Pulsera de Obsidiana Dorada 4mm, Pulsera Energética de Obsidiana… |
| 10 | 6015VCI | B0DFZRKQ3V | DEFAULT | 576 | 0 | 576 | ROCKING GIFTS Pendientes Punta de Cuarzo Cadena en Baño de Plata - Minerales Na… |
| 11 | 1133VC | B010TMJ9N2 | DEFAULT | 567 | 0 | 567 | Colgante Drusa de Amatista Pequeña con Baño de Plata Minerales y Cristales, Bel… |
| 12 | 6016VCI | B0DFZQ2LR8 | DEFAULT | 440 | 0 | 440 | ROCKING GIFTS Pendientes de Turmalina en Bruto Baño de Plata - Tamaño 2x1cm, Pe… |
| 13 | 6017VCI | B0DFZMXNMB | DEFAULT | 406 | 0 | 406 | ROCKING GIFTS Pendientes de Amatista con Cadena: Elegancia y Estilo para Ocasio… |
| 14 | 6467VCT | B0CV4DQYLN | DEFAULT | 384 | 0 | 384 | ROCKING GIFTS Pulsera de Esmeralda Extra 8mm - Pulsera Energética de Piedras Na… |
| 15 | 12975VCT | B0CV4FFKCQ | DEFAULT | 349 | 0 | 349 | ROCKING GIFTS Anillo de Citrino con Elegante Acabado en Plateado - Estilo Único |
| 16 | 3792VCT | B0CV4FC53Y | DEFAULT | 334 | 0 | 334 | ROCKING GIFTS Pulsera de Cornalina 6MM - Pulsera de Energía y Protección Natura… |
| 17 | 12974VCT | B0CV4DZJP2 | DEFAULT | 308 | 0 | 308 | ROCKING GIFTS Anillo de Turmalina Negra: Elegancia y Estilo Únicos |
| 18 | 6018VCI | B0DFZT5BF9 | DEFAULT | 289 | 0 | 289 | ROCKING GIFTS Pendientes Punta de Citrino Calentado en Baño de Plata - Tamaño 2… |
| 19 | 12963VCT | B0CV4G9GTM | DEFAULT | 283 | 0 | 283 | ROCKING GIFTS Anillo de Agata Lila Teñida - Elegante y Único |
| 20 | 12965VCT | B0CV44MKX7 | DEFAULT | 273 | 0 | 273 | Anillo de Ágata Marrón Teñida en Baño de Plata - Piedra Natural Pulida, Tamaño… |

Fuente: `inventario_minerales.csv`, filtro estado_catalogo=='Inactive' AND tiene_stock==true, orden unidades=(qty_fbm+fba_disponible) desc.

## 4. SKU `Active` sin stock en ningún sitio (catálogo muerto)

- `Active` con `tiene_stock`==false: **16** de 1903 (0.8%)
- Estado más estricto (qty_fbm==0 AND fba_disponible==0 AND fba_total==0 AND fba_en_camino==0): **13**
- De los `Active` sin `tiene_stock`, con `fba_en_camino`>0: **3** (13 uds en camino); con `fba_total`>0 pero `fba_disponible`==0: **3**.
- De los `Active` sin stock, con `disponible_proveedor`==true: **10** (el proveedor tendría stock para reabastecer).
- De los `Active` sin stock, `ventas2026_uds`==0: **1**.

Fuente: `inventario_minerales.csv`, filtro estado_catalogo=='Active' AND tiene_stock==false.

## 5. Cobertura de datos

- SKU Minerales sin `ref_proveedor` numérico: **0**
- SKU Minerales **sin Referencia en el feed del proveedor** (`minerales_stock_20261127.csv`): **2771** de 7969 (34.8%)
- Referencias Minerales distintas casadas con el feed: **4676**; Referencias del feed sin ningún SKU Minerales en ES: informativo, no se cuenta aquí.
- SKU con `coste_proveedor_eur` vacío (sin match): **2771**; SKU con `coste_proveedor_eur`==0.00 (**coste no informado**): **798**; referencias distintas con coste 0.00 €: **754**
- SKU con `stock_proveedor` vacío (sin match): **2771**; SKU con `stock_proveedor`==0: **2775**; referencias distintas con stock 0: **2555**; SKU con stock proveedor negativo: **9**
- SKU con `disponible_proveedor`==true: **2414**
- SKU sin `precio_es`: **13**; SKU con `precio_fijo_es`: **23** (fixed_prices.csv pais=='ES').

Contexto del feed del proveedor completo (`minerales_stock_20261127.csv`, 9000 registros): 94 sin Referencia; 8 Referencia no numérica; 1 Referencia duplicada; 1036 con coste 0.00 €; 5291 con stock 0; 13 con stock negativo.

Fuente: `inventario_minerales.csv` + `minerales_stock_20261127.csv`. Match por Referencia == prefijo numérico del SKU (`^\d+`), normalizando ceros a la izquierda.

## 6. Ventas

### Top 20 SKU por unidades vendidas 2026 (Minerales, excl. cancelados, todos los marketplaces)

| # | sku | unidades | ingresos € | ventas90d_uds | título |
|---|---|---|---|---|---|
| 1 | 12890VCFBA | 11 | 171.92 | 10 | ROCKING GIFTS Péndulo ISIS 4 Baterías con Flor de la Vida de Bronce (PEND101) |
| 2 | 7490VCFBA | 10 | 139.50 | 9 | ROCKING GIFTS Colgante de Shungit Oliva |
| 3 | 2658VCT | 9 | 248.80 | 13 | ROCKING GIFTS Polvo de Shungit Natural 1kg - Piedra Mineral Protección EMF - Pu… |
| 4 | 15385VCI | 8 | 112.80 | 4 | ROCKING GIFTS Incienso Sagrado Tercer Ojo Hecho A Mano 6 Varillas para Intuició… |
| 5 | 10638VCFBA | 8 | 91.82 | 10 | ROCKING GIFTS Péndulo Karnak Pequeño de Cobre |
| 6 | 7986VCFBA | 7 | 81.93 | 32 | Colgante de Cianita Negra - Piedra Natural para Protección, Energía y Equilibri… |
| 7 | 15737VCI | 7 | 79.80 | 5 | ROCKING GIFTS Pulsera Azabache 4mm Piedra Natural Protección Negativa Energía P… |
| 8 | 12890VC | 6 | 107.70 | 7 | ROCKING GIFTS Péndulo ISIS 4 Baterías con Flor de la Vida de Bronce (PEND101) |
| 9 | 1297VCFBA | 5 | 59.75 | 13 | Merkaba Collar en Cuarzo Blanco |
| 10 | 12605VCFBA | 5 | 48.03 | 7 | ROCKING GIFTS Colgante Drusa de Cuarzo Ahumado: Piedra Natural para Chakras, Me… |
| 11 | 4890VCFBA | 5 | 46.95 | 4 | ROCKING GIFTS Punta de Flecha de Obsidiana Pequeña: Herramienta Artesanal para… |
| 12 | 7099RGVC | 4 | 144.00 | 4 | ROCKING GIFTS Colgante Donut Grande de Shungit |
| 13 | 2162VC | 4 | 134.80 | 3 | Mineral Import - Puntas de Cuarzo Blanco en Bruto Medianas (pack de 500 gr) - 2… |
| 14 | 7097RGVC | 4 | 129.20 | 4 | ROCKING GIFTS Colgante de Shungit Flor de la Vida Grande |
| 15 | 7495RGVC | 4 | 69.20 | 4 | ROCKING GIFTS Colgante de Shungit Media Luna |
| 16 | 15738VCI | 4 | 69.10 | 4 | ROCKING GIFTS Pulsera Azabache Natural 6mm para Protección Energía Negativa Y M… |
| 17 | 2930VCFBA | 4 | 43.96 | 5 | Colgante de Agata (baño de Plata) Color Azul Minerales y Cristales, Belleza ene… |
| 18 | 7818VCFBA | 4 | 43.96 | 6 | ROCKING GIFTS Monolito de Selenita Mini Blanco Natural Pequeño, Eisberg Torre S… |
| 19 | 881VCFBA | 4 | 43.96 | 12 | ROCKING GIFTS Masajeador de Mineral de Selenita Natural, Barra, Palo, Stick, Re… |
| 20 | 4878VC | 4 | 43.80 | 4 | ROCKING GIFTS Colgante de Ágata Azul Teñida con Espiral en Baño de Plata |

### Top 20 SKU por ingresos 2026 € (Minerales, excl. cancelados)

| # | sku | ingresos € | unidades | ventas90d_uds | título |
|---|---|---|---|---|---|
| 1 | 2658VCT | 248.80 | 9 | 13 | ROCKING GIFTS Polvo de Shungit Natural 1kg - Piedra Mineral Protección EMF - Pu… |
| 2 | 12890VCFBA | 171.92 | 11 | 10 | ROCKING GIFTS Péndulo ISIS 4 Baterías con Flor de la Vida de Bronce (PEND101) |
| 3 | 7099RGVC | 144.00 | 4 | 4 | ROCKING GIFTS Colgante Donut Grande de Shungit |
| 4 | 7490VCFBA | 139.50 | 10 | 9 | ROCKING GIFTS Colgante de Shungit Oliva |
| 5 | 2162VC | 134.80 | 4 | 3 | Mineral Import - Puntas de Cuarzo Blanco en Bruto Medianas (pack de 500 gr) - 2… |
| 6 | 7097RGVC | 129.20 | 4 | 4 | ROCKING GIFTS Colgante de Shungit Flor de la Vida Grande |
| 7 | 15385VCI | 112.80 | 8 | 4 | ROCKING GIFTS Incienso Sagrado Tercer Ojo Hecho A Mano 6 Varillas para Intuició… |
| 8 | 12890VC | 107.70 | 6 | 7 | ROCKING GIFTS Péndulo ISIS 4 Baterías con Flor de la Vida de Bronce (PEND101) |
| 9 | 10638VCFBA | 91.82 | 8 | 10 | ROCKING GIFTS Péndulo Karnak Pequeño de Cobre |
| 10 | 7986VCFBA | 81.93 | 7 | 32 | Colgante de Cianita Negra - Piedra Natural para Protección, Energía y Equilibri… |
| 11 | 15737VCI | 79.80 | 7 | 5 | ROCKING GIFTS Pulsera Azabache 4mm Piedra Natural Protección Negativa Energía P… |
| 12 | 1082VC | 70.50 | 1 | 1 | Mineral Import - Rosa del Desierto (Pack 500 gr) - 1082VC |
| 13 | 7495RGVC | 69.20 | 4 | 4 | ROCKING GIFTS Colgante de Shungit Media Luna |
| 14 | 15738VCI | 69.10 | 4 | 4 | ROCKING GIFTS Pulsera Azabache Natural 6mm para Protección Energía Negativa Y M… |
| 15 | 947VCI | 67.00 | 2 | 2 | ROCKING GIFTS Cuarzo Elestial Calidad A Mineral Natural Terapéutico Meditación… |
| 16 | 257VC | 66.30 | 1 | 1 | Colgante Gotland 16mm Minerales y Cristales para Curación, Belleza Energética,… |
| 17 | 15118VCI | 65.20 | 2 | 4 | ROCKING GIFTS Pulsera Celestina 10mm Piedra Natural Curación Meditación Yoga Es… |
| 18 | 1297VCFBA | 59.75 | 5 | 13 | Merkaba Collar en Cuarzo Blanco |
| 19 | 17676VCI | 57.60 | 1 | 2 | ROCKING GIFTS Lámpara De Sal Chakras Base Madera De Paulownia 20x22cm Himalaya… |
| 20 | 14486VC | 56.85 | 3 | 4 | ROCKING GIFTS Vela Artesanal con 7 Chakras – Equilibra Energías y Alinea Chakra… |

- Unidades Minerales vendidas 2026 (excl. cancelados, todos los marketplaces): **341**
- Ingresos Minerales 2026 €: **5133.88**
- SKU con ≥1 unidad vendida en 2026: **173** de 7969
- SKU que concentran el 80% de las unidades: **105** (orden unidades desc, total 341 uds; umbral 80% = 272.8)
- Mediana de unidades 2026 por SKU `Active`: **0** (n=1903, incluyendo SKU con 0 ventas)
- (Mediana solo entre SKU con ≥1 venta: **1**, n=173.)
- Unidades vendidas 2026: **341** vs **cantidad publicada en Amazon (FBM) = stock del proveedor replicado**: Σ `qty_fbm` (cantidad publicada en Amazon **(FBM)**, `quantity`, canal `DEFAULT`, **sin tope**; **no es inventario propio ni stock parado**) **29539303** + FBA `fba_disponible` **160** = Σ(qty_fbm+fba_disponible) **29539463** en todo Minerales; **138098** solo en SKU `Inactive`.
- Unidades vendidas 2026 sobre cantidad publicada total: **0.0%**.
- **Riesgo real de publicar stock ajeno como propio, sin tope**: no es una medida de disponibilidad. (a) **Elimina cualquier señal de escasez** (cantidad enorme ⇒ nadie sabe si queda); (b) **arriesga cancelaciones** si el proveedor no sirve el pedido (hueco reposición; ver `disponible_proveedor`, `Cantidad`==0, §5 y §7); (c) **hace que `tiene_stock` sea siempre verdadero y por tanto inútil como medida de disponibilidad** (`tiene_stock` = `qty_fbm`>0 ∨ `fba_disponible`>0 sobre cantidad publicada no verificada). **La disponibilidad real la mide la auditoría en vivo (22,8 % comprable), no esta columna.**
- (Nota reproducible honesta: en este snapshot `tiene_stock`==true NO es literalmente siempre — **2129/7969** SKU; `qty_fbm`>0 requiere `quantity`>0 y FBA `fba_disponible`>0; y `qty_fbm` no es idéntico por SKU a `Cantidad` del proveedor. Pero sigue siendo cantidad publicada sin verificar, no disponibilidad real.)

Fuente: `inventario_minerales.csv`. Ventas excl. cancelados; ver regla de ventas arriba. `qty_fbm`=`quantity` del catálogo en `DEFAULT`; `fba_disponible`=`inventario_fba.csv`.

## 7. Reconciliación del stock del proveedor

Tres bloques separados para que cada número sea auditable. Nada se 'ajusta' para cuadrar con el recuento del usuario.

### 7.1 Recuento del usuario

- El usuario afirma que en su **último fichero de stock ve 2904 productos con stock** (`USUARIO_STOCK_PROVEEDOR_USER_REPORT`=2904).
- **`2904` no sale de ninguna consulta directa al feed** `minerales_stock_20261127.csv`. Mi recálculo directo sobre ese fichero da **3599 referencias con `Cantidad`>0** (y 3071 si además se exige `Precio (imp. excl.)`>0; ver 7.3). No es el total de registros (9000), ni las referencias únicas (8903), ni las `Active`, ni las con coste.
- **Causa probable (no verificable con los datos locales):** `2904` es probablemente el recuento del **portal/email del proveedor** (Vives Cortada) o de una **vista filtrada** distinta (p. ej. 'con stock' + 'publicado'/'vendible', otro criterio de agotado, exclusión de coste 0,00, otro fichero/exportación, otro momento, o recuento de productos no de referencias). Se cita la cifra del usuario como tal; **no** se sustituye por la mía sin decirlo.

### 7.2 Cifras indicadas por el coordinator (verbatim; no recalculadas aquí)

| cifra | valor | nota |
|---|---|---|
| referencias del feed con stock>0 | 3599 | medido |
| unidades totales entre referencias con stock>0 | ~33 M | medido aproximado |
| de esas, referencias que existen en nuestro catálogo Amazon ES como SKU | 2111 | medido; refs |
| ... distintas SKU | 2410 | medido; SKU |
| ... `Active` | 1613 | medido |
| ... `Inactive` | 796 | medido |
| referencias con stock>0 que NO tenemos publicadas en Amazon | 1488 | medido; = stock>0 − en catálogo |
| referencias con stock>0 pero coste 0,00 € | 528 | medido; no se pueden valorar |
| SKU con `quantity`>0 en Amazon | 2071 | medido |
| ... de esos, con además stock del proveedor | 1709 | medido; respaldo de stock |
| recuento del usuario: productos con stock | 2904 | dato del usuario, no verificado |

### 7.3 Mi recálculo reproducible

| métrica (reproducible) | valor | nota |
|---|---|---|
| registros totales del feed | 9000 | líneas `;`, BOM UTF-8; campos `Nombre;Referencia;Categoría;Descripción corta;Precio (imp. excl.);Cantidad;URL Imagen` |
| registros sin `Referencia` | 94 | vacíos; no cuentan como referencia |
| referencias únicas válidas | 8903 | distintas tras trim + normalizar ceros; incluye no numéricas (`NO BORRAR`,`Maria`,`GEN_J`,`GEN_M`,`test`,…) |
| **referencias con `Cantidad`>0** | **3599** | dedup por referencia; **confirma la cifra del coordinator** |
| unidades totales entre referencias con stock>0 | 33015505 (~33 M) | Σ `Cantidad`, dedup; **~33 M** |
| referencias con stock>0 **y** `Precio (imp. excl.)`>0 | 3071 | coste>0; **confirma la cifra del coordinator** |
| referencias con stock>0 pero `Precio (imp. excl.)`==0.00 € | 528 | **no se pueden valorar** (coste no informado); **confirma la cifra del coordinator** |
| (feed completo) referencias con coste 0.00 € | 1036 | independiente de stock |
| (feed completo) referencias con `Cantidad`==0 | 5291 | agotado |
| (feed completo) referencias con `Cantidad` negativa | 13 | se tratan como no disponibles |
| — scope Minerales ES — |  |  |
| referencias con stock>0 que existen en catálogo como SKU | 2112 | match `Referencia`==prefijo numérico `^\d+`, normalizando ceros; **±1-4 vs coordinator** (ver 7.4) |
| ... distintas SKU | 2414 | 1 SKU puede compartir `Referencia`; FBM+FBA, variantes, `RG` |
| ... `Active` | 1614 |  |
| ... `Inactive` | 799 |  |
| ... `Incomplete` | 1 |  |
| referencias con stock>0 NO publicadas en Amazon | 1487 | = referencias con stock>0 − en catálogo; **oportunidad, no problema** |
| SKU con `quantity`>0 en Amazon | 2071 | `quantity` crudo del catálogo; FBA tiene `quantity` vacío ⇒ no cuenta; scope Minerales; **confirma coordinator** |
| ... de esos, con además stock proveedor `Cantidad`>0 | 1710 | reserva de reposición; si publicas cantidad sin respaldo hay riesgo de cancelaciones; **±1 vs coordinator** |

Fuente: `minerales_stock_20261127.csv` + `catalogo_completo.csv` + `inventario_minerales.csv`. `Precio (imp. excl.)`=coste sin IVA, **0.00=no informado**. `Cantidad`=stock proveedor, **0=agotado**, negativos posibles. `disponible_proveedor`=`Cantidad`>0 **y** match proveedor (mi tabla: 2414 SKU Minerales; ver §5).

### 7.4 Lectura

- **Riesgo de cancelación**: `SKU con quantity>0 en Amazon`=2071; de esos con respaldo de stock proveedor=1710; **361** publican cantidad sin `Cantidad`>0 del proveedor (no reconciliado ⇒ riesgo de cancelar pedidos / reembolsos). (Cifra coordinator: 2071 vs 1709.)
- **Oportunidad**: 1487 referencias con stock>0 del proveedor **no están publicadas** en nuestro catálogo (scope Minerales). De las 3599 referencias con stock>0, 528 no tienen coste informado (0,00 €) ⇒ no valorables. (Cifras coordinator: 1488 no publicadas, 528 coste 0,00.)
- **Discrepancia honesta**: mi recálculo reproducible sobre este fichero da `stock>0`=3599 y scope-Minerales `en catálogo`=2112 refs/2414 SKU (Active 1614, Inactive 799), `no publicadas`=1487, `SKU quantity>0`=2071, `+proveedor`=1710; el coordinator indica 3599 / 2111 refs / 2410 SKU / 1613 / 796 / 1488 / 2071 / 1709. Las diferencias son de **±1-4 unidades**, no de magnitud; la causa exacta no es verificable sin conocer su fichero/filtro/matching preciso. Confirmo sin discrepancia: `stock>0`=3599, `+coste>0`=3071, `+coste0`=528, `~33 M uds`, `SKU quantity>0`=2071, recuento usuario `2904` no derivable.

## 8. Calidad de la cantidad publicada

Sobre los SKU `Active` de **FBM** (`estado_catalogo`=='Active' AND `canal`=='DEFAULT'); `quantity` = `qty_fbm`. Dimensiona el riesgo de la §6: cantidad publicada sin tope.

| métrica | valor |
|---|---|
| SKU `Active` FBM (n) | 1847 |
| `quantity` == 0 | 0 |
| `quantity` > 1.000 | 347 |
| `quantity` > 10.000 | 145 |
| `quantity` > 100.000 | 47 |
| máximo `quantity` | 4913232 |
| SKU del máximo | 11940VC |
| mediana `quantity` | 190 |

Fuente: `inventario_minerales.csv` (`qty_fbm`); `quantity` crudo del catálogo `catalogo_completo.csv`. `Active` FBM sin `quantity`>0: 0.

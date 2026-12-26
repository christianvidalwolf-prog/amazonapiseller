# Auditoría de precios y márgenes — Minerales (Vives Cortada)

Fecha: 2026-11-27 · Generado por `analiza_precios.py` (reproducible, offline, solo lectura). **NO se cambia ningún precio.**

## Respuesta corta
- **% SKU con margen insuficiente o negativo (ES, margen bruto sobre PVP sin IVA < 20 %): 18.04%** sobre 4390 SKU con margen computable (margen insuficiente 792; margen negativo/PVP≤coste 326 = 7.43%); sobre TODO el universo (8582 SKU) = 9.23%.
- Margen insuficiente <20 % **tras comisión 15 %**: 37.56% ; negativo tras comisión: 11.78% (ES).
- **Coste no valorable**: 3891 SKU sin coste (ref no casa o coste vacío/0) = 45.34% ; de ellos 835 tienen ref en feed con **coste 0,00 €** ; **unidades vendidas 2026 sobre SKU no valorables = 46** (coste 0,00 explícito: 39) de 344 uds totales Minerales.
- Universo: 8582 SKU Minerales (ES ∪ DE ∪ FBA ∪ fixed). Con margen computable ES: 4390 ; DE: 4260.

## Metodología y supuestos (todas las cifras reproducibles)

- **Coste** = `Precio (imp. excl.)` **sin IVA** del feed proveedor `minerales_stock_20261127.csv`, unido por `Referencia` = **prefijo numérico del SKU** (regex sufijo `(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$`; se prueba prefijo completo y dígitos iniciales; `0,00`/vacío = no informado). Feed: 9000 filas, 8903 referencias distintas, 94 refs vacías, 3 duplicadas (dedup quedando con coste>0).
- **IVA**: ES 21 %, DE 19 %. **PVP sin IVA = PVP efectivo / (1+IVA)**. Coste siempre sin IVA.
- **PVP efectivo**: `fixed_prices.csv` (`sku;pais;precio`) **manda sobre todo**; si no hay fijo, precio del catálogo. `pvp_fijo_es` = precio fijo ES. ES sin listing ⇒ `estado_es=SIN_LISTING`, PVP ES vacío.
- **Margen bruto simple**: `margen_bruto = PVP sin IVA − coste`; `margen_pct = margen_bruto / PVP sin IVA`. Vacío si coste no valorable o PVP no válido. Redondeo a céntimos; margen_pct a 4 decimales.
- **Comisión de Amazon**: estimador existente en el repo citado abajo; modelo reproducible offline = **15 % comisión de referidos sobre PVP sin IVA** (fallback de la tarea; comisión real por categoría y tarifas FBA/closing no están en CSV). `margen_post_comision = PVP sin IVA − coste − comisión`; `margen_pct_post_comision = margen_pct − referral`. No se restan FBA fulfillment, closing, storage, ads ni devoluciones.
- **Margen insuficiente**: `margen_pct < 0,20`. **Negativo/pérdida directa**: `margen_bruto ≤ 0` (PVP sin IVA ≤ coste).
- **Regla de país** (docs/runbooks/listings-inactivos.md, CLAUDE.md, decisión 2026-10-21): **FBA DE=ES; FBM DE+5** (FR=IT=ES+2 FBA / +6,+7 FBM; no verificable offline sin catálogo FR/IT); `fixed_prices.csv` manda; tolerancia 0,01 €. `desviacion_pais_de` = PVP_DE − PVP_ES − offset. FBA = `fulfillment-channel==AMAZON_EU` o SKU `*FBA`.
- **Stock**: `stock_proveedor`=`Cantidad` feed (ref). `stock_amazon_es` = Disponible FBA (`inventario_fba.csv`) si FBA, si no `quantity`. 'agotado Amazon' = status!=Active OR stock==0. `anom_stock_desync` = proveedor>0 & Amazon agotado, o proveedor=0 & Amazon con stock.
- **unidades_2026**: suma `quantity` de `ventas_2026.csv` por SKU, excluyendo `order-status=Cancelled`; todos los canales; no descuenta devoluciones. (2254 líneas de pedido Minerales+otros procesadas; 150 canceladas excluidas.)
- **Impacto en €**: `impacto_2026_margen_es` = `margen_bruto_es × unidades_2026`. En `hallazgos.md` el impacto es hueco/daño ≈ unidades × (umbral − margen) o unidades × pérdida; se indica.
- **Tramos de precio** sobre PVP ES efectivo: `<10`, `10-20`, `20-40`, `>40`, `sin_precio`.
- **Precio claramente erróneo**: no numérico / vacío / `==0` / `>= 9.999` ; `anom_ratio_extremo` = PVP/coste > 20 (revisar join/error).
- **Contradicción fixed**: catálogo>0 AND fijo>0 AND |catálogo−fijo|>0,01 (ES y DE).

### Estimador de comisiones/FBA encontrado en el repo (citado)

- `backend/src/spapi/endpoints/productFees.ts` — `getMyFeesEstimateForSKU(...)` (POST `/products/fees/v0/listings/{SellerSKU}/feesEstimate`, `isAmazonFulfilled`; Product Fees API) + `extractFeeBreakdown(...)` → `totalFees`, `referralFee`, `fulfillmentFee`, `closingFee`, `perItemFee`.
- `backend/src/modules/pricing/pricing.service.ts` — `PricingService.getUnitMargin(...)`: `margin = price − fees.total − landedCost`, `landedCost = unitCost + domesticShippingCost`, `marginPct = margin/price`; `getMarginsSnapshot(...)` publica `margins:products`; `feesEstimateWithRetry` (FEES_ATTEMPTS=3).
- `backend/src/lib/sellerboardCosts.ts` — `getSellerboardCost(sku)`: coste desde snapshots Supabase `costs:products:*` (Sellerboard): `unitCost`, `vatRate`, `domesticShippingCost`, `restOfWorldShippingCost`. **En esta auditoría el coste es el feed proveedor (Vives Cortada), no Sellerboard.**
- `backend/scripts/build-costs-index.ts` (`npm run build:costs-index`) — construye `costs:products:index` (SKU→chunk) desde `costs:products:NNNN`+`costs:products:meta`.
- Módulo `backend/src/modules/advertising/` — costes de **advertising** (ACoS/ads, `ads-*.ts`); **aparte de comisión+FBA; no se resta** en el margen solicitado.
- **Este script es offline** sobre los CSV dados; NO llama a Amazon. Usa el **fallback 15 % referidos** documentado. Por eso, además, `pricing.service.ts` `getMarginsSnapshot` (Product Fees API real) se cruza read-only si existe `margins_products.json`.

### Cruce read-only con el estimador propio del repo (`margins:products`)

- Snapshot `margins_products.json`: 275 items, generado 2026-11-24T07:44:10.584Z por `PricingService.getMarginsSnapshot` (Product Fees API real + coste Sellerboard; FBA ES). margins:products (PricingService.getMarginsSnapshot -> productFees.getMyFeesEstimateForSKU + sellerboardCosts.getSellerboardCost); coste=Sellerboard, no feed proveedor; FBA ES.
- Columnas `xcheck_repo_*`. Comisión real total Amazon (`xcheck_repo_fees_total`) vs comisión 15 %: ver `hallazgos.md`. El margen principal del informe NO usa este snapshot (coste proveedor, no Sellerboard; ES FBA solo).

## Percentiles PVP ES (efectivo, €)
| Percentil PVP ES | € |
|---|---|
| n | 7957 |
| min | 3.30 |
| p5 | 8.95 |
| p10 | 9.95 |
| p25 | 11.95 |
| p50 (mediana) | 19.95 |
| p75 | 62.80 |
| p90 | 249.86 |
| p95 | 544.36 |
| p99 | 1765.20 |
| max | 18003.80 |
| media | 129.69 |

## Percentiles margen (margen_pct, sobre PVP sin IVA)
| margen | n | p5 % | p25 % | p50 % | p75 % | p95 % | media % |
|---|---|---|---|---|---|---|---|
| margen_pct_es (bruto) | 4390 | -25.56 | 25.16 | 47.35 | 63.42 | 89.10 | 9.98 |
| margen_pct_de (bruto) | 4260 | 1.36 | 36.80 | 59.76 | 74.75 | 91.19 | 33.68 |

## Distribución por tramos de precio (PVP ES efectivo)

| tramo | SKU | % SKU | unidades_2026 | % unidades | margen bruto acumulado EUR (suma por SKU, NO ponderado por ventas; incl. union dudosa) | SKU con margen | margen insuficiente | % insuficiente |
|---|---|---|---|---|---|---|---|---|
| <10 | 965 | 11.24 | 93 | 27.03 | 2494.88 | 737 | 54 | 7.33 |
| 10-20 | 3037 | 35.39 | 203 | 59.01 | -1631.18 | 1937 | 228 | 11.77 |
| 20-40 | 1502 | 17.5 | 41 | 11.92 | -5031.52 | 745 | 109 | 14.63 |
| >40 | 2453 | 28.58 | 4 | 1.16 | 94974.35 | 971 | 401 | 41.3 |
| sin_precio | 625 | 7.28 | 3 | 0.87 | 0.0 | 0 | 0 | 0.0 |

**Tramo donde se concentra el catálogo**: por nº de SKU = **10-20** (3037 SKU); por unidades vendidas 2026 = **10-20** (203 uds).

## Top 30 SKU con PEOR margen (margen_pct_es ascendente; solo con margen computable)
| sku | ref | coste | pvp_es | pvp_net_es | margen_bruto_es | margen_pct_es | margen_pct_post_comision_es | unidades_2026 | impacto_2026_margen_es | estado_es | nombre_amazon_es |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 5353VC | 5353 | 4049.59 | 14.95 | 12.36 | -4037.23 | -326.76 | -326.91 | 0 | 0.00 | Inactive | Rodados de Calcita Naranja 2x2cm (Pack 250gr) Minerales y Cristales, Belleza Energética, Meditacion, Amuletos Espirituales |
| 4830VC | 4830 | 1206.61 | 12.95 | 10.70 | -1195.91 | -111.74 | -111.89 | 0 | 0.00 | Inactive | Mineral Import Colgante de Obsidiana y Arbol Vida Rodado - Baño de Plata |
| 5308VC | 5308 | 2979.34 | 34.20 | 28.26 | -2951.08 | -104.41 | -104.56 | 0 | 0.00 | Inactive | Rodados de Kuncita 2x2cm (Pack 20gr) Minerales y Cristales para curación, Belleza energética, Meditacion, Medicina Alternativa, Amuletos Espirituales |
| 2510VC | 2510 | 2727.27 | 31.95 | 26.40 | -2700.87 | -102.29 | -102.44 | 0 | 0.00 | Inactive | Mineral Import - Piramide Shungit Mediana Pulida 7x7 cm - 2510VC |
| 5307VC | 5307 | 3042.98 | 36.50 | 30.17 | -3012.81 | -99.88 | -100.03 | 0 | 0.00 | Inactive | Cuarzo Biterminado Natural (Pack 250gr) Minerales y Cristales para curación, Belleza energética, Meditacion, Medicina Alternativa, Amuletos Espirituales |
| 5307VCI | 5307 | 3042.98 | 36.50 | 30.17 | -3012.81 | -99.88 | -100.03 | 0 | 0.00 | Inactive | ROCKING GIFTS Drusa de Amatista con Base Decorativa, Gemas Naturales para Energía Positiva, Decoración del Hogar, Feng Shui, Meditación y Armonía, Coleccionable de Minerales con Soporte |
| 3511VC | 3511 | 909.09 | 12.95 | 10.70 | -898.39 | -83.94 | -84.09 | 0 | 0.00 | Inactive | Mineral Import - Pulsera de Ojo de Buey Bola Lisa 4mm - 3511VC |
| 3509VC | 3509 | 818.18 | 11.95 | 9.88 | -808.30 | -81.84 | -82.00 | 0 | 0.00 | Inactive | Mineral Import - Pulsera de Howlita Bola Lisa 4mm - 3509VC |
| 3510VC | 3510 | 727.27 | 18.95 | 15.66 | -711.61 | -45.44 | -45.59 | 0 | 0.00 | Inactive | Mineral Import - Pulsera de Azurita con Malaquita Bola Lisa 4mm - 3510VC |
| 4787VC | 4787 | 181.82 | 10.95 | 9.05 | -172.77 | -19.09 | -19.24 | 0 | 0.00 | Inactive | Mineral Import - Cara Pulida de Aguamarina - 4787VC |
| 2074VCI | 2074 | 99.17 | 6.50 | 5.37 | -93.80 | -17.46 | -17.61 | 0 | 0.00 | Inactive | ROCKING GIFTS Cadena para Mujer en Plata de Ley 925 con diseño de Cabezas de dragón de 2 mm y Longitud de 50 cm |
| 4798VCFBA | 4798 | 148.76 | 10.80 | 8.93 | -139.83 | -15.67 | -15.82 | 0 | 0.00 | Inactive | ROCKING GIFTS Esfera de Selenita Pequeña (4cm): Bola de Cristal Natural Pulida, Energía Positiva, Meditación, Yoga, Limpieza y Armonización de Chakras, Feng Shui, Decoración Hogar |
| 3507VC | 3507 | 119.83 | 8.95 | 7.40 | -112.43 | -15.20 | -15.35 | 0 | 0.00 | Inactive | Mineral Import - Pulsera Chip de Peridoto - 3507VC |
| 4798VC | 4798 | 148.76 | 12.95 | 10.70 | -138.06 | -12.90 | -13.05 | 0 | 0.00 | Inactive | ROCKING GIFTS Esfera de Selenita Pequeña (4cm): Bola de Cristal Natural Pulida, Energía Positiva, Meditación, Yoga, Limpieza y Armonización de Chakras, Feng Shui, Decoración Hogar |
| 2180VCFBA | 2180 | 123.97 | 10.95 | 9.05 | -114.92 | -12.70 | -12.85 | 0 | 0.00 | Inactive | ROCKING GIFTS Colgante Ovalado Shungit Shungite, Shungita, protección, Natural,Minerales y Cristales para Curación, Belleza Energética, Meditacion, Medicina Alternativa, Amuletos Espirituales |
| 5931VC | 5931 | 150.41 | 13.95 | 11.53 | -138.88 | -12.05 | -12.20 | 0 | 0.00 | Inactive | Rodados de Broncita 4x3cm Pack 250gr Minerales y Cristales, Belleza Energética, Meditacion, Amuletos Espirituales |
| 2179VCFBA | 2179 | 123.97 | 11.99 | 9.91 | -114.06 | -11.51 | -11.66 | 1 | -114.06 | Inactive | Colgante Donut Shungit Shungite, Shungita, protección, Natural,Minerales y Cristales Para Curación, Belleza Energética, Meditacion, Medicina Alternativa, Amuletos Espirituales |
| 2179VC | 2179 | 123.97 | 12.95 | 10.70 | -113.27 | -10.58 | -10.73 | 0 | 0.00 | Inactive | Colgante Donut Shungit Shungite, Shungita, protección, Natural,Minerales y Cristales Para Curación, Belleza Energética, Meditacion, Medicina Alternativa, Amuletos Espirituales |
| 2180VC | 2180 | 123.97 | 12.95 | 10.70 | -113.27 | -10.58 | -10.73 | 0 | 0.00 | Inactive | ROCKING GIFTS Colgante Ovalado Shungit Shungite, Shungita, protección, Natural,Minerales y Cristales para Curación, Belleza Energética, Meditacion, Medicina Alternativa, Amuletos Espirituales |
| 4801VCI | 4801 | 85.12 | 9.45 | 7.81 | -77.31 | -9.90 | -10.05 | 0 | 0.00 | Inactive | Árbol de Cuarzo Rosa Mediano con Base de Drusa Amatista - Decoración Energética para Hogar, Meditación y Armonización de Espacios, Perfecto para Regalos, Atracción de Amor y Paz, Hecho a Mano |
| 4085VC | 4085 | 95.04 | 10.95 | 9.05 | -85.99 | -9.50 | -9.65 | 0 | 0.00 | Inactive | Mineral Import - Pendulo de Turmalina negra en bruto - 4085VC |
| 4841VC | 4841 | 86.78 | 10.95 | 9.05 | -77.73 | -8.59 | -8.74 | 0 | 0.00 | Inactive | Mineral Import Pendulo Facetado de Opalina |
| 4785VC | 4785 | 85.54 | 10.95 | 9.05 | -76.49 | -8.45 | -8.60 | 0 | 0.00 | Inactive | Cara Pulida de Jaspe Leopardo Minerales y Cristales, Belleza energética, Meditacion, Amuletos Espirituales |
| 4801VC | 4801 | 85.12 | 10.95 | 9.05 | -76.07 | -8.41 | -8.56 | 0 | 0.00 | Inactive | Mineral Import Colgante de Espiral Agata Teñida Azul - Baño de Plata |
| 2181VCI | 2181 | 81.82 | 10.70 | 8.84 | -72.98 | -8.25 | -8.40 | 0 | 0.00 | Inactive | ROCKING GIFTS Pulsera Gothland Plano M 22mm diseño Atemporal, Ideal para Cualquier ocasión, Resistente, cómoda, Ajustable, excelente Hombres y Mujeres |
| 2611VCI | 2611 | 99.17 | 13.00 | 10.74 | -88.43 | -8.23 | -8.38 | 0 | 0.00 | Inactive | ROCKING GIFTS Pirámide de Shungit Pulida de 13x13 cm: Neutralizador de Ondas EMF, Protección Energética y Antioxidante Natural |
| 2181VC | 2181 | 81.82 | 11.95 | 9.88 | -71.94 | -7.28 | -7.43 | 0 | 0.00 | Inactive | Mineral Import Llavero metálico con Piedra de schungit de Carga |
| 2611VC | 2611 | 99.17 | 14.95 | 12.36 | -86.81 | -7.03 | -7.18 | 0 | 0.00 | Inactive | Mineral Import - Colgante Arbol de la Vida 3 (baño de plata) - 2611VC |
| 4100VC | 4100 | 66.12 | 10.49 | 8.67 | -57.45 | -6.63 | -6.78 | 0 | 0.00 | Inactive | Mineral Import - Colgante Punta de Cuarzo en Bruto Agujereado - 4100VC |
| 4795VC | 4795 | 86.78 | 13.95 | 11.53 | -75.25 | -6.53 | -6.68 | 0 | 0.00 | Inactive | Pulsera Coral Teñido Bola 6mm Minerales y Cristales, Belleza energética, Meditacion, Amuletos Espirituales |

## Top 30 SKU con MEJOR margen (margen_pct_es descendente)
| sku | ref | coste | pvp_es | pvp_net_es | margen_bruto_es | margen_pct_es | margen_pct_post_comision_es | unidades_2026 | impacto_2026_margen_es | estado_es | nombre_amazon_es |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 5832VC | 5832 | 3.31 | 4454.80 | 3681.65 | 3678.34 | 1.00 | 0.85 | 0 | 0.00 | Active | Pieza de Moldavita en Bruto (Redondeada) Minerales y Cristales, Belleza Energética, Meditacion, Amuletos Espirituales |
| 3683VC | 3683 | 4.96 | 3002.00 | 2480.99 | 2476.03 | 1.00 | 0.85 | 0 | 0.00 | Inactive | Mineral Import Geoda de Amatista Superextra -N13- - 3683VC |
| 4350VC | 4350 | 7.85 | 4254.60 | 3516.20 | 3508.35 | 1.00 | 0.85 | 0 | 0.00 | Inactive | Pieza Shungit Cristalizada en Bruto 2 Minerales y Cristales, Belleza energética, Meditacion, Amuletos Espirituales |
| 4350VCI | 4350 | 7.85 | 4254.60 | 3516.20 | 3508.35 | 1.00 | 0.85 | 0 | 0.00 | Inactive | Péndulo Generador de Amatista - Herramienta de Meditación y Sanación Energética para Reiki, Terapias Holísticas y Adivinación, Cristal Natural Puro, Ideal para Equilibrio y Armonía Espiritual |
| 5830VC | 5830 | 3.31 | 1647.60 | 1361.65 | 1358.34 | 1.00 | 0.85 | 0 | 0.00 | Inactive | Colgante de Opalo en Plata Radiada y Oro (I76) Minerales y Cristales, Belleza Energética, Meditacion, Amuletos Espirituales |
| 5555VC | 5555 | 3.31 | 1514.50 | 1251.65 | 1248.34 | 1.00 | 0.85 | 0 | 0.00 | Inactive | Angel de Cuarzo Rosa Minerales y Cristales, Belleza Energética, Meditacion, Amuletos Espirituales |
| 4755VC | 4755 | 3.31 | 1455.00 | 1202.48 | 1199.17 | 1.00 | 0.85 | 0 | 0.00 | Active | Juego Formas Platonicas Gigante en Cuarzo Minerales y Cristales, Belleza energética, Meditacion, Amuletos Espirituales |
| 3682VC | 3682 | 9.92 | 3362.00 | 2778.51 | 2768.59 | 1.00 | 0.85 | 0 | 0.00 | Inactive | Mineral Import Geoda de Amatista Superextra -N12- - 3682VC |
| 6511VC | 6511 | 1.65 | 535.60 | 442.64 | 440.99 | 1.00 | 0.85 | 0 | 0.00 | Inactive | Mineral Import Pulsera de Ambar (L43) |
| 5812VC | 5812 | 3.31 | 1066.80 | 881.65 | 878.34 | 1.00 | 0.85 | 0 | 0.00 | Inactive | Mineral Import Brazalete en Baño de Plata -B21- |
| 5069VCI | 5069 | 1.65 | 449.40 | 371.40 | 369.75 | 1.00 | 0.85 | 0 | 0.00 | Inactive | ROCKING GIFTS Péndulo Gota de Cuarzo Verde, Herramienta para Reiki, Cristaloterapia y Meditación, Ideal para Balance de Energías, Bienestar Espiritual y Sanación, Péndulo |
| 5065VC | 5065 | 3.31 | 698.90 | 577.60 | 574.29 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Mineral Import Geoda de Amatista Calidad Extra V15 |
| 5067VC | 5067 | 3.31 | 702.40 | 580.50 | 577.19 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Mineral Import Geoda de Amatista Calidad Extra V17 |
| 5060VC | 5060 | 3.31 | 686.30 | 567.19 | 563.88 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Mineral Import Geoda de Amatista Calidad Extra V10 |
| 5060VCI | 5060 | 3.31 | 686.30 | 567.19 | 563.88 | 0.99 | 0.84 | 0 | 0.00 | Inactive | ROCKING GIFTS Colgante Ganesha y Om Decorado con minerales de los Chakras, Amuleto de Equilibrio y Bienestar, y Yoga, Joya holística y Espiritual, con, aleación Especial Duradera |
| 4888VC | 4888 | 5.79 | 1195.70 | 988.18 | 982.39 | 0.99 | 0.84 | 0 | 0.00 | Active | Mineral Import Aragonito en Bruto Mediano |
| 2449VC | 2449 | 0.83 | 161.00 | 133.06 | 132.23 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Calavera tallada en cuarzo blanco de alta calidad |
| 3357VC | 3357 | 5.79 | 1098.20 | 907.60 | 901.81 | 0.99 | 0.84 | 0 | 0.00 | Active | Mineral Import - Didgeridoo de Cristal de Cuarzo Transparente. Medida aproximada 130cm. - 3357VC |
| 3712VC | 3712 | 4.13 | 780.70 | 645.21 | 641.08 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Geoda de Amatista Extra -N42- Minerales y Cristales, Belleza energética, Meditacion, Amuletos Espirituales |
| 3712VCI | 3712 | 4.13 | 780.70 | 645.21 | 641.08 | 0.99 | 0.84 | 0 | 0.00 | Inactive | ROCKING GIFTS Anillo de Bronce con Pluma y Amatista: Talisman Espiritual para Protección y Equilibrio |
| 5810VC | 5810 | 4.13 | 728.00 | 601.65 | 597.52 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Mineral Import Brazalete en Baño de Plata -B19- |
| 5050VC | 5050 | 3.31 | 525.20 | 434.05 | 430.74 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Mineral Import Geoda Amatista v47 |
| 5056VC | 5056 | 3.31 | 524.10 | 433.14 | 429.83 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Mineral Import Geoda de Amatista Calidad Extra V6 |
| 5068VC | 5068 | 3.31 | 483.80 | 399.83 | 396.52 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Mineral Import Geoda de Amatista Calidad Extra V18 |
| 5062VC | 5062 | 3.31 | 478.10 | 395.12 | 391.81 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Mineral Import Geoda de Amatista Calidad Extra V12 |
| 3698VC | 3698 | 4.13 | 563.00 | 465.29 | 461.16 | 0.99 | 0.84 | 0 | 0.00 | Active | Mineral Import Geoda de Amatista Extra -N28- - 3698VC |
| 3698VCI | 3698 | 4.13 | 563.00 | 465.29 | 461.16 | 0.99 | 0.84 | 0 | 0.00 | Active | ROCKING GIFTS Huevos Yoni Pequeño de Obsidiana para Kegel, Piedras Semipreciosas, Terapia Holística, Fortalecimiento Muscular, Equilibrio Energético, Tamaño Reducido, Yoga y Meditación |
| 2446VC | 2446 | 0.83 | 111.40 | 92.07 | 91.24 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Cuarzo Citrino Natural Pulido, Varias Formas (Pack 250 gr) Minerales y Cristales, Belleza energética, Meditacion, Amuletos Espirituales |
| 5083VC | 5083 | 5.37 | 695.50 | 574.79 | 569.42 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Mineral Import Geoda de Amatista Calidad Extra V34 |
| 5055VC | 5055 | 3.31 | 416.00 | 343.80 | 340.49 | 0.99 | 0.84 | 0 | 0.00 | Inactive | Mineral Import Geoda de Amatista Calidad Extra V5 |

## Discrepancias de país ES vs DE (regla FBA DE=ES / FBM DE+5; precios efectivos; tolerancia 0,01 €)

SKU con `anom_pais_de`: **439** de 7289 comparables. Sobre-precio DE total € = 1128.79 ; infra-precio DE total € = -652.31.
| sku | ref | fba | pvp_es | pvp_de | desviacion_pais_de | pvp_fijo_es | pvp_fijo_de | unidades_2026 | margen_pct_es | margen_pct_de |
|---|---|---|---|---|---|---|---|---|---|---|
| 5984VC | 5984 | False | 8.45 | 243.90 | 230.45 |  |  | 0 |  |  |
| 7336VC | 7336 | False | 781.50 | 934.80 | 148.30 |  |  | 0 |  |  |
| 6666VC | 6666 | False | 412.80 | 496.10 | 78.30 |  |  | 0 |  |  |
| 6664VC | 6664 | False | 399.00 | 479.60 | 75.60 |  |  | 0 |  |  |
| 6668VC | 6668 | False | 372.70 | 448.30 | 70.60 |  |  | 0 |  |  |
| 6667VC | 6667 | False | 287.80 | 347.30 | 54.50 |  |  | 0 |  |  |
| 2540VC | 2540 | False | 62.80 | 84.30 | 16.50 |  |  | 0 |  |  |
| 5097VC | 5097 | False | 61.50 | 78.00 | 11.50 |  |  | 0 | 0.02 | 0.24 |
| 7748VC | 7748 | False | 56.50 | 72.10 | 10.60 |  |  | 0 | 0.22 | 0.40 |
| 2527RGVC | 2527 | False | 25.70 | 40.10 | 9.40 |  |  | 0 | 0.92 | 0.95 |
| 4900VC | 4900 | False | 49.00 | 63.10 | 9.10 |  |  | 0 | 0.22 | 0.41 |
| 7714VC | 7714 | False | 46.50 | 60.20 | 8.70 |  |  | 0 |  |  |
| 7493VC | 7493 | False | 44.00 | 57.20 | 8.20 |  |  | 0 | 0.25 | 0.43 |
| 7277VCFBA | 7277 | True | 32.00 | 40.00 | 8.00 |  |  | 1 | 0.50 | 0.61 |
| 7926VC | 7926 | False | 20.95 | 18.95 | -7.00 |  |  | 0 | 0.52 | 0.48 |
| 6416VC | 6416 | False | 16.28 | 14.95 | -6.33 |  |  | 0 | 0.75 | 0.74 |
| 7916VC | 7916 | False | 11.50 | 22.80 | 6.30 |  |  | 0 | 0.48 | 0.74 |
| 6480VC | 6480 | False | 7.30 | 18.50 | 6.20 |  |  | 0 |  |  |
| 2064VCFBA | 2064 | True | 13.75 | 19.55 | 5.80 |  |  | 1 | 0.49 | 0.65 |
| 7113VC | 7113 | False | 12.50 | 23.00 | 5.50 |  |  | 0 | 0.60 | 0.79 |
| 7099VC | 7099 | False | 29.00 | 39.30 | 5.30 |  |  | 0 | 0.24 | 0.45 |
| 3502RGVCFBA | 3502 | True | 7.99 | 13.18 | 5.19 |  |  | 0 | 0.51 | 0.71 |
| 880VCFBA | 880 | True | 15.95 | 21.00 | 5.05 |  |  | 0 | 0.56 | 0.67 |
| 880VCIFBA | 880 | True | 15.95 | 21.00 | 5.05 | 15.95 | 21.00 | 0 | 0.56 | 0.67 |
| 11187VCT | 11187 | False | 275.10 | 275.10 | -5.00 |  |  | 0 |  |  |
| 11188VCT | 11188 | False | 380.20 | 380.20 | -5.00 |  |  | 0 |  |  |
| 11505VCT | 11505 | False | 301.40 | 301.40 | -5.00 |  |  | 0 |  |  |
| 11506VCT | 11506 | False | 325.30 | 325.30 | -5.00 |  |  | 0 | 0.08 | 0.09 |
| 11549VCT | 11549 | False | 302.60 | 302.60 | -5.00 |  |  | 0 |  |  |
| 11649VC | 11649 | False | 18.85 | 18.85 | -5.00 |  |  | 0 | 0.63 | 0.63 |
| 11674VCT | 11674 | False | 123.40 | 123.40 | -5.00 |  |  | 0 |  |  |
| 11695VCT | 11695 | False | 123.40 | 123.40 | -5.00 |  |  | 0 |  |  |
| 11728VCT | 11728 | False | 338.40 | 338.40 | -5.00 |  |  | 0 |  |  |
| 11731VCT | 11731 | False | 302.60 | 302.60 | -5.00 |  |  | 0 |  |  |
| 11822VCT | 11822 | False | 1724.00 | 1724.00 | -5.00 |  |  | 0 |  |  |
| 11893VCT | 11893 | False | 242.90 | 242.90 | -5.00 |  |  | 0 | 0.18 | 0.19 |
| 11934VC | 11934 | False | 9.95 | 19.95 | 5.00 |  | 19.95 | 2 | 0.50 | 0.75 |
| 11947VCT | 11947 | False | 180.80 | 180.80 | -5.00 |  |  | 0 | 0.18 | 0.20 |
| 12096VCT | 12096 | False | 118.70 | 118.70 | -5.00 |  |  | 0 | 0.19 | 0.20 |
| 12106VCT | 12106 | False | 223.80 | 223.80 | -5.00 |  |  | 0 |  |  |

## Contradicciones entre catálogo y fixed_prices.csv

- ES: **22** SKU con precio catálogo != precio fijo ES. DE: **10**.
- fixed_prices con precio bajo coste (PVP sin IVA <= coste): ES 0 ; DE 0.
| sku | ref | pvp_es_catalog | pvp_fijo_es | pvp_es | pvp_de_catalog | pvp_fijo_de | pvp_de | unidades_2026 |
|---|---|---|---|---|---|---|---|---|
| 2658VCT | 2658 | 23.50 |  | 23.50 | 28.50 | 32.50 | 32.50 | 9 |
| 15737VCI | 15737 | 11.40 | 15.95 | 15.95 | 16.40 | 20.95 | 20.95 | 7 |
| 15672VCI | 15672 | 11.40 | 13.99 | 13.99 | 16.40 |  | 16.40 | 4 |
| 889VCFBA | 889 | 10.90 | 9.99 | 9.99 | 10.07 | 9.99 | 9.99 | 3 |
| 1293VC | 1293 | 12.95 | 13.95 | 13.95 | 17.95 | 18.95 | 18.95 | 2 |
| 11934VC | 11934 | 9.95 |  | 9.95 | 14.95 | 19.95 | 19.95 | 2 |
| 14300VCI | 14300 | 8.70 | 9.99 | 9.99 | 13.70 |  | 13.70 | 1 |
| 14371VCI | 14371 | 4.90 | 6.99 | 6.99 | 9.90 |  | 9.90 | 1 |
| 14802VCI | 14802 | 6.80 | 9.00 | 9.00 | 11.80 |  | 11.80 | 1 |
| 17515VCI | 17515 | 9.50 | 11.99 | 11.99 | 14.50 |  | 14.50 | 1 |
| 17999VCI | 17999 | 14.30 | 20.00 | 20.00 | 19.30 | 25.95 | 25.95 | 1 |
| 2166VCI | 2166 | 10.49 | 11.99 | 11.99 | 14.30 |  | 14.30 | 1 |
| 257VC | 257 | 66.30 | 135.00 | 135.00 | 140.00 | 140.00 | 140.00 | 1 |
| 3658VCI | 3658 | 4.90 | 6.95 | 6.95 | 9.90 |  | 9.90 | 1 |
| 4365VCI | 4365 | 10.45 | 11.99 | 11.99 | 12.00 |  | 12.00 | 1 |
| 4916VCT | 4916 | 9.50 | 11.99 | 11.99 | 14.50 |  | 14.50 | 1 |
| 14388VCI | 14388 | 10.00 |  | 10.00 | 15.00 | 19.90 | 19.90 | 1 |
| 14441VC | 14441 | 18.95 |  | 18.95 | 23.95 | 24.95 | 24.95 | 1 |
| 14450VC | 14450 | 18.95 |  | 18.95 | 23.95 | 26.95 | 26.95 | 1 |
| 10006VC | 10006 | 11.95 | 13.99 | 13.99 | 16.95 |  | 16.95 | 0 |
| 10199VC | 10199 | 9.95 | 10.99 | 10.99 | 14.95 |  | 14.95 | 0 |
| 12606VC | 12606 | 3.95 | 6.00 | 6.00 |  |  |  | 0 |
| 13844VCI | 13844 | 8.70 | 9.99 | 9.99 | 13.70 | 14.99 | 14.99 | 0 |
| 14791VCI | 14791 | 6.80 | 9.00 | 9.00 | 11.80 |  | 11.80 | 0 |
| 17384VCI | 17384 | 7.80 | 9.99 | 9.99 | 12.80 |  | 12.80 | 0 |
| 3391VCI | 3391 | 9.95 | 11.99 | 11.99 | 14.95 |  | 14.95 | 0 |
| 5329VC | 5329 | 7.95 | 8.99 | 8.99 | 12.95 |  | 12.95 | 0 |

## Anomalías (recuento sobre universo 8582 SKU)

| anomalía | SKU | % SKU | unidades_2026 afectadas |
|---|---|---|---|
| anom_precio_vacio_es | 13 | 0.15 | 0 |
| anom_precio_cero_es | 0 | 0.0 | 0 |
| anom_precio_absurdo_es | 16 | 0.19 | 0 |
| anom_pvp_menor_igual_coste_es | 326 | 3.8 | 4 |
| anom_margen_bajo_es | 792 | 9.23 | 7 |
| anom_pvp_menor_igual_coste_de | 210 | 2.45 | 4 |
| anom_margen_bajo_de | 435 | 5.07 | 5 |
| anom_coste_cero | 835 | 9.73 | 39 |
| anom_coste_desconocido | 3891 | 45.34 | 46 |
| anom_contradiccion_fixed_es | 22 | 0.26 | 26 |
| anom_contradiccion_fixed_de | 10 | 0.12 | 27 |
| anom_fixed_bajo_coste_es | 0 | 0.0 | 0 |
| anom_fixed_bajo_coste_de | 0 | 0.0 | 0 |
| anom_pais_de | 439 | 5.12 | 151 |
| anom_ratio_extremo | 128 | 1.49 | 0 |
| anom_join_dudoso | 975 | 11.36 | 9 |
| anom_stock_desync | 1213 | 14.13 | 133 |
| anom_prov_stock_amazon_agotado | 932 | 10.86 | 87 |
| anom_prov_agotado_amazon_stock | 281 | 3.27 | 46 |

## Coste 0,00 / no informado y peso en ventas

- SKU con ref en feed y **coste 0,00 €**: **835** (9.73%) ; unidades vendidas 2026 = **39**.
- SKU **sin coste** (ref no casa o vacío o no numérico o 0): **3891** (45.34%) ; unidades vendidas 2026 = **46**.
- unidades_2026 total Minerales = 344.

## Stock: proveedor vs Amazon (ES)

- proveedor con stock>0 pero Amazon agotado/sin listing/bloqueado: **932** ; unidades prov perdidas = 10137395.
- proveedor sin stock (0) pero Amazon con stock: **281**.

## Competencia — `otros_vendedores_ES_2026-11-05.csv` (scan parcial 26 filas; ANECDÓTICO, no conclusión estadística)

Comparable = Tengo oferta=Sí AND Terceros(sin Amazon)>0 AND Mi precio>0 AND Precio más bajo tercero>0. Encima del mercado = Mi precio > Precio más bajo tercero. Δ = Mi precio − Precio más bajo tercero.

| ámbito | filas | comparables | encima del mercado | % encima | Δ medio € (encima) | Δ total € | Δ máx € |
|---|---|---|---|---|---|---|---|
| todos | 26 | 22 | 16 | 72.73 | 8.6 | 137.57 | 24.75 |
| solo Minerales | 8 | 6 | 4 | 66.67 | 3.42 | 13.7 | 5.95 |

Detalle SKU Minerales comparables (scan):
| SKU | Mi precio | Precio más bajo tercero | Buy Box |
|---|---|---|---|
| 347VC | 9.99 | 9.24 | TERCERO |
| 1884VC | 15.94 | 9.99 | TERCERO |
| 1883VC | 14.94 | 9.99 | TERCERO |
| 1294VC | 11.99 | 9.94 | TERCERO |
| 1877VC | 20.94 | 27.99 | MIO |
| 2062VC | 33.94 | 42.79 | MIO |

Cruce con nuestro PVP ES efectivo actual (no el Mi precio del scan): encima en 4/6 ; Δ medio -2.12 € ; Δ total -12.7 €.

## Validación comisión 15 % vs estimador propio del repo (real Product Fees API; snapshot `margins:products`)

- SKU cruzados: 82 (Minerales con datos en `margins:products`).
- Comisión 15 % PVP-neto (media 1.4 €) vs **total real Amazon** `fees.total` (media 3.8 € incl. FBA/closing; media repo sobre su propio precio/coste). repo total > comisión 15 % en 82/82.
- Margen repo medio 4511.23 % (total fees + coste Sellerboard, FBA ES) — NO comparable 1:1 con nuestro 15 % offline; indica que el modelo 15 % **subestima** tarifas reales. Conclusión: usar `getUnitMargin`/Product Fees API para cifras finas.

## Fichero `precios_margenes.csv`

Columnas obligatorias primero: `sku, ref, coste, pvp_es, pvp_de, pvp_fijo_es, margen_bruto_es, margen_pct_es, margen_bruto_de, margen_pct_de, unidades_2026, estado_es, stock_proveedor`. Luego extras (`pvp_*_catalog`, `pvp_net_*`, comisión/margen post-comisión, `anom_*`, `xcheck_*`). Vacío = no disponible/no computable. Dinero a céntimos.

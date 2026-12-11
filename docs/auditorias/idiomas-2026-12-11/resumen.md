# Auditoría de idioma de listings — 2026-12-11

Analiza **todo el catálogo** (informe oficial `GET_MERCHANT_LISTINGS_ALL_DATA` de Amazon) en DE, FR e IT y detecta los listings que **no están traducidos al idioma del marketplace**.

## Resumen

| País | Listings en el marketplace | Sin traducir | Confirmados | Probables | Activos sin traducir |
|---|---|---|---|---|---|
| DE | 36.378 | 1.338 | 989 | 349 | 872 |
| FR | 36.686 | 1.744 | 1.474 | 270 | 1.089 |
| IT | 32.161 | 2.238 | 1.761 | 477 | 1.452 |

**Total: 5.320 listings afectados en 3.221 SKU distintos.**

## Por qué se han marcado

| País | Motivo | Nº |
|---|---|---|
| DE | título idéntico al de ES | 955 |
| DE | descripción en fr | 232 |
| DE | título con términos en español | 92 |
| DE | descripción idéntica a la de ES | 33 |
| DE | título casi idéntico al de ES | 23 |
| DE | descripción en en | 2 |
| DE | descripción en español | 1 |
| FR | título idéntico al de ES | 1474 |
| FR | título casi idéntico al de ES | 172 |
| FR | título con términos en español | 98 |
| IT | título idéntico al de ES | 1352 |
| IT | descripción idéntica a la de ES | 402 |
| IT | título casi idéntico al de ES | 363 |
| IT | título con términos en español | 113 |
| IT | descripción en español | 7 |
| IT | descripción en en | 1 |

## Cómo se ha calculado

- Se descarga el informe oficial de listings de cada marketplace (mismo que usa Seller Central).
- **CONFIRMADO**: el título o la descripción son **idénticos** al listing de ES del mismo SKU, o la descripción está claramente en español.
- **PROBABLE**: el título es casi idéntico al de ES (≥95 % de similitud) o contiene 2+ términos claramente españoles.
- Todo lo demás se considera traducido y no se lista.

### Limitaciones

- Títulos muy cortos (solo marca + medida) no permiten detectar idioma; no se marcan para no generar falsos positivos.
- El detector de idioma puede confundir idiomas cercanos (es/it) en textos cortos: revisa los `PROBABLE` antes de traducir.
- Los listings sin descripción larga se evalúan solo por el título.

## Ficheros

- `listings_sin_traducir.xlsx` — una hoja por país y una global.
- `sin_traducir_todos.csv` — todos los afectados.
- `DE_sin_traducir.csv`, `FR_sin_traducir.csv`, `IT_sin_traducir.csv` — por país.
- `ES_listings.tsv`, `DE_listings.tsv`, `FR_listings.tsv`, `IT_listings.tsv` — informes crudos de Amazon.

## Muestra

| País | SKU | Veredicto | Título |
|---|---|---|---|
| DE | 13356SGI | PROBABLE | ROCKING GIFTS Figurine Chouette Décorative x2 Modèles Résine 11x7x10,5 cm | Ador |
| DE | 13833SGI | PROBABLE | Geflochtener Teppich x2 Baumwolle und Jute 80x65 cm | Geflochtener Teppich x2 Ba |
| DE | 14006VCI | CONFIRMADO | ROCKING GIFTS Pirámide Orgonita de Iolita Con Metatrón 7x7 cm Resina Decorativa  |
| DE | 15387VCI | CONFIRMADO | ROCKING GIFTS Incienso Natural Lavanda Artesanal, Paquete de 20 Varillas Gruesas |
| DE | 16723SGI | CONFIRMADO | Mariposa Sobremesa Cristal y Metal x3 Modelos 12,5 cm | Lote de 3 mariposas deco |
| FR | 13356SGI | PROBABLE | ROCKING GIFTS Figurine Chouette Décorative x2 Modèles Résine 11x7x10,5 cm | Ador |
| FR | 14806VCI | CONFIRMADO | ROCKING GIFTS Pulsera Chip Pequeña De Howlita Teñida 5cm Piedra Natural Para Cal |
| FR | 15387VCI | CONFIRMADO | ROCKING GIFTS Incienso Natural Lavanda Artesanal, Paquete de 20 Varillas Gruesas |
| FR | 15389VCI | CONFIRMADO | ROCKING GIFTS Incienso Pack x20 Palo Santo Sándalo Varillas Gruesas Naturales Ar |
| FR | 16049VCI | CONFIRMADO | ROCKING GIFTS Incienso Ritual Limpieza Energética Hecho A Mano Con Biomasa De Fr |
| IT | 10355VC | PROBABLE | ROCKING GIFTS Apatito a Bruto Grande (2-3kg) |
| IT | 10552VC | CONFIRMADO | Masajeador Gua Sha de Cuarzo Rosa |
| IT | 1320SGR | CONFIRMADO | Statuette en polyrésine Justitia Thémis de couleur bronze |
| IT | 1322SGR | CONFIRMADO | Figura resina Clasica San Miguel |
| IT | 13356SGI | PROBABLE | ROCKING GIFTS Figura decorativa del gufo x2 modelli in resina 11x7x10,5 cm | Ado |

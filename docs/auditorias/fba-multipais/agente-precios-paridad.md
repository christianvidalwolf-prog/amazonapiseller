# Auditoría de precios y paridad FBA ES → DE/FR/IT

**Agente:** precios y paridad (solo lectura) · **Fecha:** 2026-12-12
**Fuentes:** `docs/auditorias/fba-multipais/scan-2026-12-12.json` (escaneo de las 10:11 UTC), `logs/replicate-apply-2026-12-12.log` (12:30 local), `logs/price-bounds-2026-12-12.log` (11:39 local)
**Comprobaciones en vivo de este informe:** `listing:status` sobre los 59 SKU que gestionó la réplica (12:30–12:44 local), `enforce:price-bounds` en DRY-RUN con `SKUS=` (12:45, 196 ofertas, **0 ajustes**), barrido `searchListingsItems withIssueSeverity=ERROR` en ES/DE/FR/IT (11:38–11:39 local, 18155 = **0**).
**Nada se escribió en Amazon.** Los otros cuatro agentes estaban trabajando en paralelo: los valores de este informe pueden haber cambiado después de las 12:45 local; cada tabla indica la hora de la comprobación.

---

## 1. Resumen ejecutivo

1. **No queda ni un solo caso de `maximum_seller_allowed_price < precio` ni de `minimum_seller_allowed_price > precio` (ni > B2B)** en los 4 países. El escaneo de las 10:11 cubrió las 2.856 filas (714 SKU × 4) y ya no marcaba ningún `max_menor_que_precio` / `min_mayor_que_precio` / `min_mayor_que_b2b`; la comprobación fresca de las 236 filas de los 59 SKU que tocó la réplica (12:30–12:44) tampoco encuentra ninguno. El DRY-RUN de `enforce:price-bounds` sobre esos 59 SKU devuelve **0 ajustes pendientes**.
2. El "problema de precio máximo" que reporta el usuario **no es un atributo de límite**: el único caso real es `2714410CLMFBA` en **ES**, suprimido por el issue **18555** ("el precio de venta parece más alto de lo esperado", 149,50 €), mientras DE/FR/IT venden el mismo precio sin problema. Requiere decisión de negocio (confirmar precio o corregirlo), no un parche de límites.
3. **Ningún 18155** ("precio por debajo del umbral mínimo", incl. precio B2B) en ES/DE/FR/IT a las 11:38. También 0 en el APPLY de price-bounds de la mañana.
4. **5 ofertas quedan solo B2B (sin precio normal)** y por eso son DISCOVERABLE: `amzn.gr.3371VCI…` DE/FR, `2540316CLMSELLERPRIME` IT y `2836501CLMSELLERPRIME` FR/IT (estas dos últimas la réplica las dio por "precio ajustado" hoy y el precio no está).
5. Paridad: la réplica cerró **45 huecos "NO EXISTE"** (los 45 SKU×país pasan a existir y tienen precio correcto), pero **9 escrituras de precio aceptadas no persistieron** en 4 SKU (ver §4) y **44 creaciones siguen pendientes** por el mismo issue **90220** (faltan `batteries_required`, `supplier_declared_dg_hz_regulation` y `item_name` en el payload de creación).
6. De las **56 divergencias** del escaneo (ES comprable / país no comprable), **0 se han resuelto**: 9 son huecos pendientes (§4.4), 29 son problemas de cumplimiento/estructura del listing con stock (§4.5) y 18 son simple falta de stock en el país.
7. **4 de las 9 desviaciones de la regla de precio están justificadas** por `fixed_prices.csv`; las otras **6 (`308995DCIFBA`, `310787DCIFBA`) son reales** y además revelan un fallo de diseño: `replicate-fba-offers.ts` **no respeta `fixed_prices.csv`**, solo `rules:manual-price:*` de Supabase (por eso intentó pisar 57,99 € y 33,95 €).

---

## 2. Anomalías de precio (atributos de oferta)

Comprobado sobre las 236 filas frescas de los 59 SKU gestionados (12:30–12:44) + las 2.856 filas del escaneo (10:11).

| Comprobación | Casos | Detalle |
|---|---|---|
| `maximum_seller_allowed_price` < precio | **0** | — |
| `minimum_seller_allowed_price` > precio | **0** | — |
| `minimum_seller_allowed_price` > precio B2B | **0** | — |
| `our_price` vacío / oferta solo B2B | **5 pares (4 SKU)** | ver tabla siguiente |
| `discounted_price` caducado | **0** | `299533CLMFBA` tiene descuento vivo hasta 2027‑01‑31 (correcto) |
| issue 18155 (suprimido por precio mínimo) | **0** | ES/DE/FR/IT, 11:38 |
| issue 18555 (precio anómalamente alto) | **1** | `2714410CLMFBA` ES |

### 2.1 Ofertas sin precio normal (solo B2B) → DISCOVERABLE

| SKU | País | Precio ALL | Precio B2B | Estado | Causa |
|---|---|---|---|---|---|
| `amzn.gr.3371VCI--Mw5OqkVm_HgHzgbv5zu1-VG` | DE | — | 6,95 | DISCOVERABLE | oferta B2B sin `our_price`; el SKU no acaba en `FBA` → `enforce-price-bounds.fillMissingPrice` lo ignora (`isFbaSku = /FBA$/`) |
| `amzn.gr.3371VCI--Mw5OqkVm_HgHzgbv5zu1-VG` | FR | — | 8,95 | DISCOVERABLE | ídem |
| `2540316CLMSELLERPRIME` | IT | — | 20,05 | DISCOVERABLE | ídem (`SELLERPRIME` tampoco acaba en `FBA`) |
| `2836501CLMSELLERPRIME` | FR | — | 31,00 | DISCOVERABLE + BUYABLE | la réplica (12:30) reportó "precio ajustado 27" pero no hay `our_price` ALL |
| `2836501CLMSELLERPRIME` | IT | — | 32,00 | DISCOVERABLE + BUYABLE | ídem |

### 2.2 Precio "demasiado alto" (issue 18555) — el caso del usuario

| SKU | País | Precio | Estado | Issues |
|---|---|---|---|---|
| `2714410CLMFBA` | **ES** | 149,50 | DISCOVERABLE | **18555** "el precio de venta parece ser más alto de lo esperado" |
| `2714410CLMFBA` | DE | 149,50 | BUYABLE | — |
| `2714410CLMFBA` | FR | 151,50 | BUYABLE | — |
| `2714410CLMFBA` | IT | 151,50 | BUYABLE | — |

La oferta ES no tiene `minimum/maximum_seller_allowed_price`; el bloqueo es la verificación de precio de Amazon en el marketplace ES. Es el patrón "precio máximo" que describe el usuario, pero **no se arregla con `enforce:price-bounds`**. Decisión de negocio: o se confirma el precio (Amazon suele pedir reintento/atención al vendedor) o se corrige (149,50 € por un `DECORATIVE_RIBBON_TRIM` parece error de decimal).

---

## 3. Verificación de la regla de precio en los SKU gestionados por la réplica

Regla: DE = ES, FR = IT = ES + 2. Comprobado a las **11:44 UTC** en los 93 pares que la réplica creó o sincronizó hoy.

| SKU | País | Precio publicado | Esperado (ES) | ¿Excepción? | Veredicto |
|---|---|---|---|---|---|
| `308995DCIFBA` | DE | 19,95 | 18,95 | no | **DESVIACIÓN REAL** |
| `308995DCIFBA` | FR | 21,95 | 20,95 | no | **DESVIACIÓN REAL** |
| `308995DCIFBA` | IT | 21,95 | 20,95 | no | **DESVIACIÓN REAL** |
| `310787DCIFBA` | DE | 22,95 | 17,95 | no | **DESVIACIÓN REAL** |
| `310787DCIFBA` | FR | 23,95 | 19,95 | no | **DESVIACIÓN REAL** |
| `310787DCIFBA` | IT | 23,95 | 19,95 | no | **DESVIACIÓN REAL** |
| `30925MDFBA` | FR | 57,99 | 55,00 | sí, `fixed_prices.csv` 57,99 | OK (excepción) |
| `30925MDFBA` | IT | 57,99 | 55,00 | sí, `fixed_prices.csv` 57,99 | OK (excepción) |
| `314333DCIFBA` | FR | 33,95 | 31,00 | sí, `fixed_prices.csv` 33,95 | OK (excepción) |

Ninguno de los cuatro SKU tiene clave `rules:manual-price:*` en Supabase (consultado a las 11:40). Los tres pares con `fixed_prices.csv` son, además, una **señal de bug**: la réplica intentó pisarlos (`from 57,99 to 55`, `from 33,95 to 31`) porque solo consulta `manualPriceKeys()` (Supabase) y no `fixed_prices.csv`.

**Los 84 pares restantes tienen el precio de la regla** (DE = ES; FR/IT = ES + 2), salvo los 2 de `2836501CLMSELLERPRIME` FR/IT que se quedaron **sin precio normal** (§2.1); los 45 creados salieron con el precio objetivo correcto (p. ej. `12873VCFBA` DE 15,95 / IT 17,95; `2182105CLMFBA` DE 31,45 / FR‑IT 33,45).

**Por qué no persistieron los 9 pares:** los cuatro SKU recibieron `ACCEPTED` en el PATCH (por eso el log dice "precio ajustado"), pero `getListingsItem` 40‑70 min después sigue devolviendo el precio anterior y `lastUpdatedDate` no cambia. No es un competidor escribiendo (los agentes de país no tocan precios de estos SKU y los valores son los antiguos, no los de ES). Encaja con un rechazo diferido/conflicto de límites (`min`/`max` calculados por `priceBoundsFix` sobre un precio que no era el publicado) o con un PATCH que Amazon acepta pero descarta al no cambiar `productType`/atributos. **Falta una verificación post‑patch en el script**: `syncPrice` debería releer el listing y devolver `"no persistido"` si el `our_price` no coincide con el objetivo.

---

## 4. Matriz de paridad ES → DE/FR/IT

### 4.1 Contadores (escaneo 10:11 UTC, 714 SKU FBA de ES)

| País | Existen | BUYABLE | DISCOVERABLE | NO EXISTE | Con stock y no comprable | Sin stock |
|---|---|---|---|---|---|---|
| ES | 713 | 334 | 379 | 1 | 2 | 503 |
| DE | 680 | 320 | 350 | **34** | 11 | 471 |
| FR | 695 | 319 | 365 | **19** | 11 | 486 |
| IT | 678 | 313 | 356 | **36** | 16 | 469 |

### 4.2 Divergencias ES comprable / país no comprable (56 pares, 0 resueltas)

| País | NO EXISTE | Con stock y no comprable | Sin stock | Total |
|---|---|---|---|---|
| DE | 3 | 8 | 5 | 16 |
| FR | 3 | 8 | 6 | 17 |
| IT | 3 | 13 | 7 | 23 |

### 4.3 (a) Huecos cerrados hoy por la réplica — 45 pares

Los 45 pares creados (17 DE, 8 FR, 20 IT; 21 SKU distintos) eran **NO EXISTE** en el escaneo y ahora existen con el precio de la regla:

`122212779CLMFBA` (DE,IT) · `12873VCFBA` (DE,IT) · `12877VCFBA` (DE,IT) · `12887VCFBA` (DE,IT) · `13363VCFBA` (DE,IT) · `16162SGFBA` (IT) · `16585SGFBA` (DE) · `17362VCIFBA` (DE,FR,IT) · `17649SGFBA` (DE,IT) · `17999SGFBA` (IT) · `2182105CLMFBA` (DE,FR,IT) · `21821253DCIFBA` (DE,FR,IT) · `253285CLMFBA` (FR,IT) · `26900SGFBA` (DE,IT) · `30007MDFBA` (DE,IT) · `3010RGVCFBA` (DE,FR,IT) · `3041186CLMFBA` (DE,FR,IT) · `42772MDFBA` (DE,FR,IT) · `5500VCFBA` (DE,IT) · `5731SGFBA` (IT) · `7491VCFBA` (DE,FR,IT)

**Matiz importante:** los 45 están ahora en **DISCOVERABLE, ninguno BUYABLE**, y no por un error de la réplica: sus homólogos ES también están DISCOVERABLE o sin stock (la mayoría con 0 unidades FBA en ES). Es decir, se ha cerrado el hueco de *catálogo*, no el de *vendibilidad*; ese se cerrará con stock. Riesgo de ruido a corto plazo: 45 ofertas nuevas sin stock en DE/FR/IT.

### 4.4 (b) Pendientes de los agentes de país (44 pares / 19 SKU, todas por 90220)

| Falta en el payload de creación | Pares | SKU |
|---|---|---|
| `batteries_required` | 31 | 14 SKU (`284301CLMFBA`, `40205MDFBA`, `23862SGFBA`, `2080VCOFBA`, `10302VCFBA`, los `amzn.gr.*`… ) |
| `supplier_declared_dg_hz_regulation` | 34 | los anteriores + `3041311DCFBA` |
| `item_name` (título del mercado) | 10 | `30626TDFBA` (DE/FR/IT), `32060BLTDFBA` (DE/FR/IT), `32060WHTDFBA` (DE/FR/IT), `AX-IM3J-UDVG` (DE) |

Los **9 pares NO EXISTE de SKU con ES comprable** están todos aquí: `30626TDFBA` (DE/FR/IT, falla `item_name`), `amzn.gr.1293VCFBA-…` (DE/FR/IT) y `amzn.gr.2786184CLM-…` (DE/FR/IT), estos dos últimos con **1 unidad de stock en ES**.

Casos sueltos que no son "sin stock":
- **9 pares de precio revertidos** (§3): `308995DCIFBA` DE/FR/IT, `310787DCIFBA` DE/FR/IT (reales) + `30925MDFBA` FR/IT, `314333DCIFBA` FR (fixed prices, no tocar).
- **`2836501CLMSELLERPRIME` FR/IT**: sin precio ALL tras el "precio ajustado" de hoy.
- **`122212779CLMFBA` FR** y **`253285CLMFBA` DE**: registro vacío con **13013** ("el producto no está en el catálogo"); no se crearon hoy y siguen sin oferta.

### 4.5 (c) Problemas manuales de cumplimiento / estructura (no los arregla una sincronización)

| SKU | País | Issue / causa | Acción |
|---|---|---|---|
| `22212051CLMFBA` | ES, DE, FR, IT | **100390** `ps_dv_sandproducts_*`: falta documentación de seguridad del producto (15 uds en stock) | subir documentos en Seller Central; no es automatizable |
| `1162VCFBA` | **ES** (DE/FR/IT venden) | **18570** autorización de marca + **100588** imagen MAIN con fondo blanco puro | pedir aprobación de marca + cambiar imagen |
| `30052MDFBA` | FR (DE/IT venden) | `productType = CIGARETTE_CASE` en FR (ES/DE: `HOME_FURNITURE_AND_DECOR`) → categoría restringida | corregir `productType` en FR |
| `13439VCFBA` | FR (ES/DE/IT venden) | `productType = PRODUCT` en FR (resto: `BRACELET`) | corregir `productType` + atributos de joyería |
| `299533CLMFBA` | DE/FR/IT | familia de variantes con **ASIN de padre distinto por mercado** | reconstruir la familia con un solo parent ASIN |
| `2714410CLMFBA` | ES | **18555** precio anómalamente alto | decidir precio |
| `7491VCFBA` | DE/FR/IT | **19098** GTIN no coincide con la marca | corregir EAN/marca |
| `16162SGFBA`, `2776439CLMFBA` | IT | **18146** uso indebido de marca | quitar marca/logo |
| `40205MDFBA` | DE | **18653** logo Fournier sin autorización | quitar logo |
| `32060BLTDFBA`, `32060WHTDFBA` | ES | **100632** información obligatoria de producto regulado | completar atributos |
| `amzn.gr.*` (varios) | ES/FR/IT | **100720** datos de idioma no válidos | normalizar `language_tag` |

---

## 5. Casos anómalos investigados (evidencia)

### 5.1 `299533CLMFBA` — DISCOVERABLE en DE/FR/IT con 6 uds y 19,99 €, sin errores
- Oferta idéntica en los 4 países: `our_price` 19,99, `min` 8,99, `max` 39,98, descuento vivo 17,99 (06‑12 → 31‑01‑2027), B2B 29,50. Sin issues de ningún tipo.
- **Causa probable: familia de variantes rota entre mercados.** El hijo declara el mismo `parent_sku` (`revisterometal`) en los 4 mercados, pero el padre tiene **ASIN distinto en cada uno**: ES `B0CK9N9NC9`, DE `B0DXQBJBBJ`, FR `B0DXVP7F7M`, IT `B0DY877RL5`. Amazon exige el mismo parent ASIN en toda la UE; cuando no coincide, el hijo queda DISCOVERABLE sin generar issue. Refuerzo: el padre FR devuelve el warning **8032** ("no podemos asignar un SKU secundario a más de un SKU principal").
- **Arreglo:** consolidar el padre en un único ASIN (o borrar `child_parent_sku_relationship`/`parentage_level` en DE/FR/IT para vender el hijo suelto). Secundario, no bloqueante: el B2B (29,50) es **más caro que el precio normal** (19,99); conviene revisarlo aunque no genera issue.

### 5.2 `30626TDFBA` — ES BUYABLE, no existía en DE/FR/IT
- La creación se rechaza con **90220 `item_name`: "Titel/Titre/Titolo ist erforderlich"**. Evidencia: el listing ES solo tiene `item_name` con `language_tag = es_ES`; el payload de creación no envía título para el mercado destino y Amazon no lo hereda del registro ES.
- **Arreglo:** incluir `item_name` traducido (o copiar el ES con el `language_tag` del mercado) en `offerOnlyPayload` y reintentar. Lo mismo aplica a `32060BLTDFBA`, `32060WHTDFBA` y `AX-IM3J-UDVG`.
- Nota: ES está BUYABLE con **0 unidades** FBA; la venta real no depende solo de crear la oferta.

### 5.3 `13439VCFBA` FR — DISCOVERABLE sin errores, 6 uds, 11,99 €
- ES: BUYABLE, 9,99 · DE: BUYABLE, 9,99 · IT: BUYABLE · **FR: DISCOVERABLE**, `productType = PRODUCT` (en ES/DE/IT es `BRACELET`), sin `minimum_seller_allowed_price` y sin issues. Precio 11,99 = ES+2 (correcto).
- **Causa probable:** la ficha FR se creó con el `productType` genérico `PRODUCT`; al no tener los atributos del tipo real, Amazon la mantiene descubrible sin error explícito.
- **Arreglo:** `PUT` del listing FR con `productType = BRACELET` y los atributos de joyería; después `enforce:price-bounds` (dry‑run) para poner mínimo.

### 5.4 `30052MDFBA` FR — categoría restringida
- ES: DISCOVERABLE+BUYABLE 22,99 (stock 1) · DE: BUYABLE 29,90 (¡debería ser 22,99!) · IT: BUYABLE · **FR: DISCOVERABLE 24,99, `productType = CIGARETTE_CASE`** (ES/DE/IT: `HOME_FURNITURE_AND_DECOR`).
- **Causa:** en FR el producto está clasificado como **pitillera**, categoría restringida → no comprable. No hay issue que lo declare; se deduce del `productType` divergente.
- **Arreglo:** corregir `productType` en FR a `HOME_FURNITURE_AND_DECOR`. Aparte: DE está a 29,90 € frente a 22,99 € de ES (fuera de la regla, pero es BUYABLE; decidir si se alinea).

### 5.5 `22212051CLMFBA` — issue 100390
- En los 4 mercados: **100390** `ps_dv_sandproducts_es/de/fr/it` ("debes facilitar documentación relativa a la seguridad del producto"). 15 unidades de stock FBA en los 4. Precio 20,99 / 19,99 / 24,65 / 29,00.
- **Causa:** falta documentación obligatoria de seguridad del producto (producto de arena/PS-DV), no un problema de oferta ni de precio. **No automatizable**: hay que subir los documentos en Seller Central (mismo caso en los 5 SKU con 100390 del escaneo ES).

---

## 6. Recomendaciones (comandos concretos)

1. **Arreglar las 6 desviaciones reales de precio** (verificar después, porque hoy el ACCEPTED no bastó):
   ```bash
   cd backend
   npm run price:set -- --sku=310787DCIFBA --prices=DE=17.95,FR=19.95,IT=19.95 --apply
   npm run price:set -- --sku=308995DCIFBA --prices=DE=18.95,FR=20.95,IT=20.95 --apply
   npm run listing:status -- 310787DCIFBA 308995DCIFBA
   ```
2. **Poner precio normal a las 5 ofertas solo B2B** (el script de bounds las ignora por el filtro `/FBA$/`):
   ```bash
   npm run price:set -- --sku=2836501CLMSELLERPRIME --prices=FR=27.00,IT=27.00 --apply
   npm run price:set -- --sku=2540316CLMSELLERPRIME --prices=IT=22.05 --apply   # ES 20.05 + 2
   npm run price:set -- --sku=amzn.gr.3371VCI--Mw5OqkVm_HgHzgbv5zu1-VG --prices=DE=6.95,FR=8.95 --apply
   ```
   (y ampliar `isFbaSku` en `enforce-price-bounds.ts` para cubrir `amzn.gr.*` y `*SELLERPRIME`, que también son FBA del catálogo)
3. **Completar los 44 pendientes de creación**: añadir a `offerOnlyPayload` `batteries_required`, `supplier_declared_dg_hz_regulation` y `item_name` por mercado; después:
   ```bash
   FBA_REPLICATION_APPLY=1 FBA_REPLICATION_SKUS=30626TDFBA,32060BLTDFBA,32060WHTDFBA,3041311DCFBA,23862SGFBA,2080VCOFBA,10302VCFBA,284301CLMFBA,40205MDFBA,amzn.gr.1293VCFBA-KjO6U8JtbxhUSQA_V5p-VG,amzn.gr.2786184CLM-uuDW_E8XmUDWjuMgMU-VG,amzn.gr.2182971CLM-Qy0rb3aBTZupyb-Nc3-AC,amzn.gr.22212448CLMFBA-mKaKx3Cl0IzwI4-VG,amzn.gr.25403SGFBA-Zg4yKenYgASF1cTAjM-LN,amzn.gr.2776759CLM-ZAeHQI0mca9nmTMNLK-VG,amzn.gr.305441CLM-OfRjmSK910nTRGR0hfc-VG,amzn.gr.40205MDFBA-CaV8cbt4it5F8kMInE-LN,amzn.gr.4689VCFBA-UKhmjEVxvLyvwSIW1Le-VG,AX-IM3J-UDVG npm run replicate:fba
   ```
4. **Blindar la réplica contra `fixed_prices.csv`** (`replicate-fba-offers.ts` solo mira `rules:manual-price:*`): leer `parseFixedPrices()` y tratar `sku|país` como precio manual. Añadir además relectura post‑PATCH y estado `"no persistido"`.
5. **Cumplimiento manual** (§4.5): `22212051CLMFBA` (documentos), `1162VCFBA` (marca + imagen), `2714410CLMFBA` ES (precio 149,50), `7491VCFBA` (GTIN), `30052MDFBA`/`13439VCFBA` (corregir `productType` en FR), `299533CLMFBA` (consolidar parent ASIN).
6. **Antes de cerrar**: repetir la verificación completa (no solo los 59 SKU) cuando los agentes de país terminen:
   ```bash
   SKUS=<todos> npx tsx scripts/enforce-price-bounds.ts        # dry-run, esperado 0 ajustes
   npx tsx scripts/replicate-fba-offers.ts                      # dry-run, esperado 0 "precio a ajustar"
   ```

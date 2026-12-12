# Agente DE · arreglo de listings FBA en Amazon.de (2026-12-12)

Contexto: auditoría multipaís de los 714 listings FBA de ES (`docs/auditorias/fba-multipais/scan-2026-12-12.csv`).
Alcance: **solo DE**. Scripts usados: `backend/scripts/ops/fix-pending-de.ts` (nuevo, copia de `fix-inactive.ts`),
`backend/scripts/ops/full-listing-de.ts` (nuevo, copia de `fix-full-listing.ts`), `set-price.ts`, `set-gpsr.ts`.
Escaneos: `after-de.csv` (primero, 10:11 + 45 min) y `after-de-2.csv` (final, tras aplicar).

Resumen DE antes → después: no existe **34 → 11**; DISCOVERABLE 350 → 374; con stock y no comprable 11;
errores nuevos de revisión **100521: 3**.

> Nota: en los escaneos `con_stock_no_comprable` sale 0 / desviado porque `fbaInventory` devolvió
> `QuotaExceeded` en la primera pasada; el stock de la tabla se comprobó aparte con `getInventorySummaries`.

## 1. Ofertas pendientes (90220 peligro/baterías y 90220 item_name)

| SKU | Estado inicial DE | Causa | Acción | Resultado verificado | Pendiente manual |
|---|---|---|---|---|---|
| 10302VCFBA | no existe | 90220 `supplier_declared_dg_hz_regulation`/`batteries_required` al crear oferta | `fix-pending-de.ts` → `LISTING_OFFER_ONLY` con `not_applicable`/`false` + mínimo 8,97 | Oferta creada, **DISCOVERABLE sin errores**, precio 17,95 (= ES) | Nada: 0 uds. FBA en DE todavía (Pan-EU); se activará al asignarse stock |
| 2080VCOFBA | no existe | ídem | ídem + mínimo 6 | Oferta creada, **DISCOVERABLE sin errores**, precio 11,99 | 0 uds. FBA en DE |
| 3041311DCFBA | no existe | ídem | ídem + mínimo 5,47 | Oferta creada, **DISCOVERABLE sin errores**, precio 10,95 | 0 uds. FBA en DE |
| 23862SGFBA | no existe | **5886** ASIN genérico restringido (mismo caso que 3536VCFBA) | Validado: Amazon rechaza crear la oferta | Sigue **no existe** | Seller Central: autorización del ASIN genérico |
| 30626TDFBA | no existe | 90220 `item_name` (ASIN sin ficha DE; en ES es BUYABLE: prioridad alta) | `full-listing-de.ts`: ficha completa `requirements: LISTING` con contenido traducido del ES (título, 3 bullets, descripción), imágenes y dimensiones copiadas | Ficha + oferta **ACCEPTED**, precio 15 €, mínimo 7,5; estado **DISCOVERABLE con 100521** (en revisión) | Revisar en 48 h; 0 uds. FBA en DE |
| 32060BLTDFBA | no existe | 90220 `item_name` | ídem (título/bullets/descripción traducidos del ES) | **ACCEPTED**, 20 €, mín 10, **DISCOVERABLE + 100521** | Revisar en 48 h |
| 32060WHTDFBA | no existe | 90220 `item_name` | ídem | **ACCEPTED**, 20 €, mín 10, **DISCOVERABLE + 100521** | Revisar en 48 h |
| AX-IM3J-UDVG | no existe | 90220 `item_name` | **No enviado**: el listing ES (B00LUEGFP4, `TABLE`) no tiene `item_name` ni `brand`/`manufacturer`, y no hay contenido traducido en `scripts/ops/data/` | Sigue **no existe** | Manual: completar ficha ES (marca + título) antes de poder crear la ficha DE |

Detalle del rechazo `full-listing` inicial y corrección: el primer título alemán de 30626TDFBA superaba el máximo de
203 caracteres (90225); se acortó y los tres quedaron `VALID` antes de enviar.

## 2. Listings con stock FBA en DE que no eran BUYABLE

| SKU | Estado inicial DE | Causa | Acción | Resultado verificado | Pendiente manual |
|---|---|---|---|---|---|
| 22212051CLMFBA | DISCOVERABLE, 15 uds. | **100390** documentos `ps_dv_sandproducts_de` (plazo 2026-12-07) | Corregido el precio (DE≠ES): 19,99 → **20,99** con mínimo 10 y B2B 19,94 | Sigue DISCOVERABLE (100390) | Seller Central: subir documentos de productos con arena |
| 2293716DCIFBA | DISCOVERABLE, 1 ud. | **18369** "otras restricciones para publicar ofertas" | Precio 15,95 sin mínimo propio (mitad = 7,98) — no se aplica mientras esté restringido | Sigue DISCOVERABLE (18369) | Seller Central: aprobación de la restricción |
| 271033CLMFBA | DISCOVERABLE, 1 ud. | **18570** autorización de marca (d'casa) | Nada por API | Sigue DISCOVERABLE | Seller Central: Freischaltung de la marca |
| 2776698CLMFBA | DISCOVERABLE, 1 ud. | **18570** autorización de marca (d'casa) | Nada por API | Sigue DISCOVERABLE | Seller Central: Freischaltung de la marca |
| 290911CLMFBA | **SIN ESTADO** (registro vacío), 1 ud. | 13013 + 8541: el registro DE vacío arrastra `standard_product_id` propio (**08435703413840**, el EAN de ES) que choca con el GTIN del catálogo para B0859MYBB8 (**08430399925387**, barcode de otro producto) | Probado `replaceShell` (`LISTING_OFFER_ONLY` con ASIN de ES y con el GTIN de ES y con el del catálogo): **8541 en las tres** — el GTIN no se puede corregir por `OFFER_ONLY` | Sigue SIN ESTADO | Manual: caso a Seller Support (GTIN del ASIN B0859MYBB8 incorrecto en el catálogo DE) o fusión de fichas. **No** se envió una ficha nueva para no crear un ASIN duplicado con 1 ud. de stock |
| 299533CLMFBA | DISCOVERABLE, 6 uds., precio 19,99/of 17,99/mín 8,99 correctos y **sin errores** | Comparado con ES (BUYABLE, mismos precio/oferta/mín/B2B) y FR (DISCOVERABLE): DE y FR **no tienen bullets, descripción ni dimensiones** y les faltaba GPSR; ES sí los tiene. Además el `item_name` DE choca con el del catálogo (**8541** visible solo en `VALIDATION_PREVIEW`) | `set-gpsr.ts 299533CLMFBA DE` (ACCEPTED: email fabricante + attestation) y alineación del `item_name` con el nombre del catálogo (ACCEPTED) | Sigue **DISCOVERABLE**, sin errores; Amazon aún no ha reprocesado (`lastUpdatedDate` sigue en 2026-05-14) | Completar contenido DE (bullets/descripción/dimensiones traducidos); si en 48 h sigue igual → caso a Seller Support DE (igual que 2776653CLMFBA FR) |
| 7752VCFBA | DISCOVERABLE, 4 uds. | **19098** GTIN no coincide con la marca | Nada por API (ya estaba en `fba_watch_ignore.txt`) | Sigue DISCOVERABLE | Seller Central: exención GTIN / caso a soporte |

## 3. Precios cambiados (para que el coordinador los consolide en `fixed_prices.csv`)

No se ha editado `fixed_prices.csv` (lo consolida el coordinador). Precio normal modificado en Amazon:

```
22212051CLMFBA;DE;20.99
```

- Regla aplicada: DE = ES (ES 20,99, tenía 19,99 desincronizado). B2B recalculado 19,94; mínimo 10.
- `299533CLMFBA` ya tenía fila `299533CLMFBA;DE;19.99` y el precio de Amazon ya es 19,99: **sin cambio**.
- Ofertas nuevas (sin precio previo, ya con la regla DE = ES): 10302VCFBA 17,95 · 2080VCOFBA 11,99 ·
  3041311DCFBA 10,95 · 30626TDFBA 15,00 · 32060BLTDFBA 20,00 · 32060WHTDFBA 20,00 (mínimos a la mitad).
- No se tocó ningún precio de SKU fuera de la lista ni ningún `discounted_price` en vigor.

## 4. Estado final y siguiente paso

- Creadas/recuperadas 6 ofertas en DE (3 ofertas + 3 fichas completas); 1 bloqueada por ASIN genérico (5886) y 1 sin ficha posible (AX-IM3J-UDVG).
- Errores que quedan en DE: 8541 (12), 13013 (9), 18570 (3), 19098 (5), 100390 (5), 100632 (8), 100521 (3)
  y los de imágenes/keywords ya conocidos; ninguno nuevo salvo la revisión 100521 de las fichas recién creadas.
- Re-verificación pendiente (Amazon tarda hasta 48 h): 30626TDFBA, 32060BLTDFBA, 32060WHTDFBA (100521) y
  299533CLMFBA (contenido). Recomendado volver a pasar
  `npx tsx scripts/ops/scan-fba-multipais.ts --countries=DE` el 2026-12-14.

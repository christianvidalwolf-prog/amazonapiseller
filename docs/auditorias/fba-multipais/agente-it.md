# Agente IT — listings FBA no comprables en Amazon.it (2026-12-12)

Alcance: solo marketplace IT. SKU `amzn.gr.*` ignorados. Sin cambios de precio normal (no se registra ninguna fila `sku;IT;precio`).
Escaneos: `after-it.csv` (primer pase) y `after-it-2.csv` (verificación final), ambos en esta carpeta.

## Contexto

- Escaneo inicial IT: 313 comprables, 356 discoverable, 36 no existe, 16 con stock y no comprable (12 SKU normales + 4 `amzn.gr.*`).
- Escaneo final IT: 312 comprables, 383 discoverable, **9 no existe**, 16 con stock y no comprable (los mismos 12 SKU normales, pero 4 de ellos ya son ofertas nuevas sin stock en IT).
- `no_existe` baja de 36 a 9: se crearon las ofertas/fichas pendientes de la réplica FBA.

## Acciones aplicadas

| SKU | estado inicial | causa | acción | resultado verificado | pendiente manual |
|---|---|---|---|---|---|
| 10302VCFBA | no existe en IT | 90220 DG/baterías al crear oferta | `scripts/ops/fix-pending-it.ts` (oferta con DG=`not_applicable`, batteries=`false`) | ACCEPTED · existe, DISCOVERABLE, 19,95 € (ES 17,95 + 2) | — |
| 284301CLMFBA | no existe en IT | 90220 DG/baterías | ídem | ACCEPTED · existe, DISCOVERABLE, 21,99 € | Salió **18146** marca tras crearla → revisar texto/imágenes (ver abajo) |
| 3041311DCFBA | no existe en IT | 90220 DG/baterías | ídem | ACCEPTED · existe, DISCOVERABLE, 12,95 € | — |
| 40205MDFBA | no existe en IT | 90220 DG/baterías | ídem | ACCEPTED · existe, DISCOVERABLE, 28 € | Nuevo error **18653** (logo Fournier) → quitar logo / autorización en Seller Central |
| 30626TDFBA | no existe en IT | 90220 item_name (ASIN sin ficha IT) | `scripts/ops/fix-full-listing-it.ts`: ficha LISTING con atributos ES + textos traducidos al italiano | ACCEPTED · existe, DISCOVERABLE, 17 € | **100521** "en revisión" (hasta 48 h). Prioridad alta: ES es BUYABLE |
| 32060BLTDFBA | no existe en IT | 90220 item_name | ficha LISTING completa traducida | ACCEPTED · existe, DISCOVERABLE, 22 €, sin errores | — |
| 32060WHTDFBA | no existe en IT | 90220 item_name | ficha LISTING completa traducida | ACCEPTED · existe, DISCOVERABLE, 22 €, sin errores | — |
| 290911CLMFBA | SIN ESTADO (registro sin ASIN/productType) | 13013 + **8541** (`standard_product_id` del vendedor `08435703413840` ≠ catálogo `08430399925387`) | Intento de corrección del EAN + rehacer oferta: la validación sigue devolviendo 8541 | Sin cambio: SIN ESTADO, 13013 + 8541 | Seller Central: exención/actualización de GTIN o caso a soporte |
| 2293716DCIFBA | DISCOVERABLE, 18299/18369/100632 | GPSR + autorización de marca + restricción | `set-gpsr.ts 2293716DCIFBA IT` (email fabricante + certificación) | ACCEPTED, pero **100632 persiste** y siguen 18299/18369 | 18299/18369: autorización de marca y restricción de categoría en Seller Central |
| 2776439CLMFBA | DISCOVERABLE, 18146 | marca en imágenes/texto | Imágenes nuevas (platos rosa) ya publicadas: **no queda el logo «dcasa»**; GPSR IT aplicado | GPSR ACCEPTED; 18146 sigue | 18146: recurrir en Seller Central (ya se cambiaron las 4 fotos) |
| 17549SGFBA | DISCOVERABLE, 18146 | 18146 marca | Sin cambios (foto 5 SMEG ya quitada el 23-10) | 18146 sigue | Seller Central (2.ª escalada) |
| 22092SGFBA | DISCOVERABLE, 18146 | 18146 marca | Sin cambios (fotos 5-7 ya quitadas) | 18146 sigue | Seller Central |
| 5745SGFBA | DISCOVERABLE, 18146 | 18146 marca, 5 uds, 47,90 € | Revisadas las 7 imágenes: campana de latón sin logos ni etiquetas de proveedor; texto IT sin marca (ES: "Vidal Regalos") | 18146 sigue | Seller Central con las imágenes revisadas; listing IT sin `brand`/`item_name` propios (solo hereda catálogo) |
| 271033CLMFBA | DISCOVERABLE, 18570 | autorización de marca (Dcasa) | — | — | Seller Central: autorización de marca |
| 2776698CLMFBA | DISCOVERABLE, 18570 | autorización de marca (Casa) | — | — | Seller Central: autorización de marca |
| 1266VCFBA | DISCOVERABLE, 18967 | seguridad del producto | — | — | Seller Central (cumplimiento de seguridad) |
| 22212051CLMFBA | DISCOVERABLE, 100390 | documentos `ps_dv_sandproducts_it` (plazo 2026-12-07 vencido) | — | — | Seller Central: subir documentos + reactivación |
| 7752VCFBA | DISCOVERABLE, 19098 | GTIN no corresponde a la marca | — | — | Seller Central: exención GTIN / caso a soporte |
| 23862SGFBA | no existe en IT | **5886**: ASIN genérico restringido, requiere crear ASIN nuevo | Validado, no se puede crear oferta | Sigue no existiendo | Seller Central: crear ASIN propio o autorización |
| 299533CLMFBA | DISCOVERABLE, sin errores, 6 uds | Hijo de variación (`revisterometal`, padre también DISCOVERABLE); precio 19,99 (fijo en `fixed_prices.csv`), mínimo 8,99, descuento 17,99 vigente | Investigado: oferta completa, imágenes y familia correctas. Idéntico en DE y FR (también DISCOVERABLE) → no es precio ni stock | Sin cambio | Seller Central: revisar variación/restringido en DE/FR/IT (solo ES vende) |

## Otros hallazgos (no estaban en el encargo)

- **1293VCFBA** (IT): pasó de BUYABLE a DISCOVERABLE con **8541 de `brand`** (vendedor `Mineral Import` vs catálogo `Vives Cortada`). Stock 0 ahora mismo. Ese brand conflict debería corregirse en ES/global; otro país lo introdujo.
- **2776483CLMFBA** (IT): BUYABLE → DISCOVERABLE por stock 0, sin errores ni precio raro (23,99 €). No requiere acción.
- **30626TDFBA** (ES): la `product_description` empieza por «Gemini ha dicho» (resto del generador). En IT se ha enviado limpia; conviene limpiar también ES.
- Precios IT fuera de la regla ES+2 que **no se han tocado** (listings bloqueados por cumplimiento, cambiar el precio no los desbloquea): 17549SGFBA 23,95 (regla 18,95), 22092SGFBA 24,50 (regla 19,50), 271033CLMFBA 9,55 (regla 11,55). 5745SGFBA 47,90 = 45,90+2 correcto. 299533CLMFBA tiene precio fijo propio en `fixed_prices.csv` (19,99).

## Precios cambiados

Ninguno. No hay filas nuevas para `fixed_prices.csv`.

## Scripts nuevos

- `backend/scripts/ops/fix-pending-it.ts` — copia de `fix-inactive.ts` limitada a IT con los SKU pendientes de la réplica (DG, item_name, `replaceShell` de 290911CLMFBA).
- `backend/scripts/ops/fix-full-listing-it.ts` — ficha completa IT (`requirements: LISTING`) reutilizando atributos e imágenes de ES y textos traducidos al italiano (`SKU=... [APPLY=1]`).

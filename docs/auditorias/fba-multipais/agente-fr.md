# Agente FR · auditoría FBA multipaís 2026-12-12

Alcance: solo Amazon.fr. Escaneo base `scan-2026-12-12.json` (FR: 319 comprables, 365 discoverable, 19 no existe, 11 con stock no comprable).
Re-escaneos FR: `after-fr.json` (antes de tocar nada) y `after-fr-2.json` (verificación final).

Resultado del segundo escaneo FR: **comprable 317 → 318**, no_existe 11 → 7, con_stock_no_comprable 11 → 11 (los 11 restantes son casos manuales, ver tabla). Los 4 SKU creados existen ya en FR como DISCOVERABLE (stock FBA 0 en FR; sin errores).

## Tabla de casos

| SKU | Estado inicial | Causa | Acción | Resultado verificado | Pendiente manual |
|---|---|---|---|---|---|
| 3041311DCFBA | NO EXISTE en FR | 90220 `supplier_declared_dg_hz_regulation`/`batteries_required` al crear la oferta | `fix-pending-fr.ts` (oferta con DG=`not_applicable`, batteries=`false`) → ACCEPTED, precio 12,95 | DISCOVERABLE, precio 12,95, sin errores (stock FR 0) | — |
| 30626TDFBA | NO EXISTE en FR | 90220 `item_name`: ASIN sin ficha FR (ES BUYABLE, prioridad alta) | La oferta sola falla en FR incluso con título → ficha completa `fix-full-listing-fr.ts` (LISTING con contenido ES traducido al francés) → ACCEPTED | DISCOVERABLE, precio 17,00, sin errores | — (stock FR 0; la página existe ya) |
| 32060BLTDFBA | NO EXISTE en FR | 90220 `item_name`: ASIN sin ficha FR | Ficha completa traducida → ACCEPTED | DISCOVERABLE, precio 22,00, sin errores | — |
| 32060WHTDFBA | NO EXISTE en FR | 90220 `item_name`: ASIN sin ficha FR | Ficha completa traducida → ACCEPTED | DISCOVERABLE, precio 22,00, sin errores | — |
| 13439VCFBA | DISCOVERABLE, 6 uds., sin errores | Listing FR creado como oferta sin `item_name` y sin página de catálogo FR (tipo `PRODUCT`) | PATCH `item_name` francés → ACCEPTED | Sigue DISCOVERABLE; el catálogo FR del ASIN sigue sin crearse | Ficha completa de joyería: FR exige `department`, `clasp_type`, `gem_type`, `stones`, `jewelry_material_categorization`, `item_length`, `material`… que no existen ni en la ficha ES ni en el catálogo ES (sí algunos en IT) y no se inventan. Posible 100390 de joyería |
| 1700VCFBA | DISCOVERABLE, 4 uds., error 50024 + avisos GPSR | 50024 al crear la oferta + GPSR incompleto + sin `item_name`/página FR | `set-price.ts FR=11.99` (reenvía oferta, quita ventas caducadas, pone mínimo) + `set-gpsr.ts FR` + PATCH `item_name` → todo ACCEPTED | 50024 y avisos GPSR desaparecidos; sigue DISCOVERABLE | Misma ficha de joyería FR pendiente que 13439VCFBA |
| 299533CLMFBA | DISCOVERABLE, 6 uds., sin errores, precio 19,99 + oferta 17,99 correctos | Variación: el padre `revisterometal` tiene el aviso **8032** ("un SKU hijo no puede estar en más de un padre"; afecta a `299535CLM`), y el hijo no es comprable | Nada aplicable sin tocar SKU ajenos | Igual | Revisar la familia `revisterometal` en Seller Central (quitar `299535CLM` del padre duplicado). No toco SKUs fuera de la lista |
| 30052MDFBA | DISCOVERABLE, 1 ud., sin errores | Categoría FR `CIGARETTE_CASE` (restringida) y la oferta FBA (`AMAZON_EU`) está a cantidad 0 (solo hay stock FBM 99) | Nada por API | Igual | Seller Central: cambiar categoría del ASIN en FR / solicitar aprobación; y publicar cantidad FBA |
| 22212051CLMFBA | DISCOVERABLE, 15 uds., 100390 | Documentos `ps_dv_sandproducts_fr` (vencidos el 2026-12-07) | Nada por API (precio/mín/máx ya correctos) | Igual | Subir documentos en Seller Central y pedir reactivación |
| 2293716DCIFBA | DISCOVERABLE, 1 ud., 18299 + 18369 | Autorización de marca y otras limitaciones en FR | Nada por API | Igual | Solicitar autorización de marca en Seller Central |
| 7752VCFBA | DISCOVERABLE, 4 uds., 19098 | GTIN no coincide con la marca (ya conocido desde 2026-10-24) | Nada por API | Igual | Exención GTIN / caso a soporte en Seller Central |

## Precios

Precios de ofertas creadas en FR (no había precio normal previo en FR, no se modifica ningún precio existente):

```
3041311DCFBA;FR;12.95
30626TDFBA;FR;17.00
32060BLTDFBA;FR;22.00
32060WHTDFBA;FR;22.00
```

Regla aplicada: FR = ES + 2 (10,95→12,95; 15,00→17,00; 20,00→22,00), vía `targetPriceForSku` (respeta `fixed_prices.csv`). 1700VCFBA se reenvió al mismo precio 11,99 (ES 9,99 + 2), sin cambio.

## Notas técnicas (para el runbook)

- En **Amazon.fr**, `LISTING_OFFER_ONLY` con `item_name` es rechazado sistemáticamente con 90220 «Titre obligatoire mais absent» cuando ya están puestos DG y baterías (en DE la misma carga valida). Solución: `requirements: LISTING` con ficha completa. Por eso se creó `fix-full-listing-fr.ts`.
- El bucle de reintentos de la plantilla copiaba `item_name` (ES) y `size` (ES) de la ficha origen y pisaba el título francés / provocaba 100720; hay que excluirlos y traducir `size`.
- Descripción ES de 30626TD empezaba por «Gemini ha dicho…» (texto del generador): se limpia antes de traducir (misma regla del runbook).

## Scripts creados

- `backend/scripts/ops/fix-pending-fr.ts` — ofertas FR pendientes por 90220 (DG/baterías).
- `backend/scripts/ops/fix-full-listing-fr.ts` — fichas completas FR con contenido ES traducido (`scripts/lib/translate.ts`), medidas/peso/modelo/imágenes copiados de ES.
- `backend/scripts/ops/fix-itemname-fr.ts` — añade `item_name` francés a listings FR existentes sin título.
- `backend/scripts/ops/dump-offer-fr.ts` — diagnóstico read-only de oferta/fulfillment/issues en FR.

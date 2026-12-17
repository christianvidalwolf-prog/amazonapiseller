# Agente ES — arreglo de listings FBA no comprables (2026-12-12)

Alcance: **solo Amazon.es**. No se ha escrito en DE/FR/IT ni en ningún SKU `amzn.gr.*`.
Datos de partida: `scan-2026-12-12.csv/.json` (escaneo del coordinador). Escaneo fresco propio: `after-es.csv/.json`
(2026-12-12T11:39Z, 714 listings FBA de ES).

## 1. Escaneo ES fresco (después de los cambios del coordinador)

```
ES: total 714 · comprable 332 · no comprable 381 · no existe 1 · con stock y no comprable 2 · sin stock 506
errores: 8541 (12), 99022 (18), 100720 (17), 99016 (12), 100898 (10), 100588 (9), 100581 (8), 5995 (6), 50024 (6),
         100899 (6), 100390 (5), 5665 (4), 100632 (4), 101078 (3), 100893 (2)
```

Solo **2** listings FBA del catálogo tienen stock y no son comprables. Los otros dos SKU señalados por el vigilante
(`2293656CLMFBA`, `24465SG`) **no están en el universo FBA** de `catalogo_completo.csv` (figuran como
`fulfillment-channel=DEFAULT`, FBM) aunque tienen 1 ud. FBA cada uno; se han comprobado aparte.
Los 17 `100720` con stock son todos `amzn.gr.*` (devuelve Grade and Resell) y además ya están `BUYABLE`: fuera de alcance.

## 2. Casos revisados

| SKU | Estado inicial | Causa | Acción aplicada | Resultado verificado | Pendiente manual |
|---|---|---|---|---|---|
| **1162VCFBA** (B076N89STY, 4 uds) | ES `DISCOVERABLE`; precio 7,39 · B2B 7,39 · sin mín/máx | **18570** "necesitas autorización para publicar productos de esta marca" (brand gating). La ficha de catálogo tiene marca **`MINE`** (el listing no lleva atributo `brand`): Amazon exige autorización para vender esa marca. El **100588** (imagen MAIN con fondo blanco puro) lo dice el propio aviso: *no* suprime el ASIN | Ninguna escritura: no es precio ni dato de ficha. No se toca el precio (no hay error 18155/18639) | Sigue `DISCOVERABLE` (correcto: el bloqueo es de marca) | **MANUAL** → Seller Central › *Marca* / autorización de la marca `MINE` para el ASIN B076N89STY (o exención de catálogo). Opcional: sustituir imagen principal por una foto permitida para joyería; no desbloquea por sí solo |
| **22212051CLMFBA** (B0CSKJLXF4, 15 uds) | ES `DISCOVERABLE`; precio 20,99 · mín 10,5 · máx 42 · B2B 20,99 | **100390** documentación de seguridad `ps_dv_sandproducts_es` (sujeta-puertas relleno de arena). Plazo indicado por Amazon: **2026-12-07**, ya vencido | Ninguna escritura: no hay arreglo por API. Precio y límites ya son correctos (mín = mitad, máx = 2×) | Sigue `DISCOVERABLE` | **MANUAL y urgente** → Seller Central › *Cumplimiento de producto / Documentos solicitados*: subir la documentación de `ps_dv_sandproducts` (ficha técnica + declaración de conformidad del relleno de arena) para ES. Si no se sube, Amazon puede retirar el ASIN (15 uds. en riesgo). DE/FR/IT tienen el mismo bloqueo (otros agentes) |
| **2293656CLMFBA** (B07XSCZLS8, 1 ud) | ES `DISCOVERABLE`, **0 issues**; precio 21,95 · B2B 21,95 · sin mín/máx | Sin causa expuesta por la API: no hay issues, precio normal y FBA presentes, FNSKU `X001DNKJ8J`, child de `cestasmetal` (padre correcto, sin precio, normal). Product Pricing: **TotalOfferCount 0** (el ASIN no tiene ninguna oferta viva, ni nuestra ni de terceros). Canales FBA: `AMAZON_EU` + `AMAZON_UK_RAFN` | **Reenvío de la oferta** sin cambiar precios (`refresh-offer-es.ts`, PATCH `purchasable_offer` con los mismos importes): `VALID` → `ACCEPTED` | Comprobado a los ~25 min: sigue `DISCOVERABLE` y 0 ofertas | **MANUAL** → Seller Central: revisar *Inventario FBA > Envíos/stock no asignado* y *Información fiscal (código de impuesto del producto)*; si todo está correcto, abrir caso citando ASIN B07XSCZLS8 / SKU 2293656CLMFBA "DISCOVERABLE sin errores y con stock FBA" |
| **24465SG** (B09F74D1LH, 1 ud) | ES `DISCOVERABLE`, **0 issues**; precio 27,30 · oferta 21,84 (vigente hasta 2026-12-31) · mín 10,92 · máx 54,6 | Igual que el anterior: sin issues, precio/oferta válidos (la oferta **no** está caducada), FNSKU `X001R303IL`, listing sin variación, `AMAZON_EU` + `DEFAULT 0`. Product Pricing: **TotalOfferCount 0**. DE sí tiene 100632 RAP (fuera de alcance ES) | **Reenvío de la oferta** sin cambiar precios (`refresh-offer-es.ts`): descuento y límites conservados, `VALID` → `ACCEPTED` | Comprobado a los ~25 min: sigue `DISCOVERABLE` y 0 ofertas | **MANUAL** → mismo caso a soporte que el anterior + revisar stock no asignado. El 100632 RAP de DE lo debe resolver el agente DE |

## 3. Cambios de precio normal

**Ninguno.** No se ha modificado ningún precio normal, B2B, mínimo, máximo ni descuento en ES. Por tanto no hay pares
`sku;pais;precio` que consolidar en `fixed_prices.csv`. El reenvío de oferta de 2293656CLMFBA y 24465SG conserva
exactamente los importes existentes (21,95 y 27,30 / oferta 21,84).

## 4. Scripts creados (solo lectura + reenvío, nombres únicos)

| Script | Uso |
|---|---|
| `backend/scripts/ops/inspect-offer-es.ts` | READ-ONLY: vuelca `summaries` completo, `purchasable_offer` y `fulfillment_availability` de un SKU en un país (diagnóstico de DISCOVERABLE sin issues) |
| `backend/scripts/ops/catalog-item-es.ts` | READ-ONLY: ficha de catálogo del ASIN (marca, título, EAN) para diagnosticar 18570/13013 |
| `backend/scripts/ops/item-offers-es.ts` | READ-ONLY: ofertas vivas del ASIN en un marketplace (Product Pricing) para saber si hay Buy Box |
| `backend/scripts/ops/refresh-offer-es.ts <SKU…>` | Reenvía la oferta sin cambiar precios (valida sin `APPLY`, aplica con `APPLY=1`) |

## 5. Comprobaciones de no regresión

- El escaneo posterior (`after-es.csv`) sigue con **332 comprables** y los mismos **2** SKU con stock no comprables que
  antes de mi intervención: no se ha degradado ningún listing.
- No se ha ejecutado `replicate-fba-offers.ts` ni `enforce-price-bounds.ts`.
- No se ha borrado ninguna oferta ni se ha tocado ningún SKU fuera de los 4 revisados.

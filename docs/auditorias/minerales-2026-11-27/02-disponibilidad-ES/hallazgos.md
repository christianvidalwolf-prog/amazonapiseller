# Hallazgos — disponibilidad real en Amazon.es (Minerales / Vives Cortada)

Auditoría EN VIVO, **solo lectura**, `scripts/audit-active.ts` (`searchListingsItems`, `includedData=summaries,issues`,
20 SKU/llamada, reintentos 429), mercado **ES**, `--status=all`. Universo = 7.969 SKU del proveedor
(sufijo `VC/VCI/VCT/VCFBA/VCIFBA/RGVC/RGVCFBA`). **No se ha modificado nada en Amazon** (ni feeds, ni precios, ni
listings, ni `APPLY=1`). Sin errores de credenciales/permisos (**ni 401 ni 403**). Cifras reproducibles con
`python3 analisis.py`; tablas completas en `resumen.md`; datos en `audit-ES.csv`. Arreglos apoyados en
`docs/runbooks/listings-inactivos.md` (§2 "Tabla de errores → causa → arreglo", §3 reglas, §4 herramientas). Nota:
este proveedor Minerales usa SKU `VC…`, no `amzn.gr.*`.

## Embudo de comprabilidad (ES)

- **7.969 auditados · 7.889 devueltos por la API · 80 `NO DEVUELTO` · 1.818 comprables (`BUYABLE`) = 22,8 % del
  universo (23,0 % de los 7.889 devueltos) · 6.151 no comprables.** Frente al catálogo (`catalogo_completo.csv`):
  `Active` 1.903→1.567 comprables (82,3 %), `Inactive` 6.054→251 (4,1 %), `Incomplete` 12→0. El catálogo **no**
  refleja comprabilidad real: 336 `Active` no son comprables y 251 `Inactive` sí lo son.
- **2.462 SKU con ≥1 issue `ERROR`** (61 códigos distintos). Muchos no comprables no tienen error (son `sin
  estado`, `DISCOVERABLE` o sin oferta).

## Causa de no comprabilidad (6.151 no comprables; regla excluyente documentada en `analisis.py`/`resumen.md`)

- **(a) sin stock: 3.633 (59,1 %)** — no comprable, sin issue ERROR y sin stock FBA disponible ni cantidad FBM>0.
- **(b) error de contenido/precio/otro: 2.155 (35,0 %)** — ≥1 issue `ERROR`.
- **(c) sin oferta/desconocido: 363 (5,9 %)** — `NO DEVUELTO` (80), SKU desconocido, o no comprable sin error y
  sin oferta activa (`DISCOVERABLE`/sin estado).
- Cruce no excluyente: de los no comprables, **544 tienen stock** (539 FBM>0, 5 FBA disponible) pese a no ser
  comprables → no es solo stock; hay error/oferta. `NO DEVUELTO`=80. No comprables `DISCOVERABLE`=5.148; sin
  estado=923.

## Causas concretas + arreglo (referencia runbook §2)

1. **Sin stock (3.633; 59,1 %)** — nada que vender. **Arreglo:** reposición FBA (Pan-EU) o cantidad FBM>0; los
   **242 `Inactive` con stock reactivarlos** (ver reactivables). Es la palanca más grande. Restock + reactivación
   (`listings:reactivate`, runbook §Listing cleanup; verificar antes con `npm run listing:status -- <SKU>`).
2. **Imágenes (1.355 SKU distintos; cluster mayor de (b))** — códigos `100588`(608, MAIN fondo blanco puro no
   permitido; imagen US/Global reutilizada), `100581`(425, MAIN con texto/logo/marca de agua; también `18027`=204),
   `18644`(382, MAIN no fondo blanco), `20000`(180, URL multimedia no descargable/timeout; también `300060`=113,
   `http://#N/A`, `i.ibb.co`, firewall), `8541`(139, datos distintos del catálogo/ASIN), `18146`(5, marca ajena).
   **Arreglo (runbook `18644`/`18146` + §4):** subir MAIN con **fondo blanco puro**, sin texto/logo/marca de agua,
   quitar imágenes secundarias de terceros/URLs rotas y marcas ajenas; `set-images.ts` + `remove-images.ts`;
   `Seller Central`. No usar imágenes "US/Global". No hay promesas de salud ("Curación", "Medicina Alternativa" en
   títulos, runbook §3).
3. **Producto no en catálogo (13013=273; 13013+90220=298; `101077`=68; sin estado=923 parcial)** — oferta sobre ASIN
   sin ficha en ES / registro incompleto. **Arreglo (runbook `13013 + 90220 item_name`, `sin estado`, `101077`):**
   ficha completa `LISTING` traducida (`fix-full-listing.ts`, `requirements: LISTING`, `list_price`, `country_of_origin`,
   `is_expiration_dated_product`, `recommended_browse_nodes`, GTIN) o PUT `LISTING_OFFER_ONLY` `replaceShell`.
4. **`100390` documentación (237; joyería `ps_jewelry_es`)** — falta documentación de categoría, con plazo límite.
   **Arreglo (runbook `100390`):** subir documentos en Seller Central → Cumplimiento. Sin documentos, el SKU se
   desactiva (`NO DEVUELTO`); caso manual.
5. **GPSR `100632` (35)** — `gpsr_manufacturer_reference` + `gpsr_safety_attestation`. **Arreglo (runbook `100632`):**
   `scripts/ops/set-gpsr.ts <SKU> ES` (fabricante `vidalregals@gmail.com` + `true`); RAP/EPR (DE/FR/IT) no aplica a
   solo-ES. También revisar `990003`.
6. **Frase prohibida `100473` (78; "Alta Calidad" en Nombre)** — **Arreglo:** quitar la frase prohibida del título
   (ficha; `fix-full-listing.ts`); política Amazon. Sin promesas de salud.
7. **`99022`/`90244` `unit_count.type` / "Total del paquete…precio" (76+2=78)** — valor fuera de enum. **Arreglo
   (runbook `99022/90244`):** enum exacto del Product Type (ES también; `stück`/`unité`/`unità` en otros países),
   `unit_count.type`=1.
8. **`19098` GTIN no coincide con marca (153)** — **Arreglo (runbook `19098`):** Seller Central (solicitud de
   aprobación/exención GTIN o soporte); no por API.
9. **`NO DEVUELTO` (80; `El SKU no existe`)** — Amazon ya no conoce el SKU. **Arreglo (runbook `El SKU no existe…`
   + `100390` + `amzn.gr.*`):** `Catalog Items` `NOT_FOUND`; Seller Central documentos + reactivación o retirar
   stock; ver `fba_watch_ignore.txt`. (`amzn.gr.*` Grade&Resell no aplica a Minerales.)
10. **`sin estado`/`DISCOVERABLE sin errores`** — oferta sin `our_price`, `end_at` vencido, categoría restringida,
    o registro vacío. **Arreglo (runbook `DISCOVERABLE sin errores`, `sin estado`, `99022`):** poner precio normal
    (con `fixed_prices.csv` obligatorio si se cambia precio, `set-price.ts`/`enforce:price-bounds`; `withoutStaleSales`
    para `end_at`; `replaceShell`); mínimo = mitad del más bajo, nunca sobre B2B; `missingFbaPrice`. Seller Central
    si categoría restringida. **`18155`(precio bajo mínimo)=0 y `18639`=0 en este ES** — no hay supresión por precio
    mínimo en Minerales ES; si aparece, runbook `18155/18639` + `enforce:price-bounds` + `suppressedBelowMinFix`.

## Reactivables con stock — SKU `Inactive` (catálogo) con stock FBA o FBM>0

- **242** `Inactive` de 6.054 con **stock FBA disponible (18) o cantidad FBM>0 (224)**; **219** además no son
  comprables hoy. Candidatos a reactivar; **25 con más unidades** en `resumen.md` §4.
- **Top 5 por unidades:** `10343VCT` 45.644 (FBM; DISCOVERABLE; `18701 18555`); `9599VCI` 26.789 (FBM; `8541 990003
  100632`); `9230VCT` 20.200 (FBM; `300060 100390`); `11625VC` 6.895 (FBM; `19058`); `2190VCI` 5.820 (FBM; `990003
  8541 100632 100893`). La mayoría son canal `DEFAULT` (FBM) `DISCOVERABLE`, con residuo de errores de imagen/
  compliance (`100390`, `100632`, `8541`, `300060`). FBA-only aparecen con FBA disp.>0.
- **Arreglo:** reactivar **después** de limpiar errores (`100390`, `100632`, imágenes, catálogo) — no basta con
  tener stock; usar `npm run listings:reactivate` (valida; `LISTINGS_REACTIVATE_APPLY=1` para aplicar; respeta
  `blocked_skus.txt`, `fixed_prices.csv`, reglas de precio) o plantilla `fix-inactive.ts`. **Solo lectura aquí: no
  se ha reactivado ningún SKU.**

## Metodología y límites

- `Comprable=Sí` ⇔ `summary.status` incluye `BUYABLE`; `NO DEVUELTO` ⇔ API no devuelve el SKU; `Errores`=códigos
  `severity=ERROR` (sin texto en CSV; ver `watch:inactive-fba`, `listing:status` para mensajes). `Estado` vacío =
  `sin estado`. `Avisos` no bloquean. Stock FBA=`inventario_fba.Disponible`(fulfillable); FBM=`quantity`>0 en canal
  no-FBA (`DEFAULT`); canal `AMAZON_EU`=FBA. FBA por SKU (un SKU FBM no hereda el stock FBA de su hermano `*FBA`).
- El catálogo dice 1.903 `Active`+6.054 `Inactive` (+12 `Incomplete`)=7.969; **no garantiza `BUYABLE`**.
- Auditoría **solo lectura**, una sola pasada; sin `APPLY=1`, sin feeds, sin cambios. Re-auditar tras arreglos.

# Disponibilidad real en Amazon.de / .fr / .it — Minerales (Vives Cortada)

**Fecha:** 2026-11-27 · **Modo:** SOLO LECTURA (sin `APPLY`, sin feeds, sin cambios de precio/listing, sin commits)
**Proveedor:** "Minerales" = **Vives Cortada**. SKU con sufijo `VC / VCI / VCT / VCFBA / VCIFBA / RGVC / RGVCFBA`; el prefijo numérico del SKU es la Referencia del proveedor.
**Carpeta:** `docs/auditorias/minerales-2026-11-27/03-disponibilidad-EU/`

---

## Pregunta de negocio

¿Están los productos del proveedor **disponibles/comprrables fuera de España** o **solo existen en el catálogo ES**?

**Respuesta corta (datos reales, 1.903 SKU Active en ES):**

- **Sí, la gran mayoría está comprable fuera de España.** ~**78-79 %** de los SKU `Active` en ES son **BUYABLE** en **cada** uno de DE, FR e IT.
- **≈ 76,0 %** es comprable en **los tres** mercados a la vez; **≈ 80,5 %** en **al menos uno**.
- **≈ 19,5 %** **no** es comprable en ninguno de DE/FR/IT (sólo ES); de ellos, ~**0,6 %** no tiene listing utilizable en ninguno (`no existe`).
- El stock FBA inmovilizado es **pequeño**: pool **pan-europeo**, **no se suma entre países** (ver sección 5).

---

## 1. Universo y reproducibilidad

- Universo = catálogo ES `catalogo_completo.csv`, **`status == Active`** + filtro proveedor **`(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$`** (case-insensitive). **N = 1.903 SKU.** (= premisa 1.903; **96 llamadas** API por país, 20 SKU/llamada.)
  - Sufijos: `VCI` 835 · `VC` 794 · `VCT` 183 · `VCFBA` 52 · `RGVC` 32 · `VCIFBA` 5 · `GVC` 1 · `RGVCFBA` 1. (`GVC` cuela por `VC$`; no es sufijo proveedor pero **el propio tool lo incluye** con la regex dada.)
  - `fulfillment-channel` ES: `DEFAULT`(FBM) 1.847 · `AMAZON_EU`(FBA-EU) 56. (Los SKU FBA reales con inventario pan-EU se cruzan con `inventario_fba.csv`.)
- **No hay SKU `SE`; no se toca Suecia** (documentado `Unauthorized` en el runbook). No hay fallo de permisos en DE/FR/IT.

### Pitfall verificado: `catalogo_completo.csv` tiene campos CITADOS con `;` (+ CRLF); `audit-active.ts` hace `split(";")` SIN soporte de comillas

Esto es **crítico** para construir la copia temporal. `audit-active.ts` lee `line.split(";")` sin parser CSV; `status` en `idx=28`, `seller-sku` en `idx=3`, `item-name` en `idx=0`. El fichero original tiene **526 líneas con `"`** y campos citados que **contienen `;`** (sobre todo `item-name` en `idx=0`, lo que desplaza `seller-sku`), y **terminadores CRLF** (`\r\n`; cabecera acaba `\r`, 459 bytes + BOM). 

**Construcción correcta de `tmp-run/catalogo_completo.csv`** (confirmada empíricamente; sugerido por el worker de ES):
1. **Seleccionar filas con un PARSER CSV REAL** (módulo `csv` de Python, `delimiter=';'`, entrada `utf-8-sig`), no con `split(';')`. Filtrar `status=='Active'` + regex proveedor sobre `seller-sku`.
2. **Emitir `;`-separado SIN comillas** y `\n`, **sanitizando**: `;`→`,`, `\r`→` `, `\n`→` ` dentro de cada campo. Esto **realinea** `idx=3`/`idx=28` para el `split(";")` naif del tool. (Nombre `item-name` se degrada, pero no se usa sin `--match`.)
3. **Preservar la CABECERA EXACTA del original** byte a byte, incl. **BOM `\xEF\xBB\xBF`**. (`cmp <(head -1 orig) <(head -1 copia)` idéntico.)
4. **Verificar recuento antes de lanzar:** el tool imprime `N SKU · M llamadas`; debe ser **`1903 SKU · 96 llamadas`** por país. 

**Si se construye la copia con `split(';')` naif, se PIERDEN ~70 SKU proveedor** (se obtienen **1.833** en vez de **1.903**; universo más pequeño → falsos `NO`/`no existe`). Esto es exactamente lo que pasa ejecutando el comando literal sobre el original. `analisis.py` **también** lee `catalogo_completo.csv`, `inventario_fba.csv`, `de_all_listing_report.tsv` con `csv.DictReader` proper, no `split`.

### Deviación verificada del comando (bug del tool) — `--match` aplica a `item-name`, no a SKU

`backend/scripts/audit-active.ts:75` filtra con `regex.test(parts[idx.name] ?? "")`, donde `idx.name = header.indexOf("item-name")`. **No filtra por SKU.** Con el comando literal de la tarea:

```
npm run listing:audit -- --country=DE --status=active --match="(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$" --out=...
```

el tool imprime **`97 SKU · 5 llamadas`** (fichas cuyo **título** acaba en VC/VCT/…), **no** 1.903. Confirmado. **No se ha editado ningún fichero del repo.**

Para cubrir el proveedor completo sin tocar el repo, según instrucción del coordinador, se construyó una **copia temporal filtrada** (escrita sólo en mi carpeta de entrega) con la receta de arriba y se ejecutó el tool tal cual:

```bash
DELIV=.../03-disponibilidad-EU
mkdir -p "$DELIV/tmp-run"
# tmp-run/catalogo_completo.csv  (receta sección "Pitfall"; cabecera exacta + BOM; ; sin comillas)
cd "$DELIV/tmp-run" && \
DOTENV_CONFIG_PATH=/Users/christianvidalwolf/orca/amazonapiseller/backend/.env \
/Users/christianvidalwolf/orca/amazonapiseller/backend/node_modules/.bin/tsx \
/Users/christianvidalwolf/orca/amazonapiseller/backend/scripts/audit-active.ts \
--country=DE --status=active --out="$DELIV/audit-DE.csv"     # luego FR, IT; SECUENCIAL, nunca a la vez
```

- `repoRoot = [resolve(cwd,'..'), cwd].find(has catalogo_completo.csv)`. Ejecutando desde `tmp-run` (que tiene la copia y cuyo padre no), el tool lee **la copia filtrada**, no el original.
- `dotenv/config` lee `process.cwd()/.env`; `DOTENV_CONFIG_PATH=.../backend/.env` apunta a las credenciales SP-API (`backend/.env`, no versionado).
- `tsx` absoluto evita `npx`. **Sequential DE → FR → IT** (regla de la tarea; el propio tool usa 3 workers internos por país con reintentos 429 `maxAttempts=6`, pero no se lanzan dos países a la vez).
- Sin `--match` (inútil por el bug). `--status=active`. **No `--limit`.**
- **Salidas `audit-DE.csv`, `audit-FR.csv`, `audit-IT.csv` sin editar** (UTF-8 con BOM, `;`, cabecera `SKU;ASIN;Estado;Comprable;Errores;Avisos;Familia;Titulo`, fila por cada uno de los 1.903 SKU, orden de entrada; `Estado`=lista separada por espacios o `NO DEVUELTO`; `Comprable`=`Sí/NO`; `Errores`/`Avisos`=códigos separados por espacio; `;` en título→`,`).

**Cruzados (sólo lectura, repo raíz):**
`catalogo_completo.csv` (`;`,BOM,CRLF, campos citados) · `inventario_fba.csv` (`SKU;ASIN;FNSKU;Nombre;Total;Disponible;...`) · `fixed_prices.csv` (`sku;pais;precio`) · `de_all_listing_report.tsv` (TSV, 32.338 filas DE).

**Reproducir análisis:** `python3 docs/auditorias/minerales-2026-11-27/03-disponibilidad-EU/analisis.py` (no escribe nada; sólo stdout).

---

## 2. Semántica real de "comprable / existe / no existe" (no asumir NO DEVUELTO)

- `SKU auditados: 1903`, **sin `(+N no devueltos por la API)`**, en los tres países → **0 SKU no devueltos por la API**.
- `Comprable`=**Sí** ⇔ `summary.status` contiene **BUYABLE**. `Comprable=NO` el resto. (`DISCOVERABLE BUYABLE` / `BUYABLE DISCOVERABLE` / `BUYABLE` = comprable; `DISCOVERABLE` = existe no comprable.)
- **`NO DEVUELTO` NO ocurre**: en las 3 salidas hay **0** filas `NO DEVUELTO`. Amazon `searchListingsItems` devuelve **una entrada por cada SKU** consultado.
- En su lugar, los "no existe / sin oferta en ese país" aparecen como **`SIN_ESTADO`**: fila devuelta con **`Estado` vacío**, `Comprable=NO`. Normalmente **sin ASIN en ese mercado** + error **`13013`** ("producto no está en el catálogo"/"not in catalog"); a veces con ASIN de catálogo pero listing inválido (p.ej. `90220`, `100581`, `100588`, `18027`).
- `DISCOVERABLE` (sin `BUYABLE`) = **existe pero no comprable**. No es `13013`.

**Clasificación derivada usada en `analisis.py`** (denominador = 1.903):

| categoría interna | definición | cubo matriz |
|---|---|---|
| `COMPRABLE` | `Comprable==Sí` (BUYABLE) | comprable |
| `NO_COMPRABLE` | devuelto con estado no vacío, no buyable (`DISCOVERABLE`…) | existe pero no comprable |
| `SIN_ESTADO` | devuelto, `Estado==""`, no buyable (shell; suele 13013/sin ASIN) | **no existe / sin oferta** |
| `NO_DEVUELTO` | SKU ausente de la salida o `Estado=="NO DEVUELTO"` (**0 aquí**) | **no existe / sin oferta** |

- **`no_existe_sin_oferta` = `SIN_ESTADO` + `NO_DEVUELTO`.** No confundir con `con_errores` (puede ser comprable y tener `Avisos`, o no comprable por `Errores`).
- `NO DEVUELTO` literal sólo puede aparecer si `missing>0`; aquí **no**. Su premisa "un `NO DEVUELTO` significa que ese SKU no tiene oferta/listing en ese marketplace" es correcta en intención, pero **en este runtime Amazon no devuelve `NO DEVUELTO`**; la señal observable es `SIN_ESTADO`+`13013`. Se reportan ambos.

---

## 3. Tabla por país

Denominador = **1.903** SKU `Active` en ES + proveedor. (`con_errores` = ≥1 issue `ERROR`; puede solaparse con comprable.)

| país | total | comprables (BUYABLE) | % comprable | no comprables | `NO DEVUELTO` | sin estado (`SIN_ESTADO`) | no existe sin oferta | % no existe | con errores |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **DE** | 1903 | 1504 | 79,0 % | 399 | 0 | 32 | 32 | 1,7 % | 360 |
| **FR** | 1903 | 1493 | 78,5 % | 410 | 0 | 30 | 30 | 1,6 % | 342 |
| **IT** | 1903 | 1491 | 78,3 % | 412 | 0 | 22 | 22 | 1,2 % | 352 |

- no comprables = `NO_COMPRABLE` + `SIN_ESTADO` + `NO_DEVUELTO`. DE 367+32 · FR 380+30 · IT 390+22.
- `SIN_ESTADO` desglose: **DE** 32 (con `13013` 24 / con ASIN 8) · **FR** 30 (19/11) · **IT** 22 (14/8).
- tool crudo: DE `buyable=1504 not=399`, FR `1493/410`, IT `1491/412`. Concuerda.
- Por familia de SKU (sufijo) comprables (tool; sufijos total≥20):
  - **DE** VCI 639/835 · VC 643/794 · VCT 154/183 · VCFBA 39/52 · RGVC 23/32.
  - **FR** VCI 647/835 · VC 629/794 · VCT 153/183 · VCFBA 38/52 · RGVC 20/32.
  - **IT** VCI 640/835 · VC 632/794 · VCT 154/183 · VCFBA 38/52 · RGVC 21/32.

---

## 4. Matriz de cobertura (% de los 1.903 SKU `Active` ES proveedor)

**comprable**=`COMPRABLE`; **existe pero no comprable**=`NO_COMPRABLE`; **no existe**=`SIN_ESTADO`+`NO_DEVUELTO`. (No hay `NO DEVUELTO` literal.)

| país | comprable | existe pero no comprable | no existe (sin oferta/listing) |
|---|---:|---:|---:|
| **DE** | 79,0 % (1504) | 19,3 % (367) | 1,7 % (32) |
| **FR** | 78,5 % (1493) | 20,0 % (380) | 1,6 % (30) |
| **IT** | 78,3 % (1491) | 20,5 % (390) | 1,2 % (22) |

**Entre países (universo ES-Active):**

| métrica | n | % |
|---|---:|---:|
| comprable en **DE ∩ FR ∩ IT** | 1447 | 76,0 % |
| comprable en **≥1** mercado EU | 1532 | 80,5 % |
| comprable en **ninguno** DE/FR/IT ("solo ES") | 371 | 19,5 % |
| `no_existe_sin_oferta` en **los 3** | 11 | 0,6 % |

Fuente exacta: `analisis.py` sección 2-3.

---

## 5. Stock inmovilizado en países donde el SKU no es comprable

**Cruce con `inventario_fba.csv`. ⚠️ El pool FBA es PAN-EUROPEO.** `Disponible` **no** es por país; **NO se suma entre países**; las cifras por país son **vistas sobre el mismo pool compartido** y **no son acumulables**. Unidades contadas **una vez por SKU**. "No comprable" incluye `NO_COMPRABLE`, `SIN_ESTADO`, `NO_DEVUELTO`. Sólo SKU **proveedor**.

**Denominador FBA:** provider con fila en `inventario_fba` dentro del universo **69**; con `Disponible>0` **40**. (Stock pan-EU total proveedor con `Disponible>0`, cualquier estado ES: **63** SKU; **23** fuera del universo ES-Active; **+66 uds.** una vez por SKU no contadas abajo.) Provider FBA **dentro** del universo con stock: **104 uds.** una vez por SKU.

**Por país (pool compartido; NO acumulable):**

| país | SKU FBA con stock NO comprables | uds. afectadas en esa vista de país | % de provider FBA-stock |
|---|---:|---:|---:|
| DE | 3 | 6 | 7,5 % |
| FR | 3 | 6 | 7,5 % |
| IT | 4 | 8 | 10,0 % |

**Unión DE+FR+IT (no comprable en ≥1 país):** **4 SKU**, **8 uds.** una vez por SKU (**7,7 %** del provider FBA-stock del universo). Buyable en los 3 con stock: **36 SKU**, 96 uds.

**Detalle (provider FBA con stock, no comprable en ≥1 EU; pool único):**

| SKU | `Disponible` (una vez) | no comprable en | estado EU |
|---|---:|---|---|
| `10616VCFBA` | 1 | DE, FR, IT | `DISCOVERABLE`, no buyable |
| `814VCFBA` | 1 | DE, FR, IT | `SIN_ESTADO` + avisos `100623/100528/100627/100594`, no buyable |
| `879VCFBA` | 4 | DE, FR, IT | `DISCOVERABLE`, no buyable |
| `1266VCFBA` | 2 | **IT** | buyable DE/FR; **IT** `DISCOVERABLE` + `18967` + `100588`, no buyable |

**FBA sin oferta en EU** (provider FBA con stock): not buyable en **ningún** EU **3 SKU / 6 uds.**; `no_existe_sin_oferta` en ≥1 EU **1 SKU / 1 ud.** (`814VCFBA`).

**Extra fuera del universo auditado (NO cuantificado arriba):** provider FBA con `Disponible>0` pero **no** en ES-Active → **23 SKU / 66 uds.** (pool único); incl. **`880VCIFBA` (3 uds.)** — **no está en `catalogo_completo.csv`**, tiene `fixed_prices.csv` DE/FR/IT + ES, pero **no aparece en el catálogo ES-Active y no fue auditado**; `7752VCFBA`, `14807VCFBA`, `13844VCI`… **`13844VCI`:** `Inactive` ES, con fixed prices. Stock inmovilizado **real total** pan-EU provider ≈ **8 uds. (auditado) + 66 uds. (fuera de universo)**, **nunca sumar entre países**.

### Contraste cobertura stock/precio en DE (`de_all_listing_report.tsv` vs live `audit-DE.csv`)

Universo N=1.903; **presente** en informe DE **1.887**; **DE Active** 1.598; **qty>0** 1.626; **price>0** 1.887; **BUYABLE live DE** 1.504.
- **`qty>0` en informe DE pero NO BUYABLE live DE: 223 SKU.** (`quantity` del informe oficial ≠ pool FBA; **no** usar como "stock inmovilizado"; el inmovilizado se calcula con `inventario_fba`, sección 5.)
- **`price>0` en informe DE pero NO BUYABLE live DE: 383 SKU.** Tener precio en el informe no implica comprable.

---

## 6. Patrones sistemáticos

### 6.1 `fixed_prices.csv` para un país pero no comprable allí

`fixed_prices.csv` provider: **62 filas**; **38** para DE/FR/IT (DE 12 · FR 13 · IT 13). **SKU-país fijado a mano no implica comprable.**

- **`NO DEVUELTO` literal en auditoría: 0.** Por país: **0**.
- `precio fijo + NO comprable (cualquier causa, en universo)`: **DE 2 · FR 2 · IT 2** (siempre **`11934VC`** + **`15737VCI`**).
  - `11934VC` fijado DE/FR/IT **19,95**; **`DISCOVERABLE`, no buyable** en los 3; ES Active FBM(DEFAULT) qty 201.
  - `15737VCI` fijado DE 20,95/FR 21,95/IT 22,95 (+ES 15,95); **no buyable**: DE `DISCOVERABLE`+`18448`, FR `SIN_ESTADO`+`13013` (sin ASIN en FR), IT `DISCOVERABLE`+`18448`; ES Active FBM qty 101.
- `precio fijo + no_existe_sin_oferta`: FR `15737VCI`. (+`880VCIFBA`,`13844VCI` no auditados.)
- **Precio fijo + SKU no en universo ES-Active (no auditado): DE/FR/IT 2 = `880VCIFBA` + `13844VCI`.**
  - `880VCIFBA` fijado ES 15,95 / DE 21 / FR 22 / IT 22; **3 uds. FBA `Disponible`**; **no en `catalogo_completo.csv`**; no buyable (no auditado).
  - `13844VCI` fijado DE 14,99/FR 15,99/IT 16,99 (+ES 9,99); **`Inactive` en ES**, qty 0; no auditado.

### 6.2 SKU FBA sin oferta en DE/FR/IT

Provider FBA con stock no comprable: `10616VCFBA`,`814VCFBA`,`879VCFBA`,`1266VCFBA`(IT) + **23 fuera de universo** (incl. `880VCIFBA`,`7752VCFBA`,`14807VCFBA`,…). Provider FBA-stock en ningún EU buyable: **3**. `no existe` en EU: **1** (`814VCFBA`). Ver `docs/runbooks/listings-inactivos.md`. **No se modifica nada.**

### 6.3 GPSR `100632` y otros errores repetidos

- **`100632` (GPSR)**: DE **12** · FR **16** · IT **16**; **100 %** no comprable; FR/IT top-8. Falta `gpsr_manufacturer_reference` + `gpsr_safety_attestation`. (Runbook `set-gpsr.ts`. No se ejecuta.) Runbook menciona `100632` **RAP/EPR** (DE) subtipo; no verificado aquí.
- **`13013`**: DE **25** · FR **21** · IT **15**.
- **`100588`** (imagen MAIN no fondo blanco): DE **105** · FR **75** · IT **88** (top-1).
- **`100581`** (SWCH/MAIN con texto/logo/gráfica/watermark): DE **47** · FR **45** · IT **45** (top-2).
- **`19098`** (GTIN no coincide con marca de ASIN): DE **44** · FR **44** · IT **43** (top-3).
- **`18644`** (fondo no blanco imagen principal): DE **43** · FR **33** · IT **39**.
- **`8541`** (datos oferta ≠ catálogo; ASIN `B010TN9IDW`): **41·41·41**. **`300060`** (`#N/A`/timeout): **15·15·15**. **`101077`** (`suggested_asin` inconsistente `B0BX4N135R` vs `B0GM1JW8SG`): **15·15·15**. **`90220`**: DE14·FR23·IT19. **IT `99022`=20**. **`20000`**: 14/14/14. **`99300`** DE13. `100893` DE15·FR13. `18027`,`18967`,`100623/100528/100627/100594`,`300403`,`5886`,`18146`,`19084`… `amzn.gr.*` no se arreglan (runbook; no entra por filtro proveedor).

### 6.4 Lo que NO es patrón aquí

- **No hay `NO DEVUELTO`, no hay SKU `SE`, no hay `Unauthorized` en DE/FR/IT.**
- **`con_errores` ≠ no comprable**: DE 360 con errores pero 1504 comprables; hay no-comprables sin `Errores`.
- La **falta de `BUYABLE` en EU no equivale a falta de listing**: ~98 % tiene listing; ~78-79 % comprable.

---

## 7. Top errores por país (ERROR severity; top-10; ejemplo)

Conteo reproducible en `analisis.py` sec.4 (ejemplo=1º SKU con el código). **Mensajes de Amazon por consola del tool (no en CSV sin editar), idioma del país;** glosa causa en español. (El tool imprime su propio top-12 con muestra.) **Top-3 estricto en los 3 países: `100588`, `100581`, `19098`.**

### DE (`A1PA6795UKMFR9`) — 360 SKU con error

| # | código | n | ejemplo SKU | causa (glosa) |
|---:|---|---:|---|---|
|1|100588|105|1131VC|imagen MAIN no fondo blanco|
|2|100581|47|1239VCI|SWCH/MAIN con texto/logo/gráfica/watermark|
|3|19098|44|4888VC|GTIN no coincide con marca ASIN|
|4|18644|43|1204VC|fondo imagen principal no blanco|
|5|8541|41|1102VC|datos oferta ≠ catálogo Amazon|
|6|13013|25|14005VCI|producto no en catálogo|
|7|300060|15|1088VCT|media `#N/A`/timeout|
|8|100893|15|1163VC|variante sin `style.value`|
|9|101077|15|14807VCI|`suggested_asin` inconsistente|
|10|90220|14|11629VC|`unit_count.type`/título obligatorio|

(Siguiente `20000`=14, `99300`=13, `100632`=12.)

### FR (`A13V1IB3VIYZZH`) — 342 SKU con error

| # | código | n | ejemplo SKU | causa (glosa) |
|---:|---|---:|---|---|
|1|100588|75|1131VC|fondo MAIN no blanco|
|2|100581|45|1239VCI|SWCH/MAIN con texto/logo/gráfica/filigrane|
|3|19098|44|4888VC|GTIN no coincide con marca|
|4|8541|41|1102VC|datos oferta ≠ catálogo|
|5|18644|33|1204VC|fondo imagen principal no blanco|
|6|90220|23|11629VC|unité de comptage/título obligatorio|
|7|13013|21|14796VCI|producto no en catálogo|
|8|100632|16|1133VCI|GPSR|
|9|300060|15|1088VCT|media `#N/A`/timeout|
|10|101077|15|14807VCI|`suggested_asin` inconsistente|

(Siguiente `20000`=14; `100893`=13.)

### IT (`APJ6JRA9NG5V4`) — 352 SKU con error

| # | código | n | ejemplo SKU | causa (glosa) |
|---:|---|---:|---|---|
|1|100588|88|1131VC|sfondo MAIN non bianco|
|2|100581|45|1239VCI|MAIN con testo/logo/grafica/filigrana|
|3|19098|43|4888VC|GTIN non corrisponde a marca|
|4|8541|41|1102VC|dati offerta ≠ catalogo|
|5|18644|39|1204VC|sfondo immagine principale non bianco|
|6|99022|20|1007VC|`unit_count.type` insufficiente|
|7|90220|19|10552VC|titolo obbligatorio|
|8|100632|16|1133VCI|GPSR|
|9|13013|15|10552VC|prodotto non nel catalogo|
|10|300060|15|1088VCT|media `#N/A`/timeout|

(Siguiente `101077`=15; `20000`=14.)

**Nota de honestidad:** `n` conteos exactos de `Errores` en salidas sin editar; **texto de ejemplo** (`errorSamples`) lo emite el tool por **consola**, no en CSV; no se ha inventado ningún mensaje.

---

## 8. Limitaciones / honestidad

- **Sólo lectura.** Nada cambiado en Amazon; no `APPLY`; no feeds; no precio; no listing; no commits. Escrituras sólo en esta carpeta.
- **Snapshot puntual** (2026-11-27, en vivo `searchListingsItems`, 3 workers + reintentos 429). `100521` ("en revisión", hasta 48 h) y procesos asíncronos pueden alterar resultados.
- **Amazon devuelve entrada por SKU**; **no** `NO DEVUELTO`. "No existe" derivado. `con_errores`/`Avisos` no equivalen a no-comprable.
- **Pool FBA pan-EU**; `Disponible` una vez por SKU; **no** sumar entre países; `inventario_fba.csv` vs `de_all_listing_report.tsv` vs live pueden diferir.
- **Universo proveedor por regex + PARSER CSV PROPER.** Incluye `GVC` (no sufijo proveedor); excluye SKU `Inactive` ES, provider FBA-stock fuera de ES-Active (p.ej. `880VCIFBA`), `amzn.gr.*`. **Bug `--match`** (`item-name`, no SKU): comando literal=97. **Campos citados con `;`+CRLF**: construir copia con `csv` proper (sección 1) o se pierden ~70 SKU (1.833 vs 1.903). `analisis.py` usa `csv.DictReader`.
- **`de_all_listing_report.tsv`** (`quantity`,`price`) contraste, **no** pool FBA ni `BUYABLE`. Sin `SE`. Sin `Unauthorized` en DE/FR/IT.

---

## 9. Entregables (sólo escritos aquí)

- `audit-DE.csv`, `audit-FR.csv`, `audit-IT.csv` — **salida sin editar** del tool (1.903 filas + cabecera, BOM).
- `analisis.py` — script reproducible (cruces + matriz + stock + fixed_prices + GPSR + DE; `csv` proper).
- `resumen.md` — este documento. `hallazgos.md` — 5-10 bullets con cifras + causa probable.
- `tmp-run/` — copia temporal filtrada (receta), no modifica el repo.

**No se ha modificado ningún fichero existente del repo; sólo se ha escrito dentro de esta carpeta.** En `git status` aparecen modificaciones preexistentes de otros agentes que **no se han tocado ni revertido**; `fixed_prices.csv`/`catalogo_completo.csv`/`inventario_fba.csv`/`de_all_listing_report.tsv` sólo se han leído. Temporales en `/tmp` eliminados.

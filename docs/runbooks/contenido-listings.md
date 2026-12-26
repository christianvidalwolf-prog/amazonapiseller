# Runbook: contenido de listings (viñetas y descripción)

Auditoría de **todos** los listings activos de **todos** los marketplaces para saber qué fichas no tienen
`bullet_point` y/o `product_description`, y después rellenarlas con el contenido de ES traducido.

Solo lectura en la fase de auditoría (no escribe nada en Amazon). La escritura va aparte, con simulación previa.

## 1. Auditoría

```bash
cd backend
# 1 país
COUNTRIES=ES SKUS_FILE=/tmp/universe/ES.txt ONLY_ACTIVE_UNIVERSE=0 npm run listing:audit-content
# varios países en paralelo (máximo 4 procesos, ver §2)
COUNTRIES=ES,DE,FR,IT SKUS_FILE=... npm run listing:audit-content
```

Salida en `backend/data/listing-content-audit/<fecha>/`:

| Fichero | Contenido |
|---|---|
| `<CC>.json` | Todas las filas del país: sku, asin, estado, título, nº de viñetas, longitud de descripción, `falta_bullets`/`falta_descripcion` |
| `<CC>.csv` | Lo mismo en CSV para abrirlo en hoja de cálculo |
| `<CC>-gaps.txt` | Un SKU por línea: solo los que tienen algún hueco |
| `summary-<CC>.json` | Totales (universo, encontrados, activos, con huecos) |
| `<CC>.partial.json` | Checkpoint; se reescribe en cada lote (permite reanudar) |

Variables:

| Variable | Por defecto | Para qué |
|---|---|---|
| `COUNTRIES` | `ES` | Lista separada por comas. Un proceso recorre los países en serie |
| `SKUS_FILE` | catálogo ES (`catalogo_completo.csv`) | Universo de SKU, uno por línea. **Obligatorio** para el barrido completo |
| `ONLY_ACTIVE_UNIVERSE` | `1` | `0` = no filtrar el universo por el estado en ES |
| `MODE` | `ids` | `ids` = lotes de 20 SKU (cobertura completa); `search` = `searchListingsItems` paginado (solo 1000 resultados, sirve para descubrir SKU) |
| `START_CHUNK` | — | Lote por el que reanudar tras un corte. Los SKU se deduplican, así que se puede repetir de más |
| `MAX_SKUS` | — | Tope de SKU, para pruebas |

### Por qué lotes de 20 y no búsqueda paginada

`GET /listings/2021-08-01/items/{sellerId}` **sin filtros devuelve como máximo 1000 items y no da `nextToken`**.
Con 31 000 SKU por país eso son un 3 % del catálogo. La única vía con cobertura completa es
`identifiers` + `identifiersType=SKU`, y ahí Amazon acepta **20 identificadores como máximo**
(21 → `400 InvalidInput: Too many 'identifiers' provided`).

Consecuencia útil: los SKU que no existen en ese marketplace **no vienen en la respuesta**. Comparando
`encontrados` con el tamaño del universo se mide la cobertura real (ver §3).

## 2. Límite de peticiones (importante)

La cuota de `searchListingsItems` es **de cuenta, no de proceso: 5 req/s**. Lanzar 8 procesos en paralelo
(≈ 8 req/s) hace saltar `SpApiError: QuotaExceeded` / `statusCode: 429` y mata los barridos.

- **Máximo 4 procesos a la vez** (≈ 3 req/s reales). El resto, en tandas.
- El script reintenta 429/`QuotaExceeded` hasta 8 veces con espera creciente (5 s → 120 s); aun así, con
  8 procesos no da abasto y el proceso muere.
- Si un barrido muere: relanzarlo con `START_CHUNK=<último lote del log>` y el mismo `SKUS_FILE`.
  El log de `nohup` va con buffer, así que el lote que muestra puede ir por detrás del checkpoint real;
  por eso el script deduplica por SKU al reanudar y al escribir el resultado final.

## 3. Interpretación

- **ES/DE/FR/IT** tienen ficha propia: casi todos los SKU del universo aparecen y el estado es `BUYABLE`/`DISCOVERABLE`.
- **UK/NL/PL/BE** son mercados prácticamente *offer-only*: de 20 SKU por lote aparecen 0–3, y casi todos
  son ofertas sin ficha (sin `item_name`, sin atributos). Ahí "faltan viñetas y descripción" **no es un hueco
  de contenido, es que no hay ficha**. Se arregla creando la ficha (`LISTING`), no parcheando atributos.
- `amzn.gr.*` son listings de devoluciones de Amazon (Grade and Resell): que no existan en un país es normal.
- `language_tag` de los atributos: `es_ES`, `de_DE`, `fr_FR`, `it_IT`, `nl_NL`, `fr_BE`. UK/PL suelen venir sin atributos.

## 4. Informe consolidado

```bash
npm run listing:audit-report          # AUDIT_DIR=... para otra fecha
```

Genera `report.json` + `report.md` con los países cruzados y cuatro cestas por país:

| Cesta | Significado |
|---|---|
| `sin_nada` | Sin viñetas y sin descripción |
| `solo_faltan_bullets` | Tiene descripción, no viñetas |
| `solo_falta_descripcion` | Tiene viñetas, no descripción |
| `completo` | Tiene las dos cosas |

Y la columna que decide el trabajo: **si ES tiene contenido equivalente que traducir**. Si ES tampoco tiene
viñetas o descripción, el SKU no es traducible: requiere redacción nueva (no se inventa contenido).

## 5. Rellenar los huecos

```bash
cd backend
# simulación (por defecto): no escribe en Amazon
COUNTRIES=DE npm run listing:fix-content
# aplicar
COUNTRIES=DE APPLY=1 npm run listing:fix-content
```

| Variable | Por defecto | Para qué |
|---|---|---|
| `COUNTRIES` | `DE` | Países a rellenar |
| `APPLY` | `0` | `0` = `VALIDATION_PREVIEW`; `1` = escribe |
| `SOURCE_COUNTRY` | `ES` | País del que se traduce |
| `DERIVE` | `0` | `1` = país de origen (ES): compone la descripción con su propio título + sus viñetas |
| `FIELDS` | `bullet_point,product_description` | Qué atributos se rellenan |
| `MAX_SKUS` / `SKUS_FILE` | — | Lote de trabajo |
| `AUDIT_DIR` | fecha de hoy | Carpeta de la auditoría de la que se lee |

Reglas:

- **Solo se añade lo que falta.** Si el listing ya tiene viñetas, no se tocan.
- **Nunca se escribe texto en español en otro marketplace**: se traduce (Google GTX, y si falla MyMemory) y se
  cachea en `data/listing-content-audit/_cache/`.
- **Si ES no tiene el contenido, el SKU se salta** y queda en el informe como "requiere redacción nueva".
- **`VALIDATION_PREVIEW` primero, siempre.** Y `ACCEPTED` no significa aplicado: comprobar con
  `npm run listing:status -- <SKU>` o `lastUpdatedDate`.
- Sin promesas de salud ni texto de generador ("Aquí tienes una descripción optimizada…"): Amazon suprime por eso.

### 5b. España (país de origen): `DERIVE=1`

En ES no hay de dónde traducir, así que la descripción se compone **solo con material que el propio
anuncio ya tiene publicado**: el título como entradilla y sus viñetas como lista. No añade ninguna
característica, medida ni promesa nueva. Se limpian los `**` (markdown que Amazon no interpreta) y
los CTAs tipo "Añadir a la Cesta", y se respeta el tope de 2.000 caracteres entrando viñetas
completas (nunca se corta a mitad de palabra).

```bash
cd backend
COUNTRIES=ES DERIVE=1 FIELDS=description npm run listing:fix-content              # simulación
COUNTRIES=ES DERIVE=1 FIELDS=description APPLY=1 npm run listing:fix-content      # aplicar
SKUS_FILE=/tmp/es-solo-descripcion.txt COUNTRIES=ES DERIVE=1 FIELDS=description APPLY=1 …
```

- Los SKUs **sin viñetas** se marcan `requiere_redaccion_nueva` y no se tocan: esos sí necesitan redacción.
- Las viñetas propias se leen en lotes de 20 con `searchListingsItems?identifiers=` (`GET /items/{sku}`
  no es fiable con esta app) y se cachean en `_cache/own-ES.json`.
- `ES-solo-descripcion.txt` (8.853 SKUs) es el bloque seguro: tienen viñetas y solo les falta la descripción.


Salidas: `fix-<CC>.jsonl` (una línea por SKU) y `fix-<CC>.json` (resumen con estados
`aplicado` / `simulado` / `saltado` y el motivo).

### 5c. Fichas sin viñetas ni descripción: borradores por plantilla

Las que no se pueden traducir (ES tampoco las tiene) sí necesitan texto nuevo. `listing:draft-content`
genera **borradores para revisar**, nunca publica:

```bash
cd backend
COUNTRIES=ES npm run listing:draft-content            # 5.162 fichas de ES
COUNTRIES=DE,FR,IT,BE,PL,NL,UK npm run listing:draft-content
MAX_SKUS=20 COUNTRIES=ES npm run listing:draft-content   # muestra
```

Salidas en la carpeta de auditoría: `drafts-<CC>.csv` (para revisar a mano) y `drafts-<CC>.jsonl`.

Cómo se construyen, y sus límites:

- Solo se usan datos que el anuncio **ya tiene**: título, tipo de producto, `color`/`material`, medidas
  del paquete, peso, `country_of_origin` y `brand`. Nada de propiedades ni certificaciones inventadas.
- «Pieza única de mineral natural» solo si el título es realmente un mineral: una figura de resina no lo es.
- Si faltan las medidas del atributo, se usa la que declara el título y se marca `medida_de_titulo`.
- Las etiquetas y el diccionario de uso/origen se traducen **una vez por idioma** y se cachean en
  `_cache/locale-<lang>.json`. Así 17 k borradores cuestan ~350 traducciones, no 120 k.
- Por defecto solo procesa los SKU de `<CC>-redaccion-nueva.txt`: el resto se resuelve traduciendo.
- No rellena huecos en los que solo falta un campo: para eso está `listing:fix-content`.

Calidad esperada (2026-10-29): las plantillas son honestas pero **pobres en datos**. Muchas fichas no
tienen medidas ni origen declarados, así que quedan con 4 viñetas genéricas y sirven de punto de partida,
no de texto final. Mejor rellenar antes los atributos que faltan (`country_of_origin`, medidas) y volver a
generar.

## 6. Resultados de la auditoría del 2026-10-29

Barrido completo de los 8 marketplaces autorizados (SE sigue sin autorizar: 403). Solo listings activos.

| País | Activos | Sin viñetas | Sin descripción | Sin nada | Huecos | Traducibles desde ES | Redacción nueva |
|---|---:|---:|---:|---:|---:|---:|---:|
| ES | 28 515 | 5 216 | 14 015 | 5 162 | 49,3 % | — | 14 069 |
| DE | 26 928 | 15 437 | 20 401 | 15 415 | 75,8 % | 7 501 | 12 922 |
| FR | 26 192 | 18 531 | 22 131 | 18 491 | 84,6 % | 10 273 | 11 898 |
| IT | 25 213 | 19 180 | 22 433 | 19 153 | 89,1 % | 10 717 | 11 743 |
| UK | 96 | 96 | 96 | 96 | 100 % | 0 | 96 |
| NL | 754 | 753 | 753 | 752 | 100 % | 93 | 661 |
| PL | 2 590 | 2 589 | 2 585 | 2 585 | 100 % | 1 080 | 1 509 |
| BE | 7 651 | 7 626 | 7 614 | 7 613 | 99,7 % | 4 387 | 3 240 |

Cobertura: ES 99,5 % del universo, DE/FR/IT 97,6–98,1 % (el resto son SKU que no existen en ese país),
UK 15 %, NL 3,5 %, PL 14 %, BE 33 %. Cero duplicados; todos los lotes procesados.

### 6b. Estado tras rellenar ES (mismo día)

Las 8 853 fichas ES con viñetas y sin descripción se completaron con `DERIVE=1` (título + sus propias
viñetas) y se re-auditaron: **8 844 activas, 0 huecos**. Eso desbloquea la traducción de la UE, que se
recalcula así:

| País | Huecos | Traducibles desde ES | Redacción nueva |
|---|---:|---:|---:|
| DE | 20 423 | **15 747** | 4 676 |
| FR | 22 171 | **18 122** | 4 049 |
| IT | 22 460 | **18 049** | 4 411 |
| BE | 7 627 | **5 881** | 1 746 |
| PL | 2 589 | **1 183** | 1 406 |
| NL | 754 | **116** | 638 |
| UK | 96 | 0 | 96 |

→ El bloque traducible pasa de **34 051 a 59 098** fichas y la redacción nueva de la UE baja de
42 069 a 17 022. Lo que queda en ES (5 216 fichas sin viñetas) sí es redacción desde cero.

Listas de trabajo generadas por `listing:audit-report` en la carpeta de la auditoría:

- `<CC>-traducibles.txt` — huecos con contenido equivalente en ES → `COUNTRIES=<CC> SKUS_FILE=… npm run listing:fix-content`
- `<CC>-redaccion-nueva.txt` — ES tampoco tiene ese contenido → hay que redactarlo (no se traduce nada)
- `ES-redaccion-nueva.txt` — las 5 216 fichas ES que siguen sin viñetas (pendientes de redacción)

### 6c. Estado final tras aplicar los borradores (2026-10-30)

Se aplicaron **21.736 fichas** con plantilla (preview previo, verificación posterior completa por país).
Re-auditadas todas: **0 huecos**. El mapa queda así:

| País | Activos | Con huecos | % con huecos | Antes |
|---|---:|---:|---:|---:|
| ES | 28 486 | 99 | 0,3 % | 49,3 % |
| DE | 26 810 | 15 858 | 59,1 % | 75,8 % |
| FR | 26 017 | 18 237 | 70,1 % | 84,6 % |
| IT | 25 073 | 18 191 | 72,6 % | 89,1 % |
| UK | 96 | 9 | 9,4 % | 100 % |
| NL | 749 | 120 | 16,0 % | 100 % |
| PL | 2 557 | 1 193 | 46,7 % | 100 % |
| BE | 7 620 | 5 893 | 77,3 % | 99,7 % |

Lo que queda ya **no necesita redacción**: 51 508 de 51 632 huecos son traducibles desde ES (99,7 %). El bloque de
"redacción nueva" pasó de 17 022 a 126 fichas.

Las 328 fichas saltadas al aplicar son *offer-only* sin título propio (`sin_titulo`): publicar ahí un bullet
sería publicar el SKU. Necesitan crear la ficha, no rellenar atributos.

**El único bloqueo que queda es el traductor**: Google GTX devuelve `429` a partir de ~2 000 fichas y
MyMemory falla en el 95 % de los intentos, así que DE/FR/IT/BE/PL/NL siguen sin traducir salvo 156 fichas.
Para las 51 k restantes hace falta clave de API (Google Cloud Translation / DeepL) o ir por tandas muy
pequeñas de las que más venden.

### Lo que dicen los números

- **ES es el origen y también el mayor agujero**: 8 853 fichas activas tienen viñetas pero **no descripción**
  (ya resueltas, ver 6b) y 5 162 no tienen ninguna de las dos. Comprobado con los atributos crudos: no existe
  ningún atributo de descripción alternativo (`description`, A+, …); simplemente nunca se rellenó.
- **DE/FR/IT arrastran el mismo hueco** más el de las fichas creadas sin contenido: 15–19 k sin viñetas.
- **UK/NL/PL/BE son mercados *offer-only***: sus fichas no traían `bullet_point` ni `product_description`
  propios (la página la genera el catálogo del ASIN). **Corrección del 2026-10-30**: sí admiten atributos
  propios — 3.852 fichas de esos cuatro mercados los aceptaron y ahora tienen contenido propio. Lo que
  sigue sin poder arreglarse así son las 328 sin título (`sin_titulo`), que necesitan crear la ficha.
- El trabajo que queda es **una sola cosa: traducir**. 51.508 de los 51.632 huecos (99,7 %) son contenido
  de ES que solo hay que pasar a IT (18.158), FR (18.205), DE (15.824), BE (5.887), PL (1.184) y NL (117).

## 7. Autoaprendizaje — registro de casos

| Fecha | Caso | Causa | Arreglo |
|---|---|---|---|
| 2026-10-29 | `searchListingsItems` se quedaba en 1000 items | La API no pagina sin filtros ni da `nextToken` | Lotes de `identifiers` (máx. 20 SKU) |
| 2026-10-29 | 8 barridos en paralelo → 429 y procesos muertos | Cuota de cuenta de 5 req/s | Máximo 4 procesos; reintento con espera creciente |
| 2026-10-29 | UK/NL/PL/BE con 0–3 SKU encontrados por lote | Son mercados *offer-only*: no hay ficha que auditar | Crear ficha (`LISTING`), no parchear atributos |
| 2026-10-29 | Barrido reanudado terminaba en el lote 631 | Sin `SKUS_FILE` el universo son solo los 12 613 SKU activos de ES | Pasar siempre `SKUS_FILE` + `ONLY_ACTIVE_UNIVERSE=0` |
| 2026-10-29 | `GET /listings/…/items/{sellerId}/{sku}` → `Unauthorized` (la búsqueda y el PATCH sí funcionan) | La app no tiene permiso para leer una ficha suelta | Leer siempre con `searchListingsItems?identifiers=` (incluye `attributes`) |
| 2026-10-29 | 8 853 fichas ES con viñetas y sin descripción (¿A+?) | No hay A+ ni atributo alternativo: la descripción nunca se rellenó | Tratarlas como hueco normal (`product_description`) → resueltas con `DERIVE=1`, 8 844 activas y 0 huecos |
| 2026-10-29 | En `DERIVE` la descripción salía sin título | Faltaba `summaries` en `includedData` (solo se pedía `attributes`) | Pedir `summaries,attributes` para tener `itemName` |
| 2026-10-29 | Descripciones derivadas con `**` y "Añadir a la Cesta" | Las viñetas de origen traen markdown y CTAs | Limpiar el fragmento y respetar 2.000 caracteres entrando viñetas completas |
| 2026-10-29 | `ACCEPTED` en el PATCH no prueba nada | Amazon acepta y procesa después | Re-auditar con `OUT_DIR=data/listing-content-audit/verify-<algo>`, que no pisa el informe del día |
| 2026-10-30 | Traducción de IT a 7 s/ficha y luego casi parada | Google GTX (sin clave) empieza a devolver **429** al pasar de ~2.000 fichas; todo cae a MyMemory, que es lento y también limita | La vía gratuita no sirve para 59 k fichas: hace falta clave de API (Google Cloud Translation / DeepL) o reducir el alcance |
| 2026-10-30 | El texto repetido no baja tanto el coste | 89 067 viñetas de IT → 73 102 únicas (18 % de reutilización); descripciones 18 049 → 15 614 | Traducir ~88 k segmentos por país; componer la descripción desde las viñetas ya traducidas ahorra ~15 k llamadas |
| 2026-10-30 | Borradores aplicados a mercados *offer-only* (BE/PL/NL/UK) | Se creía que no admitían atributos propios; era que nunca se habían enviado | Amazon los acepta: 3.852 fichas con viñetas y descripción propias, verificadas |
| 2026-10-30 | 328 fichas saltadas al aplicar borradores | No tienen título propio (`item_name`): el bullet habría sido el SKU | Marcadas `sin_titulo`; necesitan crear ficha (`LISTING`), no rellenar atributos |
| 2026-10-30 | `listing:audit-report` fallaba al cruzar la medianoche | Buscaba la carpeta de "hoy", que no existe | Pasar `AUDIT_DIR` explícito (pendiente: aplicar el mismo fallback que en `fix-content`) |
| 2026-10-29 | `VALIDATION_PREVIEW` daba `INVALID` en 3 de 20 SKU | Problemas previos del anuncio, no de la descripción: `merchant_suggested_asin` incoherente, "Regalos de Navidad" en `item_name`, conflicto con el catálogo | El PATCH real se acepta igual; esos anuncios hay que arreglarlos aparte (título/ASIN) |
| 2026-12-26 | Traducción gratuita por bloques: GTX 429 a ~2.000 fichas y MyMemory anónimo (5k chars/día) agotaban la corrida | Sin `de=` MyMemory contaba por IP anónima; reintentar tras un 429 solo alarga el bloqueo; la caché en disco se perdía en runners efímeros | `de=` (MYMEMORY_EMAIL/GMAIL_USER → 50k chars/día con reset diario), circuit-breaker por proveedor en `lib/translate.ts` y caché de segmentos persistente en Supabase (`rules:translation-cache:*`) para reanudar tras cada reset sin retransducir |

## 8. Traducción gratuita por bloques (2026-12-26)

Dos carriles con relojes distintos; la cola se quema por bloques y cada reset continúa donde quedó:

- **Google GTX** (endpoint no oficial, sin clave): sin cuota ni reset publicados. Dato empírico 2026-10-29/30: ~2.000 fichas y luego 429. El reset real (minutos/horas, por IP) está **sin calibrar** — ver tarea de calibración abajo.
- **MyMemory**: reset **diario** documentado. 5.000 caracteres/día anónimo por IP; **50.000/día** pasando el email de contacto en `de=`. El código ya lo pasa (`MYMEMORY_EMAIL` o, en su defecto, `GMAIL_USER`; ver `backend/.env.example`).

Mecánica en `backend/scripts/lib/translate.ts` (la usa `fix-listing-content.ts`):

- Circuit-breaker por proveedor: tras 3 fallos de cuota (429/403 o WARNING de MyMemory) seguidos, deja de llamarlo durante `TRANSLATE_QUOTA_COOLDOWN_MS` (def. 15 min) y luego prueba una llamada (half-open). Con ambos breakers abiertos, `translate()` devuelve `null` sin tocar la red: la ficha queda pendiente y **nunca** se publica texto en español.
- Caché de segmentos (`destino::texto`): disco en `data/listing-content-audit/_cache/translations.json` y, si hay `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`, también en `snapshots` troceada (`rules:translation-cache:meta` + `:NNNN`, 500 segmentos/trozo). `fix-listing-content` la lee al arrancar y la guarda al final; en runners efímeros sin esto se retraduce todo en cada corrida.
- Volumen de referencia: ficha completa ≈ 3,1k caracteres (título+bullets+descripción, piloto) menos ~18 % por segmentos repetidos entre fichas. Los títulos solos cuestan ~120 caracteres: corregir los títulos sin traducir es viable solo con MyMemory+email en ~1 semana de cupo; el contenido completo del backlog grande depende de GTX o de una clave de pago.

Orden de consumo del cupo escaso: novedades detectadas por el agente diario → títulos de los que más venden → bullets/descripciones top ventas → resto. Componer la descripción desde bullets ya traducidos ahorra una pasada por ficha.

**Calibración pendiente (primer bloque real):** correr un bloque acotado (~500 fichas top ventas) en horario tranquilo y anotar en la tabla de casos: nº de fichas hasta el primer 429 sostenido, si el cupo GTX está entero al día siguiente, y qué proveedor respondió más. No subir el tope por corrida sin ese dato. Nunca rotar IPs ni cuentas para multiplicar cupos: el tier con email es el uso previsto por MyMemory y presionar el endpoint no oficial puede acabar en bloqueo largo de la IP.

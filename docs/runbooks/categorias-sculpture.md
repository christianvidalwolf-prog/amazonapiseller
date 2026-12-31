# Runbook: saneamiento de la categoría SCULPTURE

Agente que cada día a las 11:00 (Madrid) barre ES/DE/FR/IT/BE/NL/PL buscando listings con
`productType=SCULPTURE` erróneo y, en modo aprobado, los pasa a su categoría correcta por
bloques con topes. Especificación: `specs/listings/sculpture-categories.spec.md`.
Scripts: `backend/scripts/agents/sculpture-categories.ts` (`npm run agents:sculpture` = simulación
con previews, `npm run agents:sculpture:apply` = escribe con topes). Workflow:
`.github/workflows/agents-sculpture-categories.yml`.

## Qué hace cada corrida

1. Universo por marketplace (`GET_MERCHANT_LISTINGS_ALL_DATA`) y búsqueda por lotes de 20 (`searchListingsItems`, summaries): SKU, ASIN, tipo y título. (Paginar sin identifiers cortaría a 1.000 por país.)
2. Por cada SCULPTURE con pista (léxico del título o mismo ASIN con otro tipo en otro país):
   Catalog Items API (tipo + nodo del ASIN en ese país) y atributos (¿familia de variantes?).
3. Clasifica con `src/lib/sculpture-case.ts`: **CONFIRMADO** = una señal de Amazon (catálogo u
   otro país) que el título no contradice, o un sustantivo funcional inequívoco. Sin familia y
   con nodo se corrige solo; las familias se migran por lote automático (§Lotes familiares).
   Una señal débil o solo el título → `propose` en el informe; esculturas/faros/termómetros de pared/
   campanas de pared/sujetalibros → legítimo, no se toca.
4. Corrección: preview siempre (PUT completo con el tipo destino conservando atributos; en listings finos, PUT `LISTING_OFFER_ONLY` con GTIN del mismo SKU en ES si falta; el PATCH de tipo también aplica pero propaga con minutos-horas de retraso — verificado en 16864SGI — así que se prefiere PUT),
   envío solo en modo aprobado y relectura exigiendo tipo destino y el mismo precio.
   Nunca toca precio, stock ni contenido. Un hijo suelto con otro tipo es expulsado por Amazon
   de su familia: por eso las familias solo se migran enteras (lote completo o nada).

Claves en Supabase `snapshots`:

| Clave | Contenido |
|---|---|
| `rules:sculpture-categories:state` | Intentos por `SKU\|PAÍS\|SCULPTURE>DESTINO` (máx. 2 y se escala) |
| `rules:sculpture-categories:last-run` | Informe: escaneados por país, conteos, resultados y `findings` (propuestas incluidas) |
| `rules:sculpture-categories:last-run:simulation` | Lo mismo cuando la corrida no aplicaba |

## Lotes familiares automáticos

Las familias CONFIRMADO se migran sin revisión: el agente enumera padre+hijos por las relaciones
de catálogo, exige un único destino en toda la familia (todos los países), ninguna marca mezclada,
tema permitido por el schema destino y nodo conocido; previsualiza **todo** el lote y solo escribe
si todas las previews son válidas (padre primero). Topes por ejecución: `SCULPTURE_AGENTS_MAX_FAMILY_LOTS`
(defecto 3) y `SCULPTURE_AGENTS_MAX_FAMILY_MEMBERS` (defecto 60); máx. 4 intentos por lote (la propagación del tipo en hijos tarda, con precedentes de revisión de 48 h).
Los no elegibles quedan en `familyAborted` del informe con el motivo (tipos mezclados, marcas,
tema no permitido, sin nodo…) para resolverlos a mano con los scripts de variantes.

## Activar / apagar la corrección automática

- Programado: la variable de repo **`SCULPTURE_AGENTS_APPLY=1`** activa la escritura diaria
  (tope `SCULPTURE_AGENTS_MAX_FIXES`, defecto 25). Sin esa variable el cron solo detecta e informa.
- Manual: botón «Run workflow» con `apply=si`, o en local `npm run agents:sculpture:apply`.
- Piloto por bloques (recomendado antes de activar el cron): `SCULPTURE_AGENTS_SKUS=…` o
  `SCULPTURE_AGENTS_SCAN_LIMIT=…`, primero en simulación (las previews no escriben) y luego
  con `SCULPTURE_AGENTS_MAX_FIXES` pequeño.

## Ignorar casos

`sculpture_ignore.txt` (raíz): `SKU;PAÍS|*;MOTIVO`. El caso sale de las propuestas y queda
contado como `ignoredByFile` en el informe. Úsalo para SCULPTURE legítimos que el detector
sigue señalando (p. ej. una familia nueva de decoración de pared) y para casos bloqueados
por catálogo (101067/8541) pendientes de Seller Central.

## Errores habituales al cambiar de tipo (ver `listings-inactivos.md`)

| Código | Qué pasa | Qué hacer |
|---|---|---|
| 4000003 | El tipo destino no existe en ese marketplace (verificado ES: `COASTER` 22212449DCI, `MIRROR` y `SOAP_DISPENSER` en la corrida ES 2026-12-31) | Esos tres no se auto-corrigen nunca; el resto se valida por país con preview |
| 90220 | Falta un obligatorio del tipo destino (p. ej. `power_plug_type` en SCULPTURE/HOME, `is_electric`… en LAMP) | Completar el set del destino con preview iterando; no enviar a ciegas |
| 8541 / 101067 | Conflicto con el catálogo del ASIN | PUT completo traducido (8541) o caso a Soporte (101067); no insistir por PATCH |
| 100521 | Amazon revisa el anuncio (≤48 h) | Esperar: el verificador cuenta el intento y no reenvía |
| 100898 | Marca distinta dentro de la familia | Alinear marca de la familia (`set-brand.ts`) antes de migrar |

## Registro de casos

| Fecha | Caso | Resolución |
|---|---|---|
| 2026-12-31 | Auditoría inicial (equipo de 4 investigadores, solo lectura local): 5.866 entradas SCULPTURE en cachés FR/DE; en FR solo el 10,8 % en nodos de escultura/estatua/figura. Muestra de 44: 28 funcionalmente erróneos (bolsas, bandejas, relojes, dispensadores de jabón, espejos, mantas, topes de puerta…), 8 correctos, 8 fronterizos | Se crea este agente: detección diaria en ES/DE/FR/IT/BE/NL/PL, corrección automática solo CONFIRMADO sin familia con preview y topes, propuestas PROBABLE/familia al informe para resolución manual con los scripts de operaciones |
| 2026-12-31 | Piloto `16864SGI` (tabla de cortar) SCULPTURE→`CUTTING_BOARD` en ES/DE/FR/IT, verificado por relectura en los 4 países con precio intacto. Lecciones: el PUT pedía `item_length_width_thickness` (se deriva de `item_depth_width_height`); DE/FR/IT eran listings finos → PUT `LISTING_OFFER_ONLY` con GTIN del mismo SKU en ES; la propagación tarda minutos-horas (la relectura inmediata engaña). Colaterales: `12792SGI` es un reloj de arena (no CLOCK: veto léxico), `22212449DCI` posavasos → `COASTER` no aceptado en ES (4000003: fuera de auto), `20223SGI` nodo «Figuritas» contra título «bandeja» (propuesta, no auto) | Piloto aplicado con el propio agente (`agents:sculpture:apply` acotado por SKU); detector corregido con veto de reloj de arena, fuera COASTER de auto y chequeo de coherencia del nodo de catálogo, todos con test |
| 2026-12-31 | Familias automáticas por lote: piloto `PARENT-C222-TABLADECORTA` ES (`32898SGI` SCULPTURE→`CUTTING_BOARD`, padre ya en destino). El agente enumeró el lote por relaciones de catálogo, previsualizó padre+hija y envió la hija (PUT ACCEPTED; el relleno 90220 quedó persistido en sus atributos). El tipo en summaries seguía sin cambiar al cierre por la propagación lenta en hijos: queda `enviado-propaga` con intento contado y cierre diferido (máx. 4 intentos por lote) | `evaluateFamilyLot` (puro, con tests) + fase de lotes en el agente: un destino único en toda la familia, una marca, tema permitido, nodo conocido y preview de todo el lote antes de escribir; topes 3 lotes/60 miembros por ejecución |

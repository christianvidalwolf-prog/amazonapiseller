# Especificación SDD: saneamiento de la categoría SCULPTURE
**Módulo:** `listings` (categoría / productType)
**Versión:** 1.0.0
**Estado:** Activo (detección diaria; corrección automática solo CONFIRMADO sin familia, en modo aprobado)

---

## 1. Propósito

Detectar y corregir, de forma automática y persistente, los listings dados de alta por error con
`productType=SCULPTURE` (el cajón genérico de decoración del hogar) en todos los marketplaces,
pasándolos a su categoría correcta, por bloques con topes diarios hasta dejar el catálogo saneado.

`npm run agents:sculpture` (simulación) · `npm run agents:sculpture:apply` (escribe, con topes)

Evidencia de partida (auditoría local 2026-12-31, cachés FR/DE sin API en vivo): 5.866 entradas
SCULPTURE (FR 2.718/10.378 ASIN; DE 1.073 DCI + 2.075 SGI), y en FR solo el 10,8 % cuelga de un
nodo de estatua/figura/escultura (el resto: bandejas, relojes, bolsas de regalo, dispensadores
de jabón, espejos…). SCULPTURE correcto también existe y no se toca: faros decorativos,
termómetros de pared, adornos/campanas de pared de hierro, sujetalibros y esculturas/estatuas
sin tipo más preciso (ver §4.3).

## 2. Arquitectura

| Pieza | Rol |
|---|---|
| `backend/src/lib/sculpture-case.ts` | Lógica pura: normalización y diccionario léxico multilingüe, `classifyCase` (confianza y acción) y `planFixes` (topes e intentos). Testeada con vitest (`sculpture-case.test.ts`). |
| `backend/scripts/agents/sculpture-categories.ts` | Escáner + evidencia + corrector + verificador. Espejo de `agents/inactive-listings.ts`. |
| `.github/workflows/agents-sculpture-categories.yml` | Diario 11:00 Madrid (doble cron UTC + gating por offset). Cron solo escribe si la variable de repo `SCULPTURE_AGENTS_APPLY=1`; manual manda el formulario (`apply`, `countries`, `max_fixes`, `skus`). |
| `sculpture_ignore.txt` (raíz) | `SKU;PAÍS\|*;MOTIVO`: casos que salen del informe de propuestas. |

Persistencia en Supabase `snapshots`:
`rules:sculpture-categories:state` (`{attempts: {"SKU|PAÍS|SCULPTURE>DESTINO": {count, target, lastAt, lastResult}}}`),
`rules:sculpture-categories:last-run` (informe con aplicación) y `…:last-run:simulation` (sin aplicar).

## 3. Universo y barrido

1. Países por defecto: `ES,DE,FR,IT,BE,NL,PL` (`SCULPTURE_COUNTRIES`; UK/SE admitidos por env).
   Un país sin autorización de la app queda en `errores` del informe y no aborta el resto.
2. Universo por país: informe `GET_MERCHANT_LISTINGS_ALL_DATA` de ese marketplace (todos sus
   `seller-sku`), y por lote de 20 `searchListingsItems(identifiers, includedData=summaries)`
   para `asin`, `productType`, título y estado. Paginar sin identifiers **no** sirve: la API
   corta a 1.000 resultados por búsqueda (verificado en ES, catálogo real ≈12.500). Tampoco
   `catalogo_completo.csv` (solo existe de ES y no trae `productType`).
3. Solo entran los `productType=SCULPTURE`, excluidos `blocked_skus.txt` y SKU `amzn.gr.*`.
4. Bloques: `SCULPTURE_AGENTS_SKUS` (lista explícita) o `SCULPTURE_AGENTS_SCAN_LIMIT` (primeras N
   fichas por país) acotan una corrida; con cualquiera de los dos **no** se cierran intentos
   antiguos (el cierre diferido exige barrido completo, §6).
5. Evidencia por candidato (solo si hay pista léxica o un hermano con tipo distinto;
   un título genérico sin esas pistas cuenta como sin señal):
   - S2=SCULPTURE no contradice: Amazon catalogó el ASIN con nuestro tipo erróneo al crearlo
     (verificado en vivo: 762 SCULPTURE de un bloque y 0 con S1/S2 contradictorios).
   S2 = `getCatalogItem(includedData=summaries,productTypes,classifications)` → `productTypes[0]`
   y nodo `summaries[].browseClassification.classificationId`; y lectura de atributos
   (`getListingsItem`) para saber si es familia (`parentage_level`/`variation_theme`) y su padre.

## 4. Detección (`classifyCase`, pura)

Señales: **S1** = el mismo ASIN tiene un único tipo ≠SCULPTURE en otros países ·
**S2** = el catálogo de Amazon dice otro tipo · **Léxico** = sustantivo del título en el idioma
del país (+ español, por los títulos sin traducir en DE/FR/IT). Tipos léxicos solo de los ya
usados en este catálogo o del mapa de `backend/scripts/variantes/report.py` (TEAPOT, LAMP, TRAY,
PAPER_BAG, GIFT_WRAP, SOAP_DISPENSER, CUTTING_BOARD, DOORSTOP, COSMETIC_CASE, GLOBE, BLANKET,
CLOCK, VASE, MIRROR, STORAGE_HOOK, TRIVET, COASTER, FIGURINE), con límites de palabra
(«tablett» ≠ «tablet»).

| Nivel | Condición | Acción |
|---|---|---|
| CONFIRMADO | S2 (catálogo) dice otro tipo y el título no lo contradice; o S1 + léxico coincidente; o léxico funcional inequívoco (ver `AUTO_LEXICAL_PRODUCT_TYPES`) | `auto-retype` si no es familia y hay nodo (del catálogo o aprendido, §5.0). En familia → lote automático (§5.6) si el lote entero es elegible; si no, `propose` |
| PROBABLE | S1 sin léxico que lo confirme; S2 contra el título o contra S1; léxico FIGURINE | `propose`: queda en el informe (`findings`), no se escribe solo |
| — | título de escultura/estatua/faro/termómetro de pared/campana de pared/sujetalibros, o sin señal | `legit`: no es incidencia |
| — | `productType` ≠ SCULPTURE | `ignore` (fuera de alcance) |

S1 inconsistente (dos países con dos tipos distintos) no cuenta como señal. Las señales de
Amazon ganan al término «legítimo» del título (p. ej. una «escultura» que S1+S2 dicen FIGURINE
se corrige a FIGURINE). Nada de lo PROBABLE se escribe desde este agente: eso es trabajo de
los scripts de operaciones (`fix-category-content.ts`, `retype-listing.ts`) caso a caso,
como hasta hoy.

## 5. Corrección (solo CONFIRMADO, sin familia, con nodo)

0. Nodo destino: del `browseClassification` del Catalog Items del ASIN; si falta, aprendido
   de listings propios ya en el tipo destino en ese país (hasta 5 ejemplares BUYABLE primero,
   voto mayoritario con mínimo 2; patrón `NODE` de `scripts/variantes/eu_run.py:50-54`), con
   caché en `rules:sculpture-categories:nodes`. El grueso inicial son familias enteras como
   SCULPTURE: esas van como `propose` familiar (con `parentSku` en el informe) y se migran
   como lote con los scripts de variantes, nunca un hijo suelto.

1. Relectura en fresco del listing: sigue siendo SCULPTURE y no ha ganado atributos de variación.
2. `VALIDATION_PREVIEW` siempre, iterando rellenos 90220 solo con datos ya presentes en el
   listing (p. ej. `item_length_width_thickness` derivado de `item_depth_width_height`):
   primero PUT completo con el tipo destino conservando todos los atributos leídos y solo
   cambiando `recommended_browse_nodes` (patrón de `retype-listing.ts`, sin soltar variación
   porque el caso nunca es familia); si el listing es fino (solo oferta), PUT
   `LISTING_OFFER_ONLY` con sus atributos actuales + ASIN sugerida y el GTIN del mismo SKU en
   ES cuando falte. El PATCH con otro `productType` también acaba aplicando, pero su
   propagación tarda minutos-horas (verificado en 16864SGI ×4: relectura inmediata en
   SCULPTURE y `CUTTING_BOARD` horas después) — por eso manda la vía PUT y la relectura
   diferida del §6. Sin preview válido no se envía nada (`preview-invalid` cuenta como intento).
3. Envío solo con `SCULPTURE_AGENTS_APPLY=1`; en simulación la corrida hace las mismas
   previews y no escribe en Amazon ni toca el estado.
4. Secuencial (nunca escrituras en paralelo), tope diario `SCULPTURE_AGENTS_MAX_FIXES`
   (defecto 25) y `SCULPTURE_AGENTS_MAX_ATTEMPTS` (defecto 2, después se escala al informe).
5. Invarianza: jamás se reenvían precio, stock ni contenido; tras aplicar se relee y se
   exige tipo destino **y** mismo `our_price` (audiencia ALL) que antes de tocar.

### 5.6 Lotes familiares automáticos (padre + hijos)

Sin revisión manual: el agente decide y aplica el lote completo por país cuando
`evaluateFamilyLot` (lib pura) lo declara elegible. Miembros = padre + hijos enumerados por
las relaciones de catálogo del ASIN del padre (resueltos a SKU propios; cualquier ASIN hijo sin
SKU aborta). Elegible solo si: un único objetivo CONFIRMADO en todo el lote y en todos los
países de la familia, ningún miembro con tipo ajeno al destino, una sola marca, tema de
variación permitido por el schema destino (enum de `variation_theme`), nodo destino conocido
y padre presente. Se previsualiza **todo** el lote (PUT conservando variación) y no se escribe
nada si alguna preview falla; el envío va padre primero. Topes: `SCULPTURE_AGENTS_MAX_FAMILY_LOTS`
(defecto 3) y `SCULPTURE_AGENTS_MAX_FAMILY_MEMBERS` (defecto 60) por ejecución, intentos por lote
en el estado (`FAMILY:<padre>|<país>|SCULPTURE>DESTINO`, máx. 4 —la propagación en hijos tarda—
y se escala al informe).
Los lotes no elegibles quedan en `familyAborted` del informe con su motivo (propuesta de facto).

Errores conocidos al re-tipar (runbook `listings-inactivos.md`): 4000003 (tipo no válido en
ese marketplace), 90220 (obligatorio del tipo destino ausente), 8541 (conflicto con el catálogo),
100720 (idioma del atributo), 100898 (marca distinta en la familia), 100521 (revisión de Amazon
≤48 h: no reenviar), 101067 (el tipo enviado no coincide con el del ASIN en catálogo: S2 lo evita
por construcción, porque el destino sale del propio catálogo). `ACCEPTED` ≠ aplicado: manda la relectura.

## 6. Verificación y cierre

- Por caso: relectura inmediata (tipo + precio). Si Amazon acepta pero no aplica, cuenta como
  intento fallido (`no-aplicado`) y se reintenta al día siguiente hasta agotar intentos.
- Diferido: en una corrida con barrido completo, todo intento cuyo SKU×país ya no aparece como
  SCULPTURE se marca resuelto y sale del estado (los de lote familiar: cuando ningún caso del
  scan pertenece a ese padre en ese país). El estado se guarda tras **cada** intento
  (un corte de la corrida no pierde el contador ni reescribe lo ya intentado).

## 7. Operación

- Piloto por bloques: `SCULPTURE_AGENTS_SKUS=SKU1,SKU2… npm run agents:sculpture` (simulación con
  previews) y `…:apply` con `SCULPTURE_AGENTS_MAX_FIXES` pequeño para el primer bloque.
- Activar el cron corrector: variable de repo `SCULPTURE_AGENTS_APPLY=1` (quitarla o ponerla a
  `0` lo devuelve a solo-informe). Kill-switch equivalente en local: no usar `:apply`.
- Casos que no deben sonar nunca: fila en `sculpture_ignore.txt`. Casos PROBABLE/familia se
  resuelven con los scripts de operaciones y quedan registrados en el runbook.

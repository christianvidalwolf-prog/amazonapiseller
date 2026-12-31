# Auditoría SCULPTURE 2026-12-31 — resumen

Equipo: 4 investigadores en paralelo (patrón de agentes existentes, significado/clases de cambio
de tipo en SP-API, cuantificación en datos locales, diseño del detector) + implementación del
agente `agents:sculpture` (spec `specs/listings/sculpture-categories.spec.md`, runbook
`docs/runbooks/categorias-sculpture.md`). Piloto aplicado y verificado (abajo). Informes de las
corridas de simulación/aplicación en esta carpeta (`bloque1-v2-…`, `bloque-es2500-…`, `pilot-…`).

## Cuánto SCULPTURE hay

| Fuente | SCULPTURE | Universo | Nota |
|---|---:|---:|---|
| Caché local FR (`amz_fr_catalog_cache.json`) | 2.718 | 10.378 ASIN (26,2 %) | Solo el 10,8 % de esos cuelga de un nodo de estatua/figurina/escultura; el resto son bandejas, relojes, bolsas de regalo, dispensadores, espejos… |
| Caché local DE (SKU `*DCI`) | 1.073 | 2.538 (42,3 %) | Cachés de reasignación, sin fecha interna |
| Caché local DE (SKU `*SGI`) | 2.075 | 3.160 (65,7 %) | Ídem |
| **Total local (entradas, no productos únicos)** | **5.866** | | FR y DE no son deduplicables entre sí con los datos locales |

En vivo (simulación, sin escribir):

- Bloque de 600 fichas/país (ES/DE/FR/IT): 762 SCULPTURE (31,8 %). Clasificación v2: 88
  CONFIRMADO pero de familias de variantes, 45 PROBABLE (FIGURINE léxico y similares),
  629 legítimos o sin señal. **0 casos con S1/S2 contradictorios**: el catálogo de Amazon repite
  nuestro `SCULPTURE` de origen en el ASIN, por eso la confianza no exige S1+S2 (ver spec §4).
- Slice ES de 2.500 SKU desde el informe por marketplace: 601 SCULPTURE (24 %). Universo real
  ES ≈ 12.500 listings (la búsqueda sin identifiers corta a 1.000: por eso el agente usa
  `GET_MERCHANT_LISTINGS_ALL_DATA` + lotes de 20).

Muestra manual de 44 títulos (FR+DE): 28 claramente erróneos (bolsa de papel, bandeja, reloj de
pared, dispensador de jabón, espejo, manta, peluche…), 8 correctos (escultura/estatua/faro),
8 fronterizos (figurinas, vehículos miniatura).

## Piloto aplicado (real, verificado)

`16864SGI` «Tabla de Cortar de Madera de Mango» ES/DE/FR/IT: **SCULPTURE → CUTTING_BOARD en los
4 países**, verificado por relectura (`dump-listing`: `productType: CUTTING_BOARD` ×4) con el
precio intacto. Qué se aprendió por el camino (todo aplicado ya al agente):

- El preview PUT pedía `item_length_width_thickness` (90220): se deriva de
  `item_depth_width_height` ya declarado (35×19×2), sin inventar medidas.
- DE/FR/IT eran listings finos (solo oferta): PUT `LISTING_OFFER_ONLY` válido añadiendo la ASIN
  sugerida y el GTIN del mismo SKU en ES.
- La propagación tarda minutos-horas: relecturas inmediatas decían SCULPTURE y horas después
  CUTTING_BOARD en los 4 países. Por eso el verificador no se fía de la relectura inmediata y
  el cierre es diferido (al día siguiente el caso ya no aparece en el escaneo).
- `12792SGI` era un **reloj de arena**, no un CLOCK: veto léxico añadido.
- `22212449DCI` (posavasos): `COASTER` no es tipo aceptado en ES (4000003 en preview): fuera
  de la vía automática, queda como propuesta manual.
- `20223SGI` («tortugas con bandeja»): el nodo de catálogo es «Figuritas»; título y nodo se
  contradicen → propuesta, no automático (la comprobación de coherencia del nodo quedó en el clasificador).

## Piloto familiar (2026-12-31, automatización de lotes)

`PARENT-C222-TABLADECORTA` en ES (padre ya en `CUTTING_BOARD`, hija `32898SGI` en SCULPTURE):
el agente enumeró el lote por relaciones de catálogo (2 miembros), previsualizó todo el lote
y envió la hija (PUT ACCEPTED, con el relleno 90220 ya persistido en sus atributos). El
`productType` en summaries aún no había cambiado al cierre de esta sesión: en hijos de familia
la propagación tarda (precedentes de revisión de hasta 48 h), así que el lote queda con
intento contado y el cierre diferido de las siguientes corridas lo resolverá o reintentará
(hasta 4 intentos por lote). `pilot-familia-c222-aplicado.json` tiene el detalle.

## Qué queda (≈ todo el resto)

- Familias enteras como SCULPTURE (el grueso CONFIRMADO): se migran por lote con los scripts de
  variantes; el agente las lista con `parentSku` en `rules:sculpture-categories:last-run`.
- FIGURINE solo por título, posavasos y casos sin nodo aprendido: propuestas en el informe.
- El workflow diario (`agents-sculpture-categories.yml`, 11:00 Madrid) repite el ciclo por
  bloques (tope 25/día) hasta vaciar la cola automática; las propuestas no se escriben solas.

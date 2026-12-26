# Especificación SDD: agente diario de calidad de listings
**Módulo:** `listings` (calidad de contenido)
**Versión:** 1.0.0
**Estado:** Activo (fase 1: solo lectura)

---

## 1. Propósito

Detectar cada día, en ES/DE/FR/IT, los listings **incompletos**, con **contenido en el idioma equivocado** para su marketplace o con **medidas que no cuadran** entre los atributos estructurados y el texto (título, bullets, descripción), y avisar solo de lo nuevo.

`npm run listing:quality`

Es **solo lectura** en fase 1: jamás escribe en Amazon (`searchListingsItems` por `identifiers`, lotes de 20, `includedData=summaries,attributes,issues`). La corrección automática es fase 2 (fuera de alcance aquí; ver §8).

El objetivo de fondo es el que midió la auditoría de idiomas del 2026-12-11: 5.320 listings DE/FR/IT con contenido presente pero sin traducir (3.413 activos), más los huecos de contenido y las medidas contradictorias que nadie medía.

## 2. Arquitectura

| Pieza | Rol |
|---|---|
| `backend/scripts/lib/listing-quality.ts` | Lógica pura (sin SP-API): clasificadores, parser de medidas, comparador, términos prohibidos, priorización, diff de estado, email. Testeada con `node:test`. |
| `backend/scripts/watch-listing-quality.ts` | Orquesta: universo desde `catalogo_completo.csv`, barrido por lotes de 20 SKU, informes a Supabase, email de novedades. |
| `.github/workflows/watch-listing-quality.yml` | Diario ~10:00 Madrid (doble cron UTC + gating por offset, como `watch-inactive-fba.yml`). Restaura `catalogo_completo.csv` de la caché `csv-*` del workflow nocturno; si falta, lo regenera con `get_full_catalog.py`. |
| `frontend/app/api/listing-quality/route.ts` + `frontend/app/dashboard/listing-quality/page.tsx` | Panel sobre el snapshot `alerts:listing-quality:last-run`. |

## 3. Universo y barrido

1. Universo = SKU con `status=Active` en `catalogo_completo.csv` (el informe ES), reutilizado para los cuatro marketplaces, igual que `audit-listing-content.ts`. Limitación conocida: un SKU que solo exista fuera de ES no entra; se corregirá cuando el barrido use informes por marketplace.
2. ES se barre primero y sus textos normalizados se conservan en memoria para detectar contenido copiado sin traducir en DE/FR/IT.
3. Por SKU×marketplace se conserva, filtrando entradas por `marketplace_id` (las que no lo traen se aplican al marketplace consultado): `item_name`, `bullet_point`, `product_description`, `generic_keyword`, `size` (texto + `language_tag`), medidas estructuradas (`item_dimensions`, `item_package_dimensions`, `item_depth_width_height`, `item_length_width_height`, `item_length_width_thickness`, `item_length`, pesos, `unit_count`), imágenes e `issues` de Amazon.
4. Cuota: un proceso, workers compartiendo el token bucket de `searchListingsItems` (5/s de cuenta). Reintentos con backoff ante 429; un fallo por lote registra fila de error y no aborta la corrida. Si fallan todos los países, exit 1.

## 4. Detecciones (hallazgos)

Cada hallazgo: `{sku, pais, asin, codigo, severidad P0|P1|P2, campo, detalle, confianza}`. `confianza`: `CONFIRMADO` (evidencia determinista), `PROBABLE`, `DETECTADO`.

### 4.1 Idioma (por campo: título, bullets agregados, descripción, generic_keyword)
1. `LANG_IDENTICAL_ES` (CONFIRMADO): texto normalizado idéntico al ES del mismo SKU (título/descripción/bullets), marketplace ≠ ES.
2. `LANG_MISMATCH` (PROBABLE): clasificador determinista por stopwords detecta otro idioma con confianza suficiente (mínimo de texto y margen; títulos cortos de marca+medida = indeterminado, no se marca).
3. `LANG_TAG_MISMATCH` (DETECTADO): ningún `language_tag` del campo coincide con el esperado (`es_ES/de_DE/fr_FR/it_IT`). Nunca basta solo: el tag puede mentir si el contenido se copió reescribiendo la etiqueta.
Esperado: ES→es, DE→de, FR→fr, IT→it. BE/PL/NL quedan fuera de fase 1 (BE tiene el idioma en disputa entre scripts: `nl_BE` vs `fr_BE`).

### 4.2 Medidas
1. `MEASURE_MISMATCH`: un triple/doble de medidas en el texto se normaliza a cm (mm/inch/Zoll incluidos; decimal coma o punto) y no casa (±0,6 cm) con ningún juego estructurado del listing. Las medidas sueltas solo cuentan con sustantivo de contexto en el idioma del campo (diámetro/Durchmesser/diamètre/diametro, altura/Höhe/hauteur/altezza, ancho/Breite/largeur/larghezza, largo/Länge/longueur/lunghezza, grosor/Dicke/épaisseur/spessore…).
2. `MEASURE_PACKAGE_CONFUSION`: el texto casa con `item_package_dimensions` pero no con `item_dimensions` (se le ha puesto al producto la medida del paquete).
3. `MEASURE_UNIT_CONVERSION`: el cociente texto/atributo ≈ 2,54 o ≈ 0,394 (error de conversión cm↔pulgadas).
4. `MEASURE_ONLY_ATTRIBUTE` (P2): hay medidas estructuradas pero ningún texto (ni `size`) menciona medida alguna.

### 4.3 Completitud e higiene
1. `ISSUE_ERROR` / `ISSUE_WARNING`: `issues[]` de Amazon (detalle `código: mensaje`).
2. `NO_BULLETS`, `FEW_BULLETS` (<3), `NO_DESCRIPTION`, `SHORT_DESCRIPTION` (<150 caracteres), `NO_MAIN_IMAGE`.
3. `TITLE_TOO_LONG` (DE >75 caracteres; resto >200 bytes), `SKU_IN_TITLE`, `TITLE_ALL_CAPS`, artefactos de IA/markdown en textos (`Gemini ha dicho`, `**`). Para `TITLE_TOO_LONG` el hallazgo trae `propuesta` (`proposeTitle`): título nuevo conforme (≤75 caracteres en DE, ≤200 bytes en el resto) sin SKU, en sentence case si venía en mayúsculas y **conservando medidas y números**; si no hay highlight (`title_differentiation`, ≤125, 1 por marketplace), la propuesta lo crea desde lo retirado del título o el primer bullet — nunca con claims de eficacia (Amazon los rechaza, error 99300 en el piloto real). Sin propuesta posible (p. ej. título con términos prohibidos), el hallazgo queda manual.
4. Términos prohibidos: «Sagrada Madre» en cualquier marketplace/campo; claims curativos en FR (`pouvoir de guérison`, `guérison énergétique/spirituelle`, `guérisseur`, `curatif`, `propriétés curatives`, `guérir`) → `BANNED_TERM` (P0).

### 4.4 Severidad
- **P0**: `BANNED_TERM`, `ISSUE_ERROR`, `LANG_IDENTICAL_ES` en listing comprable.
- **P1**: `LANG_MISMATCH`, `MEASURE_MISMATCH`, `MEASURE_PACKAGE_CONFUSION`, `MEASURE_UNIT_CONVERSION`, `NO_BULLETS`, `NO_DESCRIPTION`, `NO_MAIN_IMAGE`.
- **P2**: el resto (finos, tags, higiene, `MEASURE_ONLY_ATTRIBUTE`).

## 5. Estado, diff y avisos

1. Estado por SKU×país (hash del contenido + códigos) en `snapshots`: clave meta `alerts:listing-quality:state:meta` y trozos `:NNNN` (1.000 entradas/trozo). Lo que no estaba ayer y está hoy es **nuevo**; lo que estaba y ya no está es **resuelto**. Sin estado previo, todo cuenta como nuevo (primera corrida = informe base).
2. Informe `alerts:listing-quality:last-run`: `{at, parcial, países, revisados, totales{severidad,código,país}, nuevos, resueltos, items}` con los 2.000 hallazgos prioritarios; completos en trozos `alerts:listing-quality:findings:meta` + `:NNNN` (500/trozo). Si una corrida se corta, checkpoints por país y `parcial:true`; jamás publicar un cero falso.
3. Email (Gmail SMTP, secretos existentes) **solo si hay P0/P1 nuevos**: asunto con conteos, tabla con los 100 nuevos prioritarios. Sin secretos de Gmail, el informe queda en Supabase y log.
4. Ignorados: `listing_quality_ignore.txt` en la raíz (`SKU;PAÍS|*;MOTIVO`, reusando `parseIgnoreRules`/`isIgnored` de `fba-watch.ts`): salen del email, quedan en el informe como `ignorados`.

## 6. Variables

| Variable | Defecto | Uso |
|---|---|---|
| `QUALITY_COUNTRIES` | `ES,DE,FR,IT` | Marketplaces a barrer (ES primero siempre que esté) |
| `MAX_SKUS_PER_COUNTRY` | sin límite | Pilotos |
| `SKUS` | — | Lista explícita de SKU (piloto contra datasets conocidos) |
| `ALERT_EMAIL_TO`, `GMAIL_USER`, `GMAIL_APP_PASSWORD` | — | Email de novedades (mismos que el Vigilante FBA) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | — | Persistencia (sin ellas: solo consola + resumen local) |

## 7. Seguridad y coste

Lectura pura de SP-API (sin `*_APPLY` porque no hay escritura que gobernar). Una corrida completa son ~2.748 llamadas (13,7k SKU × 4 marketplaces ÷ 20 por llamada): ≈9 min de suelo de cuota a 5/s, realista 15–35 min. Sin claves nuevas en fase 1. Los textos de listings no salen de la cuenta salvo el resumen por email.

## 8. Fase 2: arreglos aprobados desde el panel (implementada, apagada por defecto)

Responder al email de novedades **no** dispara nada (el buzón solo envía). El circuito es:

1. El usuario aprueba un arreglo en el panel (`/dashboard/listing-quality` → «Aprobar arreglo»): se escribe `rules:quality-fix:<sku>:<pais>:<codigo>` = `{status:"approved"}` en Supabase (auth del panel). «Quitar» pone `cancelled`. Solo se ofrecen arreglos automáticos para `LANG_*`, huecos (`NO_BULLETS`, `FEW_BULLETS`, `NO_DESCRIPTION`, `SHORT_DESCRIPTION`) y `TITLE_TOO_LONG` cuando hay propuesta (el panel la muestra antes de aprobar); medidas, términos prohibidos e issues quedan como manuales/otros agentes. Al aplicar un título propuesto, si el highlight (`title_differentiation`) falta se crea (≤125 caracteres, sin repetir lo del título) y si está en español se traduce; si Amazon lo rechaza en preview (99300), se reintenta solo el título. El panel ofrece además «Aprobar todo»: aprueba en lote los arreglos automáticos visibles con los filtros activos (endpoint masivo con la misma validación en servidor).
2. `listing:quality:fix` (`backend/scripts/apply-quality-fixes.ts`) toma los `approved`, traduce desde ES con `lib/translate.ts` (caché persistente; GTX + MyMemory con `de=` vía `GMAIL_USER`), exige **invarianza numérica** y idioma destino correcto en el resultado, y parchea solo los campos necesarios conservando las entradas de otros marketplaces. Antes de escribir siempre hay `VALIDATION_PREVIEW`; sin `QUALITY_FIX_APPLY=1` la corrida es preview y no consume aprobaciones ni escribe.
3. Topes: `MAX_FIXES` por corrida (def. 25 grupos SKU×país). Si el cupo gratuito se agota, el breaker para la corrida y lo restante queda `approved` para el siguiente bloque.
4. Activación: despacho manual del workflow (`mode=fix`, `apply=si`) o variable de repo `QUALITY_FIX_MODE=approved` para que la corrida programada aplique tras detectar. Sin ninguna de las dos, la fase 2 no toca Amazon. Informe por corrida: `alerts:listing-quality:fix-last-run`.
5. Verificación: el detector diario vuelve a evaluar; el hallazgo solo desaparece del panel si Amazon aplicó de verdad el cambio.

Sigue fuera de alcance: diff contra el esquema del Product Type (v2; la fase 1 cubre los `issues` de Amazon), BE/PL/NL, ventas/ads en la priorización y OCR de imágenes. La calibración del reset GTX (runbook de contenido §8) sigue pendiente y se afina con las primeras corridas reales de arreglos.

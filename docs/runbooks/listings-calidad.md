# Runbook: agente diario de calidad de listings

Agente que cada día ~10:00 Madrid barre ES/DE/FR/IT buscando listings incompletos, en idioma equivocado o con medidas contradictorias (fase 1: detección solo lectura; fase 2: arreglos aprobados desde el panel, apagados por defecto — ver abajo). Especificación: `specs/listings/quality.spec.md`. Scripts: `backend/scripts/watch-listing-quality.ts` (`npm run listing:quality`) y `backend/scripts/apply-quality-fixes.ts` (`npm run listing:quality:fix`). Workflow: `.github/workflows/watch-listing-quality.yml`.

## Qué hace cada corrida

1. Universo: SKU `Active` de `catalogo_completo.csv` (restaurado de la caché del workflow nocturno; si falta, se regenera).
2. Barrido por lotes de 20 SKU con `includedData=summaries,attributes,issues` (ES primero: sus textos son la referencia de copia sin traducir).
3. Evalúa cada SKU×país con `lib/listing-quality.ts`: idioma (idéntico a ES / clasificador por stopwords / `language_tag`), medidas (texto vs atributos, confusión paquete/producto, conversión cm↔pulgadas), completitud, higiene de título, términos prohibidos e `issues` de Amazon.
4. Diff contra el estado guardado en Supabase: email (Gmail) **solo con novedades P0/P1**; el informe completo queda en `alerts:listing-quality:last-run` y el panel `/dashboard/listing-quality`.

Claves en Supabase `snapshots`:

| Clave | Contenido |
|---|---|
| `alerts:listing-quality:last-run` | Informe: totales por código/país/severidad, nuevos, resueltos, top 2.000 hallazgos |
| `alerts:listing-quality:findings:meta` + `:NNNN` | Todos los hallazgos (500/trozo) |
| `alerts:listing-quality:state:meta` + `:NNNN` | Hash + códigos por SKU×país para el diff entre días (1.000/trozo) |

## Piloto (validación previa a la activación, 2026-12-26)

- Muestra CONFIRMADO de la auditoría de idiomas 2026-12-11 (20 SKU DE «título idéntico al de ES»): **19/19 siguen rotos detectados** como `LANG_IDENTICAL_ES`. El restante (`14006VCI`) ya está traducido al alemán en vivo: no-detección correcta.
- Muestra aleatoria 120 SKU ES+DE: 665 hallazgos brutos antes de corregir dos falsos positivos del propio detector (imagen principal mal leída — el localizador trae `media_location` directo — e `issues` duplicados por la API). Corregidos y reexecutados: 0 falsos `NO_MAIN_IMAGE`, 0 duplicados (tests en `lib/listing-quality.test.ts`, 16/16).
- Hallazgo colateral: la refactorización de origin de `searchListingsItems` había eliminado los parámetros `identifiers`/`pageSize`, rompiendo en silencio el modo `ids` de `audit-listing-content.ts` (devolvía la primera página del catálogo). Restaurados en el endpoint al activar este agente.

## Ignorar casos

`listing_quality_ignore.txt` (raíz): `SKU;PAÍS|*;MOTIVO` (código o texto del detalle). Salen del email; quedan contados como `ignorados` en el informe.

## Operación

- Piloto manual acotado: `MAX_SKUS_PER_COUNTRY=150 QUALITY_COUNTRIES=DE,FR npm run listing:quality` (o botón del workflow con `max_skus`).
- Solo informar sin email: quitar `GMAIL_*` del entorno deja el informe en Supabase.
- Cortes: si una corrida se corta, hay checkpoint por país y el informe se marca `parcial:true`.

## Fase 2: arreglos aprobados (implementada, apagada por defecto)

**Responder al email no dispara nada.** Para que el agente arregle algo:

1. En el panel `/dashboard/listing-quality`, pulsa **«Aprobar arreglo»** en los hallazgos de idioma/huecos que quieras corregir (queda `status=approved` en Supabase, clave `rules:quality-fix:<sku>:<pais>:<codigo>`). «Quitar» lo cancela. Medidas, términos prohibidos e issues no tienen botón: son manuales u otros agentes. El botón **«Aprobar todo (n)»** aprueba de una vez todos los arreglos automáticos visibles con los filtros activos (confirma antes; el servidor revalida que solo entran códigos auto-aprobables).
2. Lanza la aplicación de una de estas dos formas:
   - **Manual puntual:** GitHub Actions → *Agente calidad listings* → *Run workflow* con `mode=fix`, `apply=si` y `max_fixes` (con `apply=no` es preview: traduce y valida sin escribir).
   - **Automática diaria:** activa la variable de repo `QUALITY_FIX_MODE=approved` (opcional `QUALITY_MAX_FIXES`); la corrida programada de las 10:00 aplicará lo aprobado tras detectar, con tope diario.
3. Protección: preview siempre antes de escribir, invarianza numérica (si la traducción cambia un número, ese campo se descarta), control de idioma destino, tope por corrida y parada limpia si el cupo gratuito se agota (lo pendiente queda aprobado para el siguiente bloque). Cada clave pasa a `applied` o `failed:*`; el detector del día siguiente confirma si el hallazgo desapareció de verdad.
4. Informe por corrida: `alerts:listing-quality:fix-last-run`.

Piloto de la fase 2 (2026-12-26, preview local, sin escrituras): 3 SKU DE con título idéntico al ES (`16723SGI`, `21821229DCI`, `22213059DCI`) → traducción DE de título+bullets+descripción con números intactos y `VALIDATION_PREVIEW` aceptada en los tres. Sigue pendiente la calibración del reset GTX (`contenido-listings.md` §8) con la primera corrida real de aplicación.

**Títulos largos (2026-12-26):** el atributo highlight es `title_differentiation` (según el esquema del Product Type: «Artikel-Highlight», máx. 125 caracteres, 1 por marketplace, no repetir lo del título; solo se muestra si el título tiene <75 caracteres en DE). Para `TITLE_TOO_LONG` el panel muestra la propuesta (`proposeTitle`) y el botón de aprobar solo existe con propuesta. Piloto preview real: `10008VC` DE (237 caracteres) → título ≤75 + highlight creado, `VALIDATION_PREVIEW` aceptada; `10007VC` DE (214) → Amazon rechaza en preview (99300, claims ya presentes en el anuncio: el highlight propuesto con «strafft/reduziert dunkle Augenringe» fue el detonante inicial) y no se escribe nada — ese queda manual, como estaba previsto.

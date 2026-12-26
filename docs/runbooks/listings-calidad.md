# Runbook: agente diario de calidad de listings

Agente de **solo lectura** (fase 1) que cada día ~10:00 Madrid barre ES/DE/FR/IT buscando listings incompletos, en idioma equivocado o con medidas contradictorias. Especificación: `specs/listings/quality.spec.md`. Script: `backend/scripts/watch-listing-quality.ts` (`npm run listing:quality`). Workflow: `.github/workflows/watch-listing-quality.yml`.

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

## Fase 2 (pendiente, no activa)

Corrección automática por bloques con el cupo gratuito (`fix-listing-content.ts` + caché/breaker ya implementados): primero títulos sin traducir de los que más venden y huecos de contenido, con calibración previa del reset GTX (`contenido-listings.md` §8) y verificación post-parche releyendo la ficha. Activar solo tras 1–2 semanas de fase 1 sin falsos positivos relevantes. Documentar aquí cada activación.

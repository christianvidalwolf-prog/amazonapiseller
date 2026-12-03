# Coordinación de agentes

Tablero compartido entre Claude, Codex, Gemini y cualquier otro agente o persona que trabaje en este repo.
Reglas en `CLAUDE.md` → "Working in parallel".

1. Antes de empezar, añade una fila en **En curso** (y haz commit de este archivo en tu rama o en `main`).
2. Si otra fila toca los mismos archivos o la misma zona de Amazon, coordina antes (mensaje a la otra sesión o pregunta al usuario).
3. Al terminar (merge hecho o tarea abandonada), mueve la fila a **Terminado** con la fecha.

Zonas sensibles (escriben en Amazon o en producción): precios (`priceBounds`, `fixed_prices.csv`, `sync_prices_stock.py`, `fix_offer_prices.py`), réplica FBA, stock diario, variantes, listings EU, Cdiscount, workflow `sync-snapshots.yml`, tabla `snapshots` de Supabase.

## En curso

| Agente / sesión | Rama · worktree | Tarea | Archivos o zona | Desde |
|---|---|---|---|---|
| Codex | wt/31442sgfba-price | 31442SGFBA a 24,95 € en IT; cambio aceptado por Amazon y pendiente de verificación efectiva | `fixed_prices.csv`, Supabase, precios Amazon | 2026-11-23 |
| Codex (Temu audit) | christianvidalwolf-prog/temu-integration-validation | Cliente Temu + auditoría/correcciones seguras ES; PR #22 abierto y pendiente de integración | `backend/scripts/temu*`, `specs/external-integrations/temu-catalog-audit.spec.md` | 2026-11-22 |
| Claude (amazonapiseller) | wt/precio-3041402dci | 3041402DCI a 18,95 € en DE/FR/IT → `fixed_prices.csv` (precio ya aplicado en Amazon con `sync_prices_stock.py`) | `fixed_prices.csv` | 2026-10-29 |
| opencode | main (sin worktree) | Campaña -20% (25/10 → 31/12/2026) sobre 54 SKUs de stock FBA parado en ES/DE/FR/IT + informe programado del 31/12 | **Precios en Amazon** (`discounted_price` en 209 ofertas, preservando B2B) + Supabase `rules:sales`; `plan_oferta_20_2026.csv` (gitignored), `reporte_oferta_20.py`, LaunchAgent `com.christianvidalwolf.oferta20-reporte` | 2026-10-25 |
| Claude (amazonapiseller) | wt/fba-watch | Vigilante FBA + runbook de listings inactivos (autoaprendizaje) | `watch-inactive-fba`, workflow nuevo | 2026-10-21 |
| Claude (amazonapiseller) | wt/b2b-min-price | Mínimo por encima del precio B2B → FBA suprimidos | `priceBounds`, `enforce-price-bounds` | 2026-10-21 |

## Terminado

| Agente / sesión | Rama | Tarea | Fecha |
|---|---|---|---|
| opencode | wt/precio-3041469dci → main | `3041469DCI` a 13,95 € en ES y regla FBM en el resto: DE 18,95 · FR 19,95 · IT 20,95; B2B 0,95× (13,25/18,00/18,95/19,90) con mín/máx explícitos en ALL y B2B; feed `JSON_LISTINGS_FEED`; fijo en `fixed_prices.csv` + Supabase y overrides del panel borrados | 2026-12-03 |
| opencode | wt/precio-306347clmfba → main | `306347CLMFBA` (FBA) a 28,95 € en ES (26,99 antes); B2B 27,50 y bounds explícitos en ALL y B2B; fijo en `fixed_prices.csv` + Supabase. Ojo: el FBA está sin stock (`DISCOVERABLE`, issue 18448) y el mismo ASIN tiene el FBM `306347CLM` a 28,34 (99 uds), que es el que vende; DE/FR/IT siguen la replicación FBA (26,99/28,99/28,99) y cambiarán a 28,95/30,95/30,95 en la próxima pasada | 2026-12-03 |
| opencode | wt/precio-3041502dci → main | `3041502DCI` a 19,90 € en DE/FR/IT (ES sin cambios, 9,50 €); B2B 18,91 y oferta B2B reenviada con mín/máx explícitos (evitar 19038); feed `JSON_LISTINGS_FEED`; fijo en `fixed_prices.csv` + Supabase y overrides del panel borrados | 2026-12-02 |
| opencode | wt/precio-304118clm → main | `304118CLM` a 9,50 € en ES y regla FBM en el resto: DE 14,50 · FR 15,50 · IT 16,50; B2B 0,95× y **máximos subidos** (los anteriores, 8,70/13,70/14,70/15,70, quedaban por debajo del precio nuevo); feed `JSON_LISTINGS_FEED`; fijo en `fixed_prices.csv` + Supabase y overrides del panel borrados. Al subir el precio saltó **19038** porque el B2B conservaba max 8,70 (< our_price 9,03): reenviada la oferta B2B completa y listing `BUYABLE` | 2026-12-02 |
| opencode | wt/precio-308995dci-it → main | `308995DCI` IT a 25,95 € (antes 23,95): feed + centinela al importe nuevo, fijo en `fixed_prices.csv` + Supabase (523 pares, sin perder claves de Supabase). **La oferta sigue vendiéndose a 23,95 pese a `our_price` 25,95** en FR/IT: el índice devuelve 23,95 y en Amazon la ficha también; el PATCH `merge` con `automated_pricing_merchandising_rule_plan: null` ya limpió el atributo en DE/FR/IT, pero la automatización sigue mandando → hay que quitar el SKU en Seller Central | 2026-12-02 |
| opencode | wt/precio-308995dci-fr → main | `308995DCI` FR vuelve a 25,95 € (estaba a 23,95) y queda fijo en `fixed_prices.csv` + Supabase. Causa: el 25,95 solo estaba en Supabase (el CSV decía 23,95 desde 648fc3d) → el feed del 30-nov aplicó 23,95; además la oferta DE/FR/IT tiene una regla de **Automatización de precios** de Amazon (`32c06a97-3c74-4db0-a5a2-614b1fd53206`) que repreciaba FR a 23,95; **regla desasociada por API** en DE/FR/IT (`PATCH op=merge` con `automated_pricing_merchandising_rule_plan: null`) | 2026-12-02 |
| opencode | wt/precio-40071mdfba → main | `40071MDFBA` (FBA) a 16,95 € en ES/DE y 18,95 € en FR/IT (regla FBA: DE = ES, FR/IT = ES + 2); B2B 0,95× y mínimos/máximos explícitos; feed `JSON_LISTINGS_FEED` con centinela al importe nuevo; fijo en `fixed_prices.csv` + Supabase y overrides del panel borrados. Ojo: el ASIN B074PCMGRD tiene también el FBM `40071MD` a ES 13,60 (86 uds) y el FBA no tiene stock, así que la oferta FBA no es comprable | 2026-12-02 |
| opencode | wt/precio-39204sgi → main | `39204SGI` a 27,95 € en DE/FR/IT (ES sin cambios, 15,50 €); B2B 26,55 y límites intactos; feed `JSON_LISTINGS_FEED` con centinela al importe nuevo; fijo en `fixed_prices.csv` + Supabase y overrides del panel borrados | 2026-12-01 |
| opencode | wt/precio-37710sgri → main | `37710SGRI` a 24,95 € en DE/FR/IT (ES sin cambios, 12,00 €); B2B 23,70 y límites intactos; feed `JSON_LISTINGS_FEED` con centinela al importe nuevo; fijo en `fixed_prices.csv` + Supabase y overrides del panel borrados | 2026-12-01 |
| opencode | wt/precio-3041466dci → main | `3041466DCI` a 16,95 € en ES y regla FBM en el resto: DE 21,95 · FR 22,95 · IT 23,95; B2B 0,95× y mínimos/máximos recalculados; `discounted_price` centinela reenviado al importe nuevo por feed (el PATCH lo dejaba en el precio viejo); fijo en `fixed_prices.csv` + Supabase y overrides del panel borrados | 2026-12-01 |
| opencode | wt/precio-7988vc → main | `7988VC` a 21,95 € en DE/FR/IT (ES sin cambios); B2B 20,85 y límites recalculados; fijo en `fixed_prices.csv` (publicado en Supabase) y overrides del panel borrados. Ojo: el `discounted_price` centinela caducado seguía fijando el precio de venta, así que se reenvió al importe nuevo. Además se subió el SKU duplicado del mismo ASIN `7988VC0` (99 uds, DE/FR/IT) a 21,95 € y se le quitó la oferta de 12,83 € (DE), que se llevaba la Buy Box | 2026-12-01 |
| Claude (ads-fase1) | wt/ads-fase1 → main | Ads fase 1: aislamiento de exactas (ES 58, DE 12 negativas), poda de `substitutes`, MARCA pausadas, objetivo ACoS por SKU, motor de cobertura (activo desde 2026-12-09) | 2026-11-25 |
| Codex | wt/291163dci-price (PR #28) | 291163DCI fijado a 34,95 € en ES; precio verificado en la API de precios Amazon, override manual eliminado y reglas publicadas en Supabase y `fixed_prices.csv` | 2026-11-23 |
| Codex | wt/3041459dci-price | 3041459DCI fijado a 18,95 € en DE/FR/IT; precios verificados en Amazon y reglas publicadas en Supabase y `fixed_prices.csv` | 2026-11-23 |
| Codex | wt/308995dci-price (PR #25) | 308995DCI fijado a 23,95 € en FR/IT/DE; aplicado en Amazon, publicado en Supabase y consolidado en `fixed_prices.csv` | 2026-11-23 |
| Codex | wt/codex-stock-price-guard | Añadida guardia `check-fixed` al flujo local de las 9:00; comprobada sintaxis de shell y coincidencia CSV/Supabase (490 pares) | 2026-11-23 |
| Codex | wt/codex-price-reconcile-20261123 | Consolidado en `fixed_prices.csv` los 490 pares de Supabase; guardia `check-fixed` detiene el workflow si detecta CSV desactualizado; regla de integración a main documentada | 2026-11-23 |
| opencode | wt/precios-sgi-fr-it-de | `41284SGI` a 32,95 € y `36984SGI` a 19,95 € en DE/FR/IT (ES sin cambios); B2B y límites recalculados; precios fijos en `fixed_prices.csv` y Supabase | 2026-11-07 |
| opencode | wt/precio-284877dci | `2847877DCI` a 13,95 € en ES (antes 11,99) y regla FBM en DE 18,95 / FR 19,95 / IT 20,95; B2B y límites recalculados; precio fijo en `fixed_prices.csv` y en Supabase | 2026-11-07 |
| opencode | wt/variantes-reloj-40273 | `40273SGI` (B0HKDVTFB5, reloj 60 cm blanco) añadido a la familia `relojpared60cm` en ES/DE/FR/IT (tema COLOR) + herramientas `variantes:inspect` / `variantes:attach` | 2026-11-07 |
| opencode | wt/agentes-inactivos (PR #16, mergeado) | Equipo de agentes de listings inactivos: escaneo diario multi-país, triaje, corrector automático con topes, verificador y workflow nuevo | 2026-11-05 |
| Claude (ads-optimizer) | wt/ads-optimizer (mergeada en main 101ef98) | Llevar a main lo que el agente diario de Ads ya ejecuta (optimizador de OpenCode + piloto SQP) y correr el agente desde un checkout limpio de main. Agente diario (launchd adsdaily) corre ya desde el runner `…-runner` vía `scripts/run-from-main.sh` | 2026-11-03 |
| Claude (ads-reyes) | wt/ads-reyes | Campañas Ads temporada Carta Reyes Magos B0HKPFHF6F ES (PF \| ES \| SP-3041311 \| Auto/Exact/Phrase/Marca/ASIN, 8 €/día, fin 2026-12-28) creadas y activadas; `ads:launch` admite campaña ASIN/categoría y `endDate` | 2026-11-03 |
| Claude (harvest-self-target) | wt/harvest-self-target | Ads Proceso 3: no proponer cosecha/negativa de un ASIN que ya viene de su propio objetivo de producto (caso ES-e92bb5); `BID_DOWN` de objetivos de producto | 2026-11-03 |
| Claude (ads-40973) | wt/ads-40973 | Lanzamiento Ads Bingo 40973 desde seed (`ads:launch`, espec §13); campañas SP-40973 y FBA Sellers FR/IT renombradas con prefijo PF para el agente diario | 2026-11-01 |
| Claude (amazonapiseller) | wt/bloqueo-skus | SKU bloqueados (`blocked_skus.txt`): 24350SG, 24348SG, 24342SG, 3360VC borrados y a stock 0 para siempre | 2026-10-26 |
| Claude (amazonapiseller) | wt/variantes-maquinas | Familia de variantes: figuras decorativas vintage (195 modelos, ES/DE/FR/IT) | 2026-10-25 |
| Claude (amazonapiseller) | wt/title-fixes | Limpieza de títulos: SKU en título, >200 bytes, cortados, ALL-CAPS, duplicados (Listings API PATCH) | 2026-10-23 |
| Claude (amazonapiseller) | wt/manual-prices | Precios cambiados en el panel → permanentes | 2026-10-12 |
| Claude (amazonapiseller) | wt/price-overrides | Precios fijos y ofertas → Supabase → feed diario de stock | 2026-10-12 |
| Claude (amazonapiseller) | wt/sale-price | Script `set_sale_price.py` (ofertas con `discounted_price`) | 2026-10-12 |
| Claude (amazonapiseller-fc) | chore/worktree-tooling | Script `scripts/new-worktree.sh` y este tablero | 2026-10-11 |
| opencode | main (sin worktree) | Inventario FBA: productos con stock y 0 ventas en 90 días (26/07–25/10/2026) | 2026-10-25 |
| opencode | main (sin worktree) | Fase 1 San Pancracio (40231SGI/40666SGI/40668SGI): 9 PATCH listings DE/FR/IT ACCEPTED (5 bullets + desc + kw localizados; arregla contenido ES en FR/IT). Pendiente: títulos FR/IT (no PATCH-eables), imágenes (falta usuario), FBA 14 cm, Ads 401 | 2026-10-25 |

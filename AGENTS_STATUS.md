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
| opencode | main (sin worktree) | 14388VCI a 19,90 en IT/FR/DE (ES queda a 10,00): `price:set` + `price:feed` + `fixed_prices.csv` publicado en Supabase | **Precios en Amazon** (DE/FR/IT), `fixed_prices.csv`, scripts `set-price.ts` / `set-offer-feed.ts` | 2026-11-10 |
| opencode | main (sin worktree) | Auditoría en vivo de listings ES (`listing:audit`): 11.512/12.508 comprables, 811 sin stock, 185 con error | `backend/scripts/audit-active.ts`, `specs/listings/audit.spec.md` | 2026-11-09 |
| opencode | main (sin worktree) | Variantes paragüeros: 17 hijos añadidos al padre `paragueros` en ES/DE/FR/IT (17/17/17/16) + herramientas `listing:variations` / `listing:attach` | **Listings en Amazon** (parent/child), `backend/scripts/attach-variations.ts`, `inspect-variations.ts`, `specs/listings` | 2026-11-09 |
| opencode | main (sin worktree) | Escáner de terceros en listings propios (`scan:other-sellers`, solo lectura): CSV/JSON de ASIN ES con otros vendedores | `backend/scripts/scan-other-sellers.ts`, `productPricing.ts` (+`getItemOffersBatch`), `rateLimiter.ts`, `specs/pricing` | 2026-11-05 |
| Claude (amazonapiseller) | wt/precio-3041402dci | 3041402DCI a 18,95 € en DE/FR/IT → `fixed_prices.csv` (precio ya aplicado en Amazon con `sync_prices_stock.py`) | `fixed_prices.csv` | 2026-10-29 |
| opencode | main (sin worktree) | Campaña -20% (25/10 → 31/12/2026) sobre 54 SKUs de stock FBA parado en ES/DE/FR/IT + informe programado del 31/12 | **Precios en Amazon** (`discounted_price` en 209 ofertas, preservando B2B) + Supabase `rules:sales`; `plan_oferta_20_2026.csv` (gitignored), `reporte_oferta_20.py`, LaunchAgent `com.christianvidalwolf.oferta20-reporte` | 2026-10-25 |
| Claude (amazonapiseller) | wt/fba-watch | Vigilante FBA + runbook de listings inactivos (autoaprendizaje) | `watch-inactive-fba`, workflow nuevo | 2026-10-21 |
| Claude (amazonapiseller) | wt/b2b-min-price | Mínimo por encima del precio B2B → FBA suprimidos | `priceBounds`, `enforce-price-bounds` | 2026-10-21 |

## Terminado

| Agente / sesión | Rama | Tarea | Fecha |
|---|---|---|---|
| opencode | main (sin worktree) | Alta de la versión FBA de 2597678CLM (`listing:fba`): SKU `2597678CLMFBA` creado en ES a 17,50 €, DE 17,50 €, FR/IT 19,50 € (regla ES/DE = ES, FR/IT = ES+2), DISCOVERABLE sin stock FBA; precios registrados en `fixed_prices.csv` y publicados en Supabase | 2026-12-05 |
| opencode (5 subagentes) | main (sin worktree) | Análisis Navidad/Reyes ES + plan de Ads 9-nov→16-dic: catálogo (1.717 ASIN), estacionalidad 2025/2026, keywords, estado de Ads y plan en `docs/planes/navidad-2026/`. Solo lectura, nada aplicado en Amazon | 2026-11-08 |
| opencode | main (sin worktree) | Auditoría en vivo (solo lectura) de la reactivación de 19 SKU top-2025: 19/19 publicados, 4 comprables, 13 sin stock, 1 bloqueado por 100390. Resultado en `docs/planes/navidad-2026/07-reactivacion-resultado.md` | 2026-11-08 |
| opencode | main (sin worktree) | Opción C Navidad: 19 ASIN `BUYABLE` verificados y **6 campañas NAV creadas en Amazon Ads ES** (71/71 operaciones, 20,50 €/día); **ola 1 (AUTO + EXACTA Reyes, 10 €/día) activada el 8-nov**, resto en pausa. Reposición: 246 uds núcleo. En `docs/planes/navidad-2026/08-*` | 2026-11-08 |
| opencode | main (sin worktree) | Auditoría read-only `audit:fba-no-ads` + plan de Ads para los ASIN con stock FBA sin campaña activa (ES: 45 SKU en 2 AUTO de aprendizaje, 6 €/día; 128/137/150/145 huérfanos por país). Scripts `audit-fba-no-ads.ts` y `ads-plan-fba-no-ads.ts`, plan en `docs/planes/ads-plan-fba-sin-ads-ES-2026-11-01.md` | 2026-11-01 |
| opencode | main (sin worktree) | Contenido de listings en 8 mercados: auditoría (117 939 activos) + 8 853 descripciones ES + 21 736 fichas con plantilla, todo verificado (0 huecos). ES del 49,3 % al 0,3 % de huecos. **Pendiente y bloqueado:** traducir 51 508 fichas a DE/FR/IT/BE/PL/NL (el traductor gratuito se agota a las ~2 000 fichas; hace falta clave de API) | 2026-10-30 |
| Claude (amazonapiseller) | wt/bloqueo-skus | SKU bloqueados (`blocked_skus.txt`): 24350SG, 24348SG, 24342SG, 3360VC borrados y a stock 0 para siempre | 2026-10-26 |
| Claude (amazonapiseller) | wt/variantes-maquinas | Familia de variantes: figuras decorativas vintage (195 modelos, ES/DE/FR/IT) | 2026-10-25 |
| Claude (amazonapiseller) | wt/title-fixes | Limpieza de títulos: SKU en título, >200 bytes, cortados, ALL-CAPS, duplicados (Listings API PATCH) | 2026-10-23 |
| Claude (amazonapiseller) | wt/manual-prices | Precios cambiados en el panel → permanentes | 2026-10-12 |
| Claude (amazonapiseller) | wt/price-overrides | Precios fijos y ofertas → Supabase → feed diario de stock | 2026-10-12 |
| Claude (amazonapiseller) | wt/sale-price | Script `set_sale_price.py` (ofertas con `discounted_price`) | 2026-10-12 |
| Claude (amazonapiseller-fc) | chore/worktree-tooling | Script `scripts/new-worktree.sh` y este tablero | 2026-10-11 |
| opencode | main (sin worktree) | Inventario FBA: productos con stock y 0 ventas en 90 días (26/07–25/10/2026) | 2026-10-25 |
| opencode | main (sin worktree) | Fase 1 San Pancracio (40231SGI/40666SGI/40668SGI): 9 PATCH listings DE/FR/IT ACCEPTED (5 bullets + desc + kw localizados; arregla contenido ES en FR/IT). Pendiente: títulos FR/IT (no PATCH-eables), imágenes (falta usuario), FBA 14 cm, Ads 401 | 2026-10-25 |

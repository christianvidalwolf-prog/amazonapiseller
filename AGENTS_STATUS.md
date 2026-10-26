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
| Claude (amazonapiseller) | main (directo) | Auditoría fichas Cdiscount con contenido en español → corrección al francés | API Cdiscount (GET /products read-only) + script nuevo `audit_cdiscount_spanish.py` | 2026-10-26 |
| Claude (amazonapiseller) | main (directo) | Auditoría fichas Cdiscount en español → corrección FR | cdiscount API read-only + push_all_product_sheets.py | 2026-10-26 |
| OpenCode (GLM) | wt/fix-variantes-duplicados | Fix duplicados color_name+size_name (8801) familias variantes DCI ES (~104 SKUs invisibles: Navideña 90 + Bandeja 14), después réplica IT/DE | Listings API ES/IT/DE — PATCH hijos PARENT-DECORACIÓN-DECORACIÓN_NAVIDEÑA y PARENT-DECORACIÓN-DECORACIÓN_BANDEJA | 2026-10-26 |

## Terminado

| Agente / sesión | Rama | Tarea | Fecha |
|---|---|---|---|
| OpenCode (GLM) | feat/ads-process-0-data-quality | Agente diario optimizador de presupuesto (`ads:optimizer` + espec §12) — mueve presupuesto a campañas ACoS≤20% | 2026-10-26 |
| OpenCode (GLM) | main (directo) | Escalado ES a tope 42 €/día: BINGO 27,5 €/día + pujas +20% en ganadores; recortes ACoS>25%; SP-40973 en pausa (`scale-es-winners.ts`) | 2026-10-26 |
| OpenCode (GLM) | main (directo) | Campañas Ads Bingo B0FX2ZVG3F creadas y activadas (PF \| ES \| BINGO: EXACTA 8€, AUTO 4€, ASIN 2€ — SKU FBM 40973MD) | 2026-10-26 |
| Claude (amazonapiseller) | wt/manual-prices | Precios cambiados en el panel → permanentes | 2026-10-12 |
| Claude (amazonapiseller) | wt/price-overrides | Precios fijos y ofertas → Supabase → feed diario de stock | 2026-10-12 |
| Claude (amazonapiseller) | wt/sale-price | Script `set_sale_price.py` (ofertas con `discounted_price`) | 2026-10-12 |
| Claude (amazonapiseller-fc) | chore/worktree-tooling | Script `scripts/new-worktree.sh` y este tablero | 2026-10-11 |

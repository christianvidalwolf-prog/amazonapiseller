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
| OpenCode (GLM) | main (directo) | Auditoría fichas Cdiscount en español → corrección FR | cdiscount API read-only + push_all_product_sheets.py | 2026-10-26 |
| OpenCode (GLM) | main (uno-off) | Oferta FBA 30925MDFBA (B0FX3389S5, PT HOME, ES 53€) creada en DE 53€ / FR 55€ / IT 55€ (regla réplica DE=ES, FR/IT=ES+2) y verificada, canal AMAZON_EU. Precio seguirá al de ES cuando el CSV del catálogo lo incluya como SKU nuevo. ES está DISCOVERABLE sin stock FBA ahora mismo — ofertas quedan listas para cuando entre stock | 2026-10-27 |

## Terminado

| Agente / sesión | Rama | Tarea | Fecha |
|---|---|---|---|
| Codex | wt/compliance-minerals · worktree | Limpiados textos de 996 listings FR con afirmaciones de sanación y 4 listings ES con «Sagrada Madre»; 17 SKU bloqueados por errores de catálogo/validación. Reglas futuras añadidas a `AGENTS.md` y memoria persistente. | 2026-11-23 |
| OpenCode (GLM) | wt/fix-report-fba-eu (mergeada en main 73b07e6) | Report FBA stranded EU: creadas ofertas/fichas 17549SGFBA+22092SGFBA IT, 28582RGSGFBA+24465SG DE, shipping_group 30052MDFBA FR, brand/title/GPSR 6047SGFBA FR (`fix_report_fba_eu.py`). Manuales: 18146 marca "Vidal Regalos" IT/FR (Brand Registry EU/caso), 13013 24465SG DE, 19098 GTIN 7752VCFBA, 19084 1297VCFBA IT, dims paquete 2776439CLMFBA IT, EPR alemán 100632 (cuenta), FBA placement 2776653CLMFBA FR, ASIN muerto 14807VCFBA | 2026-10-27 |
| OpenCode (GLM) | wt/fix-variantes-duplicados (mergeada en main 4f5f8dd) | Fix 8801 duplicados color/size familias DCI ES: 105 SKUs reparcheados (91 Navideña + 14 Bandeja), widget verificado en B0HKGZHTS8 (125 var) y B0HLDRM8VB (45 var); 5 lápices bloqueados por catálogo UE (Seller Support). Réplica IT/DE con `eu_run_dci.py`: IT 118/118 padres con ASIN (973/1000 hijos), DE 134/136 (2 en revisión Amazon), 2033/2084 hijos vinculados. Pendiente: FR | 2026-10-26 |
| OpenCode (GLM) | main (uno-off) | 300431CLM (B09X897P46) agrupado en familia espejospared (B0BVZFJR91) como hijo COLOR "Rectangular Dorado 84 cm" — padre 28 hijos, 8801 limpiado | 2026-10-26 |
| OpenCode (GLM) | main (uno-off) | Réplica EU de la variación 300431CLM en familia espejospared: DE "Rechteckig Gold 84 cm" (31 hijos, B0BW15NS1V), FR "Rectangulaire Doré 84 cm" (30 hijos, B0CX9MG4N8), IT "Rettangolare Dorato 84 cm" (31 hijos, B0CWPVFYJ6) — vía eu_sp.py (IDs FR/IT del repo, los oficiales dan 403 con este token) | 2026-10-26 |
| OpenCode (GLM) | feat/ads-process-0-data-quality | Agente diario optimizador de presupuesto (`ads:optimizer` + espec §12) — mueve presupuesto a campañas ACoS≤20% | 2026-10-26 |
| OpenCode (GLM) | main (directo) | Escalado ES a tope 42 €/día: BINGO 27,5 €/día + pujas +20% en ganadores; recortes ACoS>25%; SP-40973 en pausa (`scale-es-winners.ts`) | 2026-10-26 |
| OpenCode (GLM) | main (directo) | Campañas Ads Bingo B0FX2ZVG3F creadas y activadas (PF \| ES \| BINGO: EXACTA 8€, AUTO 4€, ASIN 2€ — SKU FBM 40973MD) | 2026-10-26 |
| Claude (amazonapiseller) | wt/manual-prices | Precios cambiados en el panel → permanentes | 2026-10-12 |
| Claude (amazonapiseller) | wt/price-overrides | Precios fijos y ofertas → Supabase → feed diario de stock | 2026-10-12 |
| Claude (amazonapiseller) | wt/sale-price | Script `set_sale_price.py` (ofertas con `discounted_price`) | 2026-10-12 |
| Claude (amazonapiseller-fc) | chore/worktree-tooling | Script `scripts/new-worktree.sh` y este tablero | 2026-10-11 |

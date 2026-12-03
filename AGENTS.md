# AGENTS.md

Instructions for AI coding agents (Codex, Cursor, Kiro, Junie, OpenClaw, ...). Project details live in `CLAUDE.md` — read it first.

## Autoaprendizaje: runbooks de operaciones con Amazon

Problems with live Amazon listings (inactive/suppressed listings, Amazon issue codes, the daily FBA watcher email) are handled with `docs/runbooks/listings-inactivos.md` (skill `.claude/skills/listings-inactivos`). Since 2026-11-05 the daily cycle is automated by the agent team in `backend/scripts/agents/inactive-listings.ts` (`npm run agents:inactive` = simulation, `npm run agents:inactive:apply` = with caps; workflow `agents-inactive-listings.yml`, spec `specs/inventory/inactive-listings-agents.spec.md`). Read the runbook before acting; after resolving a case, add a row to its case log, add any new issue code to its table **and** to the triage in `backend/src/lib/inactive-case.ts` (with a test), and automate a fix that has been repeated by hand. Reusable tools: `npm run listing:status -- <SKU>`, templates in `backend/scripts/ops/`. Commit the runbook together with the code.

## Regla obligatoria: precios fijos deben llegar a main

Cada cambio del precio normal debe quedar en `fixed_prices.csv`, publicarse y verificarse en Supabase en la misma tarea. Como los sincronizadores programados vuelven a aplicar `fixed_prices.csv`, **el cambio no está protegido hasta que esa fila esté integrada en `main`**. Integra el CSV junto con el cambio; nunca cierres la tarea diciendo que está resuelta si solo quedó en un worktree o en Supabase. Si la integración no puede completarse, informa claramente que sigue pendiente. El workflow de GitHub y el sincronizador Mac de las 9:00 deben comprobar el CSV contra `rules:fixed-prices` y omitir la actualización de precios cuando no coincidan.

## Working in parallel (worktrees + AGENTS_STATUS.md)

Several agents (Claude sessions, Codex, Gemini) work on this repo at the same time, and `main` is production (Vercel deploys every push; scheduled workflows write to Amazon). To avoid stepping on each other:

- For any non-trivial task, or anything touching prices/Amazon writes, work in your own worktree: `scripts/new-worktree.sh <name>` creates `../amazonapiseller-<name>` on branch `wt/<name>` from `origin/main`, copies the `.env` files, symlinks the root CSVs and `.venv`, and installs deps. Merge back to `main` when done, then `git worktree remove --force <dir>`. For price changes, integration into `main` is required for the price to survive scheduled runs.
- Never commit, stash, revert or reformat changes you did not make. If the main checkout has someone else's uncommitted work, leave it and use a worktree.
- Before starting, add a row to `AGENTS_STATUS.md` (who, branch, task, files/area); check it for overlap first, and move your row to "Terminado" when finished.
- Worktrees isolate code only: Amazon, Supabase, `~/Stock` and Docker are shared, so a script with `*_APPLY=1` hits production from any worktree. Use `PORT=4001` / `npm run dev -- -p 3001` if another dev server is already running.
- Claude sessions on this machine can message each other directly (ListAgents / SendMessage); other agents coordinate through `AGENTS_STATUS.md` and git.

## Code exploration: codebase-memory-mcp (mandatory)

This project is indexed in the `codebase-memory-mcp` knowledge graph. Use its tools **before** grep/find/reading files blindly:

- `search_graph` (name/label/qualified-name patterns) to locate functions, classes, routes.
- `trace_path` (`mode=calls|data_flow|cross_service`) to follow call chains, e.g. frontend page -> `/api/*` route -> service -> `spapi/endpoints/*`.
- `get_code_snippet` for the exact source of a symbol; `get_architecture` for structure; `search_code` for text search.
- If `index_status` reports the project is missing or stale, run `index_repository` on the repo root first.

Plain grep/read is still fine for configs, CSVs and non-code files, and always read a file before editing it.


## Metodología SDD (Spec-Driven Development) Obligatoria

Este proyecto opera bajo **SDD (Spec-Driven Development)**:
1. **La especificación es la única fuente de verdad ()**: Antes de crear o modificar endpoints, modelos de datos, cálculos algorítmicos o integraciones de Amazon SP-API / Ads, la especificación en  DEBE ser leída y actualizada.
2. **Generación automática de tipos ()**: Tras modificar contratos OpenAPI/YAML en , ejecuta  tanto en  como en .
3. **Guardrails y Reglas de Negocio**:
   - : Límites de puja y ACoS/TACoS.
   - : Precios suelo y reglas de Buy Box.
   - : Reglas de stock FBA/FBM y sincronización ERP ().
   - : Umbrales de fuga del Search Funnel.
   - : Cuotas y rate limits de Amazon.
   - : Cumplimiento Amazon DPP y no persistencia de datos PII.
4. **Al crear nuevas funcionalidades**: Añade siempre su especificación en  para que cualquier desarrollador o agente de IA en otro ordenador mantenga la coherencia total del sistema.

## Restricciones de copy para listings Amazon

- En futuras altas y actualizaciones, no incluir «Sagrada Madre» en títulos, bullets ni descripciones: el usuario ha indicado que provoca problemas de copyright.
- En Amazon Francia, no incluir afirmaciones de sanación o curación, como «pouvoir de guérison», «guérison énergétique/spirituelle», «guérisseur», «curatif/curative», «propriétés curatives» o «guérir». Redactar con datos neutrales y verificables del producto y sus usos no médicos.

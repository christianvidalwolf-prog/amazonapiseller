# Navegación del panel

Fuente de verdad: `frontend/components/nav/navConfig.ts` (secciones, orden, etiquetas e iconos).

- **Escritorio (≥1024 px):** menú vertical fijo a la izquierda, con el logo (`frontend/assets/logo-rocking-gifts.png`) y Modo Privacidad arriba; con Modo Privacidad activo el logo se sustituye por el nombre de la app. Las páginas se agrupan en Resultados, Clientes, Marketing, Catálogo, Logística FBA y Cuenta; cada grupo se pliega. El botón superior reduce el menú a solo iconos.
- **Móvil y tableta:** barra superior con botón que abre el mismo menú como cajón. Se cierra al navegar, con Escape o al pulsar fuera.
- La página activa va en negro. Al entrar en una página, su grupo se muestra desplegado.
- El estado (plegado, grupos cerrados) se guarda en `localStorage` (`nav_compact`, `nav_closed_groups`).
- `/login` no muestra menú.
- Página nueva en `app/dashboard/`: añadir su entrada en `navConfig.ts`.
- `/dashboard/sync` solo enseña los controles del worker local (Sincronizar, intervalo) cuando responde el backend Express. En producción muestra el estado de Supabase; mientras carga o si falla, un aviso con Reintentar.
- **Actualizar datos ahora** (`/dashboard/sync`): `POST /api/sync/trigger` lanza el workflow `sync-snapshots.yml` en `main` (mismo trabajo que la ejecución nocturna, reglas de precios incluidas). Responde 409 si ya hay una actualización completa en marcha o en cola. Necesita `GITHUB_SYNC_TOKEN` en Vercel: token fine-grained limitado a este repo con permiso Actions de lectura y escritura. Sin él, el botón sale desactivado.
- `GET /api/sync/status` consulta Supabase por prefijo de módulo; leer la tabla entera se corta en 1000 filas.
- Los informes de texto de Amazon son UTF-8 (`report_text.decode_report`). Las filas antiguas mal leídas se reparan al leer los CSV de ventas (`backend/src/lib/catalogCsv.ts`).

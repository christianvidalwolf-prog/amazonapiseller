# Navegación del panel

Fuente de verdad: `frontend/components/nav/navConfig.ts` (secciones, orden, etiquetas e iconos).

- **Escritorio (≥1024 px):** menú vertical fijo a la izquierda, con nombre de la app, empresa y Modo Privacidad arriba. Las páginas se agrupan en Resultados, Marketing, Catálogo, Logística FBA y Cuenta; cada grupo se pliega. El botón superior reduce el menú a solo iconos.
- **Móvil y tableta:** barra superior con botón que abre el mismo menú como cajón. Se cierra al navegar, con Escape o al pulsar fuera.
- La página activa va en negro. Al entrar en una página, su grupo se muestra desplegado.
- El estado (plegado, grupos cerrados) se guarda en `localStorage` (`nav_compact`, `nav_closed_groups`).
- `/login` no muestra menú.
- Página nueva en `app/dashboard/`: añadir su entrada en `navConfig.ts`.
- `/dashboard/sync` solo enseña los controles del worker local (Sincronizar, intervalo) cuando responde el backend Express. En producción muestra el estado de Supabase; mientras carga o si falla, un aviso con Reintentar.

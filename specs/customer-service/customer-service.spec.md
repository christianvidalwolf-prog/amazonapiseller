# Especificación SDD: Atención al cliente
**Módulo:** `customer-service` · **Versión:** 1.0.0 · **Estado:** fase 1 (mensajes de Amazon por Gmail)

## 1. Alcance
Bandeja única en `/dashboard/customer-service`. Fase 1: leer y responder los mensajes de compradores de Amazon que llegan por correo. Fases siguientes: conversaciones de Cdiscount y devoluciones (2), reembolsos con confirmación humana (3).

Amazon no ofrece API para leer mensajes ni para responder libremente (`docs/estudios/atencion-cliente/investigacion/01-amazon.md`). La vía es el correo: Amazon reenvía cada mensaje desde `<alias>+<caseId>@marketplace.amazon.<país>` y acepta la respuesta enviada a esa dirección desde un correo autorizado en Seller Central.

## 2. Datos
- **Los mensajes no se guardan.** Se leen de Gmail en cada consulta. En memoria del servidor solo hay una caché de cabeceras.
- Tablas propias en `supabase/customer-service.sql`: `cs_users`, `cs_settings`, `cs_cases`, `cs_events`. RLS activado y **sin políticas**: solo entra la clave `service_role`. Prohibido guardar nada de este módulo en `snapshots`, que admite la clave pública.
- `cs_cases` y `cs_events` solo contienen el identificador del caso, el número de pedido, el usuario y la acción. Nunca nombres, textos ni direcciones.
- La ventana de consulta es de 30 días y 500 mensajes; si se supera, la respuesta lleva `truncated: true` y la página lo avisa.

## 3. Acceso
- La contraseña compartida (`APP_PASSWORD`) sigue abriendo el resto del panel, pero no esta sección. Un usuario personal abre ambas cosas.
- Contraseñas con scrypt, mínimo 10 caracteres. Cinco fallos bloquean al usuario 15 minutos.
- La sesión es una cookie firmada (HMAC con `AUTH_SECRET`) de 7 días. Cada petición de esta sección comprueba en `cs_users` que el usuario sigue activo y que `session_version` coincide; desactivar o cambiar la contraseña corta el acceso.
- Roles: `admin` (usuarios, conexión de Gmail, modo de envío) y `agent` (leer, responder, marcar).
- El primer administrador se crea desde la página, solo mientras no exista ningún usuario.

## 4. Conversaciones
- Clave: el UUID que va detrás del `+` en la dirección de Amazon. Une los correos del mismo caso aunque Gmail los separe en varios hilos.
- Solo se aceptan remitentes que cumplan exactamente el patrón de Amazon. Cualquier otro correo del buzón es inaccesible, también los adjuntos.
- Estado: `done` si se marcó después del último mensaje del comprador; `answered` si hay una respuesta posterior en Enviados; `previous` si el último mensaje es anterior a la conexión de Gmail en más de 48 h; en otro caso `pending`.
- **Límite conocido:** lo respondido desde Seller Central no aparece en Gmail. Se cierra con «Marcar como resuelto».
- Plazo mostrado: 24 h desde el último mensaje del comprador.

## 5. Envío
- `send_mode` en `cs_settings`: `off` (inicial), `test` (permite un solo envío y vuelve a `off`) y `on`. Se comprueba en el servidor.
- Siempre lo inicia una persona. El destinatario es la dirección de Amazon del último mensaje; nunca lo elige el navegador.
- `requestId` único en `cs_events`: un doble clic no envía dos veces. Si el comprador escribió mientras tanto, 409 y se recarga.
- Bloquea enlaces externos y correos electrónicos. Avisa de teléfonos y de peticiones de opiniones.

## 6. Borrador
`claude-opus-5-6`, solo al pulsar el botón. Antes de enviar el texto a la API se quitan nombre, correos, teléfonos y número de pedido. El modelo no puede prometer reembolsos, plazos ni datos que no estén en los hechos del pedido. Sin `ANTHROPIC_API_KEY`, el botón aparece desactivado.

## 7. Variables (Vercel)
`AUTH_SECRET` y Supabase (ya existentes), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, opcionales `CS_GMAIL_ADDRESS` (rechaza conectar otra cuenta) y `ANTHROPIC_API_KEY`. Permisos de Google: `gmail.readonly` y `gmail.send`. El token de Gmail se guarda cifrado (AES-256-GCM).

# TikTok Shop — Capacidades de API para automatizar atención al cliente post-venta

**Investigación técnica verificada** · Fecha de cierre de fuentes: **28 de noviembre de 2026**
**Ámbito**: TikTok Shop Partner Center / Open API v2 (TTS). Mercados: **España (ES)**, UE5 (ES/DE/FR/IT/IE), **UK (GB)**, **US**.
**Fuentes primarias** (todas oficiales, leídas directamente del backend de documentación de Partner Center):
`partner.tiktokshop.com/docv2/page/*` (Partner Center Docs v2, workspace 2026), `seller-us.tiktok.com/university` (Seller Academy / Policy Center), `newsroom.tiktok.com`.

> Nota metodológica: el sitio de documentación de Partner Center es una SPA. Las páginas se han obtenido desde su API interna de documentación (`/api/v1/document/detail`), que devuelve el markdown fuente de cada artículo. Por eso las URLs `docv2/page/...` citadas son las URLs públicas reales de cada página.

---

## 0. Resumen ejecutivo de la realidad técnica

> **La conclusión de fondo:** TikTok Shop es el **caso opuesto a Amazon**. **Sí existe una API de mensajería 1:1 con el comprador** (`seller.customer_service`), con webhook de mensaje nuevo, envío de texto/imagen/vídeo/tarjetas, marcado de leído y API de rendimiento de atención. Además, las devoluciones/reembolsos son **plenamente operables por API** (aprobar, rechazar, reembolso sin devolución, reembolso parcial). Lo que **no** existe es API de disputas/arbitraje: eso se gestiona en Seller Center.

| Capacidad | ¿Automatizable por API? | Vía real |
|---|---|---|
| Leer mensajes del comprador | ✅ **Sí** | `GET /customer_service/202309/conversations/{id}/messages` + webhook 14 |
| Responder en el hilo | ✅ **Sí** | `POST /customer_service/202606/conversations/{id}/messages` |
| Enviar imagen | ✅ **Sí** | `POST .../images/upload` → luego mensaje `IMAGE` |
| Enviar vídeo / tarjetas (producto, pedido, logística, RMA, cupón) | ✅ **Sí** | mismo `Send Message` (un tipo por llamada) |
| Adjuntos arbitrarios (PDF, ZIP) | ❌ **No** | Solo imagen/vídeo |
| Plantillas de mensaje para CS | ❌ **No** | No hay endpoint; sí hay "Customer Engagement" (solo US, marketing) |
| Webhook de mensaje nuevo | ✅ **Sí** | evento 14 (`NEW_MESSAGE`) |
| Pedidos (lectura) | ✅ **Sí** | `POST /order/202309/orders/search`, `GET /order/202507/orders` |
| Fulfillment / tracking (lectura y escritura) | ✅ **Sí** | `/fulfillment/202309/*` |
| Aprobar / rechazar devolución | ✅ **Sí** | `/return_refund/202309/returns/{id}/approve|reject` |
| Reembolso ejecutable (total/parcial/sin devolución) | ✅ **Sí** | `Approve Return` con `decision` + `buyer_keep_item`/`partial_refund` |
| Cancelación (crear/aprobar/rechazar) | ✅ **Sí** | `/return_refund/202309/cancellations*` |
| Disputas / arbitraje / "A-to-Z" | ❌ **No (solo lectura del estado)** | `arbitration_status` en Search Returns; evidencia solo en Seller Center |
| Notificación push de disputa | ❌ **No existe webhook** | Seller Center / email |
| CSAT (nota por conversación) | ⚠️ **Agregado** | `GET /customer_service/202407/performance` |

---

## 1. Autenticación, partnership, sandbox y mercados

### 1.1 Modelo OAuth (app key / secret / access / refresh)

| Elemento | Valor / regla | Fuente |
|---|---|---|
| Tipo de credencial | `app_key` + `app_secret` por app registrada en Partner Center | <https://partner.tiktokshop.com/docv2/page/authorization-overview-202407> |
| Flujo | OAuth: link de autorización → `code` en redirect → canje por tokens | idem |
| Caducidad del `auth_code` | **30 minutos, un solo uso** | idem |
| `grant_type` (canje) | **`authorized_code`** — *no* `authorization_code` (error habitual documentado) | idem |
| Endpoint token | `GET https://auth.tiktok-shops.com/api/v2/token/get` | idem |
| Endpoint refresh | `GET https://auth.tiktok-shops.com/api/v2/token/refresh` (`grant_type=refresh_token`) | idem |
| Vida del access token | **7 días por defecto** (`access_token_expire_in`, epoch) | idem |
| Vida del refresh token | Igual a la duración de autorización concedida por el seller | idem |
| Transporte del token | Header **`x-tts-access-token`** (desde API v202309; ya no query string) | <https://partner.tiktokshop.com/docv2/page/sign-your-api-request> |
| Dominios de autorización | ROW: `https://services.tiktokshop.com/open/authorize?service_id=...` · US: `https://services.us.tiktokshop.com/...` | authorization-overview-202407 |
| `user_type` | 0 seller · 1 creator · 3 partner (TAP) · 4/5 global selling | idem |

**Firma de cada request (distinta de la firma de webhook):** HMAC-SHA256 con `app_secret`.
Algoritmo: `path` + parámetros de query ordenados alfabéticamente concatenados como `{key}{value}` (excluyendo `sign` y `access_token`) + body (si `content-type != multipart/form-data`), todo envuelto como `secret + input + secret`, y HMAC-SHA256 en hex.
Fuente: <https://partner.tiktokshop.com/docv2/page/sign-your-api-request>

### 1.2 Requisitos de partnership

- Registro en **Partner Center** (cuenta de empresa). Cuenta **US** en `partner.us.tiktokshop.com`, resto en `partner.tiktokshop.com`.
- Tipos de partner: **TSP** (service provider), **CAP/MCN/TAP** (afiliación), **Developer**. Guía: <https://partner.tiktokshop.com/docv2/page/64f19887dc7f3e028d381064>
- Para apps: crear app OAuth → **app review** → solicitar *scopes* en **App & Service → Manage → Manage API**. Scopes masivos = revisión más lenta y menor tasa de autorización (nota oficial en la propia página de authorization).
- **`seller.customer_service` es un scope CUSTOM con revisión propia** (ver §2.1): no es autoservicio.
- Revisión de seguridad de datos / privacidad: <https://partner.tiktokshop.com/docv2/page/data-security-and-privacy-review>

### 1.3 Sandbox (Development Shops)

| Hecho | Detalle | Fuente |
|---|---|---|
| Nombre actual | **Development Shops** (antes "Sandbox"), en *Development Kits* | <https://partner.tiktokshop.com/docv2/page/seller-center-development-shops> |
| Tipos | **Core Function** (sin KYC, sin TikTok account; productos/orders/fulfillment/cancel/return) y **Full Function** (KYC + cuentas TikTok de test, flujo buyer real) | idem |
| Mensajería de cliente en sandbox | **Solo en Full Function**. Core Function: *"Customer messaging services — No"* | idem |
| España en sandbox | **Sí**: `ES (724)` cross-border **Yes**, local **Yes** | idem |

### 1.4 Mercados soportados — ¿España?

| Pregunta | Respuesta | Fuente |
|---|---|---|
| ¿ES es mercado soportado por la Open API? | **Sí**. Tabla oficial de regiones y locales incluye `Spain / ES / es-ES` | <https://partner.tiktokshop.com/docv2/page/regions-and-languages> |
| ¿ES es *target market* para partners cross-border? | **Sí**, listado explícito: `US, UK, MY, VN, TH, PH, SG, ES, DE, FR, IT, JP` | <https://partner.tiktokshop.com/docv2/page/64f19887dc7f3e028d381064> |
| ¿Existe documentación API específica de ES? | Sí, p.ej. certificaciones obligatorias ES/IE y "EU5 shipping providers" | <https://partner.tiktokshop.com/docv2/page/670e2527889b3d031da5d253> · <https://partner.tiktokshop.com/docv2/page/69a6adf196796b049fe30fc0> |
| ¿Desde cuándo opera TikTok Shop en España? | *Lanzamiento comercial*: invierno 2024 / apertura general **febrero 2025**; TikTok celebra "primer año en España" el **15-oct-2025** (lo que sitúa el inicio del servicio en torno a oct-2024, con apertura amplia a sellers en feb-2025). La propia TikTok dice *"Since launching in the EU in late 2024 and early 2025"* | <https://newsroom.tiktok.com/tiktok-shop-cumple-su-primer-ano-en-espana-con-mas-de-12000-tiendas-espanolas-operando-en-la-platafora?lang=es> · <https://newsroom.tiktok.com/tiktok-shop-expands-across-europe?lang=en-150> |
| Expansión UE posterior | **15-jun-2026**: AT, BE, NL, PL se suman a FR, DE, IE, IT, ES, UK | newsroom (misma URL arriba) |

> ⚠️ **No verificado**: que el scope `seller.customer_service` esté aprobado y disponible *para apps con target market ES*. La documentación dice explícitamente que la disponibilidad del scope depende de *mercado + tipo de app + categoría*, y que si no aparece **"no hay excepción por ticket"**: hay que crear una app nueva en otra categoría.
> Fuente: <https://partner.tiktokshop.com/docv2/page/app-features> — hay que comprobarlo en **Manage API** de la propia app.

---

## 2. Mensajería con el comprador (Customer Service / IM API)

### 2.1 ¿Existe API 1:1 con el comprador? Sí — con aprobación previa

| Hecho | Detalle | Fuente |
|---|---|---|
| Existe | **Sí**: *"messages from your TikTok Shop buyers will be forwarded to third party customer support system"* | <https://partner.tiktokshop.com/docv2/page/customer-service-api-overview> |
| Scope | `seller.customer_service` — **Custom**, requiere solicitud + review | idem / <https://partner.tiktokshop.com/docv2/page/app-features> |
| Criterios de aprobación | 1) **ventana de chat in-app funcionando** (no prototipo estático); 2) mostrar order/fulfillment/aftersales en el contexto del chat (order-card **obligatorio**); 3) **escala** (≥1.000 sellers autorizados **o** ≥1M llamadas API/día) **o** demanda verificable (cooperación/LOI/piloto con sellers nombrados) | <https://partner.tiktokshop.com/docv2/page/customer-service-api-review-requirements> |
| Exención | Apps clasificadas como *seller-developed* siguen el proceso de exención existente | idem |
| App distinta | Si la categoría no ofrece el scope, **hay que crear app nueva**; no se puede cambiar la categoría de una app existente | app-features |

### 2.2 Endpoints exactos

| Operación | Método y path | Notas |
|---|---|---|
| Listar conversaciones | `GET /customer_service/202309/conversations` | `page_size` **1–20**; `page_token`; `locale` (incl. `es-ES`); `need_session_info`, `need_session_id` |
| Crear/reabrir conversación | `POST /customer_service/202309/conversations` | body `buyer_user_id`; reabre la previa y devuelve el mismo `conversation_id` |
| Historial de mensajes | `GET /customer_service/202309/conversations/{conversation_id}/messages` | `page_size` **1–10**; `sort_order=DESC|ASC`; `sort_field=create_time|index`; `need_data`, `need_plaintext`, `time_zone` |
| Enviar mensaje | `POST /customer_service/202606/conversations/{conversation_id}/messages` | versión **202606** añade `sender_role`; existe la 202309 legacy |
| Marcar leído | `POST /customer_service/202309/conversations/{conversation_id}/messages/read` | notifica al comprador |
| Subir imagen | `POST /customer_service/202309/images/upload` | `multipart/form-data`; jpg/gif/webp/png; **≤10 MB** |
| Ver una conversación | `GET /customer_service/202601/conversations/{conversation_id}` | detalle por `conversation_id` |
| Ajustes de agente | `GET|PUT /customer_service/202309/agents/settings` | estado del agente CS |
| Rendimiento CS | `GET /customer_service/202407/performance` | **`shop_cipher` obligatorio**; `support_date_ge/lt` |

Fuentes: <https://partner.tiktokshop.com/docv2/page/get-conversations> · <https://partner.tiktokshop.com/docv2/page/create-conversation-202309> · <https://partner.tiktokshop.com/docv2/page/get-conversation-messages-202309> · <https://partner.tiktokshop.com/docv2/page/send-message-202606> · <https://partner.tiktokshop.com/docv2/page/mark-buyer-messages-as-read-202309> · <https://partner.tiktokshop.com/docv2/page/upload-image-for-buyer-messages-202309> · <https://partner.tiktokshop.com/docv2/page/get-conversation-202601> · <https://partner.tiktokshop.com/docv2/page/app-features> · <https://partner.tiktokshop.com/docv2/page/get-customer-service-performance-202407>

Base URL: `https://open-api.tiktokglobalshop.com`. Token en header `x-tts-access-token`.

### 2.3 Tipos de mensaje soportados (envío)

`Send Message` body: `{ type, content (JSON **string** serializado), sender_role }`.

| Tipo | Envío | Límite / condiciones | Fuente |
|---|---|---|---|
| `TEXT` | ✅ | **máx. 2000 caracteres**; filtro de contenido sensible (error `45101006`) | send-message-202606 |
| `IMAGE` | ✅ | requiere subida previa; ≤10 MB | idem |
| `VIDEO` | ✅ | si se envía por `vid`; recepción hasta 100 MB | idem / CS overview |
| `PRODUCT_CARD` | ✅ | `product_id` | idem |
| `ORDER_CARD` | ✅ | `order_id` | idem |
| `LOGISTICS_CARD` | ✅ | `order_id` + `package_id` (opcional) | idem |
| `RETURN_REFUND_CARD` | ✅ | `order_id` + `sku_id`; **debe cumplir condiciones de aftersale** (validar con `Get Aftersale Eligibility`) | idem |
| `COUPON_CARD` | ✅ | cupón `display_type=CHAT|REGULAR`, `status=ONGOING`, `creation_source=SELLER_CENTER`, no REPEAT_CUSTOMERS; **QPS 0,5** (error `45111012`) | idem |
| Hipervínculos | ❌ | *"Hyperlinks — Not supported"* | CS overview |
| Adjuntos (PDF/ZIP) | ❌ | *"Attachments — Not Supported"* | CS overview |
| `FAQ Card`, `Return/Refund Status card` | ❌ | no soportado | CS overview |

Recepción (`Get Conversation Messages` / webhook): `TEXT, IMAGE, VIDEO, EMOTICONS, PRODUCT_CARD, ORDER_CARD, RETURN_REFUND_CARD, COUPON_CARD, LOGISTICS_CARD, ALLOCATED_SERVICE, NOTIFICATION, BUYER_ENTER_FROM_*`, `OTHER` (tipos no soportados).

**Restricción clave:** *"The existing Send Message API cannot send combined messages"* → texto + imagen + cupón = **3 llamadas**. Fuente: app-features.

### 2.4 ¿Plantillas?

- **No hay API de plantillas para Customer Service.** La UI de Seller Center tiene FAQ/auto-reply, pero *"has to be configured and enabled by Sellers in TTS first"* y **no se gestiona por esta API**. Fuente: CS overview (tabla de gaps).
- Sí existe **Customer Engagement API** (`GET /customer_engagement/202412/message_templates`, `POST .../send`), pero es **marketing proactivo, solo US local sellers**, límite **1 mensaje por semana natural** y solo a compradores con pedido en 365 días. **No sirve para atención al cliente en ES/UK.** Fuente: <https://partner.tiktokshop.com/docv2/page/customer-engagement-api-overview>

### 2.5 Webhook de mensaje nuevo

| Evento | `event_type` | Payload `type` | Contenido |
|---|---|---|---|
| Nuevo mensaje | `NEW_MESSAGE` | **14** | `message_id`, `index`, `conversation_id`, `type`, `content`, `create_time`, `is_visible`, `sender{im_user_id, role}` |
| Nueva conversación | `NEW_CONVERSATION` | **13** | `conversation_id`, `create_time` (se dispara cuando un agente **entra o sale** de la conversación) |

Fuentes: <https://partner.tiktokshop.com/docv2/page/14-new-message> · <https://partner.tiktokshop.com/docv2/page/13-new-conversation> · <https://partner.tiktokshop.com/docv2/page/tts-webhooks-overview>

### 2.6 Restricciones operativas y de política (la parte crítica)

| Regla | Valor exacto | Fuente |
|---|---|---|
| Cierre por silencio del comprador | si el comprador no responde, la conversación **se cierra a las 6 h** | CS overview ("Important Concepts") |
| Ventana del vendedor | el CS tiene **7 días** para responder; si no, se autocierra por no respuesta | idem |
| ¿A quién puedo escribir primero? | Solo si: (a) conversación previa en **30 días**, (b) pedido en **60 días**, (c) historial de devoluciones/reembolsos | idem |
| Comprobación programática | campo `can_send_message` en `Get Conversations`; error `45109001`/`45109003` si no cumple | get-conversations / create-conversation |
| Mensajes combinados | no permitidos (1 tipo por llamada) | app-features |
| Contenido sensible | bloqueado (`45101006`); TikTok puede **bloquear mensajes** que violen la Customer Service Policy | send-message-202606 / Seller Academy |
| Datos personales | **prohibido** solicitar/divulgar PII (nombre completo, teléfono, email, dirección, handles, pagos, IDs) | <https://seller-us.tiktok.com/university/essay?knowledge_id=7454760317110062> |
| Redirección off-platform | **prohibido** (links, WhatsApp, QR, cuentas de pago, email, dirección de tienda física) | idem |
| Pagos adicionales | **prohibido** pedirlos por chat | idem |
| Spam / marketing no solicitado | **prohibido**; reviews incentivadas **prohibido** | idem |
| Tokens de identidad | `im_user_id` **no sirve para consultar pedidos**; usar `buyer_user_id` (= `user_id` del Order API) | CS overview |
| Datos de agente / service data | **no soportado** por API (solo agregados de shop) | CS overview |

---

## 3. Pedidos y tracking

| Operación | Método y path | Notas | Fuente |
|---|---|---|---|
| Buscar pedidos | `POST /order/202309/orders/search` | filtros por status, tiempo, `buyer_user_id` | <https://partner.tiktokshop.com/docv2/page/get-order-list-202309> |
| Detalle de pedidos | `GET /order/202507/orders?ids=...` | **1–50 IDs** por llamada; incluye packages, dirección (salvo ON_HOLD) | <https://partner.tiktokshop.com/docv2/page/get-order-detail-202507> |
| Precios del pedido | `GET /order/202407/orders/{order_id}/price_detail` | desglose de descuentos/impuestos | <https://partner.tiktokshop.com/docv2/page/get-order-price-details-202407> |
| Crear package (comprar etiqueta TikTok) | `POST /fulfillment/202512/packages` | **US, UK, EMEA, JP**; coste/entrega estimados por dimensiones y peso | <https://partner.tiktokshop.com/docv2/page/create-packages-202512> |
| Etiqueta / documento | `GET /fulfillment/202309/packages/{package_id}/shipping_documents` | PDF/ZPL según `document_type` | <https://partner.tiktokshop.com/docv2/page/get-package-shipping-document-202309> |
| Ship package (handover) | `POST /fulfillment/202309/packages/{package_id}/ship` | SEA/LATAM y UK (sin dimensiones) | <https://partner.tiktokshop.com/docv2/page/ship-package-202309> |
| Mark package as shipped (3PL) | `POST /fulfillment/202610/orders/{order_id}/packages` | **US, UK, ES, IE, IT, DE, FR, JP** (soporte ES explícito) | <https://partner.tiktokshop.com/docv2/page/mark-package-as-shipped-202610> |
| Shipping providers | `GET /fulfillment/202309/shipping_providers` | mapear `delivery_option_id` → provider | idem |
| Tracking | `GET /fulfillment/202309/orders/{order_id}/tracking` | devuelve `description`, `action_code`, `update_time_millis` | <https://partner.tiktokshop.com/docv2/page/get-order-tracking-202309> |
| FBT (Fulfilled by TikTok) | `/fbt/*` (inbound, MCF) | 2026: `create-fbt-mcf-order-202607`, etc. | árbol de docs Partner Center |

**Estados de pedido** (Order API): `UNPAID, ON_HOLD, AWAITING_SHIPMENT, PARTIALLY_SHIPPING, AWAITING_COLLECTION, IN_TRANSIT, DELIVERED, COMPLETED, CANCELLED`.
Fuente: <https://partner.tiktokshop.com/docv2/page/order-api-overview>

Notas relevantes para automatización:
- **`ON_HOLD`** (ventana de arrepentimiento, 1 h post-pago): *la dirección y datos del comprador **no** están disponibles por API*. Order overview.
- En **UK**, la cancelación de un pedido `ON_HOLD` **se auto-aprueba** en nombre del vendedor.

---

## 4. Devoluciones y reembolsos

### 4.1 ¿Quién decide, con qué plazos?

| Regla | Valor | Fuente |
|---|---|---|
| Plazo de respuesta del vendedor | **48 h** en cada nodo (cancel, refund, return, y segunda revisión tras recibir el paquete). Sin respuesta → **TikTok aprueba automáticamente** | <https://partner.tiktokshop.com/docv2/page/return-refund-and-cancel-api-overview> |
| Cancelación buyer-initiated antes del SLA de 2 días hábiles | vendedor debe actuar en **24 h** o se auto-aprueba y reembolsa | idem |
| Cancelación tras SLA y antes de "in transit" | **auto-aprobada** por TikTok | idem |
| Ventana del comprador para devolver | pedido `DELIVERED`; reembolso en `AWAITING_COLLECTION`/`IN_TRANSIT`/`DELIVERED` | idem |
| Vendedor inicia devolución en nombre del comprador | solo **US** (en otros mercados no) | idem |
| Reembolso iniciado por el vendedor | **no requiere aprobación adicional**: TikTok reembolsa automáticamente | idem |

### 4.2 Endpoints (y sí, el reembolso es ejecutable)

| Acción | Método y path | Detalle |
|---|---|---|
| Elegibilidad aftersale | `GET /return_refund/202602/orders/{order_id}/aftersale_eligibility` | por SKU/línea, con `available_reason_names` |
| Calcular reembolso | `POST /return_refund/202602/refunds/calculate` | preview de importes (subtotal, envío, impuestos) |
| Crear return (vendedor) | `POST /return_refund/202602/returns` | `return_type`: `REFUND` \| `RETURN_AND_REFUND`; `refund_total`+`currency`; `shipment_type` `PLATFORM|BUYER_ARRANGE` |
| **Aprobar / ejecutar reembolso** | `POST /return_refund/202309/returns/{return_id}/approve` | `decision`: `APPROVE_REFUND`, `APPROVE_RETURN`, `APPROVE_RECEIVED_PACKAGE`, `APPROVE_REPLACEMENT`, `ISSUE_REPLACEMENT_REFUND`, `OFFER_PARTIAL_REFUND`, `DIRECT_REFUND`; opcional `buyer_keep_item=true` (**returnless**) y `partial_refund{currency,amount}` |
| Rechazar | `POST /return_refund/202606/returns/{return_id}/reject` | `REJECT_REFUND`, `REJECT_RETURN`, `REJECT_RECEIVED_PACKAGE`, `REJECT_REPLACEMENT`, `OFFER_PARTIAL_REFUND_AFTER_RECEIVING_PKG` + `reject_reason` obligatorio |
| Buscar returns | `POST /return_refund/202602/returns/search` | filtros incl. `arbitration_status` |
| Timeline de un return | `GET /return_refund/202309/returns/{return_id}/records` | eventos |
| Aftersales (batch return) | `POST /return_refund/202603/aftersales/search` | objeto `aftersales_request_id` |
| RMA (nivel paquete) | `POST /return_refund/202604/rma/search` | segunda revisión por paquete |
| Revisión unificada (1ª y 2ª) | `POST /return_refund/202609/aftersales/review` | `APPROVE_REQUEST`, `APPROVE_RETURN_PACKAGE`, `REJECT_REQUEST`, `REJECT_RETURN_PACKAGE`, `REFUND_INSTEAD`, `OFFER_PARTIAL_REFUND...` |
| Cancelar pedido | `POST /return_refund/202602/cancellations` | partial cancel solo US/UK |
| Aprobar/rechazar cancelación | `.../cancellations/{cancel_id}/approve|reject` | |
| Motivos | `GET /return_refund/202309/reject_reasons` | textos localizados |

Fuentes: <https://partner.tiktokshop.com/docv2/page/approve-return-202309> · <https://partner.tiktokshop.com/docv2/page/reject-return-202606> · <https://partner.tiktokshop.com/docv2/page/create-return-202602> · <https://partner.tiktokshop.com/docv2/page/search-returns-202602> · <https://partner.tiktokshop.com/docv2/page/search-aftersales-requests-202603> · <https://partner.tiktokshop.com/docv2/page/search-return-merchandise-authorizations-202604> · <https://partner.tiktokshop.com/docv2/page/review-aftersales-requests-202609> · <https://partner.tiktokshop.com/docv2/page/calculate-refund-202602> · <https://partner.tiktokshop.com/docv2/page/get-aftersale-eligibility-202602> · <https://partner.tiktokshop.com/docv2/page/get-return-records-202309>

### 4.3 Estados de devolución/reembolso

`RETURN_OR_REFUND_REQUEST_PENDING → AWAITING_BUYER_SHIP → BUYER_SHIPPED_ITEM → REQUEST_SUCCESS → RETURN_OR_REFUND_REQUEST_COMPLETE`
Ramas: `REQUEST_REJECTED`, `RECEIVE_REJECTED`, `RETURN_OR_REFUND_CANCEL`.
Replacement: `REPLACEMENT_REQUEST_PENDING → _COMPLETE | _REJECT | _REFUND_SUCCESS | _CANCEL`.
Fuente: return-refund-and-cancel-api-overview.

> **Idempotencia:** `idempotency_key` (query, ≤255 chars) disponible en approve/reject/create. **Obligatorio en la práctica** para reintentos.

---

## 5. Disputas / arbitraje / claims

| Pregunta | Respuesta verificada | Fuente |
|---|---|---|
| ¿Existe API de disputas (equivalente A-to-Z)? | **No**. No hay endpoint para abrir, responder ni aportar evidencia de una disputa | árbol completo de docs Partner Center (categorías Order / Return and Refund / Webhooks) |
| ¿Se puede *leer* el estado de arbitraje? | **Sí, indirectamente**: `arbitration_status` = `IN_PROGRESS` / `CLOSED` (y otros) en `Search Returns`, `Search Aftersales`, `Search RMA` | <https://partner.tiktokshop.com/docv2/page/search-returns-202602> |
| ¿Cómo se notifica? | **Solo Seller Center** (`Orders > Manage Returns > Appealed/Disputed`) y notificaciones de plataforma. **No hay webhook de disputa** en el catálogo oficial | <https://seller-us.tiktok.com/university/essay?knowledge_id=3985068541478658> |
| Plazos | Comprador: disputa en **10 días** desde el rechazo · Vendedor: **evidencia en 48 h** desde la notificación (si no, reembolso automático a su costa) · Apelación: **30 días** · Comprador puede re-disputar en 2 días (máx. 2 disputas por ítem) | idem |
| ¿Rechazar en exceso penaliza? | **Sí**: TikTok puede abrir disputa de oficio si el vendedor rechaza "un número excesivo" de devoluciones sin justificación (métrica **ISRR**) | idem |
| ¿Dónde se sube la evidencia? | **Solo UI** de Seller Center. No hay endpoint documentado | idem |

> ⚠️ **No verificado**: si en 2027 existe un endpoint privado/beta de disputas bajo `seller.return_refund` para ISVs grandes. La documentación pública no lo lista; el catálogo de webhooks tampoco incluye evento de disputa.

---

## 6. Webhooks

### 6.1 Catálogo (2026) — eventos relevantes para post-venta

| # | Evento | `event_type` | Uso en CS |
|---|---|---|---|
| 1 | Order status change | `ORDER_STATUS_CHANGE` | disparar aviso "pedido enviado/entregado" |
| 11 | Cancellation status change | `CANCELLATION_STATUS_CHANGE` | cerrar ticket de cancelación |
| 12 | Return status change | `RETURN_STATUS_CHANGE` | aprobar/rechazar, avisar al comprador |
| 13 | New conversation | `NEW_CONVERSATION` | refrescar lista de conversaciones |
| 14 | **New message** | `NEW_MESSAGE` | **entrada del motor de respuestas** |
| 64 | Aftersales request status update | `AFTERSALES_REQUEST_STATUS_UPDATE` | primera revisión (batch return) |
| 65 | RMA status update | `RMA_STATUS_UPDATE` | segunda revisión / almacén |
| 67 | Refund success | `REFUND_SUCCESS` | cierre definitivo, conciliación |
| 4 | Package update | `PACKAGE_UPDATE` | combinación/split de paquetes |
| 3 | Recipient address update | `RECIPIENT_ADDRESS_UPDATE` | riesgo de dirección |
| 6 | Seller deauthorization | `SELLER_DEAUTHORIZATION` | parar llamadas del shop |
| 7 | Upcoming authorization expiration | `UPCOMING_AUTHORIZATION_EXPIRATION` | reautorización (30 días antes, luego diario) |
| 36 | Invoice status change | `INVOICE_STATUS_CHANGE` | BR |
| 66 | Appeal completed | (size chart) | **no es disputa de comprador** |
| 33 | New message listener | `NEW_MESSAGE_LISTENER` | **creador ↔ seller (afiliación), NO comprador** |

Fuentes: <https://partner.tiktokshop.com/docv2/page/1-order-status-change> · <https://partner.tiktokshop.com/docv2/page/11-cancellation-status-change> · <https://partner.tiktokshop.com/docv2/page/12-return-status-change> · <https://partner.tiktokshop.com/docv2/page/14-new-message> · <https://partner.tiktokshop.com/docv2/page/13-new-conversation> · <https://partner.tiktokshop.com/docv2/page/h4cxaxub> · <https://partner.tiktokshop.com/docv2/page/2f0jrrxc> · <https://partner.tiktokshop.com/docv2/page/8y10pibm> · <https://partner.tiktokshop.com/docv2/page/4-package-update> · <https://partner.tiktokshop.com/docv2/page/3-recipient-address-update> · <https://partner.tiktokshop.com/docv2/page/tts-webhooks-overview>

### 6.2 Configuración y verificación

| Aspecto | Regla | Fuente |
|---|---|---|
| Alta | Partner Center (App & Service → Basic Information → Developing) **o** Events API: `PUT|GET|DELETE /event/202309/webhooks` (`event_type` + `address`) | <https://partner.tiktokshop.com/docv2/page/configuration-guide> |
| URL | **https**, TLS ≥1.2, dominio (no IP), sin puerto custom | idem |
| ACK | **HTTP 200 en ≤3 s**, body vacío | idem |
| Firma | header `Authorization` = **HMAC-SHA256(`app_key` + raw_body, app_secret)** en hex minúsculas | <https://partner.tiktokshop.com/docv2/page/tts-webhooks-overview> |
| Reintentos | 2 min → 30 min → 3 h → 12 h; **para tras el 4º** | configuration-guide |
| Semántica | **at-least-once** → deduplicar por `tts_notification_id` | idem |
| Body | `type`, `tts_notification_id`, `shop_id`, `timestamp`, `data{}` | tts-webhooks-overview |
| Egress IPs | hay página de "Webhook Egress IP Update" (cambios de IP de salida) | <https://partner.tiktokshop.com/docv2/page/iuhsev4x> |

---

## 7. Rate limits y particularidades

| Aspecto | Valor | Fuente |
|---|---|---|
| Modelo | **QPS dinámico**, no fijo: depende de nº de shops autorizados, tipo de endpoint, carga de plataforma y protecciones | <https://partner.tiktokshop.com/docv2/page/rate-limits> |
| Unidad de aislamiento | **App ID × Authorized Shop** (mínimo); algunos endpoints a nivel app/recurso | idem |
| Señales | HTTP **429** y/o business code **`36009002`** | idem |
| `503` | No es rate limit (servicio caído) | idem |
| Baseline conservador | heavy write 0,2–1 rps · write 1–3 · read 3–10 · light/batch 5–20 | idem |
| Batch | cuenta como **1 llamada** por request | idem |
| **Cuota diaria CS** | **10.000 requests/día** por endpoint (error `45101004`) en conversations/messages/read | <https://partner.tiktokshop.com/docv2/page/get-conversations> |
| QPS cupón en chat | **0,5** (error `45111012`) | send-message-202606 |
| Paginación CS | conversaciones 1–20; mensajes 1–10 | get-conversations / get-conversation-messages |
| Recomendación oficial | colas internas, backoff exponencial + jitter, `Retry-After`, caché, idempotencia en writes | rate-limits |

Firma: ver §1.1. **La firma del webhook NO es la misma que la de la API** (aviso explícito en configuration-guide).

---

## 8. Riesgos de política: qué exige TikTok Shop al vendedor

### 8.1 Métricas de atención (¡ojo: dos cifras distintas en la propia documentación!)

| Métrica | Valor en API Overview (global) | Valor en Policy Center (US, act. 25-nov-2026) |
|---|---|---|
| 24-Hour Response Rate | **≥80%** (últimos 30 días) | **≥90%** (últimos 7 días) |
| Resolution Rate | **≥65%** | — (no aparece) |
| Customer Satisfaction | **≥75%** (4–5★ sobre valorados, 30 días) | **≥75%** (30 días) |

Fuentes: <https://partner.tiktokshop.com/docv2/page/customer-service-api-overview> · <https://seller-us.tiktok.com/university/essay?knowledge_id=7454760317110062>
→ **Interpretación operativa:** la política del Policy Center es la más reciente y específica de mercado (US). Para ES/UK hay que leer la política local equivalente; la doc de API está más desactualizada (habla de 30 días y 80%). **Tratar 90% como objetivo de diseño** y 80% como suelo documentado.

### 8.2 Requisitos y prohibiciones (Customer Service Policy, US; aplicable como referencia)

| Requisito | Detalle |
|---|---|
| Responder | **Todas** las consultas en **24 h**; con Chatbot activo, fines de semana se traslada al **lunes 12:00** hora local |
| Respuesta "válida" | debe abordar la consulta; un "Hola" **no cuenta** |
| Chatbot | conversaciones resueltas 100% por bot **se excluyen** del denominador |
| Holiday Mode | sesiones iniciadas en Holiday Mode se excluyen |
| Bloqueo de mensajes | TikTok puede **bloquear** el mensaje si infringe política → error de envío + reescritura |
| Enforcement | puntos de Account Health, retirada de listings, **restricción de acceso a Chat**, desactivación de shop |
| Apelación | vía Account Health / Help Center |

Fuente: <https://seller-us.tiktok.com/university/essay?knowledge_id=7454760317110062>

### 8.3 Prohibiciones que rompen automatizaciones típicas

| Lo que un bot suele querer hacer | ¿Permitido? |
|---|---|
| Pedir email/teléfono para "gestionar el caso" | ❌ **Prohibido** (PII) |
| Enviar link a la web propia / WhatsApp | ❌ **Prohibido** (redirección off-platform) |
| Ofrecer reembolso fuera de TikTok Shop | ❌ **Prohibido** |
| Ofrecer descuento por buena reseña | ❌ **Prohibido** |
| Enviar promo/marketing no solicitado | ❌ **Prohibido** (y solo US vía Engagement API, 1/semana) |
| Enviar PDF de instrucciones | ❌ Técnicamente imposible (attachments no soportados) |
| Enviar imagen de etiqueta o producto | ✅ (≤10 MB) |
| Enviar tarjeta de pedido/logística/RMA | ✅ (mejor práctica: es lo que TikTok espera) |
| Responder con IA sin humano | ✅ técnicamente; `sender_role=ROBOT` existe, pero **la política de respuesta y satisfacción se mide igual** |

---

## 9. Qué se puede automatizar / qué no

### ✅ Automatizable hoy (con API pública, sin RPA)

1. **Ingesta de mensajes en tiempo real**: webhook 14 → `Get Conversation Messages` (contexto) → `Read Message`.
2. **Respuestas 1:1** de texto, imagen, vídeo y tarjetas (pedido, logística, producto, RMA, cupón) con `sender_role` a elección.
3. **Flujo post-venta completo dentro del chat**: `Get Aftersale Eligibility` → `Create Return` → `Approve/Reject` → `Calculate Refund` → reembolso total, parcial o **sin devolución** (`buyer_keep_item`), con `idempotency_key`.
4. **Cancelaciones**: crear, aprobar, rechazar; parcial en US/UK.
5. **Tracking proactivo**: order detail + `Get Order Tracking` + webhook 1/4 → mensaje `LOGISTICS_CARD`.
6. **Escalado por excepción**: detectar `arbitration_status=IN_PROGRESS`, `seller_next_action_response[].deadline` y encolar para humano antes de que venza.
7. **Monitorización de SLA**: `Get Customer Service Performance` + `seller_next_action_response.deadline` → alertas antes de 48 h/24 h.
8. **Cierre de casos**: webhook 64/65/67 para marcar resuelto y medir.

### ❌ No automatizable (hoy)

1. **Disputas/arbitraje**: abrir, responder o subir evidencia. Solo UI. Sin webhook.
2. **CSAT por conversación**: solo agregado de shop; no hay nota individual ni motivo.
3. **Plantillas/FAQ/auto-reply**: se configuran en Seller Center, no por API.
4. **Adjuntos** (PDF, ZIP, contratos) — imposible por diseño.
5. **Hipervínculos** en mensajes — bloqueado.
6. **Marketing proactivo en ES/UK** vía API — Customer Engagement es US-only.
7. **Datos de agente / service data** (productividad por agente) — no soportado.
8. **Traducción automática nativa** de los mensajes del comprador — no hay endpoint; se hace en tu capa.

### ⚠️ Automatizable pero con fricción real

| Área | Fricción |
|---|---|
| Aprobación del scope CS | Requiere producto de chat **funcionando** + escala o demanda; sin excepción por ticket |
| Acceso multi-shop | `shop_cipher` por shop; el token es por seller, no por shop |
| Cuota CS | 10.000 req/día por endpoint puede agotarse con polling agresivo (forzar webhooks) |
| Mercado ES | Verificar disponibilidad del scope para target market ES en Manage API (no documentado explícitamente) |
| Reembolso seguro | `Approve Return` con `APPROVE_RECEIVED_PACKAGE` es **irreversible**; requiere política de límites por importe |

---

## 10. Anexo: discrepancias y cosas marcadas como no verificadas

| # | Punto | Estado |
|---|---|---|
| 1 | Disponibilidad del scope `seller.customer_service` para apps con target market **ES** | **No verificado**. Depende de mercado+categoría+tipo; comprobar en Manage API |
| 2 | Cifra oficial de "24h response rate" | **Contradicción documental**: 80% (API overview) vs 90% (Policy Center US nov-2026) |
| 3 | Existencia de webhook de disputa | **No existe** en el catálogo público (verificado por ausencia en el árbol de webhooks) |
| 4 | Endpoint de evidencias de disputa | **No documentado**; la política remite a Seller Center |
| 5 | Fecha exacta de lanzamiento en ES | TikTok: "late 2024 and early 2025"; prensa ES: dic-2024 invitación / feb-2025 general |
| 6 | Límites QPS por endpoint de CS | No publicados individualmente; solo cuota diaria 10.000 y QPS 0,5 de cupón |
| 7 | Comportamiento de `Send Message` 202309 vs 202606 en ES | 202606 documentado; no se especifica deprecación de 202309 |
| 8 | Política CS específica de ES (idioma/plazos) | Solo leída la versión US; la de ES/UK puede variar |

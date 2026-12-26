# Allegro (PL) y bol.com (NL/BE) — Capacidades de API para automatizar atención al cliente post-venta

**Investigación técnica verificada** · Fecha de cierre de fuentes: **28 de noviembre de 2026**
**Ámbito**: Allegro.pl (+ allegro.cz / .sk / .hu), bol.com (NL + BE)
**Fuentes primarias**: `developer.allegro.pl` (documentación + `swagger.yaml` oficial), `help.allegro.com`, `api.bol.com/retailer/public/Retailer-API/*`, spec OpenAPI pública de bol (`/retailer/public/apispec/Retailer API - v10`), `partnerplatform.bol.com`.

**Leyenda**: ✅ verificado en fuente oficial · ⚠️ parcialmente verificado / fuente secundaria · ❌ no existe (comprobado por ausencia en la especificación oficial) · 🕓 dato con fecha de caducidad conocida.

---

## 0. Resumen ejecutivo de la realidad técnica

> **La asimetría clave:** Allegro tiene **API real de mensajería bidireccional** (Message Center: leer hilos, escribir, adjuntar imágenes/PDF) y **API de disputas/reclamaciones**. bol.com **no tiene ninguna API de mensajería con el cliente**: el contacto vive en el portal del vendedor (*Customer questions*) o se puentea por **email integration** hacia el CRM propio. Allegro es automatizable de punta a punta; bol es automatizable "por los lados" (pedidos, envíos, devoluciones) y **semiautomatizable en el centro** (conversación) vía correo.

| Capacidad | Allegro | bol.com |
|---|---|---|
| Leer mensajes del comprador por API | ✅ `GET /messaging/threads`, `/threads/{id}/messages` | ❌ Sin API (portal + email) |
| Escribir al comprador por API | ✅ `POST /messaging/messages`, `/threads/{id}/messages` | ❌ (solo responder email / portal) |
| Adjuntos (imágenes/PDF) | ✅ declaración + PUT binario (≤5 MB) | ⚠️ por email, según cliente de correo |
| Webhooks de mensaje nuevo | ❌ No hay webhooks en Allegro | ❌ No existe el evento (no hay mensajería API) |
| Pedidos + tracking | ✅ `/order/checkout-forms`, `/order/carriers`, fulfillment PUT | ✅ `/retailer/orders`, `/retailer/shipments` |
| Etiquetas de envío por API | ✅ Ship with Allegro (`/shipment-management/*`) + One Fulfillment | ✅ `/retailer/shipping-labels` (+ VVB/LVB) |
| Devoluciones (lectura/gestión) | ✅ `/order/customer-returns` (BETA) + rechazo de reembolso | ✅ `/retailer/returns` (crear, leer, resolver por RMA) |
| Reembolso al comprador por API | ✅ `POST /payments/refunds` | ❌ **bol reembolsa por ti** (no hay endpoint de refund) |
| Disputas / reclamaciones por API | ✅ `/sale/issues` (DISPUTE/CLAIM) + chat + adjuntos | ❌ Sin API (RLIM + Partnerservice manual) |
| Push de pedido / envío | ❌ Solo polling (`/order/events`) | ✅ Subscriptions API (Webhooks / PubSub / SQS) |
| Penalización por tiempo de respuesta | ✅ Métrica "Terminowe odpowiedzi" (24 h, 95 %) | ✅ Estándar 90 % en 24 h → **strike** |

---

## 1. ALLEGRO

### 1.1 Modelo de negocio, alta y sandbox

| Aspecto | Dato | Fuente |
|---|---|---|
| Modelo | Marketplace **3P mixto**: conviven vendedores profesionales (konto firmowe) y particulares. Allegro también vende como retailer, pero el grueso del catálogo es 3P. No hay figura 1P tipo Vendor para terceros. | <https://developer.allegro.pl/> · <https://help.allegro.com/pl/sell> |
| Coste de la API | Gratuita; se paga comisión por venta, no por integración | <https://developer.allegro.pl/tutorials/basic-information-VL6YelvVKTn> |
| Alta técnica | Registrar aplicación en *Zarządzaj API → Moje aplikacje* (+ versión sandbox). Se obtiene `client_id` / `client_secret`. | <https://developer.allegro.pl/tutorials/authentication-and-authorization-m09BlVyo7iY> |
| Requisito de identificación | **User-Agent obligatorio** con formato `NombreApp/version (+URL_documentación)`; además hay que publicar una página estática con descripción de la app, scopes usados y contacto (art. 3.4(c) del Regulamento REST API) | <https://developer.allegro.pl/tutorials/basic-information-VL6YelvVKTn> |
| Producción | `https://api.allegro.pl` · OAuth `https://allegro.pl/auth/oauth/*` | idem |
| Sandbox | API `https://api.allegro.pl.allegrosandbox.pl` · UI `https://allegro.pl.allegrosandbox.pl` (y `https://allegro.<cc>.allegrosandbox.pl`). Cuenta gratuita y separada; sin 2FA (código `123456`); datos no respaldados | <https://developer.allegro.pl/tutorials/basic-information-VL6YelvVKTn> |
| Versionado | `Accept: application/vnd.allegro.public.v1+json` (estable) o `application/vnd.allegro.beta.v1+json` (beta, puede romper compatibilidad) | idem |

### 1.2 Autenticación (4 flujos OAuth2)

| Flujo | Endpoint | Uso recomendado en un agente de atención al cliente | Fuente |
|---|---|---|---|
| **Authorization Code + PKCE** | `GET https://allegro.pl/auth/oauth/authorize` → `POST https://allegro.pl/auth/oauth/token` | Onboarding asistido del seller (una vez) | <https://developer.allegro.pl/auth/> |
| **Device flow** | `POST https://allegro.pl/auth/oauth/device` (Basic `client_id:client_secret`) → devuelve `user_code`, `device_code`, `verification_uri`, `verification_uri_complete`, `expires_in`; se hace polling al token endpoint | Ideal para agentes headless / CLI / QR en email | <https://developer.allegro.pl/tutorials/authentication-and-authorization-m09BlVyo7iY> |
| **Client credentials** | `POST https://allegro.pl/auth/oauth/token` (`grant_type=client_credentials`) | Solo recursos públicos (categorías, etc.). **No sirve para mensajería ni pedidos** | idem |
| **Dynamic Client Registration** | DCR | Plataformas que instalan una copia por cliente | idem |

| Token | Valor verificado | Fuente |
|---|---|---|
| Vida del access token | **12 h** (`expires_in: 43199`) | <https://developer.allegro.pl/tutorials/authentication-and-authorization-m09BlVyo7iY> |
| Refresh token | **Un solo uso**, permite renovar hasta **3 meses** | idem |
| Scopes relevantes | `allegro:api:messaging`, `allegro:api:orders:read`, `allegro:api:sale:settings:read`, `allegro:api:payments:read`… (por recurso, declarados en `swagger.yaml`) | <https://developer.allegro.pl/swagger.yaml> |

> ⚠️ **Trampa operativa:** el scope se concede por usuario y app; un mismo `client_id` no puede pedir al seller sus propias credenciales (prohibido explícitamente). Multi-cuenta ⇒ multi-autorización con el mismo `client_id`.

### 1.3 Mensajería con el comprador (Message Center) — **la joya de Allegro**

El "Centrum wiadomości" es un híbrido chat+email. **Todo pasa por la plataforma**: Allegro bloquea desde 2026 el email directo del vendedor (ver §1.9).

#### Inventario exacto de endpoints (todos con `Authorization: Bearer <user token>`)

| Método | Endpoint | Función | Límite / nota | Fuente |
|---|---|---|---|---|
| GET | `/messaging/threads` | Lista de hilos, orden descendente por último mensaje | `limit` 1–20 (¡no más de 20!); `offset` hasta 15.000.000; en `beta.v1` además `page.id`, `read`, `status` (OPEN/CLOSED), `type` (COMMON / POST_PURCHASE_ISSUE), `orderId` | swagger + <https://developer.allegro.pl/tutorials/how-to-manage-the-message-center-g05avyGlZUW> |
| GET | `/messaging/threads/{threadId}` | Detalle del hilo (interlocutor, participantes, pedidos, `subType`) | — | idem |
| PUT | `/messaging/threads/{threadId}/read` | Marcar leído/no leído (`{"read":"true"}`) | — | idem |
| GET | `/messaging/threads/{threadId}/messages` | Mensajes del hilo | paginado | idem |
| POST | `/messaging/threads/{threadId}/messages` | Responder **en** el hilo | **1 req/s por usuario**; `text` ≤ **2000 caracteres** | idem |
| POST | `/messaging/messages` | Iniciar conversación nueva (`recipient.login` + `order.id` + `text`) | **1 req/s por usuario** | idem |
| GET | `/messaging/messages/{messageId}` | Detalle de mensaje | — | idem |
| DELETE | `/messaging/messages/{messageId}` | Borrar mensaje | **Deprecado**, se eliminará | <https://developer.allegro.pl/tutorials/how-to-manage-the-message-center-g05avyGlZUW> |
| POST | `/messaging/message-attachments` | **Declarar** adjunto (`filename`, `size`) → `attachmentId` | `size` máx. **5.242.880 bytes (5 MB)** | swagger (`NewAttachmentDeclaration`) |
| PUT | `/messaging/message-attachments/{attachmentId}` | Subir binario con `Content-Type` = mime real | mimes aceptados: `image/png`, `image/gif`, `image/bmp`, `image/tiff`, `image/jpeg`, `application/pdf`; otro ⇒ 415 | <https://developer.allegro.pl/tutorials/how-to-manage-the-message-center-g05avyGlZUW> |
| GET | `/messaging/message-attachments/{attachmentId}` | Descargar adjunto | — | idem |

**Respuesta típica de mensaje** (campos útiles para un helpdesk): `id`, `status` (`VERIFYING` → `DELIVERED`), `type` (`MESSAGE_CENTER`), `createdAt`, `thread.id`, `author.role` (`BUYER`/`SELLER`), `text`, `relatesTo.offer.id`, `relatesTo.order.id`, `hasAdditionalAttachments`, `attachments[].mimeType`, `attachments[].status` (`NEW`/`SAFE`).

#### Cambio estructural 2026: "Problemy z zakupem" entran en `/messaging` 🕓

| Fecha | Cambio | Fuente |
|---|---|---|
| 3 ago 2026 | Cuentas normales empiezan a recibir *Problemy z zakupem* (problemas post-compra) en el Message Center (aún sin efecto en API) | <https://developer.allegro.pl/tutorials/how-to-manage-the-message-center-g05avyGlZUW> |
| 26 ago 2026 | Nueva versión `beta.v1` de `/messaging` (hilos + problemas post-compra) | <https://developer.allegro.pl/news/centrum-wiadomosci-dodalismy-nowe-funkcjonalnosci-na-sciezce-messaging-w-wersji-beta-v1-x5eegmZwniY> |
| **28 oct 2026** | Cuentas **firmowe**: los compradores **ya no abren "Dyskusje"**; los problemas post-compra se gestionan **solo** por `/messaging` (`type=POST_PURCHASE_ISSUE`). Las Dyskusje antiguas siguen en `/sale/issues` hasta cerrarse; a futuro `/sale/issues` será **solo reclamaciones** | <https://help.allegro.com/pl/sell/a/nowosci-i-zmiany-dla-sprzedajacych-w-pazdzierniku-i-grudniu-wwW071zPZhl> |

`subType` documentados (beta.v1) incluyen `PRODUCT_INCONSISTENT_WITH_THE_OFFER`, `PACKAGE_DELAYED`, `PACKAGE_DAMAGED`, `PACKAGE_LOST`, `PROBLEM_WITH_WITHDRAWAL_CANCELLATION_OF_PURCHASE`.
👉 **Implicación de diseño:** un helpdesk Allegro debe leer **dos** superficies al menos hasta 2027: `/messaging` (conversación + problemas post-compra) y `/sale/issues` (reclamaciones y Dyskusje heredadas).

### 1.4 Pedidos y tracking

| Método | Endpoint | Función | Nota | Fuente |
|---|---|---|---|---|
| GET | `/order/checkout-forms` | Lista de pedidos (filtros `status`, `buyer.login`, `lineItems.offer.id`, `boughtAt`) | aquí llega `messageToSeller` | <https://developer.allegro.pl/documentation> |
| GET | `/order/checkout-forms/{id}` | Detalle (líneas, dirección, entrega, pagos, `messageToSeller`) | — | idem |
| PUT | `/order/checkout-forms/{id}/fulfillment` | Estado de venta + **tracking** (`shipmentSummary.lineItemsSent`, `waybill`, carrier) | Dispara email de Allegro al comprador (opción **desactivada por defecto**, hay que activarla) | <https://developer.allegro.pl/news/zmieniamy-zasady-komunikacji-od-sprzedajacego-do-kupujacego-po-zakupie-eKlPlLRPZuD> |
| GET | `/order/events` | **Log de eventos de pedido** (`from` = último eventId); el sustituto real de los webhooks | polling | swagger |
| GET | `/order/carriers` | Lista de transportistas disponibles | rate limit 50 req/s | swagger |
| GET | `/order/checkout-forms/{id}/invoices` · `/order/{orderId}/billing-documents/*` | Facturas y documentos | — | swagger |
| POST | `/shipment-management/delivery-proposals/{orderId}` | Propuesta de envío (Ship with Allegro) | — | swagger |
| — | `/shipment-management/shipments*` | Crear/cancelar envío, etiqueta PDF, protocolo de entrega, recogida por mensajero, historial de estados | familia "Wysyłam z Allegro" | <https://developer.allegro.pl/tutorials/how-to-manage-parcels-via-ship-with-allegro-ZM9YAyGKWTV> |
| GET | `/fulfillment/orders/{orderId}/parcels` · `/fulfillment/returns/refund-dispositions` | One Fulfillment by Allegro (FBA-like) | — | swagger |

Transportistas: Allegro no publica en el spec una lista cerrada de códigos; `/order/carriers` la devuelve en runtime (InPost/Paczkomaty, DPD, DHL, Poczta Polska/Pocztex, UPS, Orlen Paczka, etc. — ⚠️ lista no verificada exhaustivamente en fuente oficial). En `fulfillment` el `carrierId` debe ser uno de los devueltos por `/order/carriers`.

### 1.5 Devoluciones

| Aspecto | Dato verificado | Fuente |
|---|---|---|
| Endpoints | `GET /order/customer-returns` (BETA) con filtros `orderId`, `buyer.email`, `buyer.login`, `items.offerId`, `parcels.waybill`, `customerReturnId`; `GET /order/customer-returns/{customerReturnId}`; `GET .../{id}/files` (PDF del formulario de devolución); `POST .../{id}/rejection` (**rechazar el reembolso**, BETA) | <https://developer.allegro.pl/swagger.yaml> |
| Rate limit del recurso | **25 req/s por usuario** y 50 req/s por `clientId` (documentado en la descripción del endpoint) | idem |
| Quién paga el envío de vuelta | **El comprador**, salvo que el vendedor acepte pagarlo o **no le haya informado** antes de la compra de que corre de su cuenta | <https://help.allegro.com/pl/sell/a/reklamacje-i-zwroty-od-kupujacych-najczesciej-zadawane-pytania-lL5oex6EdiW> |
| Plazos | 14 días naturales para desistir; tras rellenar el formulario, **14 días** para despachar; el vendedor debe reembolsar en **14 días** desde la recepción | idem |
| Excepción Smart! | En pedidos Smart! **Allegro cubre el coste de la etiqueta de devolución** (el vendedor no paga el retorno) y devuelve al vendedor la cuota de envío Smart! (total o parcial) | <https://help.allegro.com/en/sell/a/allegro-smart-on-allegro-pl-information-for-sellers-with-a-regular-account-5LBGkBn3Os7> |
| Estado del reembolso | `POST /order/customer-returns/{id}/rejection` permite bloquear el reembolso si el artículo no cumple condiciones (con motivo). Es BETA y **no** crea una disputa formal | swagger |
| Métrica asociada | "Szybkie zwroty wpłat": 100 pts si reembolsas en ≤1 día desde la recepción; 0 pts si >5 días | <https://help.allegro.com/pl/sell/a/jak-przyznajemy-punkty-w-kazdej-z-miar-jakosci-sprzedazy-k1wmx7KYmIz> |

### 1.6 Reembolsos y disputas

#### Reembolsos (sí hay API)

| Método | Endpoint | Datos clave | Fuente |
|---|---|---|---|
| POST | `/payments/refunds` | `payment.id`, `order.id`, `commandId` (idempotencia), `reason` ∈ {`REFUND`,`COMPLAINT`,`PRODUCT_NOT_AVAILABLE`,`PAID_VALUE_TOO_LOW`,`OVERPAID`,`CANCELLED_BY_BUYER`,`NOT_COLLECTED`}, `lineItems[]`, `delivery`, `overpaid`, `surcharges`, `deposits`, `sellerComment` ≤250 | swagger |
| GET | `/payments/refunds` | Lista de reembolsos | idem |
| GET | `/payments/payment-operations` | Historial de operaciones de pago (para conciliar) | idem |

> ⚠️ **No confundir** `/order/refund-claims` con reembolsos al cliente: es la solicitud de **devolución de comisión** ("rabat transakcyjny") al vendedor, con estados `IN_PROGRESS`, `WAITING_FOR_PAYMENT_REFUND`, `GRANTED`, `REJECTED`, `APPEALED`… (tag *Commission refunds*).

#### Disputas y reclamaciones (`/sale/issues`)

| Método | Endpoint | Función | Fuente |
|---|---|---|---|
| GET | `/sale/issues` | Lista (`status` ∈ `DISPUTE_CLOSED/ONGOING/UNRESOLVED`, `CLAIM_SUBMITTED/ACCEPTED/REJECTED`; `checkoutForm.id`; `limit` ≤100) | <https://developer.allegro.pl/tutorials/how-to-manage-discussions-VL6Yr40e5t5> |
| GET | `/sale/issues/{issueId}` | Detalle: `type` (DISPUTE/CLAIM), `decisionDueDate`, `currentState.status`, `currentState.chatActive`, `currentState.returnRequired`, `expectations[]` (`REPAIR`,`EXCHANGE`,`REFUND`,`PARTIAL_REFUND`), `right` (`WARRANTY`/`COMPLAINT`), `reason.type` | idem |
| GET | `/sale/issues/{issueId}/chat` | Historial de mensajes del caso | idem |
| POST | `/sale/issues/{issueId}/message` | Enviar mensaje en el caso | idem |
| PUT | `/sale/issues/{issueId}/status` | **Cambiar estado de la reclamación** (`ACCEPTED` / `REJECTED_*` con motivo; soporta `partialRefund`) | swagger |
| POST/PUT | `/sale/issues/attachments` | Declaración + subida de adjuntos del caso | idem |

| Plazo legal/plataforma | Valor | Fuente |
|---|---|---|
| Primera respuesta del vendedor | **24 h** (excluye sábados, domingos y festivos PL) | <https://help.allegro.com/pl/sell/a/nowosci-i-zmiany-dla-sprzedajacych-w-pazdzierniku-i-grudniu-wwW071zPZhl> |
| Decisión de reclamación | `decisionDueDate` en el payload; métrica paga 50 pts si media <7 días | <https://help.allegro.com/pl/sell/a/jak-przyznajemy-punkty-w-kazdej-z-miar-jakosci-sprzedazy-k1wmx7KYmIz> |
| Si no respondes | el comprador puede marcar "no resuelto" (7 días si no llegó el producto, 14 días otros motivos) y pedir intervención de Allegro | <https://allegro.pl/pomoc/dla-kupujacych/allegro-ochrona-kupujacych/co-zrobic-aby-dostac-rekompensate-w-ramach-allegro-ochrony-kupujacych-KM54xY0avCo> |

### 1.7 Webhooks

**❌ Allegro REST API no ofrece webhooks.** Verificado por dos vías independientes:
1. La especificación oficial `swagger.yaml` (1,55 MB, 174 paths) **no contiene la palabra `webhook`** ni el objeto `callbacks` de OpenAPI 3.
2. La propia documentación y las peticiones de la comunidad siguen pidiendo notificaciones push; la respuesta oficial es *polling* (`/order/events`, `/sale/offer-events`, `/messaging/threads`).

| Necesidad | Sustituto real | Endpoint |
|---|---|---|
| Pedido nuevo / cambio | polling incremental | `GET /order/events?from=<lastEventId>` |
| Cambio en ofertas | polling | `GET /sale/offer-events` |
| Mensaje nuevo | polling de hilos (`read=false`) | `GET /messaging/threads?read=false` (beta.v1) |
| Caso nuevo | polling | `GET /sale/issues?status=...` |

👉 En la práctica se construye un **relay propio** (cron 30–60 s → detección → webhook interno). Es exactamente el patrón que usan los SaaS polacos del ecosistema.

### 1.8 Rate limits

| Nivel | Límite | Comportamiento | Fuente |
|---|---|---|---|
| Global por `Client ID` (o Software Statement en DCR) | **9.000 req/min** | 429 + bloqueo del Client ID **1 minuto** | <https://developer.allegro.pl/tutorials/basic-information-VL6YelvVKTn> |
| Por recurso | Límites menores documentados en cada endpoint (p. ej. mensajes 1 req/s; carriers 50 req/s; customer-returns 25 req/s) | 429 | swagger |
| Leaky bucket por `user.id` | Algoritmo leaky bucket en recursos seleccionados: al superar RPM **alarga la latencia**; con demasiada concurrencia ⇒ 429 | — | <https://developer.allegro.pl/tutorials/basic-information-VL6YelvVKTn> |

### 1.9 Políticas que penalizan y restringen la conversación 🕓 (crítico para el diseño)

**Restricción de comunicación iniciada por el vendedor** (vigente, despliegue escalonado 2025→2026):

| Regla | Detalle | Fuente |
|---|---|---|
| Prohibido iniciar contacto por email/Message Center para… | confirmar pedido o agradecer compra, confirmar pago, repetir nº de pedido o contenido, enlazar a página externa con el detalle, dar tracking si ya se aportó en Allegro/entrega Allegro, pedir valoración, pedir cambio/borrado de valoración, enviar facturas/e-paragons en PDF o enlace | <https://developer.allegro.pl/news/zmieniamy-zasady-komunikacji-od-sprzedajacego-do-kupujacego-po-zakupie-eKlPlLRPZuD> |
| Permitido | **Responder** a mensajes del comprador (incluye enviar factura o estado del pedido dentro de la respuesta) | idem |
| Desde Q1 2026 | Allegro **bloquea** emails/mensajes con contenido no permitido y avisa por email; reincidencia ⇒ pérdida de puntos de Jakość sprzedaży o sanciones de cuenta | idem |
| Desde Q2 2026 | Todos los emails del vendedor se entregan **dentro de plantillas de Allegro** (el original va adjunto) | idem |
| Mecanismo correcto | Usar los endpoints que disparan la notificación oficial: `POST /order/checkout-forms/{id}/invoice`, `PUT /order/checkout-forms/{id}/invoices/{invoiceId}/file`, `PUT /sale/user-ratings/{ratingId}/removal`, `PUT /order/checkout-forms/{orderId}/fulfillment` (requiere activar la opción en ajustes) | idem |

**Métricas de calidad (Jakość sprzedaży, máx. 400 pts; Super ≥230, Dobry 101–229):**

| Métrica | Regla | Rango | Fuente |
|---|---|---|---|
| **Terminowe odpowiedzi** | % de mensajes respondidos en **24 h** (sin sábados/domingos/festivos PL). Cuenta Message Center, "Zadaj pytanie sprzedającemu" y "Zapytaj o zakup", además de Dyskusje/Problemy | **+50 a −285** (10 pts por cada 1 % >95 %; −3 pts por cada 1 % <95 %) | <https://help.allegro.com/pl/sell/a/jak-przyznajemy-punkty-w-kazdej-z-miar-jakosci-sprzedazy-k1wmx7KYmIz> |
| **Szybkie zwroty wpłat** | Días medios para reembolsar desde la recepción | 0 a +100 (100 si ≤1 día) | idem |
| **Czas rozpatrzenia reklamacji** | Media de días para aceptar/rechazar reclamaciones | 0 a +50 (50 si <7 días) | idem |
| **Nierozwiązane sprawy klientów** | Ratio entre compensaciones pagadas por *Allegro Ochrona Kupujących* y nº de problemas+Dyskusje+reclamaciones (30 días) | 0 a **−200** | idem |

### 1.10 Particularidades: Allegro Smart! y Allegro Protect (Ochrona Kupujących)

| Programa | Qué es | Impacto en post-venta | Fuente |
|---|---|---|---|
| **Allegro Smart!** | Suscripción del comprador: envío gratis + **devoluciones gratis**; el vendedor paga una cuota de envío por pedido Smart! según valor | El vendedor **no paga la etiqueta de retorno** (la cubre Allegro) y recupera la cuota de envío Smart! cuando el comprador devuelve o no recoge; requisito: aceptar devoluciones gratis para lucir el badge | <https://help.allegro.com/en/sell/a/allegro-smart-on-allegro-pl-information-for-sellers-with-a-regular-account-5LBGkBn3Os7> · <https://help.allegro.com/pl/sell/c/allegro-smart> |
| **Allegro Protect / Ochrona Kupujących** | Fondo de compensación al comprador (no entrega, producto no conforme, incompleto, dañado, no reembolsado) | Si el vendedor no resuelve, el comprador pide compensación; Allegro puede **repercutir (regreso)** el importe en el vendedor y eso alimenta la métrica "Nierozwiązane sprawy" (−200 pts) | <https://allegro.pl/pomoc/dla-kupujacych/allegro-ochrona-kupujacych/co-zrobic-aby-dostac-rekompensate-w-ramach-allegro-ochrony-kupujacych-KM54xY0avCo> |

### 1.11 Allegro: automatizable vs manual

| Tarea | ¿Automatizable? | Cómo |
|---|---|---|
| Detectar hilo nuevo / no leído | ✅ | polling `GET /messaging/threads?read=false` (beta.v1) cada 60 s + relay propio |
| Leer conversación completa y contexto (pedido, oferta) | ✅ | `/threads/{id}/messages` + `relatesTo.order.id` → `/order/checkout-forms/{id}` |
| Responder con texto | ✅ | `POST /threads/{id}/messages` (≤2000 chars, 1 req/s) |
| Responder con captura/PDF | ✅ | declarar → PUT binario → referenciar `attachments[].id` |
| Adjuntar factura al pedido (dispara aviso oficial) | ✅ | `POST /order/checkout-forms/{id}/invoice` |
| Enviar email "libre" al comprador | ❌ **bloqueado** desde 2026 | usar Message Center respondiendo al comprador |
| Abrir conversación nueva "proactiva" | ⚠️ limitado | solo si no cae en categorías prohibidas |
| Gestionar devolución (leer) | ✅ | `/order/customer-returns` (BETA) |
| Rechazar reembolso de devolución | ✅ (BETA) | `POST /order/customer-returns/{id}/rejection` |
| Reembolsar | ✅ | `POST /payments/refunds` con idempotencia (`commandId`) |
| Responder disputa/reclamación | ✅ | `/sale/issues/{id}/message` + `PUT /status` |
| Notificación push en tiempo real | ❌ | no hay webhooks (polling) |
| Cambiar estado de pedido con tracking | ✅ | `PUT /order/checkout-forms/{id}/fulfillment` |
| Recibir evento en <5 s | ⚠️ | imposible nativo; 30–60 s por polling |

---

## 2. BOL.COM

### 2.1 Modelo de negocio, alta y entornos

| Aspecto | Dato | Fuente |
|---|---|---|
| Modelo | **Marketplace 3P con retailer propio**: bol vende y además aloja *partners* (Retailer API) y *suppliers* (1P). No existe "Vendor" para terceros en el mismo sentido que Amazon; hay Retailer (3P) y Supplier (proveedor de bol). | <https://api.bol.com/retailer/public/Retailer-API/index.html> |
| **"Bol Logistiek" = dos productos distintos** | ① **Verzenden via bol (VVB)**: bol compra la etiqueta y compromete la entrega; el partner sigue almacenando y entregando dentro de la ventana `earliest/latestHandoverDateTime`. `deliveryCode=VVB` + `fulfilment.method=FBR`. ② **Logistiek via bol (LVB / "Fulfilment by bol")**: bol almacena, envía **y gestiona devoluciones**; el stock entra por *replenishments*. | <https://api.bol.com/retailer/public/Retailer-API/v10/functional/retailer-api/verzenden-via-bol.html> · <https://partnerplatform.bol.com/en/idp/return-options> |
| Alta técnica | Credenciales en **Seller Dashboard (SDD) → Settings → Services → API Settings → Client credentials for the Retailer API**. Obligatorio registrar un **contacto técnico** que responda a bol en **≤2 días laborables** | <https://api.bol.com/retailer/public/Retailer-API/authentication.html> · <https://api.bol.com/retailer/public/Retailer-API/legal/definition-of-service-and-usage.html> |
| Producción | `https://api.bol.com/retailer/*` | idem |
| Auth | `https://login.bol.com/token` | idem |
| Demo | Entorno demo de la Retailer API (demo endpoints v10) | <https://api.bol.com/retailer/public/Retailer-API/demo/demo.html> |
| Versionado | **Por recurso**, no global: Offers v11, Orders/Returns/Shipping Labels/Invoices v10, Retailers v11 (beta), Subscriptions v11. `Accept: application/vnd.retailer.v10+json` | <https://partnerplatform.bol.com/en/nadp/new-version-management-strategy-api> |

### 2.2 Autenticación

| Flujo | Uso | Detalle | Fuente |
|---|---|---|---|
| **Client Credentials** | Integración propia directa | `POST https://login.bol.com/token`, Basic `base64(clientId:clientSecret)`, body `grant_type=client_credentials`, `Accept: application/json` | <https://api.bol.com/retailer/public/Retailer-API/authentication.html> |
| **Code Flow (SSO)** | Solo **integration partners listados** por bol; permite actuar en nombre de terceros | requiere aceptación en el programa de partners | idem |
| Token | JWT, `token_type: Bearer`, **`expires_in: 299` s** | Pedir tokens en exceso ⇒ riesgo de **bloqueo de IP** (aviso explícito en la doc) | idem |

### 2.3 Mensajería con el comprador — **no hay API** ❌

**Verificación dura:** la especificación OpenAPI oficial (`Retailer API v10 + v11`) expone **57 paths**; ninguno es de mensajería, chat, claims o refunds. Lista completa obtenida del spec: `/retailer/orders`, `/orders/{id}`, `/orders/cancellation`, `/shipments`, `/shipments/{id}`, `/transports/{id}`, `/returns`, `/returns/{id}`, `/returns/{rma-id}`, `/shipping-labels*`, `/offers*`, `/products*`, `/invoices*`, `/replenishments*`, `/subscriptions*`, `/retailer/insights*`…
Fuente: <https://api.bol.com/retailer/public/apispec/Retailer%20API%20-%20v10>

Lo que **sí** existe es un **buzón en el portal + puente por email**:

| Capacidad | Realidad operativa | Fuente |
|---|---|---|
| Bandeja "Customer questions" | En el Seller Dashboard; marca "abierta demasiado tiempo" a las **18 horas-reloj** (excluyendo fines de semana y festivos); ordenada por antigüedad | <https://partnerplatform.bol.com/en/idp/customer-questions-in-your-seller-account> |
| Notificación | Email al contacto general con enlace a la pregunta | idem |
| **Automatización oficial** | **Email integration**: la pregunta se reenvía al email de contacto; el partner la trata en su CRM y **la respuesta llega al cliente**; la respuesta queda registrada en el hilo. **Prohibido** usar auto-respuesta al recibir (bol ya avisa al cliente) | <https://partnerplatform.bol.com/en/idp/answer-customer-questions-in-your-own-crm-system> |
| SLA del canal email | "Even with email integration, we expect you to respond **within 24 hours**" | idem |
| Contacto iniciado por el vendedor | Botón **"Start customer contact yourself"**: nº de pedido + asunto + artículo; **hasta 2 años** después del pedido | <https://partnerplatform.bol.com/en/idp/customer-questions-in-your-seller-account> |
| Idiomas | Traducción automática NL/EN/FR en la bandeja y al responder; opción de atender francófonos (si no, lo hace el CS de bol en francés) | <https://partnerplatform.bol.com/en/idp/customer-service-setup> |
| Derivar a bol | "Need help with customer question" (4 motivos); la pregunta **desaparece de tu bandeja** mientras la tiene bol; esperan respuesta tuya en **24–48 h** o la devuelven a Partnerservice | <https://partnerplatform.bol.com/en/idp/help-with-a-customer-question> |
| Teléfono | Obligación de estar disponible **L–V 9:00–17:00**; el número se muestra al cliente solo en ese horario | <https://partnerplatform.bol.com/en/idp/customer-service-setup> |
| API | **No existe** | spec (arriba) |

> ⚠️ **No verificado**: el mecanismo exacto de enrutado de la respuesta por email (dirección `reply-to`/token del hilo). La doc solo afirma que "your response will then be sent directly to the customer". Hay que probarlo en una cuenta real antes de industrializarlo.

### 2.4 Pedidos y tracking

| Método | Endpoint | Función | Rate limit | Fuente |
|---|---|---|---|---|
| GET | `/retailer/orders` | Pedidos (`fulfilment-method=FBR|FBB`, `status=OPEN`, página) | 25/min | spec + <https://api.bol.com/retailer/public/ratelimits> |
| GET | `/retailer/orders/{order-id}` | Detalle (orderItems, `fulfilment.distributionParty`, dirección, `latestDeliveryDate`) | 25/s | idem |
| PUT | `/retailer/orders/cancellation` | **Responder a la solicitud de cancelación del cliente** (aceptar/rechazar con motivo) | 25/min | idem |
| POST | `/retailer/shipments` | Declarar envío: `orderItems`, `transport.transporterCode` + `trackAndTrace`, `expectedDeliveryDate` | 25/s | idem |
| GET | `/retailer/shipments/{id}` | Estado + `transportEvents[]` | 50/min | idem |
| PUT | `/retailer/transports/{transport-id}` | Corregir/actualizar track&trace | 10/s | idem |
| POST | `/retailer/shipping-labels/delivery-options` | Opciones de etiqueta (precio, `validUntilDate`, restricciones de paquete, `recommended`) | 240/min | idem |
| POST | `/retailer/shipping-labels` | Comprar etiqueta (necesita `shippingLabelOfferId`) | 240/min | idem |
| GET | `/retailer/shipping-labels/{id}` | Descargar PDF/etiqueta | 240/min | idem |
| GET | `/retailer/shipments/invoices/requests` · POST `/retailer/shipments/invoices/{shipment-id}` | Facturas de envío a clientes business | 25/min | idem |

| Aspecto | Dato | Fuente |
|---|---|---|
| `transporterCode` | String libre; la doc nombra **PostNL (TNT, TNT_BRIEF)**, **DHL**, **DPD**, **UPS**, **GLS**; la lógica de recomendación de etiqueta por dimensiones solo aplica a PostNL/TNT | <https://api.bol.com/retailer/public/Retailer-API/v10/functional/retailer-api/shipping-labels.html> |
| Penalización por etiqueta incorrecta | Si ignoras las `packageRestrictions` o usas etiqueta inadecuada ⇒ **penalización económica** descontada de la factura mensual | idem |
| Track & Trace como estándar | El estándar "Track & Trace" forma parte del quality score de bol | <https://partnerplatform.bol.com/en/idp/quality-score> |
| VVB | Ventana de entrega obligatoria (`earliestHandoverDateTime`/`latestHandoverDateTime`); envíos de noche (`timeFrameType=EVENING`) solo con etiqueta nocturna; puntos de recogida Albert Heijn/PostNL | <https://api.bol.com/retailer/public/Retailer-API/v10/functional/retailer-api/verzenden-via-bol.html> |

### 2.5 Devoluciones

| Aspecto | Dato | Fuente |
|---|---|---|
| Endpoints | `POST /retailer/returns` (crear en nombre del cliente), `GET /retailer/returns` (filtros `handled=true/false`, `fulfilmentMethod=FBR|FBB`), `GET /retailer/returns/{return-id}`, `PUT /retailer/returns/{rma-id}` (resolver por ítem) | <https://api.bol.com/retailer/public/Retailer-API/v10/functional/retailer-api/returns.html> |
| Granularidad | Se actúa **siempre por `rma-id`**, nunca por `return-id` | idem |
| Crear devolución a posteriori | Hasta **90 días** después de la fecha de envío, si el cliente devolvió sin registrarlo | idem |
| Plazo de resolución | **7 días** desde la recepción (bol pide margen porque el reembolso lo ejecuta él y el banco tarda) | <https://partnerplatform.bol.com/en/idp/handle-returns> |
| Quién paga el retorno | **Gratis para el cliente siempre** (condición por defecto de bol). El partner elige: **etiqueta de bol** (tarifa reducida, dirección NL/BE obligatoria) o **etiqueta propia**; si el artículo no va por paquetería normal, debe ofrecer **recogida gratuita** | <https://partnerplatform.bol.com/en/idp/return-options> |
| Plazos del cliente | 30 días para desistir; 14 días para despachar tras registrar; si tarda más ⇒ estado `EXPIRED` | idem + tabla de `handlingResult` |
| Resultados de gestión (`handlingResult`) | `RETURN_RECEIVED`, `EXCHANGE_PRODUCT`, `RETURN_DOES_NOT_MEET_CONDITIONS`, `REPAIR_PRODUCT`, `CUSTOMER_KEEPS_PRODUCT_PAID`, `STILL_APPROVED`, `CUSTOMER_KEEPS_PRODUCT_FREE_OF_CHARGE`, `RETURN_ITEM_LOST`, `EXPIRED`, `EXCESSIVE_RETURN`, `STILL_RECEIVED`, `CANCELLED_BY_CUSTOMER`, `FAILED_TO_CREATE_SHIPPING_LABEL` | <https://api.bol.com/retailer/public/Retailer-API/v10/functional/retailer-api/returns.html> |
| Quién reembolsa | **bol** ("Refunded through bol? **Yes**" en la tabla). El partner solo cambia el estado; bol ejecuta el abono y lo liquida en la factura | idem |
| Incidencias de retorno | **RLIM** (Return Lost In Mail) y "Return shipment damaged or missing" tienen proceso propio en el portal | <https://partnerplatform.bol.com/en/idp/return-shipment-damaged-or-missing> |
| LVB | Con Logistiek via bol las devoluciones van al centro de bol y **bol gestiona la incidencia** | <https://partnerplatform.bol.com/en/idp/return-options> |

### 2.6 Reembolsos y disputas

| Capacidad | ¿Existe API? | Realidad | Fuente |
|---|---|---|---|
| Reembolso al cliente | ❌ | Lo ejecuta bol al marcar el `handlingResult`. No hay endpoint de refund ni de ajuste | <https://api.bol.com/retailer/public/Retailer-API/v10/functional/retailer-api/returns.html> |
| Disputa formal / claim | ❌ | No hay objeto "dispute" en la API. Las incidencias se tratan vía **RLIM**, el buzón de *Customer questions* o **Partnerservice** (chat/teléfono) | spec + <https://partnerplatform.bol.com/en/sdp/service-support> |
| Compensación por pérdida/daño | ❌ (manual) | Se abre incidencia; no hay endpoint de resolución | ⚠️ (proceso de portal, no documentado como API) |
| Cancelación solicitada por el cliente | ✅ | Evento `ORDER_ITEM_CANCELLATION_REQUEST` + `PUT /retailer/orders/cancellation` | <https://api.bol.com/retailer/public/Retailer-API/v11/functional/subscriptions-api/supported-event-types.html> |
| Facturas a clientes business | ✅ | `/retailer/invoices`, `/retailer/shipments/invoices/*` | spec |

### 2.7 Webhooks (Subscriptions API v11) ✅

bol **sí** tiene push. Suscripción con firma; entrega por **Webhooks**, **GCP Pub/Sub** o **AWS SQS**.

| Evento (`resource`) | Tipos | Delivery methods | Uso en atención al cliente | Fuente |
|---|---|---|---|---|
| `ORDER` | `ORDER_CREATED`, `ORDER_ITEM_CANCELLATION_REQUEST` | **Webhooks**, Pub/Sub, SQS | nuevo pedido / cancelación solicitada | <https://api.bol.com/retailer/public/Retailer-API/v11/functional/subscriptions-api/supported-event-types.html> |
| `SHIPMENT` | `UPDATE_TRANSPORT_EVENT` | **Webhooks**, Pub/Sub, SQS | incidencia de transporte (retraso, entrega fallida) | idem |
| `PROCESS_STATUS` | `SUCCESS`, `FAILURE`, `TIMEOUT` | **Webhooks**, Pub/Sub, SQS | resultado de operaciones asíncronas | idem |
| `PRICE_STAR_BOUNDARY` | `CHANGE` | Pub/Sub, SQS | precios | idem |
| `COMPETING_OFFER` | `CHANGE` | Pub/Sub, SQS | competitividad | idem |
| `OFFERS_FOR_SALE` / `OFFERS_NOT_FOR_SALE` | — | Pub/Sub, SQS | visibilidad de oferta | idem |

Endpoints: `POST/GET /retailer/subscriptions`, `GET/DELETE/PATCH /retailer/subscriptions/{id}`, `POST /retailer/subscriptions/test/{id}`, `GET /retailer/subscriptions/signature-keys` (verificación de firma; 10/h).

> ⚠️ **No existe** evento de "mensaje nuevo del cliente" — coherente con la ausencia de API de mensajería.

### 2.8 Rate limits

| Recurso | Límite | Fuente |
|---|---|---|
| `/retailer/orders` (lista) | 25/min | <https://api.bol.com/retailer/public/ratelimits> |
| `/retailer/orders/{id}` | 25/s | idem |
| `/retailer/orders/cancellation` | 25/min | idem |
| `/retailer/shipments` GET / POST | 25/min / 25/s | idem |
| `/retailer/shipments/{id}` | 50/min | idem |
| `/retailer/transports/{id}` | 10/s | idem |
| `/retailer/returns` y `/returns/*` | 20/min | idem |
| `/retailer/shipping-labels*` | 240/min | idem |
| `/retailer/subscriptions*` | 10/s | idem |
| OpenAPI legacy con JWT | 4 req/s (14.400/h) | <https://api.bol.com/retailer/public/Retailer-API/authentication.html> |

Reglas de convivencia: usar **headers de rate limit** de cada respuesta, no hacer batching (bol pide enfoque *event-oriented*), y los 429 reiterados se monitorizan (contacto proactivo de bol). Fuente: <https://api.bol.com/retailer/public/Retailer-API/ratelimits.html>

### 2.9 Estándares de servicio que penalizan

| Estándar | Regla | Consecuencia | Fuente |
|---|---|---|---|
| **Response time** | **90 % de las consultas en 24 h**; ≥10 consultas nuevas sin responder en 24 h y <90 % ⇒ **strike** | strike → quality score; email de aviso los miércoles | <https://partnerplatform.bol.com/en/idp/response-time> |
| **Customer questions** | % de consultas por artículo frente a un estándar **dinámico por categoría** | afecta GrowStart y quality score | <https://partnerplatform.bol.com/en/idp/customer-questions> |
| **Returns** | % de artículos devueltos vs estándar dinámico | **no genera strike**, pero pesa en quality score | <https://partnerplatform.bol.com/en/idp/returns> |
| **Items on time / Cancellations / Track & Trace** | estándares de servicio | strikes + quality score | <https://partnerplatform.bol.com/en/idp/service-standards> |
| **Quality score** | media ponderada de 5 estándares en **22 semanas**, 0–100; **mínimo 65**, beneficios ≥70 | sustituirá al performance score y alimentará el buy box | <https://partnerplatform.bol.com/en/idp/quality-score> |
| Disponibilidad telefónica | L–V 9:00–17:00 | se muestra el teléfono al cliente | <https://partnerplatform.bol.com/en/idp/customer-service-setup> |

### 2.10 Particularidades: el CS de bol absorbe parte del flujo

| Situación | Quién atiende | Fuente |
|---|---|---|
| Pedido FBR (envío propio) | **El partner** (bandeja Customer questions) | <https://partnerplatform.bol.com/en/idp/customer-questions-in-your-seller-account> |
| Pedido **LVB / Logistiek via bol** | bol gestiona envío, devoluciones y —según fuente secundaria— garantía y atención al cliente | ⚠️ <https://www.consumentenbond.nl/online-kopen/externe-verkoop-via-bol-com> (no confirmado en la doc del partner) |
| Cliente francófono sin atención FR del partner | **CS de bol en francés**, pidiendo al partner info con SLA de **8 h** | <https://partnerplatform.bol.com/en/idp/customer-service-setup> |
| Pregunta que el partner no puede resolver | Se deriva a bol ("Action from bol is required", "not meant for me", "advice") y bol puede **tomarla** | <https://partnerplatform.bol.com/en/idp/help-with-a-customer-question> |
| Cualquier cliente | bol tiene **CS 24/7** propio (teléfono/chat); el partner no ve esa conversación salvo que se la deriven | <https://over.bol.com/en/contact> |

### 2.11 bol: automatizable vs manual

| Tarea | ¿Automatizable? | Cómo |
|---|---|---|
| Recibir pedido nuevo | ✅ push | Subscription `ORDER`/`ORDER_CREATED` (Webhook) |
| Detectar cancelación solicitada | ✅ push | `ORDER_ITEM_CANCELLATION_REQUEST` |
| Aceptar/rechazar cancelación | ✅ | `PUT /retailer/orders/cancellation` |
| Declarar envío + tracking | ✅ | `POST /retailer/shipments` |
| Comprar etiqueta | ✅ | `delivery-options` → `shipping-labels` → GET PDF |
| Actualizar tracking | ✅ | `PUT /retailer/transports/{id}` |
| Leer devoluciones pendientes | ✅ | `GET /retailer/returns?handled=false` |
| Resolver devolución (aceptar/intercambio/reparar/rechazar) | ✅ | `PUT /retailer/returns/{rma-id}` |
| **Reembolsar** | ❌ | lo hace bol al aceptar |
| Crear devolución a posteriori | ✅ | `POST /retailer/returns` (≤90 días) |
| **Leer pregunta del cliente** | ⚠️ | email integration → IMAP/Graph en el CRM (no API) |
| **Responder al cliente** | ⚠️ | responder al email del hilo (a validar) o portal |
| Adjuntar imagen/PDF en la respuesta | ⚠️ | por email (límites del cliente de correo, no de bol) |
| Disputa / claim / RLIM | ❌ | portal + Partnerservice |
| Derivar pregunta a bol | ❌ | portal |
| Push de mensaje nuevo | ❌ | no existe |

---

## 3. Comparativa operativa (para decidir arquitectura)

| Dimensión | Allegro | bol.com | Consecuencia |
|---|---|---|---|
| Canal de conversación | API completa, bidireccional | Portal + email | Allegro: helpdesk nativo. bol: parser de email + consola |
| Identidad del comprador | `login` Allegro (no email) | nombre + nº pedido; email **no** se expone en la API | GDPR-friendly en ambos, pero bol obliga a responder "a ciegas" desde el CRM |
| Adjuntos | API con mime validado (5 MB) | email | Allegro permite evidencias fotográficas sistemáticas |
| Push | ❌ polling | ✅ webhooks (pedido/envío/status) | bol gana en operaciones, pierde en conversación |
| Refund | ✅ API idempotente | ❌ lo ejecuta bol | Allegro exige control de fraude; bol exige control de `handlingResult` |
| Disputas | ✅ API + adjuntos + estados | ❌ | Allegro: SLA automatizable; bol: manual |
| Métrica de respuesta | 24 h / 95 % → hasta −285 pts de 400 | 24 h / 90 % → strike | Allegro castiga más el detalle fino; bol castiga por umbral |
| Riesgo de bloqueo por mensajería | Alto (contenido prohibido, 2026) | Medio (auto-respuesta prohibida) | ambos obligan a respuestas "humanas" |

---

## 4. Arquitectura recomendada (resumen)

```
                    ┌─────────────── Allegro ───────────────┐
cron 60s ──► poll /messaging/threads?read=false ──► normalize ─┐
cron 60s ──► poll /sale/issues (CLAIM_*)        ──► normalize ─┤
cron 60s ──► poll /order/events?from=last       ──► normalize ─┤
                                                               ├─► Case Store (SKU, pedido, historial, SLA 24h)
                    ┌─────────────── bol ─────────────────┐    │
webhook  ──► ORDER / SHIPMENT / PROCESS_STATUS ──► normalize ──┤
IMAP/Graph ─► Customer questions (email integration) ──────────┘
                                                               │
                              ┌────────────────────────────────┴────────┐
                              ▼                                         ▼
                    Draft AI (políticas por canal)            Human-in-the-loop
                    · Allegro: texto ≤2000 + adjuntos          · refunds > umbral
                    · bol: respuesta email (sin auto-ack)      · rechazos de devolución
                              │                                         │
                              ▼                                         ▼
                    POST /messaging/threads/{id}/messages      email reply / portal
                    POST /payments/refunds                     PUT /returns/{rma-id}
```

Reglas de oro:
1. **Nunca** iniciar contacto proactivo en Allegro fuera de las categorías permitidas (§1.9) — usar los endpoints que disparan avisos oficiales.
2. **Nunca** auto-responder en bol al recibir la pregunta (prohibido explícitamente); responder dentro de 24 h con contenido real.
3. Idempotencia obligatoria en refunds Allegro (`commandId`) y en `PUT /returns/{rma-id}` (bol permite múltiples actualizaciones).
4. Reloj de SLA: Allegro excluye fines de semana/festivos PL; bol excluye fines de semana y festivos NL/BE según país del vendedor.

---

## 5. No verificado / a validar antes de construir

| # | Punto | Por qué importa | Cómo validarlo |
|---|---|---|---|
| 1 | Mecánica exacta de respuesta por email en bol (`reply-to`, cabeceras, si exige asunto/ID) | Es la única vía de automatización de conversación | Prueba real en cuenta sandbox/producción con una pregunta propia |
| 2 | Lista cerrada de `transporterCode` válidos en bol | Un código inválido rompe `POST /shipments` | Leer enum del spec v11 o probar en demo |
| 3 | Lista de `carrierId` de Allegro | Igual, en `PUT /fulfillment` | `GET /order/carriers` en producción |
| 4 | Cobertura real de `POST_PURCHASE_ISSUE` en `beta.v1` para cuentas ES/empresa fuera de PL | La migración anunciada es para vendedores PL; el timing por país no está claro | Sandbox + cuenta real desde 28-oct-2026 |
| 5 | Si bol aplica strike por "Customer questions" además de "Response time" | Cambia el diseño de priorización | Panel *Performance* de una cuenta real |
| 6 | Alcance exacto del CS de bol en LVB (¿asume garantía y reclamaciones?) | Determina cuánto helpdesk hay que montar | Contrato de partner LVB / Partnerservice |
| 7 | Límites de tasa efectivos por `clientId` en Allegro para `/messaging` (¿1 req/s global o por usuario?) | El texto dice "for a user" | Prueba de carga en sandbox |
| 8 | Vigencia de tarifas del "bol retourlabel" (cambio 9-sep-2026) | Coste de devolución | <https://partnerplatform.bol.com/nl/cdp/bol-retourlabel-nl-be> |

---

## 6. Fuentes

**Allegro**
- Documentación y referencia: <https://developer.allegro.pl/documentation> · OpenAPI: <https://developer.allegro.pl/swagger.yaml>
- Info básica, sandbox y rate limits: <https://developer.allegro.pl/tutorials/basic-information-VL6YelvVKTn>
- OAuth (4 flujos, tokens): <https://developer.allegro.pl/tutorials/authentication-and-authorization-m09BlVyo7iY> · <https://developer.allegro.pl/auth/>
- Message Center: <https://developer.allegro.pl/tutorials/how-to-manage-the-message-center-g05avyGlZUW> · anuncio original: <https://developer.allegro.pl/news/udostepnilismy-zasoby-do-zarzadzania-centrum-wiadomosci-3AnleYxX5sL> · beta.v1: <https://developer.allegro.pl/news/centrum-wiadomosci-dodalismy-nowe-funkcjonalnosci-na-sciezce-messaging-w-wersji-beta-v1-x5eegmZwniY>
- Dyskusje y reclamaciones: <https://developer.allegro.pl/tutorials/how-to-manage-discussions-VL6Yr40e5t5>
- Pedidos/envíos: <https://developer.allegro.pl/tutorials/process-orders-PgPMlWDr8Cv> · <https://developer.allegro.pl/tutorials/how-to-manage-parcels-via-ship-with-allegro-ZM9YAyGKWTV>
- Nueva política de comunicación 2026: <https://developer.allegro.pl/news/zmieniamy-zasady-komunikacji-od-sprzedajacego-do-kupujacego-po-zakupie-eKlPlLRPZuD>
- Métricas de calidad: <https://help.allegro.com/pl/sell/a/jak-przyznajemy-punkty-w-kazdej-z-miar-jakosci-sprzedazy-k1wmx7KYmIz>
- Devoluciones/reclamaciones (FAQ oficial): <https://help.allegro.com/pl/sell/a/reklamacje-i-zwroty-od-kupujacych-najczesciej-zadawane-pytania-lL5oex6EdiW>
- Cambios oct/dic 2026 (fin de Dyskusje): <https://help.allegro.com/pl/sell/a/nowosci-i-zmiany-dla-sprzedajacych-w-pazdzierniku-i-grudniu-wwW071zPZhl>
- Smart!: <https://help.allegro.com/en/sell/a/allegro-smart-on-allegro-pl-information-for-sellers-with-a-regular-account-5LBGkBn3Os7> · <https://help.allegro.com/pl/sell/c/allegro-smart>
- Allegro Ochrona Kupujących: <https://allegro.pl/pomoc/dla-kupujacych/allegro-ochrona-kupujacych/co-zrobic-aby-dostac-rekompensate-w-ramach-allegro-ochrony-kupujacych-KM54xY0avCo>

**bol.com**
- Portal partner API: <https://api.bol.com/retailer/public/Retailer-API/index.html>
- Autenticación: <https://api.bol.com/retailer/public/Retailer-API/authentication.html> · Definition of Service (contacto técnico 2 días): <https://api.bol.com/retailer/public/Retailer-API/legal/definition-of-service-and-usage.html>
- Rate limits: <https://api.bol.com/retailer/public/Retailer-API/ratelimits.html> · valores: <https://api.bol.com/retailer/public/ratelimits>
- Spec OpenAPI: <https://api.bol.com/retailer/public/apispec/Retailer%20API%20-%20v10>
- Returns: <https://api.bol.com/retailer/public/Retailer-API/v10/functional/retailer-api/returns.html>
- Shipping labels: <https://api.bol.com/retailer/public/Retailer-API/v10/functional/retailer-api/shipping-labels.html>
- Verzenden via bol: <https://api.bol.com/retailer/public/Retailer-API/v10/functional/retailer-api/verzenden-via-bol.html>
- Subscriptions / eventos: <https://api.bol.com/retailer/public/Retailer-API/v11/functional/subscriptions-api/supported-event-types.html> · <https://api.bol.com/retailer/public/Retailer-API/v11/functional/subscriptions-api/subscriptions.html>
- Preguntas de clientes (portal): <https://partnerplatform.bol.com/en/idp/customer-questions-in-your-seller-account>
- Email integration / CRM: <https://partnerplatform.bol.com/en/idp/answer-customer-questions-in-your-own-crm-system>
- Derivar a bol: <https://partnerplatform.bol.com/en/idp/help-with-a-customer-question>
- Customer service setup (horario, FR): <https://partnerplatform.bol.com/en/idp/customer-service-setup>
- Response time (90 %/24 h, strikes): <https://partnerplatform.bol.com/en/idp/response-time>
- Customer questions (estándar): <https://partnerplatform.bol.com/en/idp/customer-questions>
- Returns (estándar): <https://partnerplatform.bol.com/en/idp/returns>
- Quality score: <https://partnerplatform.bol.com/en/idp/quality-score> · Service standards: <https://partnerplatform.bol.com/en/idp/service-standards>
- Devoluciones operativas: <https://partnerplatform.bol.com/en/idp/handle-returns> · opciones: <https://partnerplatform.bol.com/en/idp/return-options>
- Versión por recurso: <https://partnerplatform.bol.com/en/nadp/new-version-management-strategy-api>
- Fuente secundaria (LVB incluye CS): <https://www.consumentenbond.nl/online-kopen/externe-verkoop-via-bol-com> ⚠️

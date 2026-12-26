# Temu y Kaufland: capacidades de API para atención al cliente post-venta

**Fecha:** 2026-11-28
**Alcance:** automatización de atención post-venta (mensajería, pedidos, tracking, devoluciones, reembolsos, disputas, webhooks) para un vendedor español/europeo.
**Método:** documentación oficial de desarrolladores + verificación cruzada con integradores (ChannelEngine, Linnworks). Cada afirmación lleva URL. Lo no verificado se marca explícitamente.

**Convención de fiabilidad**
- ✅ **Oficial** — documentación de desarrollador del marketplace.
- 🟡 **Oficial indirecto** — página oficial de seller/ayuda (no API).
- 🔵 **Secundario** — integrador/ERP o prensa especializada; no contractual.

---

## 0. Resumen ejecutivo (lo que decide todo)

| | **Temu** | **Kaufland** |
|---|---|---|
| Modelo | Marketplace 3P **con matices**: full-managed / semi-managed (SEMI) / local (LOCAL) | Marketplace **3P puro** (contrato comprador↔vendedor) |
| ¿API para sellers ES? | ✅ sí, pero **solo si eres SEMI o LOCAL** (el full-managed está bloqueado) | ✅ sí, sin restricción de modelo |
| **API de mensajería con el comprador** | ❌ **NO EXISTE** | ✅ **SÍ, completa** (leer + escribir + adjuntos) |
| Webhook de "nuevo mensaje" | ❌ no aplica (no hay mensajes) | ❌ **no existe** (hay que hacer polling) |
| Refund por API | 🟡 solo reembolso total de un after-sales existente | ✅ total y **parcial**, importe libre en céntimos |
| Rechazar devolución por API | ❌ no | ✅ sí (`/reject`) |
| Automatizable por API | **~35–45 %** del flujo post-venta | **~90–95 %** |
| Veredicto para agente IA de CS | **No viable en mensajería**. Solo back-office | **Muy viable**. Es el mejor de los dos con diferencia |

> **Hallazgo crítico #1:** Temu no expone ninguna API de chat/mensajes al vendedor. De ~155 endpoints documentados, **cero** son de mensajería. Un agente IA conversacional no puede operar en Temu.
>
> **Hallazgo crítico #2:** Kaufland tiene API de tickets completa, pero **no emite push notification de ticket nuevo ni de mensaje nuevo**. La lista de eventos es cerrada y no los incluye. El agente debe hacer polling.

---

# PARTE 1 — TEMU

## 1.1 Modelo de negocio (condiciona TODO)

Temu (WhaleCo Inc. / PDD Holdings) opera **tres modelos de venta distintos**, y la API se comporta de forma distinta en cada uno:

| Modelo | Quién pone precio | Quién envía | Quién atiende al comprador | ¿API útil? |
|---|---|---|---|---|
| **Full-managed / cross-border** | Temu | Temu (desde almacén Temu) | Temu | ❌ bloqueada |
| **Semi-managed (SEMI)** | Vendedor (precio neto + margen Temu) | Vendedor (stock en mercado destino) | Vendedor | ✅ |
| **Local (LOCAL)** | Vendedor (precio neto + margen Temu) | Vendedor | Vendedor | ✅ |

Fuentes:
- Modelos y reparto de responsabilidades: 🔵 https://es.ecom.care/base-de-conocimiento/temu-totalmente-gestionado-vs-semigestionado
- Programa de vendedor local en España desde 2024, con fulfillment propio o 3PL: 🟡 https://azestudio360.com/blog/temu-seller-espana-como-vender-en-el-marketplace-del-momento/ y 🔵 https://www.shopify.com/es/blog/como-vender-en-temu
- **Prueba técnica del bloqueo**: `bg.order.list.v2.get` devuelve error `140020001` — *"This interface does not support cross-border sellers. Please check whether the store bound to the token is a SEMI or LOCAL store!"* 🔵 https://docs.intelligent.page/connectors/temu
- `mallType` en la respuesta de `bg.open.accesstoken.create` distingue el modelo: ✅ https://partner.temu.com/documentation?menu_code=fb16b05f7a904765aac4af3a24b87d4a&sub_menu_code=82674d12ebe64af2820d62ebbc2ecc16

**Implicación operativa:** antes de diseñar nada hay que confirmar el `mallType` del token. Si es cross-border full-managed, **no hay proyecto**. En SEMI/LOCAL, el vendedor es responsable de atención al cliente, devoluciones y disputas — pero sin herramienta de chat por API (ver 1.3).

**Precio:** en el modelo local el vendedor **no fija el PVP visible**; declara cuánto quiere recibir y Temu aplica su margen (🔵 Shopify ES, ibid.).

## 1.2 Autenticación y portal de developer

| Concepto | Dato | Fuente |
|---|---|---|
| Portal EU | https://partner-eu.temu.com | ✅ https://partner-eu.temu.com/documentation?menu_code=5058adcda6ed468cb83d57d1304b0149&sub_menu_code=44e29056a40a434d9b7b141f59128c74 |
| Portal US / Global | https://partner-us.temu.com · https://partner.temu.com | ✅ ibid. |
| Portal China (cross-border) | https://partner.kuajingmaihuo.com | ✅ https://partner-eu.temu.com/documentation?menu_code=5058adcda6ed468cb83d57d1304b0149 |
| Host API EU | `POST https://openapi-b-eu.temu.com/openapi/router` (DE, IT, FR, **ES**, UK) | ✅ https://partner.temu.com/documentation?menu_code=38e79b35d2cb463d85619c1c786dd303&sub_menu_code=8311de2b2d434e4d805e88413ab815d8 |
| Host API US / Global | `openapi-b-us.temu.com` / `openapi-b-global.temu.com` | ✅ ibid. |
| Método | **solo POST**, JSON, todo va al router único con parámetro `type` = nombre del método | ✅ ibid. |
| Firma | MD5(`app_secret` + concat ordenada de claves+valores + `app_secret`), MAYÚSCULAS | ✅ https://partner.temu.com/documentation?menu_code=38e79b35d2cb463d85619c1c786dd303&sub_menu_code=d221eb4428114e46b91f0e99277891ec |
| Parámetros comunes | `type`, `app_key`, `access_token`, `sign`, `timestamp` (±300 s), `data_type`, `version` | ✅ https://partner.temu.com/documentation?menu_code=fb16b05f7a904765aac4af3a24b87d4a&sub_menu_code=82674d12ebe64af2820d62ebbc2ecc16 |
| Tipos de partner | Solo **Developer** online; Service Providers por email a partner@temu.com | ✅ https://partner-eu.temu.com/documentation?menu_code=5058adcda6ed468cb83d57d1304b0149 |
| Alta app propia | Crear cuenta Partner → vincular Seller Center (cuenta **primaria**) → datos de app → cuestionarios de compliance/seguridad → aprobación | ✅ https://partner-eu.temu.com/documentation?menu_code=5058adcda6ed468cb83d57d1304b0149&sub_menu_code=44e29056a40a434d9b7b141f59128c74 |
| Límites de alta | 1 Seller Center ↔ 1 Partner Platform; 1 app propia por Seller Center; 1 Partner Platform puede gestionar varias tiendas | ✅ ibid. |
| Autorización OAuth | Manual (token copiado a mano) o Callback (`code` → `access_token`, recomendado). In-app authorization anunciada | ✅ https://partner.temu.com/documentation?menu_code=38e79b35d2cb463d85619c1c786dd303 |
| Endpoint canje de code | `bg.open.accesstoken.create` (code caduca en 10 min, un solo uso) | ✅ https://partner.temu.com/documentation?menu_code=fb16b05f7a904765aac4af3a24b87d4a&sub_menu_code=82674d12ebe64af2820d62ebbc2ecc16 |
| Consulta/renovación token | `bg.open.accesstoken.info.get` | ✅ https://www.postman.com/temu-open/temu-open-platform/overview |
| **Sandbox** | ⚠️ **No documentado públicamente**. No se encontró entorno de pruebas separado; el portal es una SPA que exige login, lo que impide verificarlo. **NO VERIFICADO** | — |
| Colección Postman | Pública, con pre-request script de firma | ✅ https://partner.temu.com/documentation?menu_code=38e79b35d2cb463d85619c1c786dd303&sub_menu_code=d221eb4428114e46b91f0e99277891ec |

> ⚠️ **Nota metodológica importante:** el portal `partner*.temu.com` es una SPA React; `webfetch` sin navegador devuelve "You need to enable JavaScript". El catálogo de endpoints usado aquí viene del **mirror público sincronizado diariamente** desde el portal, con timestamps "Last update" preservados: https://github.com/opastorello/temu-api-docs (294 ficheros, última sync 2026-11-28). 🔵 Es fiable en estructura; conviene re-verificar semántica de campos en navegador antes de implementar.

## 1.3 Mensajería con el comprador — ❌ NO EXISTE

**Esta es la conclusión más importante del informe.**

El catálogo completo (`apis.json`, 155 endpoints) está organizado en 11 dominios: `authorization`, `product`, `order`, `shipping`, `returns`, `promotions`, `compliance`, `ads`, `warehouse`, `flash`, `webhook`. **No hay ningún dominio `im`, `message`, `chat`, `conversation` ni `customer_service`.**

Verificación realizada:
- Listado íntegro de endpoints: 🔵 https://raw.githubusercontent.com/opastorello/temu-api-docs/master/apis.json
- Índice de referencia por dominio: 🔵 https://github.com/opastorello/temu-api-docs

| Pregunta | Respuesta |
|---|---|
| ¿API de mensajes/chat? | ❌ **No** |
| ¿Endpoints? | Ninguno. El único `message` del catálogo es `bg.tmc.message.update`, que **no es mensajería**: es el endpoint para *suscribirse a eventos webhook* |
| ¿Mensajes libres? | ❌ |
| ¿Plantillas? | ❌ |
| ¿Adjuntos/imágenes? | ❌ |
| ¿Leer histórico? | ❌ |
| ¿Webhook "nuevo mensaje"? | ❌ |
| ¿Dónde se atiende entonces? | **Seller Center → pestaña de mensajes/CS**, manual. En full-managed lo hace Temu |

**Confirmación por integradores (fuente independiente):**
- ChannelEngine lista las features de Temu y **no incluye mensajería**; y añade explícitamente: *"All return disputes and rejections must be handled directly in the Temu Seller Center"*: 🔵 https://support.channelengine.com/hc/en-us/articles/37953752722205-Temu-marketplace-guide
- Linnworks: features soportadas = inventario, pedidos, dispatch, listings, cancelaciones. **Sin mensajería**: 🔵 https://docs.linnworks.com/articles/documentation/temu-channel-integration
- Un conector MCP de terceros lo dice sin rodeos: *"Refunding, return labels and return decisions are not part of this connector"*: 🔵 https://anythingmcp.com/guides/temu-to-mcp

**Qué existe en su lugar:** en el flujo post-venta, la comunicación comprador↔vendedor en Temu pasa por el **chat de la app**, y el propio Temu actúa de intermediario. El campo `applyOperatorRole` del evento de after-sales incluye el valor `3 = platform customer service`, es decir, **Temu puede abrir y gestionar él mismo un caso de posventa** ✅ https://raw.githubusercontent.com/opastorello/temu-api-docs/master/api-integration-guide/44-the-event-of-webhook.md

> **Consecuencia para un agente IA:** el 100 % de la conversación con el comprador en Temu es manual o vía RPA/scraping (prohibido por ToS en la mayoría de plataformas y no cubierto aquí). No se puede construir un agente conversacional de atención al cliente sobre la API de Temu.

## 1.4 Pedidos y tracking

| Función | Endpoint | Notas |
|---|---|---|
| Listar pedidos | `bg.order.list.v2.get` | v2 |
| Detalle | `bg.order.detail.v2.get` | |
| Info de envío (cifrada) | `bg.order.shippinginfo.v2.get` | requiere descifrado |
| Descifrar dirección | `bg.order.decryptshippinginfo.get` | endpoint aparte, PII |
| Paquetes sin enviar | `bg.order.unshipped.package.get` | |
| Envíos combinados | `bg.order.combinedshipment.list.get` | |
| Importe del pedido | `bg.order.amount.query`, `temu.order.amount.v2.query` | |
| Cancelación (solicitud) | `temu.order.cancel.appeal.apply` + `.result.get` | |
| Cancelación por falta de stock | `temu.order.cancel.outofstock.apply` + `.result.get` | |
| Crear envío | `bg.logistics.shipment.create` | |
| Confirmar envío | `bg.logistics.shipment.v2.confirm`, `bg.logistics.shipment.sub.confirm` | |
| Documento/etiqueta | `bg.logistics.shipment.document.get`, `temu.logistics.label.list.get` | |
| Tracking | `temu.track.trackinginfo.get` | |
| Recogida | `temu.logistics.shipment.pickup.reservation.create/cancel/result.get` | |

Fuente: 🔵 https://raw.githubusercontent.com/opastorello/temu-api-docs/master/apis.json

**Modelo de pedido:** `parentOrderSn` (formato `PO-211-xxxx`, 211 = regionId ES/EU) → N `orderSn` (una por línea/SKU). Estados: Pending → Unshipped → Shipped → Delivered / Canceled. ✅ https://raw.githubusercontent.com/opastorello/temu-api-docs/master/api-integration-guide/34-order-guide.md

**Reglas operativas relevantes para CS:**
- El vendedor tiene **24 h** para responder una solicitud de cancelación del comprador; si no responde, **se autoaprueba**. ✅ ibid.
- En `Pending` el comprador puede cambiar dirección/cantidad; no procesar hasta `Unshipped`. ✅ ibid.
- Logística: **Temu-Integrated Logistics** o **self-fulfillment**. Temu ofrece sus etiquetas pero también permite envío propio. ✅ ibid.

## 1.5 Devoluciones

| Función | Endpoint |
|---|---|
| Listar after-sales | `bg.aftersales.aftersales.list.get`, `bg.aftersales.parentaftersales.list.get` |
| Detalle | `temu.aftersales.parentaftersales.detail.get` |
| Orden de devolución | `bg.aftersales.parentreturnorder.get` |
| Listar cancelaciones | `bg.aftersales.cancel.list.get` |
| **Emitir reembolso** | `temu.aftersales.refund.issue` |
| Transportista posventa | `temu.aftersales.carrier.get` |
| Dirección de devolución | `temu.aftersales.returnaddress.get` |
| Preparar / subir etiqueta | `temu.aftersales.returnlabel.prepare.get`, `temu.aftersales.upload.returnlabel` |
| Firma | `temu.aftersales.signature.get` |

Fuente: 🔵 https://raw.githubusercontent.com/opastorello/temu-api-docs/master/apis.json

**Estados de `parentAfterSalesStatus`** (1–11): 1 solicitado pendiente, 2 paquete devuelto enviado, 3 recibido pendiente de procesar, 4/9 reembolso en proceso, 5 reembolsado, 6 cancelado por comprador, 7 **rechazado**, 8 etiqueta del vendedor usada pendiente de revisión, 10 devolución solicitada, 11 **revisión de plataforma**. Agrupaciones en `afterSalesStatusGroup` (Pending / Requested / Package Shipped / Platform Reviewing / Refunded / Rejected / Cancelled). ✅ https://raw.githubusercontent.com/opastorello/temu-api-docs/master/api-integration-guide/41-return-and-refund-guide.md

**Quién paga:** en full-managed lo asume Temu. En SEMI/LOCAL, la política pública de Temu indica devolución gratuita del primer retorno por pedido y ventana de 90 días para la mayoría de categorías (🟡 https://www.ibtimes.com/how-online-marketplaces-manage-consumer-protection-risks-temu-case-study-3805256 — fuente periodística, no contractual). ⚠️ **El reparto exacto de coste de devolución en SEMI/LOCAL no está documentado en la API ni en la doc de seller pública accesible: NO VERIFICADO.** Hay que leerlo en el Seller Center.

## 1.6 Reembolsos y disputas — limitaciones explícitas

La propia documentación oficial de Temu enumera lo que **NO** se puede hacer por API:

> *"Interface Limitations vs. Temu Seller Center: Reject return requests is not supported. Issue a partial refund or refuse to issue a refund (includes upload proof of your refusal to issue a refund) is not supported. Initiate an appeal to file a claim is not supported."*
> ✅ https://raw.githubusercontent.com/opastorello/temu-api-docs/master/api-integration-guide/41-return-and-refund-guide.md

| Capacidad | ¿API? | Realidad |
|---|---|---|
| Emitir reembolso **total** | ✅ `temu.aftersales.refund.issue` | Parámetros: `parentAfterSalesSn`, `parentOrderSn`, `openApiRefundType`. No hay campo de importe → **no es reembolso parcial** |
| Reembolso **parcial** | ❌ | Solo por Seller Center |
| **Rechazar** una devolución | ❌ | Solo por Seller Center (ChannelEngine: plazo típico 24–48 h, si no → **auto-aprobación**) |
| Aportar pruebas del rechazo | ❌ | Solo Seller Center |
| **Apelar / reclamar** (claim) | ❌ | Solo Seller Center |
| API de disputas/chargeback | ❌ | No existe como tal |
| Bloqueo de pago | — | Error `130010003`: *"There were some payable in your account, please process them in the merchant workbench before proceeding"* → el refund por API falla si hay pagos pendientes |

Errores del refund: `130010004` no afterSales found, `130010005` operate forbid, `130010003` payable pendiente, `130010001` parámetro ilegal. ✅ https://raw.githubusercontent.com/opastorello/temu-api-docs/master/api-reference/returns/temu.aftersales.refund.issue.md

**Si el comprador abre reclamación:** se crea un parent after-sales order y llega el evento `bg_aftersales_status_change`. El vendedor **no puede** contestar/rechazar desde la API. Si no actúa en plazo, Temu auto-aprueba y reembolsa. Las reclamaciones tipo "no recibido" o "no como se describe" suelen acabar en **Platform Reviewing** (status 11) con Temu como árbitro. 🔵 ChannelEngine lo confirma en la práctica: https://support.channelengine.com/hc/en-us/articles/37953752722205-Temu-marketplace-guide

## 1.7 Webhooks / notificaciones

Endpoint de suscripción: `bg.tmc.message.update` — *"Update Shop Webhook. This API updates the shop's webhook for specific event codes."* Parámetros `permitEventCodeList` / `cancelEventCodeList`, **máx. 20 eventos**. Errores: `110020008` el token no tiene acceso al evento (el seller debe autorizarlo en Seller Center), `110020009` la app no está suscrita. ✅ https://raw.githubusercontent.com/opastorello/temu-api-docs/master/api-reference/webhook/bg.tmc.message.update.md

**Catálogo COMPLETO de eventos — solo 4:**

| Evento | Contenido |
|---|---|
| `bg_order_status_change_event` | mallId, parentOrderSn, orderSn, orderStatus, updateTime |
| `bg_trade_logistics_address_changed` | mallId, parentOrderSn |
| `bg_aftersales_status_change` | afterSalesType (1 refund-only / 2 return+refund), parentAfterSalesSn, parentAfterSalesStatus, applyOperatorRole |
| `bg_cancel_order_status_change` | parentAfterSalesStatus (5 = refunded), applyOperatorRole |

✅ https://raw.githubusercontent.com/opastorello/temu-api-docs/master/api-integration-guide/44-the-event-of-webhook.md

**No hay evento de mensaje, ni de ticket, ni de disputa.** Los 4 eventos son suficientes para disparar automatizaciones de pedido/posventa, pero no de conversación.

## 1.8 Rate limits y política

| Concepto | Dato | Fuente |
|---|---|---|
| Rate limit | **20 QPS por `app_key`** inicial, dinámico y ajustable previa solicitud a partner@temu.com | ✅ https://raw.githubusercontent.com/opastorello/temu-api-docs/master/developer-guide/14-rate-limiting-rules.md |
| Contacto del comprador fuera de plataforma | Prohibido. *"Temu's platform messaging is limited to order-related contexts and cannot be used to arrange off-platform sales or request payment outside Temu. Chats are monitored for off-platform transaction attempts"* | 🟡 https://www.ibtimes.com/how-online-marketplaces-manage-consumer-protection-risks-temu-case-study-3805256 |
| PII | Dirección cifrada, endpoint de descifrado separado; Linnworks documenta **retención PII configurable por Temu** (de meses a años) | ✅ `bg.order.decryptshippinginfo.get` · 🔵 https://docs.linnworks.com/articles/documentation/temu-channel-integration |
| Compliance gate | Cuestionarios de compliance/seguridad obligatorios; sin aprobación no se puede ni suscribir webhooks | ✅ https://partner-eu.temu.com/documentation?menu_code=5058adcda6ed468cb83d57d1304b0149&sub_menu_code=44e29056a40a434d9b7b141f59128c74 |

## 1.9 Viabilidad REAL de un agente IA en Temu

| Bloque del flujo post-venta | Automatizable | Cómo |
|---|---|---|
| Ingesta de pedidos | ✅ 100 % | `bg.order.list.v2.get` + webhook `bg_order_status_change_event` |
| Estado de envío / tracking al comprador | ⚠️ 60 % | Se puede leer y actuar por API, pero **no se puede notificar al comprador** (no hay canal) |
| Confirmar envío + tracking | ✅ 100 % | `bg.logistics.shipment.create` + `.confirm` |
| Cancelaciones | ✅ 90 % | `temu.order.cancel.appeal.apply`; el caso "24 h y auto-aprobación" queda del lado del sistema |
| Reembolso total | ✅ 100 % | `temu.aftersales.refund.issue` |
| Reembolso parcial / negociación | ❌ 0 % | Seller Center |
| Rechazo de devolución con pruebas | ❌ 0 % | Seller Center |
| Apelación / claim | ❌ 0 % | Seller Center |
| **Conversación con el comprador** | ❌ **0 %** | **No hay API. Seller Center o RPA** |
| Lectura de histórico de conversación | ❌ 0 % | No existe |

**Estimación global: 35–45 % del flujo post-venta automatizable por API**, y **0 % del flujo conversacional**. Un "agente de atención al cliente" entendido como chat con el comprador es **inviable** en Temu. Lo viable es un **agente de back-office**: detecta el after-sales, decide si procede reembolso total, lo ejecuta, y **abre una tarea para que un humano rechace/negocie en el portal**.

Para la parte conversacional solo caben dos vías, ambas fuera de API: (a) operador humano en Seller Center, (b) automatización de navegador, que es frágil y habitualmente contraria a las condiciones de uso. **No recomendada.**

---

# PARTE 2 — KAUFLAND (Kaufland.de / Kaufland Global Marketplace)

## 2.1 Modelo de negocio

Marketplace **3P puro**: el contrato de compraventa se celebra **exclusivamente entre el comprador y el vendedor**; Kaufland Marketplace GmbH es intermediario. 🟡 https://peektracker.com/de/guides/kaufland-sendungsverfolgung (citando AGB)

- Opera **9 marketplaces**: .de, .cz, .sk, .pl, .at, .fr, .it, **.es**, .nl. 🟡 https://www.kauflandglobalmarketplace.com/en/seller-registration/
- Cuota: modelo de suscripción mensual (Basic 39,95 € / Plus 59,95 € + comisión por categoría). 🟡 ibid.
- **El vendedor es responsable de**: envío, devoluciones, impuestos, atención al cliente. Kaufland aporta pago, traducción de tickets y de fichas, y **1st-level customer support** como red de seguridad. 🟡 https://sellgrip.com/de/kaufland-global-marketplace/
- Requisitos: actividad empresarial, EAN/GTIN oficial, dirección de devolución en la UE, **comunicación con el cliente en el idioma del mercado**. 🟡 https://www.kauflandglobalmarketplace.com/haendler-registrierung/

**Kaufland.es existe y está activo** con canal de venta propio y obligaciones legales específicas (ver 2.8). 🟡 https://www.kauflandglobalmarketplace.com/en/seller-university/selling/customer-enquiries/

## 2.2 Autenticación y portal de developer

| Concepto | Dato | Fuente |
|---|---|---|
| **Documentación oficial** | https://sellerapi.kaufland.com/ | ✅ |
| Referencia de endpoints (OpenAPI) | https://sellerapi.kaufland.com/?page=endpoints | ✅ |
| Spec OpenAPI cruda | https://sellerapi.kaufland.com/swagger.json (verificado: 359 KB, ~120 paths) | ✅ |
| **Playground / sandbox** | https://sellerapi-playground.kaufland.com/swagger.json — entorno aislado, **subconjunto** de endpoints, puede tardar **hasta 2 semanas** en habilitarse | ✅ https://sellerapi.kaufland.com/?page=playground |
| Base URL | `https://sellerapi.kaufland.com/v2/` | ✅ https://sellerapi.kaufland.com/?page=rest-api |
| Auth | **HMAC-SHA256** + Client Key (32 chars) + Secret Key (64 chars) | ✅ ibid. |
| Cabeceras obligatorias | `Accept`, `Shop-Client-Key`, `Shop-Timestamp` (±5 min), `Shop-Signature`, `User-Agent` | ✅ ibid. |
| Firma | SHA-256 HMAC de `METHOD\nURI\nBODY\nTIMESTAMP` con Secret Key | ✅ ibid. |
| Partner (ISV) | Cuenta de technology partner + `Shop-Partner-Client-Key` y `Shop-Partner-Signature` adicionales; ambas parejas de credenciales son necesarias | ✅ ibid. |
| Dónde se obtienen las claves | Seller Portal → Shop Settings → API (los sellers deben **solicitar acceso a la documentación** desde ahí) | ✅ https://www.kauflandglobalmarketplace.com/kaufland-seller-api-en/ |
| Portal de seller | https://sellerportal.kaufland.de | 🟡 |
| Multi-país | parámetros `storefront` (`de`, `es`…) y `locale` (`de-DE`, `es-ES`…) | ✅ https://sellerapi.kaufland.com/?page=rest-api |

## 2.3 Mensajería con el comprador — ✅ SÍ, y es completa

Modelo conceptual: **Ticket** = incidencia ligada a una o varias *order units*. Dentro del ticket, comprador, vendedor y customer service intercambian **mensajes**. Relación N-a-N ticket↔order unit. ✅ https://sellerapi.kaufland.com/?page=tickets

| Capacidad | Endpoint | Detalle |
|---|---|---|
| Listar tickets abiertos | `GET /v2/tickets?status=opened` | filtros: `status`, `open_reason`, `topic`, `id_buyer`, `ts_created_from_iso`, `ts_updated_from_iso`, `storefront`, `fulfillment_type`, `sort`, `limit`, `offset` |
| Detalle de ticket | `GET /v2/tickets/{id_ticket}` | soporta `embedded` |
| **Leer histórico de mensajes** | `GET /v2/tickets/messages` | filtros `ts_created_from_iso`, `limit`, `offset`, `sort` → **sí se puede reconstruir la conversación completa** |
| **Enviar mensaje** | `POST /v2/tickets/{id_ticket}/messages` | texto libre |
| Adjuntos | mismo endpoint, array `ticket_message_files` | `filename` + `mime_type` + `data` en **base64** |
| Cerrar ticket | `PATCH /v2/tickets/{id_ticket}/close` | |
| **Abrir ticket** (vendedor→comprador) | `POST /v2/tickets` | `id_order_unit[]`, `reason`, `message` |

Verificado en la spec OpenAPI: ✅ https://sellerapi.kaufland.com/swagger.json (paths `/tickets`, `/tickets/messages`, `/tickets/{id_ticket}`, `/tickets/{id_ticket}/messages`)

**Mensajes libres, no plantillas.** No hay endpoint de plantillas: los *text modules* existen **solo en el portal** ✅ https://www.kauflandglobalmarketplace.com/en/seller-university/selling/customer-enquiries/ — el agente debe componer el texto él mismo (lo cual es, de hecho, mejor para un LLM).

**MIME types aceptados en adjuntos:** `text/plain`, `image/png`, `image/jpeg`, `image/gif`, `image/tiff`, `application/pdf`, XLSX, DOCX, DOC. ✅ https://sellerapi.kaufland.com/?page=tickets

**Campos de control clave del ticket:**
- `is_seller_responsible` (bool): `true` = el cliente espera respuesta del vendedor. Se pone a `false` automáticamente al enviar mensaje.
- `"interim_notice": true` en el POST: envía un mensaje **sin** liberar la responsabilidad — para decir "estoy en ello" y seguir trabajando. ✅ https://sellerapi.kaufland.com/?page=tickets
- `open_reason` y `topic` (ej. `delivery_not_received`, `product_not_as_described`).
- `fulfillment_type`: `fulfilled_by_merchant`.

**Razones al abrir ticket:** `product_not_as_described`, `product_defect`, `product_not_delivered`, `product_return`, `contact_other`. ✅ ibid.

> ⚠️ **No hay webhook de ticket nuevo ni de mensaje nuevo.** Ver 2.7. Esto obliga a **polling** de `GET /tickets?status=opened`.

## 2.4 Pedidos y tracking

| Función | Endpoint | Detalle |
|---|---|---|
| Listar pedidos | `GET /v2/orders` | solo los tuyos del checkout |
| Detalle | `GET /v2/orders/{id_order}` | |
| Order units | `GET /v2/order-units?status=need_to_be_sent` | el listado más útil para operar |
| Detalle unit | `GET /v2/order-units/{id_order_unit}` | |
| **Marcar enviado** | `PATCH /v2/order-units/{id_order_unit}/send` | body: `carrier_code`, `tracking_numbers` (**varios separados por coma**) |
| En preparación | `PATCH /v2/order-units/{id_order_unit}/fulfil` | solo si se ha acordado confirmación de fulfillment |
| Cancelar | `PATCH /v2/order-units/{id_order_unit}/cancel` | `reason` (lista cerrada) |
| Añadir shipment a unit ya enviada | `POST /v2/shipments` | |
| **Etiquetas Kaufland** | `POST /v2/shipping-labels` | Kaufland Shipment Solutions (opcional) |
| Facturas | `GET/POST /v2/order-invoices` | subir factura evita tickets de facturación |
| Datos de recogida | `GET /order-units/{id}?embedded=delivery` | PUDO, Packeta, DHL Packstation (`dhl_post_number`) |

Fuentes: ✅ https://sellerapi.kaufland.com/?page=orders · ✅ https://sellerapi.kaufland.com/swagger.json

**¿Etiquetas propias obligatorias?** No. `carrier_code` es libre dentro de la lista de transportistas admitidos; KSS y DHL/DPD Return Labels son **opcionales**. ✅ ibid.

**Regla crítica de timing (desde 2023):** los order units nacen en estado `open` y **las direcciones del cliente están ocultas durante 15 minutos** (ventana de cancelación del comprador). Recomiendan margen de 1 min → no leer direcciones hasta **16 min** después del checkout. Si el cliente cancela en esos 15 min, se recupera stock. ✅ https://sellerapi.kaufland.com/?page=orders

## 2.5 Devoluciones

Dos vías:

**A) Automática (recomendada, requiere config):** si activas devoluciones automáticas y usas DHL Return Labels, DPD Return Labels o KSS, el comprador solicita la devolución y **recibe la etiqueta al instante**. Se crea un registro de return que tú consultas y actualizas. ✅ https://sellerapi.kaufland.com/?page=returns

**B) Iniciada por el vendedor:** `POST /v2/returns` (una orden a la vez), con `id_order_unit`, `reason`, `note` (5–100 chars).

| Función | Endpoint |
|---|---|
| Listar returns | `GET /v2/returns?status=return_requested&status=label_generated&status=package_sent&status=package_received` |
| Buscar por tracking | `GET /v2/returns?tracking_code=...` |
| Detalle completo | `GET /v2/returns/{id_return}?embedded=return_units&embedded=buyer` |
| **Aceptar** | `PATCH /v2/return-units/{id_return_unit}/accept` |
| **Rechazar** | `PATCH /v2/return-units/{id_return_unit}/reject` (body `message`) → **abre ticket automáticamente** con ese mensaje |
| **Reparar** (fuera de plazo, dentro de garantía) | `PATCH /v2/return-units/{id_return_unit}/repair` |
| **Aclarar** | `PATCH /v2/return-units/{id_return_unit}/clarify` (body `message`) → **abre ticket automáticamente** |
| Estados de return unit | `need_to_be_returned`, `...` |

✅ https://sellerapi.kaufland.com/?page=returns · ✅ https://sellerapi.kaufland.com/swagger.json

**Razones de devolución (12):** `accidentally_ordered`, `bad_quality`, `better_price`, `defect`, `delivered_damaged`, `dislike`, `misleading_description`, `missing_parts`, `no_reason`, `too_late`, `wrong_article`, `wrong_size`. ✅ ibid.

**Quién paga (regla 40 €):**

| Valor del artículo | Quién paga el retorno |
|---|---|
| **> 40,00 €** (sin envío, sin descuentos activados por el cliente) | **Vendedor**. Obligatorio por Händler-AGB §12.1.2 |
| **≤ 40,00 €** | **Comprador**, salvo que el vendedor ofrezca retorno gratuito para todo |
| ≤ 40 € con etiqueta DHL/DPD de Kaufland | El vendedor puede repercutir **máx. 5,00 €**, importe que él mismo fija en "Precio por retorno para el cliente" |

Fuentes: ✅ https://www.kauflandglobalmarketplace.com/seller-university/verkaufen/einstellungen/retouren-einstellungen/ (tabla y FAQ) · 🔵 https://retourenheld.de/kaufland-marketplace-retoure/

**Plazos:**
- **14 días** de desistimiento por defecto (configurable). ✅ ibid.
- El reembolso se inicia cuando confirmas la recepción. **Si no procesas en 3 días laborables, la devolución se auto-confirma y se reembolsa.** Durante esos 3 días puedes rechazar y contactar al cliente. ✅ ibid.
- Etiqueta generada inmediatamente tras la solicitud de desistimiento; solo se te factura si el cliente la usa. ✅ ibid.

## 2.6 Reembolsos y disputas

| Capacidad | Endpoint | Detalle |
|---|---|---|
| **Reembolso (total o parcial)** | `PATCH /v2/order-units/{id_order_unit}/refund` | body: `amount` en **céntimos** + `reason`. **Importe libre → reembolso parcial real** |
| Cancelación = reembolso | `PATCH /order-units/{id}/cancel` | cancelar dispara reembolso automático |
| API de disputas/chargeback | ❌ no existe como tal | — |
| Escalar a Kaufland | ⚠️ acción "Involve Customer Service" **solo en portal** | no está en la spec OpenAPI |

**Razones de refund (8):** `defect`, `delivery_damage`, `delivery_delay`, `incomplete_delivery`, `incorrect_delivery`, `other_refund`, `refund_postage_fee`, `refund_return_postage_fee`. ✅ https://sellerapi.kaufland.com/?page=orders

**Si el comprador abre una reclamación:**
- Se crea un **ticket** (`open_reason`/`topic`), no un "case" separado. Llega por polling, **no por webhook**.
- **Kaufland NO tiene protección al comprador tipo A-to-z de Amazon**: no paga de su bolsillo si el vendedor no responde. Media y presiona. 🔵 https://retourenheld.de/kaufland-marketplace-retoure/
- Pero **sí tiene dientes**: si no ofreces una solución válida de devolución en la **primera respuesta** a una solicitud de retorno (obligatorio desde **1-feb-2026**), Kaufland cancela el pedido y **reembolsa al comprador por tu cuenta**. ✅ https://www.kauflandglobalmarketplace.com/en/seller-university/selling/customer-enquiries/
- Escalado del comprador: mensaje al vendedor → si no hay reacción, **Kaufland Kundenservice** contacta al vendedor. 🔵 https://retourenheld.de/kaufland-marketplace-retoure/

## 2.7 Webhooks / notificaciones

`POST /v2/subscriptions?storefront=de` con `callback_url`, `fallback_email`, `event_name`. Verificación por `GET` con `mode=subscribe` + `challenge` que hay que devolver en el body. Timeout **15 s** (verificación) y **5 s** para ACK (`200/201/202/204`). Reintentos ~12 h con backoff; si falla >12 h, la suscripción se desactiva y hay que reactivarla por `PATCH` (**los eventos de ese hueco se pierden**). Firma en cabecera `Shop-Signature`. ✅ https://sellerapi.kaufland.com/?page=push-notifications

**Eventos disponibles (lista literal):**

| Familia | Eventos |
|---|---|
| Pedidos | `order_new`, `order_unit_new`, `order_unit_status_changed` |
| Devoluciones | `return_new`, `return_status_changed`, `return_unit_status_changed` |
| Catálogo | `item_changed`, `category_changed` |
| Inventario | `item_unit_new`, `item_unit_changed`, `item_unit_deleted`, `item_unit_out_of_stock`, `item_unit_not_available`, `item_unit_available`, `item_unit_live`, `item_unit_not_live` |
| Pricing | `buy_box_changed`, `own_brand_rank_changed` |

**❌ NO existe** `ticket_new`, `ticket_message_new`, `ticket_status_changed` ni equivalente. Tampoco `order_unit_open→need_to_be_sent` específico (sí `order_unit_status_changed`). ✅ ibid.

> **Consecuencia de arquitectura:** en Kaufland el agente de CS **debe** hacer polling de `GET /tickets?status=opened` (y opcionalmente `GET /tickets/messages` con `ts_created_from_iso` incremental). El rate limit de 111 req/s lo permite holgadamente. Los webhooks sirven para pedidos y devoluciones, no para conversación.

## 2.8 Rate limits y restricciones de política

| Concepto | Dato | Fuente |
|---|---|---|
| Rate limit | **111 req/s por seller**, global a todos los endpoints; exceso → `429 Too Many Requests` | ✅ https://sellerapi.kaufland.com/?page=rate-limits |
| Paginación | `limit` / `offset`, objeto `pagination` con `total` | ✅ https://sellerapi.kaufland.com/?page=rest-api |
| **SLA de respuesta a tickets** | **48 h laborables**, objetivo **100 %**. Fines de semana y festivos nacionales del mercado no cuentan | ✅ https://www.kauflandglobalmarketplace.com/en/seller-university/your-performance/service-performance/customer-service-kpis/ |
| KPI ticket rate | objetivo < 1 % (adjusted seller-related) | ✅ ibid. |
| **Kaufland.es — plazos legales** | consultas generales **15 días laborables**; facturas/cargos no autorizados **5 días laborables** (días laborables españoles) | ✅ https://www.kauflandglobalmarketplace.com/en/seller-university/selling/customer-enquiries/ |
| **Kaufland.es — idiomas cooficiales** | Ley 10/2025: responder en la lengua cooficial que use el cliente **si** ≥250 empleados, facturación >50 M€ o balance >43 M€. Hay traductor en el portal | ✅ ibid. |
| Idioma | Comunicación **obligatoria en el idioma del mercado**; Kaufland traduce tickets gratis | 🟡 https://www.kauflandglobalmarketplace.com/haendler-registrierung/ |
| **Datos del cliente** | Uso **exclusivamente** para la ejecución del pedido (entrega, factura, devolución). **Prohibido** uso para marketing propio sin consentimiento; sanción posible: bloqueo de cuenta | 🔵 https://amzplus-consulting.de/blog/kaufland-datenschutz-dsgvo-2026 |
| Contacto fuera de plataforma | El canal es el ticket del marketplace; desviar la conversación a email/teléfono para la gestión post-venta no está previsto y choca con la minimización de datos. ⚠️ **No se pudo leer la Händler-Grundsätze (403); NO VERIFICADO literalmente** | — |
| Devuelve 403 el fetch directo | https://www.kaufland.de/i/haendler-infobereich/en/how-it-works/seller-guidelines/ | — |

## 2.9 Viabilidad REAL de un agente IA en Kaufland

| Bloque | Automatizable | Cómo |
|---|---|---|
| Ingesta de tickets nuevos | ⚠️ 90 % | **Polling** `GET /tickets?status=opened` (no hay webhook) |
| Leer conversación completa | ✅ 100 % | `GET /tickets/messages` + `GET /tickets/{id}/?embedded=...` |
| Contexto del pedido | ✅ 100 % | `GET /order-units/{id}` (importe, dirección, producto, fechas, `delivery_time_expires_iso`) |
| Redactar y enviar respuesta | ✅ 100 % | `POST /tickets/{id}/messages` (texto libre + adjuntos base64) |
| Gestionar "estoy en ello" | ✅ 100 % | `interim_notice: true` |
| Cerrar ticket resuelto | ✅ 100 % | `PATCH /tickets/{id}/close` |
| Reembolso parcial como gesto comercial | ✅ 100 % | `PATCH /order-units/{id}/refund` (importe libre en céntimos) |
| Aceptar devolución | ✅ 100 % | `PATCH /return-units/{id}/accept` |
| Rechazar devolución con motivo | ✅ 100 % | `PATCH /return-units/{id}/reject` → abre ticket solo |
| Aclarar devolución | ✅ 100 % | `PATCH /return-units/{id}/clarify` |
| Reenviar tracking / marcar enviado | ✅ 100 % | `PATCH /order-units/{id}/send` |
| **Escalar a Kaufland** ("Involve Customer Service") | ❌ 0 % | **Solo portal** — no está en la spec |
| Usar *text modules* | ❌ 0 % | Solo portal (irrelevante: el LLM redacta) |
| Decidir en disputa compleja (garantía 24 m, prueba de carga) | ⚠️ parcial | El agente prepara el caso; la decisión jurídica es humana |

**Estimación global: 90–95 % automatizable por API.** Es, con diferencia, el mejor de los dos marketplaces para un agente de atención al cliente. El único bloqueo estructural real es la ausencia de webhook de ticket, resoluble con polling de bajo coste.

**Riesgos a gestionar en el diseño:**
1. **Plazo 48 h / 15 días ES.** El poller debe garantizar que ningún ticket queda sin primera respuesta.
2. **Política de retorno 1-feb-2026**: la primera respuesta a una solicitud de retorno **debe** incluir una opción válida de devolución. Un agente que responda "¿puedes enviarme fotos?" sin ofrecer etiqueta **incumple**. Es la regla más peligrosa de automatizar mal.
3. **Reembolso automático a los 3 días laborables** si no procesas la devolución recibida.
4. **Ventana de 15+1 min** antes de leer direcciones.
5. **Idioma**: responder en el idioma del mercado; en ES, cooficial si aplica.

---

# PARTE 3 — Comparativa directa

| Criterio | **Temu** | **Kaufland** |
|---|---|---|
| API de chat con comprador | ❌ **inexistente** | ✅ completa (leer + escribir + adjuntos) |
| Histórico de conversación | ❌ | ✅ `GET /tickets/messages` |
| Webhook de mensaje nuevo | ❌ | ❌ (polling obligatorio) |
| Webhook de pedido | ✅ (`bg_order_status_change_event`) | ✅ (`order_new`, `order_unit_new`, `order_unit_status_changed`) |
| Webhook de devolución | ✅ (`bg_aftersales_status_change`) | ✅ (`return_new`, `return_status_changed`, `return_unit_status_changed`) |
| Reembolso parcial por API | ❌ | ✅ importe libre |
| Rechazar devolución por API | ❌ | ✅ |
| Apelar / claim por API | ❌ | ❌ (no existe la figura) |
| Auth | MD5 + `app_key`/`access_token` (estilo chino, router único POST) | HMAC-SHA256 + Client/Secret Key (REST convencional) |
| Sandbox | ⚠️ no verificado | ✅ playground (hasta 2 semanas de alta) |
| Rate limit | 20 QPS/app_key | 111 req/s/seller |
| SLA de atención | no público; 24 h para cancelaciones | 48 h laborables (100 %); ES 15/5 días laborables |
| Automatizable | **35–45 %** | **90–95 %** |
| Agente conversacional viable | ❌ **no** | ✅ **sí** |

---

# PARTE 4 — Recomendación

1. **Kaufland: adelante.** Es automatizable de punta a punta con la única concesión del polling de tickets. Empezar por: (a) poller `GET /tickets?status=opened`; (b) retrievador de contexto (`/order-units/{id}` + `/tickets/messages`); (c) generador de respuesta con la **regla de la primera respuesta con opción de devolución válida** cableada como guardrail; (d) ejecutores de `refund`, `accept`/`reject`/`clarify`, `send`, `close`. El 100 % del estado vive en la API; el portal solo hace falta para "Involve Customer Service".

2. **Temu: replantear el alcance.** No construir un agente conversacional. Construir un **agente de back-office de posventa**: escucha los 4 webhooks, lee `bg.aftersales.parentaftersales.*`, emite reembolsos totales cuando la política lo permita, y **genera colas de trabajo humanas** para rechazos, parciales, apelaciones y toda conversación. Rentable, pero es automatización de operaciones, no de atención al cliente.

3. **Antes de escribir una línea de código Temu:** confirmar `mallType`. Si es cross-border full-managed, el proyecto no existe (error `140020001`). Y verificar el reparto de costes de devolución en SEMI/LOCAL directamente en el Seller Center, porque no está documentado públicamente.

---

## Anexo — Fuentes primarias citadas

**Temu**
- Portal Partner EU: https://partner-eu.temu.com/documentation
- Endpoints y hosts: https://partner.temu.com/documentation?menu_code=38e79b35d2cb463d85619c1c786dd303&sub_menu_code=8311de2b2d434e4d805e88413ab815d8
- App propia + alta: https://partner-eu.temu.com/documentation?menu_code=5058adcda6ed468cb83d57d1304b0149&sub_menu_code=44e29056a40a434d9b7b141f59128c74
- Autorización de seller: https://partner.temu.com/documentation?menu_code=38e79b35d2cb463d85619c1c786dd303
- `bg.open.accesstoken.create`: https://partner.temu.com/documentation?menu_code=fb16b05f7a904765aac4af3a24b87d4a&sub_menu_code=82674d12ebe64af2820d62ebbc2ecc16
- Firma/Postman: https://partner.temu.com/documentation?menu_code=38e79b35d2cb463d85619c1c786dd303&sub_menu_code=d221eb4428114e46b91f0e99277891ec
- Postman network: https://www.postman.com/temu-open/temu-open-platform/overview
- Mirror de la doc (294 ficheros, sync diaria): https://github.com/opastorello/temu-api-docs
  - catálogo: `/apis.json` · guía devoluciones: `/api-integration-guide/41-return-and-refund-guide.md` · webhooks: `/api-integration-guide/44-the-event-of-webhook.md` · pedidos: `/api-integration-guide/34-order-guide.md` · rate limit: `/developer-guide/14-rate-limiting-rules.md` · refund: `/api-reference/returns/temu.aftersales.refund.issue.md`

**Kaufland**
- Doc API: https://sellerapi.kaufland.com/
- REST/auth: https://sellerapi.kaufland.com/?page=rest-api
- Tickets: https://sellerapi.kaufland.com/?page=tickets
- Pedidos/refund: https://sellerapi.kaufland.com/?page=orders
- Devoluciones: https://sellerapi.kaufland.com/?page=returns
- Push notifications: https://sellerapi.kaufland.com/?page=push-notifications
- Rate limits: https://sellerapi.kaufland.com/?page=rate-limits
- Playground: https://sellerapi.kaufland.com/?page=playground
- OpenAPI: https://sellerapi.kaufland.com/swagger.json
- Seller API landing: https://www.kauflandglobalmarketplace.com/kaufland-seller-api-en/
- Consultas de clientes (48 h, ES 15/5 días, política 2026): https://www.kauflandglobalmarketplace.com/en/seller-university/selling/customer-enquiries/
- KPIs de atención: https://www.kauflandglobalmarketplace.com/en/seller-university/your-performance/service-performance/customer-service-kpis/
- Ajustes de devoluciones (regla 40 €, 3 días): https://www.kauflandglobalmarketplace.com/seller-university/verkaufen/einstellungen/retouren-einstellungen/
- Requisitos de venta: https://www.kauflandglobalmarketplace.com/haendler-registrierung/

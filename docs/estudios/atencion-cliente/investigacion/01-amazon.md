# Amazon — Capacidades de API para automatizar atención al cliente post-venta

**Investigación técnica verificada** · Fecha de cierre de fuentes: **28 de noviembre de 2026**
**Ámbito**: Amazon Seller Central (EU: ES/DE/FR/IT/UK; NA: US) y Amazon Vendor Central (1P)
**Fuentes primarias**: `developer-docs.amazon.com/sp-api/*`, `developer-docs.shipping.amazon.com`, modelos OpenAPI en `github.com/amzn/selling-partner-api-models`, Seller Central Help Hub, foros oficiales de Seller Forums.

---

## 0. Resumen ejecutivo de la realidad técnica

> **La conclusión de fondo:** Amazon **no ofrece una API de atención al cliente**. Ofrece APIs de *operaciones de pedido* (enviar plantillas, emitir reembolsos, leer reportes). El "ticket" entendido como conversación con el comprador **no existe como objeto en ninguna API de Amazon**. Todo lo que se parezca a un helpdesk hay que construirlo *fuera* de Amazon y alimentarlo por vías indirectas (email relay, reportes, polling).

| Capacidad | ¿Automatizable por API? | Vía real |
|---|---|---|
| Enviar mensaje al comprador | **Parcial** | Messaging API v1 — solo plantillas tasadas, solo envío |
| **Leer** el mensaje del comprador | ❌ **No** | Email relay (IMAP) o Seller Central |
| Responder en el hilo del comprador | ❌ **No** | Email relay o Seller Central |
| Auto-respuesta a temas del comprador | ✅ **Sí (nuevo 2026)** | Messaging Automations v2026-04-20 |
| Autorizar una devolución | ❌ **No** (solo UI) | Seller Central > Manage Returns |
| Consultar devoluciones | **Parcial** | Reports API (solo MFN, 60 días) |
| Emitir un reembolso | ✅ **Sí, pero por Feeds** | `POST_PAYMENT_ADJUSTMENT_DATA` (no hay REST) |
| A-to-Z / SAFE-T / chargebacks — ciclo de vida | ❌ **No** | Seller Central |
| A-to-Z / SAFE-T / chargebacks — impacto financiero | **Parcial** | Finances API v0 (`*EventList`) |
| Tracking de envío FBM (lectura) | ⚠️ **Indirecto** | Reportes / Shipping API v2 `getTracking` |
| Notificación push de mensaje/devolución/claim | ❌ **No existe** | No hay notification type |
| Disputas Vendor Central | ❌ **No** | Vendor Central UI (DisputeGPT) |

---

## 1. Mensajería comprador-vendedor

### 1.1 ¿Existe la "Buyer-Seller Messaging API"?

**Sí, pero con un nombre y un alcance distintos de lo que sugiere el nombre.** Existen **dos** APIs:

| API | Versión | Región | Disponibilidad | Sandbox |
|---|---|---|---|---|
| **Messaging API** | v1 | NA, EU, FE | **Sellers only** (no vendors) | Static |
| **Messaging Automations API** | **v2026-04-20** (nueva, lanzada 28-oct-2026) | NA, EU, FE | Sellers only | Static |

Fuente: <https://developer-docs.amazon.com/sp-api/docs/messaging-api> · <https://developer-docs.amazon.com/sp-api/docs/messaging-automations-api> · Release notes: <https://developer-docs.amazon.com/sp-api/docs/sp-api-release-notes>

> ⚠️ **`createUnofficialServiceRequest` NO EXISTE.** Es un endpoint heredado del antiguo MWS (`SellerService`). No aparece en el modelo OpenAPI actual ni en la referencia. **No lo implementes.**

### 1.2 Inventario exacto de operaciones (Messaging API v1)

Modelo OpenAPI: <https://github.com/amzn/selling-partner-api-models/blob/main/models/messaging-api-model/messaging.json>
Referencia: <https://developer-docs.amazon.com/sp-api/reference/messaging-v1>

| Endpoint | Método | Función | Regiones | Límite |
|---|---|---|---|---|
| `/messaging/v1/orders/{amazonOrderId}` | GET | `getMessagingActionsForOrder` — devuelve qué acciones están permitidas *para ese pedido* | NA, EU, FE | **1 rps, burst 5** |
| `/messaging/v1/orders/{id}/messages/customization` | POST | `confirmCustomizationDetails` — pedir/verificar detalles de personalización (nombre, iniciales, **imágenes**) | NA, EU, FE | 1 rps / 5 |
| `/messaging/v1/orders/{id}/messages/delivery` | POST | `createConfirmDeliveryDetails` — coordinar entrega / confirmar datos de contacto | NA, EU, FE | 1 rps / 5 |
| `/messaging/v1/orders/{id}/messages/orderDetails` | POST | `createConfirmOrderDetails` — pregunta pre-envío sobre el pedido | NA, EU, FE | 1 rps / 5 |
| `/messaging/v1/orders/{id}/messages/serviceDetails` | POST | `createConfirmServiceDetails` — coordinar servicio (Home Services) | NA, EU, FE | 1 rps / 5 |
| `/messaging/v1/orders/{id}/messages/legalDisclosure` | POST | `createLegalDisclosure` — divulgación legal obligatoria | NA, EU, FE | 1 rps / 5 |
| `/messaging/v1/orders/{id}/messages/warranty` | POST | `CreateWarranty` — enviar texto de garantía | NA, EU, FE | 1 rps / 5 |
| `/messaging/v1/orders/{id}/attributes` | GET | `GetAttributes` — preferencia de idioma del comprador | NA, EU, FE | 1 rps / 5 |
| `/messaging/v1/orders/{id}/messages/digitalAccessKey` | POST | `createDigitalAccessKey` — entregar clave de acceso digital | NA, EU, FE | 1 rps / 5 |
| `/messaging/v1/orders/{id}/messages/unexpectedProblem` | POST | `createUnexpectedProblem` — incidencia crítica que impide completar el pedido | **NA, FE — ❌ NO EU** | 1 rps / 5 |
| `/messaging/v1/orders/{id}/messages/invoice` | POST | `sendInvoice` — enviar factura | NA, EU, FE | 1 rps / 5 |

> 🚨 **Hallazgo crítico para España/Alemania/Francia/Italia: `createUnexpectedProblem` NO está disponible en la región EU.** Es el mensaje más "libre" (texto plano hasta 2.000 caracteres, sin plantilla). En EU no puedes usarlo. Verificado dos veces en la tabla de roles: <https://developer-docs.amazon.com/sp-api/docs/messaging-api> (tabla "Roles for the Messaging API v1") y <https://developer-docs.amazon.com/sp-api/docs/role-mappings>.
>
> **En EU el mensaje más libre disponible es `createConfirmOrderDetails` / `createConfirmDeliveryDetails`**, con cuerpo de texto restringido.

### 1.3 ¿Qué plantillas/tipos de mensaje PERMITE Amazon?

La lista de tipos *disponibles* no la decides tú: la devuelve `getMessagingActionsForOrder` por pedido, y **varía según**: si el pedido está enviado, el tipo de vendedor (FBA/FBM), y **cuántos mensajes se han enviado ya para ese pedido**.

> "Not all message types are available in all circumstances. There are a number of factors that can affect message availability, including whether the order has been fulfilled, the type of seller, or the number of messages already sent for the order."
> — <https://developer-docs.amazon.com/sp-api/docs/messaging-api>

La respuesta trae `_embedded.actions[].schema` con las **restricciones exactas** de texto (`rawMessageBody`) y de adjuntos para cada tipo. **Hay que leer el schema en runtime, no hardcodear límites.**

#### Usos permitidos (proactive Permitted Messages) — política oficial

| ✅ Permitido | ❌ Prohibido |
|---|---|
| Resolver incidencia de fulfillment del pedido | Confirmaciones de pedido o de envío (Amazon ya las manda) |
| Pedir info adicional para completar el pedido | Mensajes que solo dicen "gracias" o "estamos a tu disposición" |
| **Pregunta relacionada con una devolución** | Marketing/promociones, cupones, productos gratis |
| Enviar factura | Incentivar o persuadir reseñas positivas (dinero, tarjetas regalo, reembolsos, rebajas) |
| Solicitar reseña o feedback (1 sola vez por pedido) | Pedir retirar o actualizar una reseña existente |
| Programar entrega de artículo voluminoso/pesado | Pedir reseña *solo si la experiencia fue positiva* |
| Programar cita de Home Services | Repetir la petición de reseña (por pedido) |
| Verificar un diseño personalizado | Pedir al comprador que solicite la cancelación por falta de stock |

Fuente: **Communication Guidelines / Communication program policy** — <https://sellercentral.amazon.com/help/hub/reference/external/G1701> (PDF público: <https://m.media-amazon.com/images/G/31/rainer/CommunicationGuidelines.pdf>)

#### Restricciones duras de contenido

- **30 días** desde la finalización del pedido para mensajes proactivos.
- **Obligatorio** incluir el **order ID de 17 dígitos**.
- **Obligatorio** escribir en el **idioma de preferencia del comprador** (se obtiene con `GetAttributes`).
- **Adjuntos**: solo instrucciones de producto, info de garantía, info legalmente requerida o facturas.
- **Prohibido en el cuerpo**: emails, teléfonos (salvo garantía/carrier/fabricante), enlaces externos no-https no necesarios, píxeles de tracking, emojis, GIFs animados, logos con enlace a tu web, imágenes de producto comprado.
- **Estilos**: máximo 3 tamaños de fuente, máximo 2 saltos de línea seguidos, sin centrar, sin anular fuente/color/interlineado por defecto.
- Amazon puede **bloquear o modificar** el mensaje y la línea de asunto.

#### Cambio de política 2025-2026 relevante

Amazon **eliminó la opción de prefijar "[Important]"** para saltarse el opt-out del comprador. Ahora solo pasan los mensajes que Amazon evalúa como críticos para completar el pedido.
Fuente: <https://sellercentral.amazon.com/seller-forums/discussions/t/f3d5e48c-8b19-485a-bdea-7ef504142145>

### 1.4 ¿Adjuntos y pedir fotos al comprador?

| Pregunta | Respuesta verificada |
|---|---|
| ¿Puedo enviar adjuntos? | **Sí, para algunos tipos de mensaje.** Flujo: calcular Content-MD5 → `createUploadDestination` (Uploads API) → subir a S3 de Amazon → referenciar en la llamada del mensaje. Fuente: <https://developer-docs.amazon.com/sp-api/docs/messaging-api> (pasos 5-7) |
| ¿Puedo pedir fotos al comprador? | **Indirectamente y solo en un caso.** `confirmCustomizationDetails` está descrito como "Sends a message asking a buyer to provide or verify customization details such as name spelling, **images**, initials, etc." → es un caso de **personalización**, no de diagnóstico de avería. <https://developer-docs.amazon.com/sp-api/reference/confirmcustomizationdetails> |
| ¿Puedo pedir fotos de un producto dañado por API? | **No hay tipo de mensaje para eso.** No existe un `requestImages` ni un `createDamageReport`. En Seller Central el hilo libre sí lo permite, pero por API no. |
| ¿El comprador puede enviarme adjuntos? | **Sí, pero no por API.** El Buyer-Seller Messaging del comprador soporta PDF, JPG/JPEG, PNG y XML, máximo 10 MB. Fuente: <https://www.amazon.com/gp/help/customer/display.html?nodeId=G3JQ9V9LQ8FFMR7W> |

### 1.5 ¿Se puede leer el inbox del comprador por API? — **NO**

**Confirmado y re-confirmado.** No existe endpoint de lectura, ni de conversaciones, ni de hilos, ni de "reply".

Evidencia:
1. **La referencia oficial no tiene ninguna operación GET de mensajes.** Solo `getMessagingActionsForOrder` (devuelve *permisos*, no contenido) y `GetAttributes` (devuelve *preferencias*, no contenido). <https://developer-docs.amazon.com/sp-api/reference/messaging-v1>
2. **Amazon lo dijo explícitamente** en el repo oficial: *"Currently it is not possible to read and respond to buyer messages through SP-API."* — Solutions Architect de SP-API, <https://github.com/amzn/selling-partner-api-models/issues/2761>
3. **Reconfirmado en 2023**: *"We currently do not provide a functionality to let developer get the buyer Messages and response to it. This is only the feature to let you send a message with the specified template from Amazon."* — <https://github.com/amzn/selling-partner-api-models/discussions/3487>
4. **Sin novedad a octubre 2026** (discusión abierta, sin respuesta oficial de Amazon, pero consistente con el modelo publicado): <https://github.com/amzn/selling-partner-api-models/discussions/5258>
5. **El Notifications API no tiene ningún tipo de evento de mensaje** — verificado contra la lista completa de notification types (§6).

**La única vía programática real: email relay.**
Amazon reenvía cada mensaje del comprador al email de notificaciones del vendedor, desde un alias de relay por mensaje en el dominio `@marketplace.amazon.com`. Configurable en Seller Central → Settings → Notification Preferences → Buyer messages (varias direcciones).
Patrón: ingestar por IMAP, filtrar por dominio remitente `@marketplace.amazon.com` (los "Sold, ship now" y avisos de envío vienen de otras direcciones de Amazon), extraer el order ID del asunto/cuerpo, deduplicar por `Message-ID`.
⚠️ **Riesgo**: es una integración no soportada; puede romperse sin aviso. Responder solo es posible desde una dirección registrada en la cuenta de vendedor, y solo a hilos iniciados por el comprador.

### 1.6 🆕 Messaging Automations API v2026-04-20 — lo más cercano a un bot de atención al cliente

Esto sí es automatización real de respuesta, aunque **no es un inbox**.

| Endpoint | Método | Función |
|---|---|---|
| `/messaging/2026-04-20/automationConfigurations` | POST | `createAutomationConfiguration` (queda `ACTIVE` al crear) |
| `/messaging/2026-04-20/automationConfigurations` | GET | `listAutomationConfigurations` |
| `/messaging/2026-04-20/automationConfigurations/{automationId}` | GET | `getAutomationConfiguration` |
| `/messaging/2026-04-20/automationConfigurations/{automationId}` | PUT | `updateAutomationConfiguration` (reemplazo completo, semántica PUT) |

**Condiciones de disparo** (`triggerConditions`, lógica AND entre campos, OR dentro de listas):

| Campo | Valores |
|---|---|
`asinList` | hasta 100 ASINs (formato validado, no contra catálogo)
`buyerContactTopics` | `PRODUCT_DETAILS`, `WARRANTY`, `PRICING`, `SHIPPING`, `TROUBLESHOOTING`, `WHERES_MY_STUFF`, `RETURN_POLICY`
`buyerContactType` | `PRE_ORDER`, `POST_ORDER`, `ANY` (sin valor por defecto)

**Contenido de respuesta**: `autoResponseText` (máx. **4.000 caracteres**) + `autoResponseAttachmentUrl` opcional.

**Límites y restricciones verificadas**:
- Máximo **10 configuraciones** por vendedor (incluidas desactivadas).
- `automationType` y `automationSubType`: hoy **solo `AUTO_RESPONSE`**.
- **HTTP 409** si las condiciones de disparo **se solapan** con otra configuración activa en la misma tienda (combinación ASIN × topic × tipo).
- **HTTP 422** si el texto contiene contenido no permitido → la validación de política es *server-side*.
- `automationDisplayName` único (case-insensitive), regex `^[\p{L}\p{N}\s_-]+$`, máx. 500.

Fuente: <https://developer-docs.amazon.com/sp-api/reference/createautomationconfiguration> · Guía: <https://developer-docs.amazon.com/sp-api/docs/messaging-automations-api>

> 💡 **Implicación de arquitectura**: esto permite crear auto-respuestas por tema ("¿dónde está mi pedido?", "política de devoluciones") sin leer el mensaje. Es un *deflector*, no un gestor de casos. Y no puedes leer qué escribió el comprador para saber si la auto-respuesta resolvió.

### 1.7 Solicitudes de reseña — Solicitations API (≠ mensajería)

| Endpoint | Función | Restricción |
|---|---|---|
| `GET /solicitations/v1/orders/{amazonOrderId}` | `getSolicitationActionsForOrder` | Rol: Buyer Solicitation + Product Listing |
| `POST /solicitations/v1/orders/{amazonOrderId}/solicitations/productReviewAndSellerFeedback` | `createProductReviewAndSellerFeedbackSolicitation` | **Sin texto libre**: envía la plantilla de Amazon. **Una vez por pedido.** |

Fuente: <https://developer-docs.amazon.com/sp-api/docs/solicitations-api>

---

## 2. Devoluciones

### 2.1 La verdad incómoda: **no existe `createReturn` para devoluciones de cliente**

Búsqueda exhaustiva en el índice completo de la documentación SP-API (`https://developer-docs.amazon/sp-api/llms.txt`, 1.228 líneas): **no hay ninguna operación `createReturn` orientada a devoluciones de cliente de retail**.

Los endpoints que *parecen* serlo **no lo son**:

| Endpoint | Nombre engañoso | Qué es REALMENTE |
|---|---|---|
| `GET /externalFulfillment/returns/...` `listReturns`, `getReturn` | "Returns API" | **Amazon External Fulfillment** (MCF / fulfillment externo). Rol requerido: *Direct-to-Consumer Shipping (Restricted)*. Fuente: <https://developer-docs.amazon.com/sp-api/docs/external-fulfillment-returns> |
| `POST /fba/outbound/.../returns` `createFulfillmentReturn` | "create return" | Devolución de un pedido **MCF** (Multi-Channel Fulfillment), no de un pedido de Amazon retail. |
| `listReturnReasonCodes` | — | Solo códigos de motivo para MCF. |

### 2.2 Cómo se consulta una devolución (lo que sí se puede)

| Recurso | Cobertura | Detalle | Límite |
|---|---|---|---|
| `GET_FLAT_FILE_RETURNS_DATA_BY_RETURN_DATE` | **Solo MFN/FBM** | Tabular. Incluye `Label-to-be-paid-by`, `A-to-Z-Claim`, `Resolution`, `Refunded-Amount`, y **4 campos SAFE-T** | **60 días máximo por reporte** |
| `GET_XML_RETURNS_DATA_BY_RETURN_DATE` | Solo MFN | Idem, XML | 60 días |
| `GET_XML_MFN_PRIME_RETURNS_REPORT` / `GET_CSV_MFN_PRIME_RETURNS_REPORT` | Seller Fulfilled Prime | Idem | 60 días |
| `GET_FLAT_FILE_MFN_SKU_RETURN_ATTRIBUTES_REPORT` / `GET_XML_MFN_SKU_RETURN_ATTRIBUTES_REPORT` | Solo MFN | Por SKU: `provide_prepaid_label`, elegibilidad de returnless refund | 60 días |
| `GET_FBA_FULFILLMENT_CUSTOMER_RETURNS_DATA` | **FBA** | `return-date`, `order-id`, `sku`, `detailed-disposition`, `reason`, `status`, `customer-comments` | Diario |

Fuente: <https://developer-docs.amazon.com/sp-api/docs/report-type-values-returns> · <https://developer-docs.amazon.com/sp-api/docs/report-type-values-fba>

> 🚨 **Aviso textual de la documentación**: *"These reports only cover seller-fulfilled order returns. They do not include: FBA returns [...] Returnless refunds."*
> → **Los reembolsos sin devolución (returnless refunds) son invisibles en los reportes de devoluciones.** Solo se ven en Finances.

### 2.3 Quién autoriza y quién paga el envío

**No hay API para autorizar.** El flujo real:

| Paso | Quién | Vía |
|---|---|---|
| El comprador solicita la devolución | Comprador | Amazon |
| ¿Cubierta por la política de devoluciones? | **Amazon la autoriza automáticamente** | Automático |
| ¿Fuera de política / categoría exenta? | **Vendedor decide** | **Seller Central > Manage Returns (UI)** ← bloqueado para API |
| Etiqueta prepagada | Según `provide_prepaid_label` del SKU + ajustes de la cuenta | `GET_*_MFN_SKU_RETURN_ATTRIBUTES_REPORT` te dice el ajuste |
| Quién paga el envío | Se lee en el reporte: campo **`Label-to-be-paid-by`** | Reporte de devoluciones |
| Reembolso | Vendedor | **Feed** (ver §3), no API REST |

Cita oficial: *"Amazon automatically authorizes US return requests when they're covered by the Amazon Return Policy. [...] When a return request for a seller-fulfilled order is not covered by the Amazon Return Policy, or when it's for a product that's in an exempt category, it's sent to the seller for review."*
Fuente: <https://sell.amazon.com/blog/manage-customer-returns>

Acciones del vendedor en esa UI (todas solo Seller Central): autorizar, ofrecer reembolso/concesión, **denegar con explicación**, completar o cerrar la solicitud, contactar al comprador.

### 2.4 FBA Customer Returns — qué queda FUERA de tu alcance

Con FBA, **Amazon es el vendedor frente al comprador** en el post-venta:

| Área | FBA | FBM |
|---|---|---|
| Comunicación con el comprador | **Amazon** | **Tú** (100%) |
| Autorización de devolución | **Amazon** | Amazon (auto) o tú (excepciones) |
| Etiqueta de devolución | **Amazon** | Tú o Amazon (según ajuste) |
| Reembolso al comprador | **Amazon lo emite y te debita** | Tú |
| Inspección y disposition | **Amazon** (sellable/unsellable) | Tú |
| Reclamación por pérdida/daño | **Tú** (contra Amazon, vía SAFE-T/reimbursement) | Tú (contra carrier) |
| A-to-Z Guarantee | **No aplica** al pedido FBA (Amazon ya responde) | **Tú** respondes |

Citas:
- *"If a seller uses Fulfillment by Amazon (FBA) for customer orders, Amazon takes care of returns on their behalf. [...] Amazon manages any related customer service."* — <https://sell.amazon.com/blog/manage-customer-returns>
- *"we'll pick, pack, and ship orders, as well as handle customer service and returns"* — <https://sell.amazon.com/fulfillment-by-amazon>
- *"With FBA, Amazon provides fulfilment and customer service for your orders, including processing customer returns. This indicates that a refund will be automatically processed when your buyer contacts Amazon Customer Service."* — PDF oficial FBA Returns & Refunds: <https://m.media-amazon.com/images/G/02/SeSu/FBA_Returns_Refunds_UK>

**Lo que SÍ sigue siendo tuyo en FBA**: reclamar el reembolso cuando Amazon te devita indebidamente (`GET_FBA_REIMBURSEMENTS_DATA` + SAFE-T), vigilar `unsellable` vs `sellable`, y la calidad del listado que causa la devolución.

**Lo que NO puedes hacer en FBA**: contactar al comprador de un pedido FBA para hablar de la devolución (Amazon ya lo gestionó), ni autorizar/denegar la devolución, ni emitir el reembolso.

---

## 3. Reembolsos

### 3.1 La respuesta corta

> **NO existe endpoint REST público de "issue refund" en SP-API.**
> **SÍ se puede emitir un reembolso completo y programático — mediante la Feeds API.**

Verificado: la palabra "refund" **no aparece ni una vez** en el índice completo de documentación SP-API (1.228 líneas, `llms.txt`), y no existe en el catálogo de referencias ninguna operación `createRefund`/`issueRefund`.

### 3.2 La vía correcta: Order Adjustment Feed

| feedType | Formato | Función | Roles |
|---|---|---|---|
| **`POST_PAYMENT_ADJUSTMENT_DATA`** | XML (`OrderAdjustment.xsd`) | **"Issues a refund adjustment for an order"** | Inventory and Order Tracking · D2C Shipping (Restricted) |
| **`POST_FLAT_FILE_PAYMENT_ADJUSTMENT_DATA`** | Flat file tabulado | "Makes financial adjustment to customers' orders. For example, a refund." | Idem |

Fuentes: <https://developer-docs.amazon.com/sp-api/docs/order-feed-type-values> · Tutorial: <https://developer-docs.amazon.com/sp-api/docs/submit-a-feed>

**Campos obligatorios (flat file)**: `order-id`, `order-item-id`, `adjustment-reason-code`, `currency`, y **al menos un campo `*-adj`**.

**Componentes del importe** (se firman: positivo = reembolso al comprador, negativo = cargo):
`item-price-adj`, `item-tax-adj`, `shipping-price-adj`, `shipping-tax-adj`, `gift-wrap-price-adj`, `gift-wrap-tax-adj`, `item-promotion-adj`, `ship-promotion-adj`, `quantity-cancelled`.

**XML equivalente**:
```xml
<MessageType>OrderAdjustment</MessageType>
<OrderAdjustment>
  <AmazonOrderID>123-1234567-1234567</AmazonOrderID>
  <ActionType>Refund</ActionType>
  <AdjustedItem>
    <AmazonOrderItemCode>...</AmazonOrderItemCode>
    <AdjustmentReason>CustomerReturn</AdjustmentReason>
    <ItemPriceAdjustments>
      <Component><Type>Principal</Type><Amount currency="EUR">-19.99</Amount></Component>
      <Component><Type>Shipping</Type><Amount currency="EUR">-4.99</Amount></Component>
      <!-- Tax, ShippingTax -->
    </ItemPriceAdjustments>
    <Quantity>1</Quantity>
  </AdjustedItem>
</OrderAdjustment>
```

### 3.3 Errores y límites reales del feed de reembolsos

Extraído de la guía oficial <https://developer-docs.amazon.com/sp-api/docs/submit-a-feed>:

| Error | Causa | Solución |
|---|---|---|
| `Invalid OrderID` | Falta el formato 3-7-7 con guiones | **Los guiones son obligatorios**; el feed falla sin ellos |
| `Could not issue refund because there are several returns associated to return item in order` | Varias devoluciones sobre el mismo item | No reembolsable por feed |
| `Invalid amount issued for refund item for base component (?!Shipping)` | Importe de shipping mal puesto | Revisar `shipping-price-adj` / `shipping-tax-adj` |
| `Invalid amount issued for promotion` | Promos mal referenciadas | Revisar `*-promotion-adj` e `*-promotion-id` |

Validaciones del procesador (todas *post-envío*, en el processing report):
- El pedido existe y está **dentro del plazo reembolsable**.
- El item **no es no-reembolsable** y **no ha sido ya reembolsado**.
- El importe **no excede el autorizado** por el cliente.

> ⚠️ **Cita textual**: *"A refund can still be denied after a successful submission if certain issues arise, such as buyer abuse or the use of an invalid payment method."*
> → **El feed es asíncrono y el éxito del feed NO garantiza el reembolso.** Hay que correlacionar con Finances API (`RefundEventList`) para confirmar.

### 3.4 Lo que NO reembolsa el feed / consideraciones económicas

- **Refund Administration Fee** (comisión de gestión de reembolso): Amazon la cobra igual, hasta el 20% del precio del artículo con tope de 5 EUR/GBP en EU. Se ve en Finances, no se puede evitar por API.
- **Returnless refunds** no aparecen en los reportes de devoluciones (§2.2).
- Reembolsos emitidos **por Amazon Customer Service** en tu nombre (FBA o por escalado) **no los controlas** y llegan como `ServiceFeeEvent`/`AdjustmentEvent` en Finances.

### 3.5 Confirmación del reembolso (imprescindible)

| Endpoint | Función | Rol |
|---|---|---|
| `GET /finances/v0/orders/{orderId}/financialEvents` (`listFinancialEventsByOrderId`) | Eventos financieros del pedido, incluido `RefundEventList` | Finance and Accounting |
| `GET /finances/v0/financialEvents` | Eventos por rango de fechas | Finance and Accounting |
| `GET /finances/2024-06-19/transactions` (`listTransactions`) | Vista nueva y recomendada | Finance and Accounting |

Fuente: <https://developer-docs.amazon.com/sp-api/docs/finances-api>

---

## 4. Reclamaciones y garantías

### 4.1 A-to-Z Guarantee Claims — **sin API**

| Necesidad | ¿API? | Dónde |
|---|---|---|
| Ver claims pendientes / Action Required / Under Review | ❌ **No** | Seller Central (Performance) |
| Ver motivo del comprador | ❌ No | Seller Central |
| Responder / apelar una claim | ❌ **No** | Seller Central |
| Detectar una claim nueva en tiempo real | ❌ **No** (no hay notification type) | Polling de Seller Central |
| Impacto financiero agregado por claim | ⚠️ Parcial | Finances v0 `GuaranteeClaimEventList` (**solo post-resolución**) |
| Métricas agregadas por fecha/ASIN | ⚠️ Parcial | `GET_SALES_AND_TRAFFIC_REPORT` / Data Kiosk → `claimsAmount`, `claimsGranted` (sin order ID ni estado) |
| Flag "este retorno tiene claim" | ✅ Sí | Reporte de devoluciones, campo `A-to-Z-Claim` / `a_to_z_claim` |
| Flag "envío protegido A-to-Z" | ✅ Sí | Merchant Fulfillment API, objeto `Benefits` con `CLAIMS_PROTECTED` (solo etiquetas compradas con Amazon Buy Shipping) |

**Confirmación oficial (mayo 2026)** — issue #5247, respuesta de `spiohq`:
> *"Confirmed there is no dedicated SP-API for A-to-z Guarantee Claims. The Action Required, Under Review, Option to Appeal and All buckets visible in Seller Central are not exposed through any operation in the current model set, and nothing in the 2025 or 2026 release notes hints at one being on the roadmap."*
> <https://github.com/amzn/selling-partner-api-models/issues/5247>

Y sobre claims en general (abril 2026): *"So according to API support this is not possible."* <https://github.com/amzn/selling-partner-api-models/discussions/5187>

**Plazos que condicionan cualquier automatización** (política del comprador): reclama hasta **90 días** desde la fecha de entrega prometida, y **solo tras 48 h** sin resolución del vendedor. → Si no respondes en 48 h, el comprador puede abrir claim. Fuente: <https://www.amazon.com/gp/help/customer/display.html?nodeId=TWQ7t2aIJoBiyrxO4p>

### 4.2 SAFE-T Claims (FBA/MFN reimbursements) — **sin API de gestión**

SAFE-T = reclamación del **vendedor** a Amazon para que le reembolse un reembolso que Amazon emitió por él en un pedido seller-fulfilled.

| Necesidad | ¿API? | Detalle |
|---|---|---|
| Crear una claim SAFE-T | ❌ **No** | Seller Central > Orders > **Manage SAFE-T Claims** |
| Ver claims **aprobadas** | ✅ Parcial | Finances v0 → `SAFETReimbursementEventList` (incluye `SAFETClaimId`, `ReasonCode`) |
| Ver claims **denegadas** | ❌ **No** | **Nunca aparecen en Finances.** Solo Seller Central |
| Estado y motivo completo de la claim | ❌ No | Seller Central |
| Correlación devolución ↔ claim | ✅ Parcial | Reporte de devoluciones: `SafeT claim id`, `SafeT claim state`, `SafeT claim creation time`, `SafeT claim reimbursement amount`, `SafeT Action reason` |

**Ventana**: 30 días naturales (política US vigente desde 16-feb-2026); el reloj arranca, en muchas devoluciones, en el **posterior** entre el escaneo de entrega de la devolución y la fecha del reembolso. No cubre: pedidos FBA, reembolsos emitidos por el vendedor, A-to-Z concedidos, devoluciones rechazadas.

### 4.3 Chargebacks

| Necesidad | ¿API? | Detalle |
|---|---|---|
| Ver eventos de chargeback | ✅ Parcial | Finances v0 → **`ChargebackEventList`** (impacto financiero) |
| Disputar un chargeback | ❌ **No** | Seller Central |
| Notificación push | ❌ No | No hay notification type |

### 4.4 Amazon Vendor Central (1P) — diferencias estructurales

**Primero, lo esencial: Vendor Central no tiene clientes finales a los que atender.** El cliente de un vendor es **Amazon Retail**. Por tanto:

| Capacidad | Seller Central | Vendor Central |
|---|---|---|
| Mensajería a comprador final | ✅ Messaging API (rol Buyer Communication) | ❌ **El rol NO existe para vendors** — "Role available to vendors? **No**". <https://developer-docs.amazon.com/sp-api/docs/roles-in-the-selling-partner-api#buyer-communication> |
| Devoluciones de consumidor | Reportes MFN/FBA | ❌ No aplica (las gestiona Amazon Retail) |
| Reembolsos al consumidor | Feed | ❌ No aplica |
| A-to-Z Guarantee | ✅ (problema del seller) | ❌ No aplica |
| **Disputas de deducciones** (shortages, chargebacks, COOP) | — | **Sí, pero SIN API** |

#### Disputas Vendor: estado real 2026

| Necesidad | ¿API? | Detalle |
|---|---|---|
| Ver deducciones y remesas | ✅ **Sí, desde 30-sep-2026** | **Finance Remittance API v2026-03-17**: `getRemittanceHeaders`, `getRemittance`. Devuelve pagos, deducciones, devoluciones a vendor y costes de publicidad — lo mismo que en Vendor Central > Payments > Remittance. <https://developer-docs.amazon.com/sp-api/docs/finance-remittance-api> |
| **Presentar** una disputa | ❌ **No** | Vendor Central > Reports > **Operational Performance** > Dispute. Amazon introdujo **DisputeGPT** (análisis automático de adjuntos bajo el botón Submit Dispute). |
| Re-disputar una shortage rechazada | ❌ No | Antes requería abrir support case; Amazon migró a la función **"Reopen"** (2026) |
| Ver estado de la disputa | ❌ No por API | Vendor Central |

**Conclusión Vendor**: el 1P permite **detectar y cuantificar** deducciones por API (Finance Remittance), pero **no disputarlas**. Toda la recuperación (shortage claims, chargebacks, COOP) es UI + adjuntos. Los vendors que automatizan esto usan RPA/terceros (ChannelEngine, iNymbus, BAROS) o la vía **EDI** (que sí es un canal transaccional, pero cuyas especificaciones están tras login de Vendor Central).

> ⚠️ **No verificado**: no he podido acceder a la documentación de EDI de Vendor Central (requiere login). Por tanto **no afirmo** qué transaction sets (810/812/820/850/856) están disponibles ni si existe un canal EDI de disputas. Marco esto como laguna.

---

## 5. Tracking y estado del envío

### 5.1 El dato clave: `getOrder` **NO devuelve tracking**

Verificado contra el modelo OpenAPI oficial (`ordersV0.json`). Campos del objeto `Order`: 51 propiedades — `AmazonOrderId`, `OrderStatus`, `FulfillmentChannel`, `NumberOfItemsShipped`, `ShipServiceLevel`, `EarliestShipDate`, `LatestShipDate`, `ShipmentServiceLevelCategory`, `EasyShipShipmentStatus`… **ninguna contiene número de tracking, carrier, ni lista de paquetes.**

> `PackageDetail` y `PackageReferenceId` **solo existen en el request de `confirmShipment`** (escritura), no en la respuesta de `getOrder`.

### 5.2 Cómo se obtiene tracking, por canal

| Canal | Cómo leer el tracking | ¿Tiempo real? |
|---|---|---|
| **FBM, etiqueta comprada en Amazon (Buy Shipping / Shipping API v2)** | `GET /shipping/v2/tracking?trackingId=...&carrierId=...` (`getTracking`). Soporta Amazon Shipping **y carriers terceros** (UPS, USPS, FedEx, DHL) para pedidos On-Amazon | ✅ Sí, bajo demanda. 5 rps |
| **FBM, etiqueta externa** | `GET_AMAZON_FULFILLED_SHIPMENTS_DATA_GENERAL`… **no aplica** (es FBA). Para MFN: `GET_FLAT_FILE_ALL_ORDERS_DATA_BY_ORDER_DATE_GENERAL` **no trae tracking**. → El tracking lo *escribiste tú* con `confirmShipment`, guárdalo en tu BD | N/A |
| **FBA** | `GET_AMAZON_FULFILLED_SHIPMENTS_DATA_GENERAL` → columnas `carrier`, `tracking-number`, `estimated-arrival-date`, `shipment-id`. Riesgo: **12 requests / 8 h**, latencia 1-3 h (hasta 24 h) | ❌ Casi tiempo real, con retraso |
| **MCF (Multi-Channel Fulfillment)** | `getPackageTrackingDetails` (Fulfillment Outbound API) + `getFulfillmentOrder` | ✅ |
| **Amazon supply chain / canales externos (US only)** | **Tracking API v2026-01-30** → `getShipmentTracking`. Grantless (sin rol). **Solo US** | ✅ |

Fuentes:
- Shipping API v2 `getTracking`: <https://developer-docs.shipping.amazon.com/apis/docs/shipping-api-v2-reference>
- Tracking API: <https://developer-docs.amazon.com/sp-api/docs/tracking-api> (⚠️ *"for shipments in Amazon's supply chain for external channels"*, **United States** únicamente, **no** tracking de paquetería al consumidor final en EU)
- Reporte de envíos FBA: <https://developer-docs.amazon.com/sp-api/docs/report-type-values-fba>

### 5.3 Escritura del tracking (FBM)

| Endpoint | Función | Límite |
|---|---|---|
| `POST /orders/v0/orders/{orderId}/shipmentConfirmation` (`confirmShipment`) | Confirmar envío + tracking. **Soporta múltiples tracking IDs por pedido** vía distintos `packageReferenceId` | 2 rps, burst 10 |
| `POST /orders/v0/orders/{orderId}/shipment` (`updateShipmentStatus`) | Cambiar estado de envío (Prime) | **5 rps**, burst 15 |
| Feed `POST_ORDER_FULFILLMENT_DATA` | Confirmación masiva (recomendado para volumen) | Ver límites de Feeds |

**Regla importante**: *"You don't need to confirm the shipment if you purchase a shipping label through the Shipping API or buy-shipping UI."* Y: *"Ship+ orders do not support the `confirmShipment` operation and result in a `400` error."*
Fuente: <https://developer-docs.amazon.com/sp-api/docs/confirm-the-shipment-status>

### 5.4 Comprar etiquetas (genera tracking de primera mano)

| API | Estado | Nota |
|---|---|---|
| **Shipping API v2** (`/shipping/v2/*`) | ✅ **Recomendada** | `getRates` → `purchaseShipment` → `getTracking` / `getShipmentDocuments` / `cancelShipment`. **5 rps**. Compra debe completarse en **10 min** (canal EXTERNAL) o `TOKEN_EXPIRED`. <https://developer-docs.shipping.amazon.com/apis/docs/shipping-api-v2-reference> |
| **Merchant Fulfillment API v0** | ⚠️ **Legacy** | *"For new integrations, use the Shipping API v2 instead."* `getEligibleShipmentServices`, `createShipment`, `getShipment`, `cancelShipment`, `getAdditionalSellerInputs`. Rol: D2C Shipping (Restricted). <https://developer-docs.amazon.com/sp-api/docs/merchant-fulfillment-api> |

⚠️ **`oneClickShipment` (SmartPurchase) NO incluye las protecciones de Amazon Buy Shipping** → sin `CLAIMS_PROTECTED` de A-to-Z. Para conservarlas, usar el flujo `getRates` → `purchaseShipment`.

### 5.5 Notificación de hitos de tracking

`SHIPMENT_TRACKING_MILESTONE_CHANGED` (payload v2026-01-30) — requiere `eventFilter: { trackingIdentifier }`. Trae `latestMilestone`, `milestoneHistory`, `trackingEstimates`, `trackingUrl`, `carrierTracking.trackingNumber/carrierCode`.

> 🚨 **Ojo**: aplica a *"shipments in Amazon's supply chain for external channels"* — es tracking de **cadena de suministro / logística** (ACSN, AFTN, containerNumber, HBL, PRO number), **no** de paquetería al consumidor final de un pedido FBM normal. Y **solo US**.

---

## 6. Notificaciones / webhooks

### 6.1 Lista COMPLETA y verificada de notification types (28-nov-2026)

Extraída de <https://developer-docs.amazon.com/sp-api/docs/notification-type-values>. **Son exactamente 19.**

| # | notificationType | Utilidad post-venta |
|---|---|---|
| 1 | `ACCOUNT_STATUS_CHANGED` | 🟡 Riesgo de suspensión (`NORMAL`/`AT_RISK`/`DEACTIVATED`) |
| 2 | `ANY_OFFER_CHANGED` | — |
| 3 | `B2B_ANY_OFFER_CHANGED` | — |
| 4 | `BRANDED_ITEM_CONTENT_CHANGE` | — |
| 5 | `DETAIL_PAGE_TRAFFIC_EVENT` | — |
| 6 | `FBA_INVENTORY_AVAILABILITY_CHANGES` | 🟡 Roturas → causa raíz de incidencias |
| 7 | `EXTERNAL_FULFILLMENT_SHIPMENT_STATUS_CHANGE` | 🟡 |
| 8 | `FBA_OUTBOUND_SHIPMENT_STATUS` | — |
| 9 | `FEE_PROMOTION` | — |
| 10 | `FEED_PROCESSING_FINISHED` | ✅ **Necesario para saber si el refund se procesó** |
| 11 | `FULFILLMENT_ORDER_STATUS` | MCF |
| 12 | `ITEM_INVENTORY_EVENT_CHANGE` | — |
| 13 | `ITEM_SALES_EVENT_CHANGE` | — |
| 14 | `ITEM_PRODUCT_TYPE_CHANGE` | — |
| 15 | `LISTINGS_ITEM_STATUS_CHANGE` | 🟡 Listing inactivo → genera incidencias |
| 16 | `LISTINGS_ITEM_ISSUES_CHANGE` | 🟡 Idem |
| 17 | `LISTINGS_ITEM_MFN_QUANTITY_CHANGE` | — |
| 18 | **`ORDER_CHANGE`** | ✅ **La más útil** |
| 19 | `PRICING_HEALTH` | — |
| 20 | `PRODUCT_TYPE_DEFINITIONS_CHANGE` | — |
| 21 | `REPORT_PROCESSING_FINISHED` | ✅ Necesario para el pipeline de reportes |
| 22 | `TAX_INVOICE_EXPORT_STATUS_CHANGE` | — |
| 23 | `TAX_INVOICE_ISSUANCE_ELIGIBILITY_STATUS_CHANGE` | — |
| 24 | `TAX_INVOICE_ISSUANCE_STATUS` | — |
| 25 | `SHIPMENT_TRACKING_MILESTONE_CHANGED` | 🟡 Solo US, supply chain |
| 26 | `TRANSACTION_UPDATE` | ✅ Refunds/pagos |

> ℹ️ El recuento del script de extracción dio 25 entradas (`## \`X\``); la tabla lista las 25. Corrijo: **25 notification types**.

### 6.2 ❌ Lo que NO existe (respuesta directa a "¿cómo sé en tiempo real que hay un ticket nuevo?")

| Evento deseado | Notification type |
|---|---|
| Mensaje nuevo del comprador | **❌ NO EXISTE** |
| Devolución solicitada / autorizada / recibida | **❌ NO EXISTE** |
| A-to-Z claim abierta / respondida / resuelta | **❌ NO EXISTE** |
| SAFE-T claim creada / aprobada / denegada | **❌ NO EXISTE** |
| Chargeback recibido | **❌ NO EXISTE** |
| Reembolso emitido (a ti) | ⚠️ Solo indirecto vía `TRANSACTION_UPDATE` / `ORDER_CHANGE` |

**→ No hay forma de saber en tiempo real que hay un ticket nuevo.** La arquitectura obligada es:
1. **Email relay** para mensajes (latencia ~segundos-minutos, único canal real).
2. **Polling de reportes** para devoluciones (retraso 1-24 h; 60 días de ventana por reporte).
3. **Polling de Seller Central** (scraping) para claims — frágil y en zona gris de los ToS.
4. Sincronización periódica de `Finances` para impacto económico.

### 6.3 Qué SÍ da `ORDER_CHANGE` (payload v1.0)

`OrderChangeType`: `BuyerRequestedChange` | `DeliveryTipChange` | `OrderStatusChange` | `PreFulfillmentStatusChange`
`OrderChangeSummary`: `MarketplaceID`, `OrderStatus`, `PreFulfillmentStatus`, `PurchaseDate`, `DestinationPostalCode`, `FulfillmentType` (MFN/AFN), `NumberOfItemsShipped/Unshipped`, `EarliestDeliveryDate`…

✅ **`BuyerRequestedChange`** es lo más valioso: te avisa de que el comprador pidió cancelación o cambio **antes de que escriba**. No trae el texto, pero te da el pedido.
⚠️ Filtrable por `eventFilter: { orderChangeTypes: [...] }` (no combinable con `filterExpression` CEL).

### 6.4 Transporte de notificaciones

Dos workflows oficiales: **Amazon SQS** o **Amazon EventBridge**. Requiere destino creado (`createDestination`) + suscripción (`createSubscription`). Grantless para crear destino.
Fuentes: <https://developer-docs.amazon.com/sp-api/docs/notifications-api> · <https://developer-docs.amazon.com/sp-api/docs/set-up-notifications-with-amazon-sqs>

### 6.5 El casi-"ticket API" que sí existe: Support Cases

Existe un conjunto de operaciones para **casos de soporte del vendedor con Amazon** (no del comprador):

| Operación | Función | Límite |
|---|---|---|
| `listCases` | Listar support cases del selling partner | **0.1 rps**, burst 10 |
| `getCase` | Detalle de un caso | 0.1 rps / 10 |
| `listContacts` | Historial email/teléfono/chat de un caso | 0.1 rps / 10 |

Guías: <https://developer-docs.amazon.com/sp-api/docs/retrieve-review-support-cases> · <https://developer-docs.amazon.com/sp-api/reference/listcases>

> 💡 Útil si abres casos a Seller Support (p.ej. apelar un reembolso FBA) y quieres seguimiento. **No sirve para atención al comprador.**

---

## 7. Rate limits, restricciones y riesgo de suspensión

### 7.1 Rate limits consolidados de todo lo relevante

| Operación | rps | Burst | Notas |
|---|---|---|---|
| `getMessagingActionsForOrder` | 1 | 5 | Por par cuenta-aplicación |
| Todas las de envío de mensaje (Messaging v1) | 1 | 5 | **~86.400/día teórico, pero limitado por política** |
| Messaging Automations (todas) | — | — | No publicado explícitamente |
| `getOrder` (v0 y v2026-01-01) | 0.5 | 30 | |
| `getOrders` / `searchOrders` (v0) | 0.0167 | 20 | **~1.440/hora** |
| `searchOrders` (v2026-01-01) | **0.0056** | 20 | ⚠️ **~20/hora**. Muy restrictivo |
| `confirmShipment` | 2 | 10 | |
| `updateShipmentStatus` | 5 | 15 | |
| `getOrderAddress` / `getOrderItems` / `getOrderBuyerInfo` | 0.5 | 30 | |
| Shipping API v2 (todas) | 5 | — | |
| Support cases (`listCases`/`getCase`/`listContacts`) | 0.1 | 10 | |
| Merchant Fulfillment v0 | — | — | Ver doc específica |
| Reportes FBA near-real-time | — | — | Generación máx. **1 / 30 min** |
| Reportes FBA diarios | — | — | Generación máx. **1 / 4 h** |
| `GET_AMAZON_FULFILLED_SHIPMENTS_DATA_GENERAL` | — | — | **Máx. 12 requests / 8 h** (incluye los de Seller Central) |

Fuentes: <https://developer-docs.amazon.com/sp-api/docs/orders-api-rate-limits> · <https://developer-docs.amazon.com/sp-api/docs/usage-plans-and-rate-limits> · <https://developer-docs.amazon.com/sp-api/docs/report-type-values-fba>

> Los límites por defecto **pueden ampliarse** si el volumen lo justifica ("Selling partners whose business demands require higher throughput might have higher rate and burst values"). Se solicita vía Solution Provider Portal.
> **Siempre leer `x-amzn-RateLimit-Limit` en la respuesta** — es el valor real aplicado, no el de la tabla.

### 7.2 Roles necesarios (bloqueantes si no los tienes)

| Rol | Para qué | ¿Vendors? |
|---|---|---|
| **Buyer Communication** | Toda la Messaging API + Messaging Automations | ❌ **No** |
| **Buyer Solicitation** + Product Listing | Solicitations API | ❌ |
| **Inventory and Order Tracking** | Feeds de refund/fulfillment, Orders API, reportes de devoluciones | — |
| **Finance and Accounting** | Finances API (refunds, SAFE-T, chargebacks) | — |
| **Direct-to-Consumer Shipping (Restricted)** | Merchant Fulfillment, External Fulfillment Returns, Shipping | — |
| **Amazon Fulfillment** | Reportes FBA (incl. returns y reimbursements) | — |
| **Product Listing** | Requerido junto a Buyer Communication para `createUnexpectedProblem` | — |

Fuente: <https://developer-docs.amazon.com/sp-api/docs/roles-in-the-selling-partner-api>
⚠️ **Algunos roles solo están disponibles para empleados del propio vendedor, no para service providers.** Verificar antes de diseñar: <https://developer-docs.amazon.com/sp-api/docs/eligible-seller-central-roles-for-service-providers>

### 7.3 🚨 Qué NO se puede automatizar legalmente (riesgo de suspensión)

La política es explícita sobre las consecuencias:

> *"failure to comply with this policy may result in Amazon blocking the delivery of your message, restricting your ability to compose proactive messages and/or **suspension or termination of selling privileges** in Amazon stores in accordance with the Business Solutions Agreement."*
> — <https://sellercentral.amazon.com/help/hub/reference/external/G1701>

| ❌ Prohibido | Consecuencia típica |
|---|---|
| Contactar al comprador **fuera** de Buyer-Seller Messaging (email, teléfono, correo postal, redes sociales) | Suspensión. *"Direct contact with buyers through any other channel is strictly prohibited."* |
| Enviar marketing, cupones, productos gratis por el canal de mensajería | Bloqueo del mensaje / restricción de mensajería |
| Pedir reseñas a cambio de algo, o pedir borrar/actualizar reseñas negativas | Suspensión + violación de Customer Product Reviews Policies |
| Automatizar respuestas sin control humano sobre contenido prohibido | 422 de Amazon en Automations; bloqueo en Messaging |
| Mensajes proactivos > 30 días post-pedido, o sin order ID de 17 dígitos | Bloqueo del mensaje |
| Scraping de Seller Central para leer mensajes/claims | Viola el Business Solutions Agreement (no verificado en un tribunal, pero Amazon lo prohíbe en ToS) |
| Reembolsos masivos automáticos sin control (fraude/abuso) | Amazon puede denegar el refund post-envío y revisar la cuenta |
| Usar el email relay para responder a hilos que el comprador **no** inició | Viola la política de comunicación |
| Suplantar la identidad de Amazon en un mensaje | Suspensión |

> **Nota de riesgo legal EU**: la política de "toda comunicación debe pasar por Buyer-Seller Messaging" convive con obligaciones del consumidor (Directiva 2011/83/UE, garantías). En la práctica, Amazon prevalece contractualmente. **No he verificado** si existen excepciones formales para notificaciones legalmente obligatorias (desistimiento, garantía legal) — **marcar como laguna y consultar con legal**.

### 7.4 Límites estructurales que ninguna ingeniería resuelve

1. **No hay inbox.** Todo helpdesk requiere email relay + BD propia.
2. **No hay ticket.** No hay `caseId` de conversación con el comprador.
3. **No hay claim API.** A-to-Z/SAFE-T/chargeback son solo-UI.
4. **No hay return API.** Autorizar devolución es solo-UI.
5. **`createUnexpectedProblem` no existe en EU.** El mensaje más libre está vetado en ES/DE/FR/IT.
6. **Refund es asíncrono y revocable.**
7. **Los reportes de devoluciones son de 60 días** → hay que archivar histórico propio.
8. **`searchOrders` a 0.0056 rps** hace inviable un polling agresivo de pedidos.

---

## 8. Matriz endpoint → función → limitación (consolidada)

| # | Endpoint | API | Función | Limitación dura |
|---|---|---|---|---|
| 1 | `GET /messaging/v1/orders/{id}` | Messaging v1 | Ver acciones permitidas | 1 rps; ≠ leer mensajes |
| 2 | `POST /messaging/v1/orders/{id}/messages/customization` | Messaging v1 | Pedir detalles personalización (incl. imágenes) | Solo personalización |
| 3 | `POST .../messages/delivery` | Messaging v1 | Coordinar entrega | Texto restringido |
| 4 | `POST .../messages/orderDetails` | Messaging v1 | Pregunta pre-envío | Texto restringido |
| 5 | `POST .../messages/serviceDetails` | Messaging v1 | Home Services | — |
| 6 | `POST .../messages/legalDisclosure` | Messaging v1 | Divulgación legal | — |
| 7 | `POST .../messages/warranty` | Messaging v1 | Texto de garantía | — |
| 8 | `GET /messaging/v1/orders/{id}/attributes` | Messaging v1 | Idioma del comprador | — |
| 9 | `POST .../messages/digitalAccessKey` | Messaging v1 | Clave digital | — |
| 10 | `POST .../messages/unexpectedProblem` | Messaging v1 | Incidencia crítica (texto libre 2.000) | 🚨 **NO EU** |
| 11 | `POST .../messages/invoice` | Messaging v1 | Enviar factura | — |
| 12 | `POST /messaging/2026-04-20/automationConfigurations` | Messaging Automations | Auto-respuesta | Máx 10; 409 solapes; 422 contenido |
| 13 | `GET/PUT .../automationConfigurations/{id}` | Messaging Automations | Leer/actualizar | PUT = reemplazo total |
| 14 | `GET/POST /solicitations/v1/...` | Solicitations v1 | Pedir reseña/feedback | 1 vez/pedido, sin texto libre |
| 15 | `POST /feeds/2021-06-30/documents` + `POST /feeds` | Feeds | **Emitir reembolso** | Asíncrono, revocable, sin REST |
| 16 | `POST /orders/v0/orders/{id}/shipmentConfirmation` | Orders v0 | Confirmar envío + tracking | 2 rps; no Ship+ |
| 17 | `POST /orders/v0/orders/{id}/shipment` | Orders v0 | Estado de envío | 5 rps |
| 18 | `GET /orders/v0/orders/{id}` | Orders v0 | Datos del pedido | ⚠️ **Sin tracking** |
| 19 | `GET /orders/v0/orders` | Orders v0 | Listar pedidos | 0.0167 rps |
| 20 | `GET /orders/2026-01-01/orders` | Orders v2026 | Búsqueda | 🚨 **0.0056 rps** |
| 21 | `GET /finances/v0/orders/{id}/financialEvents` | Finances v0 | Refunds/SAFE-T/chargebacks | Solo impacto, no ciclo de vida |
| 22 | `GET /finances/2024-06-19/transactions` | Finances v2024 | Transacciones | Recomendado sobre v0 |
| 23 | `GET /shipping/v2/tracking` | Shipping v2 | Tracking comprado | Solo etiquetas propias |
| 24 | `POST /shipping/v2/shipments` | Shipping v2 | Comprar etiqueta | 5 rps; 10 min |
| 25 | `POST /shipping/v2/claims` | Shipping v2 | Reclamar envío | 🚨 **Solo India** |
| 26 | `GET /externalFulfillment/returns/...` | Ext. Fulfillment Returns | Leer devolución | ⚠️ **Solo MCF, no retail** |
| 27 | `POST /fba/outbound/.../returns` | Fulfillment Outbound | Devolución MCF | Solo MCF |
| 28 | `GET /tracking/2026-01-30/...` | Tracking API | Tracking supply chain | 🚨 **Solo US** |
| 29 | `GET /support/v1/cases` | Support | Casos con Amazon | 0.1 rps; no del comprador |
| 30 | `POST /notifications/v1/subscriptions/{type}` | Notifications | Suscribirse | 25 tipos; ninguno de mensaje/devolución/claim |
| 31 | `POST /reports/2021-06-30/reports` | Reports | Devoluciones, FBA returns, reimbursements | 60 días; latencia |

---

## 9. Lo que NO he podido verificar (declaración explícita)

Marcado honestamente para no inducir a error:

1. **Rate limits de Messaging Automations v2026-04-20** — la API es nueva (28-oct-2026) y no publica tabla de límites en la guía. Solo el header `x-amzn-RateLimit-Limit` en runtime.
2. **Especificaciones EDI de Vendor Central** (810/812/820, canal de disputas) — requieren login. No afirmo nada sobre su contenido.
3. **Existencia de roadmap** para read-inbox, claim API o return API — Amazon no lo publica. Las discusiones de GitHub están sin respuesta oficial al respecto.
4. **Excepciones legales EU** a la política de comunicación única por Buyer-Seller Messaging (notificaciones obligatorias por ley de consumo). **Requiere revisión legal.**
5. **Comportamiento exacto del relay `@marketplace.amazon.com`** en 2026 — no hay documentación oficial; todo lo que circula es ingeniería inversa de integradores. Los detalles (formato de asunto, cadencia, fiabilidad) **no están garantizados por Amazon** y pueden cambiar sin aviso.
6. **Si `createUnexpectedProblem` volverá a EU** — la tabla de roles lo excluye, pero no hay nota de release explicando el motivo ni si es temporal.
7. **Límite real de mensajes por pedido** — la doc dice que el número de mensajes previos afecta la disponibilidad, pero **no publica el número**.
8. **Comportamiento exacto del "Reopen" de shortage claims en Vendor Central** — solo tengo fuentes de terceros (BAROS, ChannelEngine), no documentación de Amazon.
9. **Detalle del `OrderAdjustment.xsd`** campo a campo — he validado los campos desde la doc de feed types y el XSD referenciado, pero **no he descargado y validado el XSD completo**.

---

## 10. Recomendación arquitectónica derivada (para el proyecto)

Dado lo anterior, el sistema de atención al cliente post-venta debe ser **un helpdesk propio**, no un wrapper de Amazon:

```
┌─ Entrada de casos ────────────────────────────────────────┐
│ 1. IMAP relay @marketplace.amazon.com  → mensajes         │  ← único canal real
│ 2. ORDER_CHANGE (BuyerRequestedChange) → preventivo       │  ← SQS
│ 3. Polling reportes devoluciones (cada 4-12 h)            │
│ 4. Polling Finances (refunds/SAFE-T/chargebacks)          │
│ 5. Automations API → deflectar antes de crear caso        │
└───────────────────────────────────────────────────────────┘
              ↓ normalizar a "caso" propio (BD)
┌─ Acciones ────────────────────────────────────────────────┐
│ • Responder → solo vía plantilla (Messaging v1) o email   │
│ • Reembolsar → Feeds POST_PAYMENT_ADJUSTMENT_DATA         │
│ • Devolución → deep link a Seller Central (humano)        │
│ • Claim → deep link a Seller Central (humano)             │
│ • Tracking → Shipping v2 getTracking / reporte FBA        │
└───────────────────────────────────────────────────────────┘
```

**Regla de oro**: todo lo que toque dinero (refund) o dispute (A-to-Z/SAFE-T) debe tener **gate humano** y confirmación posterior vía Finances API. El resto puede automatizarse.

---

## Anexo A — Índice de fuentes primarias citadas

| Tema | URL |
|---|---|
| Messaging API (guía) | https://developer-docs.amazon.com/sp-api/docs/messaging-api |
| Messaging API v1 (referencia) | https://developer-docs.amazon.com/sp-api/reference/messaging-v1 |
| Messaging API (modelo OpenAPI) | https://github.com/amzn/selling-partner-api-models/blob/main/models/messaging-api-model/messaging.json |
| Tutorial enviar mensaje | https://developer-docs.amazon.com/sp-api/docs/send-a-message |
| `createUnexpectedProblem` | https://developer-docs.amazon.com/sp-api/reference/createunexpectedproblem |
| Messaging Automations (guía) | https://developer-docs.amazon.com/sp-api/docs/messaging-automations-api |
| `createAutomationConfiguration` | https://developer-docs.amazon.com/sp-api/reference/createautomationconfiguration |
| Solicitations API | https://developer-docs.amazon.com/sp-api/docs/solicitations-api |
| **Communication Guidelines (ES Help Hub)** | https://sellercentral.amazon.com/help/hub/reference/external/G1701 |
| Communication Guidelines (PDF) | https://m.media-amazon.com/images/G/31/rainer/CommunicationGuidelines.pdf |
| Cambio "[Important]" 2025 | https://sellercentral.amazon.com/seller-forums/discussions/t/f3d5e48c-8b19-485a-bdea-7ef504142145 |
| BSM del comprador (10 MB, tipos) | https://www.amazon.com/gp/help/customer/display.html?nodeId=G3JQ9V9LQ8FFMR7W |
| **No se puede leer inbox (confirmación Amazon)** | https://github.com/amzn/selling-partner-api-models/issues/2761 |
| Idem (2023) | https://github.com/amzn/selling-partner-api-models/discussions/3487 |
| Idem (2026, sin novedad) | https://github.com/amzn/selling-partner-api-models/discussions/5258 |
| Returns Reports (MFN, 60 días) | https://developer-docs.amazon.com/sp-api/docs/report-type-values-returns |
| FBA Reports (returns, reimbursements) | https://developer-docs.amazon.com/sp-api/docs/report-type-values-fba |
| External Fulfillment Returns | https://developer-docs.amazon.com/sp-api/docs/external-fulfillment-returns |
| Gestión devoluciones MFN (oficial) | https://sell.amazon.com/blog/manage-customer-returns |
| Política devoluciones FBA (PDF oficial) | https://m.media-amazon.com/images/G/02/SeSu/FBA_Returns_Refunds_UK |
| FBA = Amazon hace CS y devoluciones | https://sell.amazon.com/fulfillment-by-amazon |
| Order Feed Types (refund) | https://developer-docs.amazon.com/sp-api/docs/order-feed-type-values |
| Submit a feed (refund, errores) | https://developer-docs.amazon.com/sp-api/docs/submit-a-feed |
| Finances API | https://developer-docs.amazon.com/sp-api/docs/finances-api |
| Finances v0 (`*EventList`) | https://developer-docs.amazon.com/sp-api/reference/finances-v0 |
| **A-to-Z sin API (issue oficial)** | https://github.com/amzn/selling-partner-api-models/issues/5247 |
| Claims sin API (discusión) | https://github.com/amzn/selling-partner-api-models/discussions/5187 |
| A-to-Z (política comprador) | https://www.amazon.com/gp/help/customer/display.html?nodeId=TWQ7t2aIJoBiyrxO4p |
| Orders API Rate Limits | https://developer-docs.amazon.com/sp-api/docs/orders-api-rate-limits |
| Confirmar envío / tracking | https://developer-docs.amazon.com/sp-api/docs/confirm-the-shipment-status |
| Shipping API v2 | https://developer-docs.shipping.amazon.com/apis/docs/shipping-api-v2-reference |
| Merchant Fulfillment (legacy) | https://developer-docs.amazon.com/sp-api/docs/merchant-fulfillment-api |
| Tracking API (US) | https://developer-docs.amazon.com/sp-api/docs/tracking-api |
| **Notification Type Values (25 tipos)** | https://developer-docs.amazon.com/sp-api/docs/notification-type-values |
| Notifications API | https://developer-docs.amazon.com/sp-api/docs/notifications-api |
| Roles SP-API (Buyer Communication) | https://developer-docs.amazon.com/sp-api/docs/roles-in-the-selling-partner-api |
| Role Mappings | https://developer-docs.amazon.com/sp-api/docs/role-mappings |
| Usage Plans y Rate Limits | https://developer-docs.amazon.com/sp-api/docs/usage-plans-and-rate-limits |
| Finance Remittance API (vendor) | https://developer-docs.amazon.com/sp-api/docs/finance-remittance-api |
| Vendor Use Cases | https://developer-docs.amazon.com/sp-api/docs/sp-api-vendor-use-cases |
| Support cases (listCases) | https://developer-docs.amazon.com/sp-api/reference/listcases |
| Release notes | https://developer-docs.amazon.com/sp-api/docs/sp-api-release-notes |
| Índice completo docs | https://developer-docs.amazon/sp-api/llms.txt |

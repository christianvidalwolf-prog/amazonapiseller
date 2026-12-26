# Walmart Marketplace API (EE. UU.) — Automatización de atención al cliente post-venta

**Investigación técnica** · Fecha de cierre: 28/11/2026
**Alcance:** Seller Fulfilled (SFS) + Walmart Fulfillment Services (WFS) · Mercado US
**Fuentes primarias:** `developer.walmart.com/us-marketplace` (Docs + Reference), `marketplacelearn.walmart.com` (políticas)
**Convención:** toda afirmación lleva URL oficial. Lo que no he podido verificar en fuente primaria va marcado como `⚠️ NO VERIFICADO`.

---

## 0. Resumen de hallazgos críticos (leer primero)

| # | Hallazgo | Impacto en un agente de atención al cliente |
|---|---|---|
| 1 | **NO existe API pública de mensajería con el comprador.** No hay categoría "Messages"/"Customer Care" en el índice completo de la referencia (330 entradas). La mensajería es Seller Center Inbox + email designado. | **Bloqueante.** Un agente no puede leer ni responder mensajes de comprador por API. El KPI (Seller Response Rate) sí es medible por API. |
| 2 | **La autenticación por Consumer ID + Private Key + firma está RETIRADA.** Hoy es OAuth 2.0 client-credentials. | Cualquier código/integración antigua con `WM_SEC.AUTH_SIGNATURE` está muerto. |
| 3 | **La "Disputes API" NO es de chargebacks ni de performance.** Solo sirve para disputas de *listings duplicados* de catálogo. | Los disputes de devoluciones/reembolsos son 100 % Seller Center (manual). |
| 4 | **Las devoluciones WFS son de solo lectura por API.** No se aprueban, rechazan ni reembolsan. Las gestiona Walmart. | En WFS el post-venta transaccional no es automatizable porque no es tuyo. |
| 5 | **España no está en la lista de países admitidos sin EIN (W-8BEN-E).** | Un vendedor español necesita EIN estadounidense (W-8ECI) o constituirse en un país de la lista. |
| 6 | **Dirección de return center en EE. UU. es obligatoria** (no HI/AK/territorios, no PO box). | Sin 3PL o WFS en EE. UU., no hay operación posible. |

---

## 1. Autenticación, entornos y alta como seller US

### 1.1 Modelo de autenticación (2026)

| Elemento | Valor | Fuente |
|---|---|---|
| Protocolo | OAuth 2.0 `client_credentials` | [Authentication & authorization](https://developer.walmart.com/us-marketplace/docs/authentication-authorization) |
| Token endpoint (prod) | `POST https://marketplace.walmartapis.com/v3/token` | [Get started as a seller](https://developer.walmart.com/us-marketplace/docs/get-started-as-a-seller) |
| Token endpoint (sandbox) | `https://sandbox.walmartapis.com/v3/token` | [Dynamic sandbox](https://developer.walmart.com/us-marketplace/docs/dynamic-sandbox) |
| Client auth del token | HTTP Basic `base64(ClientID:ClientSecret)` | [Get started as a seller](https://developer.walmart.com/us-marketplace/docs/get-started-as-a-seller) |
| Body | `grant_type=client_credentials` | ídem |
| Header en cada llamada | `WM_SEC.ACCESS_TOKEN: <access_token>` | ídem |
| Vida del token | **15 minutos** | [Introduction to Marketplace APIs](https://developer.walmart.com/us-marketplace/docs/introduction-to-marketplace-apis) |
| Base URL producción | `https://marketplace.walmartapis.com` | [Refund Order Lines](https://developer.walmart.com/us-marketplace/reference/refundorderlines) |
| Base URL sandbox | `https://sandbox.walmartapis.com` | [Dynamic sandbox](https://developer.walmart.com/us-marketplace/docs/dynamic-sandbox) |
| Sandbox dinámico | Header `WM_SANDBOX: v2` (solo US; sin el header cae al sandbox estático) | [Dynamic sandbox](https://developer.walmart.com/us-marketplace/docs/dynamic-sandbox) |
| Dónde se obtienen las claves | Seller Center → *API Integration* → *API Key Management* → Developer Portal; par marcado con candado | [Get started as a seller](https://developer.walmart.com/us-marketplace/docs/get-started-as-a-seller) |

**Headers obligatorios en toda llamada de negocio:**

| Header | Obligatorio | Nota | Fuente |
|---|---|---|---|
| `WM_SEC.ACCESS_TOKEN` | Sí | El token OAuth | [Returns](https://developer.walmart.com/us-marketplace/reference/getreturns) |
| `WM_QOS.CORRELATION_ID` | Sí | GUID único por llamada, para trazas | ídem |
| `WM_SVC.NAME` | Sí | `Walmart Marketplace` | ídem |
| `WM_CONSUMER.CHANNEL.TYPE` | No | El "Consumer Channel Type" entregado en el onboarding | ídem |
| `WM_PARTNER.ID` | No | Solo en llamadas delegadas / multi-seller | [apis.io — perfil de auth de Walmart](https://apis.io/security/walmart/walmart-authentication/) `⚠️ fuente secundaria` |

### 1.2 Lo que ha muerto (y rompe integraciones viejas)

| Esquema | Estado | Sustituto | Fuente |
|---|---|---|---|
| `WM_CONSUMER.ID` + `WM_SEC.AUTH_SIGNATURE` + `WM_SEC.TIMESTAMP` (RSA-SHA256 sobre `consumerId\nurl\nMETHOD\ntimestamp\n`) | **Retirado.** La doc dice literalmente: *"Remove legacy signature headers"* | OAuth 2.0 | [Authentication & authorization](https://developer.walmart.com/us-marketplace/docs/authentication-authorization) |
| Delegated Access (claves por Solution Provider) | **Deprecado.** No se emiten nuevas; las existentes dejan de funcionar el **30 de abril de 2027** | OAuth 2.0 vía Walmart App Store | [Authentication & authorization](https://developer.walmart.com/us-marketplace/docs/authentication-authorization) |

> ⚠️ **Discrepancia detectada:** una fuente secundaria ([apis.io](https://apis.io/security/walmart/walmart-authentication/)) fecha el fin de Delegated Access a "finales de septiembre de 2026". La página oficial de Walmart dice **30 de abril de 2027**. Prevalece la oficial.

### 1.3 Requisitos de alta como seller US

| Requisito | Detalle | Fuente |
|---|---|---|
| Business Tax ID o Business License | **SSN no aceptado** | [Seller registration guide](https://marketplace.walmart.com/seller-registration-guide/) |
| Documentos que verifiquen nombre y dirección | ID gubernamental del solicitante/representante legal, documento mercantil, proof of address | [Onboarding business verification](https://marketplacelearn.walmart.com/guides/onboarding-business-verification) |
| Historial de éxito en marketplace/eCommerce | Declarativo, evaluado en la revisión | [Seller registration guide](https://marketplace.walmart.com/seller-registration-guide/) |
| GTIN/UPC con prefijo GS1 | O exención GTIN | ídem |
| Catálogo conforme a la política de productos prohibidos | — | ídem |
| **Fulfillment por WFS u otro almacén B2C en EE. UU. con capacidad de devoluciones** | Requisito explícito de alta | ídem |
| Email y teléfono de atención al cliente | Se piden en "market details" | ídem |

### 1.4 Clasificación fiscal: el punto que decide si España es viable

| Clasificación | Cuándo aplica | Países admitidos | Fuente |
|---|---|---|---|
| **W-9** | EIN + país de constitución = EE. UU. | EE. UU. | [Tax classifications and documentation](https://marketplacelearn.walmart.com/guides/Getting%20started/Onboarding/Tax-classifications-and-documentation) |
| **W-8ECI** | Tiene EIN y el país de constitución **no** es EE. UU. | Cualquiera con EIN (renta efectivamente conectada a un trade/business en US) | ídem |
| **W-8BEN-E** | **Sin** EIN y país de constitución ≠ EE. UU. | **China, Hong Kong, Reino Unido, Japón, Canadá, México, India, Singapur, Corea del Sur, Taiwán, Alemania, Vietnam, Tailandia, Chile, Turquía** | ídem |
| W-8BEN | Solo *sole proprietor* de México o India | México / India | ídem |

**Consecuencia directa:** **España no aparece** en la lista W-8BEN-E. Un vendedor español tiene dos caminos:

1. Obtener **EIN** estadounidense → clasificación **W-8ECI**; o
2. Constituir la entidad vendedora en un país de la lista (Alemania y Reino Unido sí están).

Además, para internacionales: *"provide your U.S. tax ID (if you have one) and your corresponding U.S. legal business name"* ([Seller registration guide](https://marketplace.walmart.com/seller-registration-guide/)). Documentación extra para no-US: certificado de incorporación/artículos, utility bill o extracto bancario, identidad y dirección, teléfono no gratuito ([ídem](https://marketplace.walmart.com/seller-registration-guide/)).

> El documento de referencia de Walmart solo lista requisitos documentales para Canada, Chile, China, Alemania, India, Japón, México, Singapur, Corea, Taiwán, Tailandia, Turquía, UK y Vietnam. **No hay fila para España** ([Tax classifications and documentation](https://marketplacelearn.walmart.com/guides/Getting%20started/Onboarding/Tax-classifications-and-documentation)).

### 1.5 Mercados disponibles

EE. UU., México, Chile y Canadá. **No existe Walmart Marketplace en Europa** (Asda se vendió en 2021) — [Seller registration guide](https://marketplace.walmart.com/seller-registration-guide/).

---

## 2. Mensajería con el comprador — **HALLAZGO CRÍTICO: no hay API**

### 2.1 Qué existe realmente

| Canal | Naturaleza | API | Fuente |
|---|---|---|---|
| **Seller Center Inbox** (pestañas *Customer* y *Walmart*) | Interfaz web + email. Respuesta manual o plantilla | **NINGUNA** | [Seller Center Inbox: Message management](https://marketplacelearn.walmart.com/guides/Order%20management/Customer%20care/Respond-to-customer-messages-in-Seller-Center) |
| **Email designado de customer care** | Los mensajes llegan también a tu email | Solo email (IMAP/SMTP propio) | ídem |
| **Walmart Customer Care** | Agente de Walmart que te escribe *dentro* del Inbox | **NINGUNA** | ídem |
| **Mensajes "Walmart"** (políticas, lanzamientos) | Unidireccional, no respondible | — | ídem |
| **App Walmart Seller** | iOS/Android, respuesta manual | App móvil, no API | [Seller app: customer messages](https://marketplacelearn.walmart.com/guides/Walmart%20Seller%20App/Inbox/how-do-i-respond-to-customer-messages) |

**Verificación negativa:** el índice completo de la referencia US (`developer.walmart.com/us-marketplace/reference`, 330 entradas revisadas el 28/11/2026) contiene las categorías: Authentication, Advertising, Assortment, Claims, Disputes, Feeds, Fulfillment, Insights, Inventory, Items, Lag Time, Notifications, On Request Report, Orders, Payments, Payment Reports, Prices, Promotions, Returns, Recommendations. **No hay categoría de mensajería, casos, tickets ni customer care.** Tampoco aparece en la lista de event types de webhooks (§6).

### 2.2 Reglas operativas que un agente debe conocer (aunque no pueda ejecutar)

| Regla | Valor | Fuente |
|---|---|---|
| SLA de respuesta | **48 horas**, incluidos fines de semana, festivos, "Additional Days Off" y outages | [Customer Care Policy](https://marketplacelearn.walmart.com/guides/Order%20management/Customer%20care/Customer-Care-policy) |
| Quejas BBB / Attorney General | **1 hora** | ídem |
| KPI | **Seller Response Rate > 95 %** | ídem |
| Consecuencia de no responder | Walmart puede **cancelar** pedidos no enviados y/o **reembolsar** pedidos enviados; restricciones de categoría; suspensión | ídem |
| ¿Se puede disputar? | **No.** "You can't dispute order cancellations or refunds due to a failure to respond to customers within 48 hours" | ídem |
| Idioma | **Inglés obligatorio** para transacciones US | ídem |
| Teléfono | Contestador obligatorio si no hay agente; saludo antes de la cola; aviso de grabación si se graba | ídem |
| Identidad | Debes presentarte como **entidad separada** de Walmart.com | ídem |
| Canal | Prohibido iniciar contacto por teléfono o fuera del Inbox; prohibido redirigir a la web propia | ídem |
| Respuestas automáticas | Prohibidas si exigen múltiples seguimientos, no resuelven en el primer contacto, o redirigen sin plazo | ídem |
| Adjuntos | Máx. 5, 5 MB cada uno | [Seller Center Inbox](https://marketplacelearn.walmart.com/guides/Order%20management/Customer%20care/Respond-to-customer-messages-in-Seller-Center) |
| "No response needed" | Existe la opción; hay FAQ específica sobre si penaliza | [Seller Performance Standards](https://marketplacelearn.walmart.com/guides/Policies%20&%20standards/Performance/Seller-performance-standards) |

### 2.3 Lo que SÍ es automatizable en el dominio "mensajería"

| Capacidad | Endpoint | Límite | Fuente |
|---|---|---|---|
| Medir Seller Response Rate (resumen) | `GET /v3/insights/performance/srr/summary` | 1/min | [Rate limiting](https://developer.walmart.com/us-marketplace/docs/rate-limiting) |
| Informe de pedidos que impactan SRR (xlsx) | `GET /v3/insights/performance/srr/report` | 1/min | ídem |
| Detectar pedidos en riesgo de cancelación/refund por silencio | `GET /v3/orders` + reloj de 48 h propio | 5000/min | [Rate limiting](https://developer.walmart.com/us-marketplace/docs/rate-limiting) |
| Alertar por Slack/email de mensajes nuevos | Vía **email** del customer care (IMAP) — no hay webhook | — | `⚠️ NO VERIFICADO como mecanismo oficial; deriva del hecho de que los mensajes llegan al email designado` |

> **Sobre los helpdesks de terceros** (ChannelReply/Zendesk, eDesk, Gorgias): afirman leer y responder mensajes de Walmart. Son **afirmaciones de proveedor**, no endpoints documentados por Walmart. Si un proveedor promete "API de mensajería de Walmart", la pregunta correcta es *qué endpoint exacto* usa. [ChannelReply FAQ](https://www.channelreply.com/faq) · [Gorgias docs](https://docs.gorgias.com/en-US/amazon-ebay-back-market-newegg-etsy-and-walmart-by-channelreply-81951) `⚠️ NO VERIFICADO en fuente Walmart`

---

## 3. Pedidos y tracking

### 3.1 Endpoints de Orders (Seller Fulfilled)

| Acción | Método + endpoint | Límite | Notas críticas | Fuente |
|---|---|---|---|---|
| Todos los pedidos | `GET /v3/orders` | 5000/min | Solo últimos **180 días**, máx. 10 000 por consulta | [Rate limiting](https://developer.walmart.com/us-marketplace/docs/rate-limiting) · [All orders](https://developer.walmart.com/us-marketplace/reference/getallorders) |
| Un pedido | `GET /v3/orders/{purchaseOrderId}` | 5000/min | — | ídem |
| Pedidos liberados (status `created`) | `GET /v3/orders/released` | 60/min | Cola de trabajo real | ídem |
| **Acknowledge** | `POST /v3/orders/{purchaseOrderId}/acknowledge` | 60/min | **Dentro de 4 h** de la creación. Re-acknowledge permitido. No ack de pedidos ya shipped/cancelled. WFS no se ack. | [Acknowledge orders](https://developer.walmart.com/us-marketplace/docs/acknowledge-a-created-order) |
| **Ship** | `POST /v3/orders/{purchaseOrderId}/shipping` | 60/min | Requiere ack previo. `shipDateTime` obligatorio. Dispara el cobro al cliente. | [Ship order lines](https://developer.walmart.com/us-marketplace/docs/ship-an-order) |
| **Cancel** | `POST /v3/orders/{purchaseOrderId}/cancel` | 60/min | Requiere `quantity` real por línea | [MLMQ migration guide](https://developer.walmart.com/us-marketplace/docs/multi-line-multi-quantity-mlmq-migration-guide) |
| Cambiar carrier/entrega | `POST /v3/fulfillment/shipment-tracking` | **2/min** | Cuello de botella si se masifica | [Rate limiting](https://developer.walmart.com/us-marketplace/docs/rate-limiting) |

### 3.2 Tracking y multi-box

| Aspecto | Detalle | Fuente |
|---|---|---|
| `carrierName` | Debe coincidir **exactamente** con la lista oficial (77 carriers). Valor inválido ⇒ fallo del envío | [Supported carrier names](https://developer.walmart.com/us-marketplace/docs/supported-carrier-names) |
| Campos de tracking | `shipDateTime`, `carrierName`, `methodCode`, `trackingNumber`, `trackingURL` | [Ship order lines](https://developer.walmart.com/us-marketplace/docs/ship-an-order) |
| Corrección post-envío | `processMode: PARTIAL_UPDATE` — permitido dentro de **24 h** o antes del primer escaneo del carrier, lo que ocurra antes | ídem |
| Multi-box | Se declara **una entrada de tracking por caja** en la(s) línea(s) del envío; Walmart valida que la cantidad enviada cuadre con la del pedido | ídem + [Validate order fulfillment in Dynamic sandbox](https://developer.walmart.com/us-marketplace/docs/validate-order-fulfillment-in-dynamic-sandbox) |
| Multi-box con devolución | Los envíos multi-caja exigen **return policy exemption** (los clientes te contactan a ti, no al flujo estándar) | [Seller-fulfilled returns policy](https://marketplacelearn.walmart.com/guides/Order%20management/Returns%20&%20refunds/returns-policy) |
| Etiquetas propias | `Create label` (Ship with Walmart): FedEx y USPS; US→US, y CN→US (**pausado**) | [Create label](https://developer.walmart.com/us-marketplace/reference/createlabel) |
| Carriers europeos en la lista | GLS, Royal Mail, Deutsche Post, PostNord Sweden, Asendia, Landmark Global, Whistl, Exelot | [Supported carrier names](https://developer.walmart.com/us-marketplace/docs/supported-carrier-names) |

### 3.3 Modelo de datos MLMQ (obligatorio)

Ya **no** se puede asumir `quantity = 1` por línea. `orderLine.orderLineQuantity.amount` puede ser > 1 y hay que leerlo, enviarlo en ship/cancel y usarlo en refunds. Aplica a Orders, Returns y Refunds ([MLMQ migration guide](https://developer.walmart.com/us-marketplace/docs/multi-line-multi-quantity-mlmq-migration-guide)).

### 3.4 WFS: quién atiende al cliente

| Responsabilidad | Quién | Fuente |
|---|---|---|
| Pick, pack, ship | Walmart | [Outbound WFS shipments](https://marketplacelearn.walmart.com/guides/Walmart%20Fulfillment%20Services%20(WFS)/WFS%20Inventory%20management/outbound-wfs-shipments) |
| Acknowledge / tracking | Walmart (no lo hagas tú) | ídem |
| **Atención al cliente (estado de entrega, devoluciones)** | **Walmart Customer Care, sin coste extra** | ídem |
| **Consultas pre-compra** (dimensiones, especificaciones, talla/fit) | **Tú** | ídem |
| Devoluciones y reembolsos | Walmart | ídem |
| Disputas WFS | Tú contra **WFS Seller Support** (Help en Seller Center) | ídem |

> Matiz relevante: **WFS cubre casi todas las métricas de performance excepto Negative Feedback Rate** ([Seller Performance Standards](https://marketplacelearn.walmart.com/guides/Policies%20&%20standards/Performance/Seller-performance-standards)).

---

## 4. Devoluciones (Returns API)

### 4.1 Endpoints

| Acción | Método + endpoint | Límite | Estado | Fuente |
|---|---|---|---|---|
| Listar devoluciones | `GET /v3/returns` | — | Documentado y en referencia | [Returns](https://developer.walmart.com/us-marketplace/reference/getreturns) |
| Detalle de devolución | `GET /v3/returns/{returnOrderId}` | — | Documentado | [Returns API overview](https://developer.walmart.com/us-marketplace/docs/returns-and-refunds-api-overview) |
| **Aprobar** devolución | `POST /v3/returns/approve` | — | **Solo en prosa**; no existe ficha en la referencia pública | [Returns API overview](https://developer.walmart.com/us-marketplace/docs/returns-and-refunds-api-overview) `⚠️ NO VERIFICADO` |
| **Rechazar** devolución | `POST /v3/returns/reject` | — | ídem | ídem `⚠️ NO VERIFICADO` |
| **Emitir reembolso (return)** | `POST /v3/returns/{returnOrderId}/refund` | **60/min** | Documentado + referencia | [Issue refund](https://developer.walmart.com/us-marketplace/reference/issuerefund) |
| Reembolso por línea (prosa) | `POST /v3/returns/{returnOrderId}/items/{returnOrderItemId}/refund` | — | **Ruta distinta a la de la referencia** | [Returns API overview](https://developer.walmart.com/us-marketplace/docs/returns-and-refunds-api-overview) `⚠️ INCONSISTENCIA` |
| Etiqueta de devolución | `POST /v3/returns/{returnOrderId}/items/{returnOrderItemId}/shippinglabel` | — | Solo en prosa | ídem `⚠️ NO VERIFICADO` |
| Overrides de reglas por ítem | `POST /v3/feeds?feedType=returnItemOverride` | Throttled | Documentado | [Return item overrides](https://developer.walmart.com/us-marketplace/docs/process-return-overrides) |

**Filtros de `GET /v3/returns`:** `returnOrderId` (RMA), `customerOrderId`, `status` ∈ {`INITIATED`,`DELIVERED`,`COMPLETED`}, `replacementInfo`, `returnType` ∈ {`PREORDER`,`REPLACEMENT`,`REFUND`}, `isWFSEnabled` ∈ {`Y`,`N`}, `returnCreationStartDate/EndDate`, `returnLastModifiedStartDate/EndDate`, `limit` ≤ 200. Fechas ISO 8601; el `+` de la zona horaria debe ir percent-encoded (`%2B`). Sin filtros devuelve todo, empezando por lo más reciente ([Returns](https://developer.walmart.com/us-marketplace/reference/getreturns)).

**Máquina de estados** (`status` + `eventTag` en `returnTrackingDetail`):

| status | eventTag | Significado |
|---|---|---|
| `INITIATED` | `RETURN_INITIATED` | Cliente inició la devolución |
| `INITIATED` | `RETURN_IN_TRANSIT` | En tránsito al return center |
| `DELIVERED` | `DELIVERED_AT_RETURN_CENTER` | Entregada en tu return center |
| `COMPLETED` | `REFUND_INITIATED` | Reembolso iniciado |
| `COMPLETED` | `REFUND_ISSUED` | Cliente reembolsado |
| `COMPLETED` | `RETURN_CANCELLED` | Devolución cancelada |
| `COMPLETED` | `INTRANSIT_AFTER_INVOICE` | Reembolso antes de recibir |
| `COMPLETED` | `DELIVERED_AFTER_INVOICE` | Recibida después del reembolso |

Fuente: [Returns API overview](https://developer.walmart.com/us-marketplace/docs/returns-and-refunds-api-overview)

### 4.2 Reglas del reembolso por API

| Regla | Detalle | Fuente |
|---|---|---|
| Solo líneas `Shipped` | No se reembolsan líneas no enviadas por esta vía | [Issue refund](https://developer.walmart.com/us-marketplace/docs/issue-a-refund) |
| `amount` **negativo** | El importe va en negativo | ídem |
| Tope | No puede exceder lo cobrado por el ítem | ídem |
| Parciales | Soportados a nivel de línea | ídem |
| Multi-línea | Si la devolución tiene varias líneas hay que especificar `returnOrderLineNumber` | ídem |
| WFS | **Prohibido.** Solo lectura | ídem |

### 4.3 Plazos, quién paga y "Keep It"

| Punto | Regla | Fuente |
|---|---|---|
| Ventana mínima | **30 días** desde **7 días después del ship date** | [Seller-fulfilled returns policy](https://marketplacelearn.walmart.com/guides/Order%20management/Returns%20&%20refunds/returns-policy) |
| Ventana navideña | Compras 1 oct – 31 dic ⇒ devolvibles hasta **31 de enero** (excepciones) | ídem |
| Ventana WFS | Típicamente **90 días** | [WFS returns overview](https://marketplacelearn.walmart.com/guides/Walmart%20Fulfillment%20Services%20(WFS)/WFS%20basics/wfs-returns-overview/) |
| Return center | **Dirección US obligatoria**; no HI, AK, territorios (AS, GU, MP, PR, VI), no PO box. Puedes tener varios; por defecto va al más cercano al cliente | [Seller-fulfilled returns policy](https://marketplacelearn.walmart.com/guides/Order%20management/Returns%20&%20refunds/returns-policy) |
| Etiqueta por defecto | **RSS (Returns Shipping Service)**; carriers FedEx y UPS | ídem |
| ¿Quién paga la etiqueta? | **Tú** (vía settlement en el Payments Report). Prohibido cobrar return shipping al cliente | ídem |
| Restocking fee | Prohibida, salvo ítems con *return exemption* y no en condición original: **hasta 20 %** | ídem |
| Devolución en tienda | Walmart la acepta en tu nombre; si no se envía en **12 días** es "lost-in-store" y no te cobran | ídem |
| Exenciones (freight, multi-box, lujo) | El cliente te contacta; **debes dar etiqueta en 48 h** o Walmart reembolsa y te lo carga | ídem |
| **Keep It Rules** | Reembolso total, sin devolución: por departamento + tope de precio por ítem + tope por pedido | [Add Keep It Rules](https://marketplacelearn.walmart.com/guides/Order%20management/Returns%20&%20refunds/Add-a-Keep-It-Rule) |
| **Partial Keep It Rules** | Reembolso parcial por departamento + motivo + % + importe máximo. **No aplica a ítems con return exemption** | ídem |
| Keep It a nivel SKU | Vía plantilla *Bulk Return Rules* (hasta 4 h de proceso) o feed `returnItemOverride` | ídem + [Return item overrides](https://developer.walmart.com/us-marketplace/docs/process-return-overrides) |
| Replacement rules | Sustitución en lugar de reembolso para ciertos motivos (dañado, incorrecto); genera **nuevo PO**, no reembolsas el original | [Seller-fulfilled returns policy](https://marketplacelearn.walmart.com/guides/Order%20management/Returns%20&%20refunds/returns-policy) |
| Devolución de aduanas | Prohibido repercutir duty/import fees al cliente post-compra; si el carrier se lo cobra, Walmart reembolsa y **no puedes disputar** | ídem |
| WFS: quién asume el coste | Walmart si es "Walmart at fault" (daño en tránsito, late, lost, ítem incorrecto); tú en el resto (return processing fee) | [WFS returns overview](https://marketplacelearn.walmart.com/guides/Walmart%20Fulfillment%20Services%20(WFS)/WFS%20basics/wfs-returns-overview/) |

---

## 5. Reembolsos y disputas

### 5.1 Reembolsos: dos vías por API

| Vía | Endpoint | Uso | Límite | Fuente |
|---|---|---|---|---|
| **Refund Order Lines** | `POST /v3/orders/{purchaseOrderId}/refund` | Reembolso sobre pedido **enviado**, con desglose de cargos y motivo tipificado | 60/min | [Refund Order Lines](https://developer.walmart.com/us-marketplace/reference/refundorderlines) |
| **Issue refund (Returns)** | `POST /v3/returns/{returnOrderId}/refund` | Reembolso asociado a una **devolución** (RMA) | 60/min | [Issue refund](https://developer.walmart.com/us-marketplace/reference/issuerefund) |

**Motivos de reembolso aceptados en `refundReason`** (enum de la API, muy útil para un agente): `BillingError`, `TaxExemptCustomer`, `ItemNotAsAdvertised`, `IncorrectItemReceived`, `CancelledYetShipped`, `ItemNotReceivedByCustomer`, `IncorrectShippingPrice`, `DamagedItem`, `DefectiveItem`, `CustomerChangedMind`, `CustomerReceivedItemLate`, `Missing Parts / Instructions`, `Finance -> Goodwill`, `Finance -> Rollback`, `Buyer canceled`, `Customer returned item`, `General adjustment`, `Merchandise not received`, `Quality -> Missing Parts / Instructions`, `Shipping & Delivery -> Damaged`, `Shipping & Delivery -> Shipping Price Discrepancy`, `Others` ([Refund Order Lines](https://developer.walmart.com/us-marketplace/reference/refundorderlines)).

Campos de control: `isFullRefund` (true ⇒ producto + tax + shipping), `quantity` (por defecto 1), `chargeType` ∈ {`PRODUCT`,`SHIPPING`}, `chargeName` (`ItemPrice`, `SubscriptionDiscount`, `Shipping`), `chargeAmount` y `tax` en negativo.

### 5.2 Disputas: qué hay y qué NO hay por API

| Tipo de disputa | API | Dónde se hace | Fuente |
|---|---|---|---|
| **Duplicados de catálogo** | **SÍ**: `POST /v3/items/dispute/duplicates/contest` y `POST /v3/items/dispute/duplicates/status` (10/min, ≤100 ítems por llamada) | API | [Dispute submission](https://developer.walmart.com/us-marketplace/reference/postcontest) · [Dispute status](https://developer.walmart.com/us-marketplace/reference/poststatus) |
| **Devolución / reembolso de Customer Care** | **NO** | Seller Center → *Returns* dashboard → *Dispute this return* | [Dispute a Walmart Customer Care refund](https://marketplacelearn.walmart.com/guides/Order%20management/Troubleshooting/Dispute-a-Walmart-Customer-Care-refund) |
| **Failed delivery / return to sender** | **NO** | Seller Center → *Payments* dashboard | [Dispute standards](https://marketplacelearn.walmart.com/guides/Policies%20&%20standards/Orders%20&%20returns/Dispute-standards) |
| **Referral fee incorrecta** | **NO** | Help → Seller Support | ídem |
| **Chargeback de tarjeta** | **NO** | Política separada, fuera de API | [Seller retailer policies](https://marketplacelearn.walmart.com/guides/Policies%20&%20standards/Account/Walmart-Marketplace-seller-retailer-policies) `⚠️ proceso no verificado en detalle` |
| **Performance / suspensión** | **NO** | Apelación por Seller Support (una sola vez, 30 días) | [Appeal a dispute decision](https://marketplacelearn.walmart.com/guides/Policies%20&%20standards/Troubleshooting/Appeal-a-dispute-decision) |
| **Disputas WFS (reembolsos, pérdidas, daños)** | **NO** | WFS Seller Support (caso), con documentación | [Outbound WFS shipments](https://marketplacelearn.walmart.com/guides/Walmart%20Fulfillment%20Services%20(WFS)/WFS%20Inventory%20management/outbound-wfs-shipments) |
| **Shipment protection claims** | **SÍ** (adyacente): `submitclaim`, `listclaims`, `getclaimdetails`, `submitadditionalinfo`, `getclaimhistory`, `downloadclaimdocuments` | API | [Claims — API Reference](https://developer.walmart.com/us-marketplace/reference) |

### 5.3 Relojes de la disputa de devolución (los que un agente debe orquestar)

| Plazo | Qué pasa | Fuente |
|---|---|---|
| **48 h** desde recepción de la devolución | Si no reembolsas ni disputas, **Walmart reembolsa automáticamente** | [Dispute a Walmart Customer Care refund](https://marketplacelearn.walmart.com/guides/Order%20management/Troubleshooting/Dispute-a-Walmart-Customer-Care-refund) |
| **45 días** desde la fecha de la devolución | Límite para presentar la disputa | ídem |
| **~72 h** | Revisión típica | ídem |
| **30 días** desde la denegación | Apelación (una sola) | [Appeal a dispute decision](https://marketplacelearn.walmart.com/guides/Policies%20&%20standards/Troubleshooting/Appeal-a-dispute-decision) |
| 1–2 ciclos de pago (≤30 días) | Pago si se aprueba | [Dispute standards](https://marketplacelearn.walmart.com/guides/Policies%20&%20standards/Orders%20&%20returns/Dispute-standards) |

**No se puede disputar** (lista cerrada, muy relevante para el diseño de reglas): devolución/reembolso iniciado por ti; ítem con **Keep It Rule**; devolución por **Extended Returns**; **lost-in-store** (12 días); dirección de return center inválida; return shipping fees fuera de las exenciones; cancelaciones/reembolsos por **no responder en 48 h** ([Dispute standards](https://marketplacelearn.walmart.com/guides/Policies%20&%20standards/Orders%20&%20returns/Dispute-standards)).

**Documentación exigida por motivo** (fotos del ítem + etiqueta con tracking): ítem incorrecto recibido, faltan piezas/accesorios, condición inaceptable, "envié un reemplazo" ([Dispute a Walmart Customer Care refund](https://marketplacelearn.walmart.com/guides/Order%20management/Troubleshooting/Dispute-a-Walmart-Customer-Care-refund)).

---

## 6. Webhooks y notificaciones

### 6.1 Infraestructura

| Elemento | Detalle | Fuente |
|---|---|---|
| Crear suscripción | `POST /v3/webhooks/subscriptions` | [Create subscription](https://developer.walmart.com/us-marketplace/reference/createsubscription) |
| Listar | `GET /v3/webhooks/subscriptions` | [Notifications — API Reference](https://developer.walmart.com/us-marketplace/reference) |
| Actualizar / borrar | `PUT` / `DELETE` por `subscriptionId` | ídem |
| Probar | `POST /v3/webhooks/test` | ídem |
| Catálogo de eventos | `GET /v3/webhooks/eventTypes` | [Event Types](https://developer.walmart.com/us-marketplace/reference/geteventtypes) |
| Auth saliente | `BASIC_AUTH`, `HMAC` (HMACSHA256 + clientSecret) u `OAUTH` (clientId/secret en Basic; tu `authURL` debe devolver 200 con `access_token` y `expires_in`) | [Subscribe to an event notification](https://developer.walmart.com/us-marketplace/docs/subscribe-to-an-event-notification) |
| SLA de tu endpoint | **2xx en ≤ 3 segundos**; si no, reintentos a **5 / 15 / 45 min** | ídem |
| Idempotencia | Usar `source.eventId` como clave | [Order management event](https://developer.walmart.com/us-marketplace/docs/order-management-event) |

### 6.2 Catálogo de eventos (lista oficial)

| `resourceName` | `eventType` | Descripción | Fuente |
|---|---|---|---|
| INVENTORY | `INVENTORY_OOS` | Sin stock | [Event Types](https://developer.walmart.com/us-marketplace/reference/geteventtypes) |
| ITEM | `OFFER_PUBLISHED` | Oferta publicada | ídem |
| ITEM | `OFFER_UNPUBLISHED` | Oferta despublicada | ídem |
| ITEMS | `SELLER_PERFORMANCE_ALARMS` | Entregas tardías o canceladas | ídem |
| ITEMS | `SELLER_PERFORMANCE_REPORT` | KPIs del seller | ídem |
| ORDER | `DRIVER_STATUS` | Estado de reparto | ídem |
| ORDER | `INTENT_TO_CANCEL` | Intención de cancelación | ídem |
| ORDER | `PO_CREATED` | Nuevo pedido | ídem |
| ORDER | `PO_LINE_AUTOCANCELLED` | Línea autocancelada | ídem |
| PRICE | `BUY_BOX_CHANGED` | Cambio de buy box | ídem |
| REPORTS | `REPORT_STATUS` | Informe listo o con error | ídem |
| **ReturnsAndRefunds** | **`RETURN_CREATED`** | Nueva devolución (solo Seller Fulfilled) | ídem |
| **ReturnsAndRefunds** | **`RETURN_DELIVERED`** | Devuelto entregado en el return center | ídem |
| **ReturnsAndRefunds** | **`RETURN_INVOICED`** | Reembolso emitido | ídem |

**Agregador nuevo:** `ORDER_UPDATES` (V1, resource `ORDER`) con `payload.subEventType` ∈ {`PO_CREATED`, `PO_LINE_AUTOCANCELLED`, `INTENT_TO_CANCEL`, `FRAUD_CANCEL`}. Los eventos sueltos `PO_CREATED`/`PO_LINE_AUTOCANCELLED`/`INTENT_TO_CANCEL` quedan **deprecados** (migrar a `ORDER_UPDATES`) — [Order management event](https://developer.walmart.com/us-marketplace/docs/order-management-event).

**Webhooks MCS** (Multichannel Solutions, fulfillment WFS para canales externos): `ORDER_STATUS_UPDATE`, `ORDER_SHIPMENT_UPDATE`, `MCS_RETURN_ORDER_STATUS_UPDATE` — [MCS webhooks guide](https://developer.walmart.com/us-marketplace/docs/walmart-multichannel-solutions-mcs-webhooks-guide).

### 6.3 Lo que **no** existe como evento

> **No hay ningún evento de mensajes, casos, tickets ni customer care.** Verificado contra la lista completa de `getEventTypes` ([Event Types](https://developer.walmart.com/us-marketplace/reference/geteventtypes)) — los 14 tipos listados arriba son todos.

---

## 7. Rate limits y Seller Performance Standards

### 7.1 Rate limiting

| Concepto | Detalle | Fuente |
|---|---|---|
| Algoritmo | **Token bucket**, recarga continua | [Rate limiting](https://developer.walmart.com/us-marketplace/docs/rate-limiting) |
| Granularidad | Por **seller** y, separadamente, por **app** de Solution Provider | ídem |
| Respuesta al exceder | `429 Too Many Requests` | ídem |
| Ficheros demasiado grandes | `413 Payload Too Large` | ídem |
| Telemetría | Headers `x-current-token-count` y `X-Next-Replenishment-Time` en cada respuesta | ídem |

**Límites clave para atención al cliente post-venta:**

| API | Límite | Endpoint |
|---|---|---|
| All orders / An order | 5000/min | `GET /v3/orders` · `GET /v3/orders/{id}` |
| All released orders | 60/min | `GET /v3/orders/released` |
| Acknowledge / Ship / Cancel / Refund (orders) | 60/min cada uno | `POST /v3/orders/{id}/*` |
| Issue refund (returns) | 60/min | `POST /v3/returns/{id}/refund` |
| Update Shipment Tracking | **2/min** | `POST /v3/fulfillment/shipment-tracking` |
| **Todas** las métricas de Insights (SRR, OTD, VTR, cancels, refunds, returns, INR, LSR) | **1/min** | `/v3/insights/performance/*/summary` y `/report` |
| Performance Report (pagos) | 15/min | `GET /v3/report/payment/performance` |
| Disputes (duplicados) | 10/min | `/v3/items/dispute/duplicates/*` |

Fuente de la tabla: [Rate limiting](https://developer.walmart.com/us-marketplace/docs/rate-limiting)

**Sandbox dinámico**: 50 req/hora para ack/ship/cancel ([Dynamic sandbox](https://developer.walmart.com/us-marketplace/docs/dynamic-sandbox)).

### 7.2 Seller Performance Standards (umbrales exactos)

| Métrica | Umbral | Definición | ¿Automatizable? |
|---|---|---|---|
| **Cancellation Rate** | **≤ 2 %** | Pedidos cancelados por el seller tras recibir el pedido | ✅ Prevención (stock, precio, ship window) |
| **On-Time Delivery Rate** | **≥ 90 %** | Entregados en o antes de la Expected Delivery Date | ⚠️ Parcial (elección de carrier/método/lag time) |
| **Valid Tracking Rate** | **≥ 99 %** | Tracking válido y no comunicado antes de la entrega al carrier | ✅ Total |
| **Seller Response Rate** | **≥ 95 %** | Consultas respondidas en 48 h | ❌ **Sin API de respuesta** |
| **Negative Feedback Rate** | **≤ 2 %** | Pedidos de 60 días con 1–2 estrellas | ❌ Solo mitigable indirectamente |
| **Return Rate** | **≤ 6 %** (≤ 9 % reacondicionado) | Pedidos entregados en 60 días devueltos | ⚠️ Parcial (calidad de listing) |
| **Item Not Received Rate** | **≤ 2 %** | Pedidos con entrega esperada en 60 días no recibidos | ⚠️ Parcial |
| **Late Shipment Rate** | **≤ 5 %** | Enviados después del Expected Ship Date | ✅ Total |

Fuente: [Seller Performance Standards](https://marketplacelearn.walmart.com/guides/Policies%20&%20standards/Performance/Seller-performance-standards) · Evaluación sobre **30 o 60 días**; incumplir ⇒ supresión, suspensión o terminación.

**Endpoints de monitorización** (todos 1/min, ventanas 14/30/60/90 días): `/v3/insights/performance/{vtr|otd|cancel|refunds|srr|returns|inr|negativefeedback|lsr}/{summary|report}` — [Seller Performance](https://developer.walmart.com/us-marketplace/reference/seller-performance) · [Rate limiting](https://developer.walmart.com/us-marketplace/docs/rate-limiting)

> **Aviso de deprecación:** `getrefunds` (Refund Performance Metrics) y `getrefundsordersreport` **se retiran el 27 de marzo de 2027** ([Seller Performance](https://developer.walmart.com/us-marketplace/reference/seller-performance)).

---

## 8. Riesgos específicos de vender a EE. UU. desde España

| Riesgo | Hecho verificado | Fuente |
|---|---|---|
| **Alta fiscal** | España no está en la lista W-8BEN-E ⇒ necesitas **EIN** (W-8ECI) o entidad en país admitido | [Tax classifications](https://marketplacelearn.walmart.com/guides/Getting%20started/Onboarding/Tax-classifications-and-documentation) |
| **Return center** | Dirección US **obligatoria**, fuera de HI/AK/territorios, sin PO box | [Seller-fulfilled returns policy](https://marketplacelearn.walmart.com/guides/Order%20management/Returns%20&%20refunds/returns-policy) |
| **Fulfillment** | El alta exige WFS "or another B2C U.S. warehouse with returns capability" | [Seller registration guide](https://marketplace.walmart.com/seller-registration-guide/) |
| **WFS desde la UE** | WFS **no acepta inbound internacional**: la mercancía debe llegar desde dentro de EE. UU. (freight forwarder, 3PL) | `⚠️ NO VERIFICADO en doc Walmart; afirmado por [Margenos](https://margenos.com/sell-on-walmart-from-outside-us/)` |
| **Cross Border: Imports** | Solo desde puertos de **China, India y Vietnam** (Camboya vía HCMC). Requiere WFS + customs bond US continuo. **España no es elegible** | `⚠️ NO VERIFICADO en doc Walmart; [Margenos](https://margenos.com/sell-on-walmart-from-outside-us/)` |
| **Plazos de entrega** | Hay que soportar al menos un método: Value (6–7 días), Standard (3–5), TwoDay, OneDay, Freight (6–10). Envío transatlántico por pedido **no cumple** | `⚠️ NO VERIFICADO en doc Walmart; [Margenos](https://margenos.com/sell-on-walmart-from-outside-us/)` |
| **Idioma** | Atención **en inglés** obligatoria, con voicemail y aviso de grabación | [Customer Care Policy](https://marketplacelearn.walmart.com/guides/Order%20management/Customer%20care/Customer-Care-policy) |
| **Zona horaria** | 48 h incluyen fines de semana y festivos; 1 h para BBB/AG | ídem |
| **Duties** | Prohibido repercutir duty/import fees post-compra; si el carrier cobra al cliente, Walmart reembolsa y **no puedes disputar** | [Seller-fulfilled returns policy](https://marketplacelearn.walmart.com/guides/Order%20management/Returns%20&%20refunds/returns-policy) |
| **Sales tax US** | Modelo marketplace facilitator (Walmart recauda y remite). No hay obligación de registro multi-estado por tu parte | `⚠️ NO VERIFICADO en la documentación consultada` |
| **Formularios fiscales** | Descargables por API: `Get Tax Forms` / `Download Tax Form` | [Payments — API Reference](https://developer.walmart.com/us-marketplace/reference) |
| **Cobros / payouts** | `Payment Statement Report` y `Performance Report` por API; cuenta bancaria US habitualmente requerida | `⚠️ NO VERIFICADO` |
| **IVA español** | Exportación de bienes: IVA 0 % en la venta, pero con obligaciones de prueba de exportación | `⚠️ fuera del alcance de esta investigación` |

---

## 9. Automatizable vs manual

### 9.1 Automatizable por API (alto valor)

| Proceso | Endpoints | Notas |
|---|---|---|
| Acknowledge dentro de 4 h | `POST /v3/orders/{id}/acknowledge` | 60/min, muy holgado |
| Envío + tracking válido (VTR ≥ 99 %) | `POST /v3/orders/{id}/shipping` | Validar `carrierName` contra la lista oficial **antes** de enviar |
| Cancelación preventiva (protege Cancel Rate ≤ 2 %) | `POST /v3/orders/{id}/cancel` | Requiere `quantity` correcta (MLMQ) |
| Reembolso de pedido enviado | `POST /v3/orders/{id}/refund` | 22 motivos tipificados |
| Ingesta de devoluciones | `GET /v3/returns` + filtros | Webhook `RETURN_CREATED` como disparador |
| Decisión de reembolso de devolución | `POST /v3/returns/{id}/refund` | Solo líneas `Shipped`, importe negativo |
| Aplicación de políticas Keep It / Partial Keep It | `POST /v3/feeds?feedType=returnItemOverride` | A nivel SKU, con hasta 4 h de latencia |
| Etiquetas de devolución | `POST /v3/returns/{id}/items/{itemId}/shippinglabel` | `⚠️ solo documentado en prosa` |
| Disputas de catálogo duplicado | `/v3/items/dispute/duplicates/*` | Único dispute realmente API-first |
| Monitorización de KPIs | `/v3/insights/performance/*` | 1/min ⇒ diseñar caché agresiva |
| Alarmas de performance | Webhooks `SELLER_PERFORMANCE_ALARMS` / `SELLER_PERFORMANCE_REPORT` | Push, sin polling |
| Reacción a cancelación/intención | Webhook `ORDER_UPDATES` → `subEventType` | Idempotencia con `eventId` |
| Claims de protección de envío | `/claims/*` | Documentación en 6 endpoints |

### 9.2 Manual / imposible por API (**los verdaderos cuellos de botella**)

| Proceso | Por qué no se puede automatizar | Consecuencia operativa |
|---|---|---|
| **Leer mensajes del comprador** | No existe endpoint ni evento | Requiere humano o IMAP sobre el email designado |
| **Responder mensajes** | No existe endpoint | Seller Center Inbox o app móvil |
| **Cumplir SRR ≥ 95 %** | Depende de lo anterior | **Riesgo estructural**: no se puede "arreglar" con software |
| **Mensajes de Walmart Customer Care** | Sin API | ídem |
| **Disputar devoluciones/reembolsos** | Solo Seller Center | Ventana 48 h / 45 días a mano |
| **Disputar failed delivery** | Solo Payments dashboard | — |
| **Disputar referral fee** | Solo Support | — |
| **Disputas WFS** | Solo WFS Support | — |
| **Chargebacks** | Sin API | — |
| **Apelar suspensión** | Solo Support, 1 vez, 30 días | — |
| **Aprobar/rechazar devolución** | Prosa sin referencia pública | `⚠️ verificar en cuenta real antes de diseñar` |
| **Atención WFS al cliente** | La hace Walmart; no es tuya | Bien: reduce carga. Mal: no controlas la voz |

---

## 10. Implicaciones operativas para un vendedor europeo (España)

### 10.1 Veredicto de viabilidad

Walmart US **es accesible desde España, pero no de forma "nativa"**. Tres puertas, en orden de fricción:

| Puerta | Requisito | Fricción |
|---|---|---|
| **A. EIN + W-8ECI** | Obtener EIN (SS-4, sin necesidad de entidad US en la mayoría de casos), aportar documentación mercantil española traducida, teléfono no gratuito | Media. Es el camino recomendado. |
| **B. Entidad en país admitido** | Constituir GmbH (Alemania) o Ltd (UK) y operar desde ahí | Alta (coste, compliance, doble contabilidad). |
| **C. No viable** | Alta como empresa española sin EIN | Bloqueada. |

> El listado W-8BEN-E del que se deriva todo esto está en [Tax classifications and documentation](https://marketplacelearn.walmart.com/guides/Getting%20started/Onboarding/Tax-classifications-and-documentation). **Alemania y Reino Unido sí aparecen; España no.**

### 10.2 El modelo logístico decide el modelo de atención

| Modelo | Atención al cliente | Devoluciones | Automatización post-venta |
|---|---|---|---|
| **WFS** (recomendado para España) | Walmart Customer Care cubre todo salvo pre-compra | Walmart las gestiona (típico 90 días); solo lectura por API | **Alta en lo transaccional** (no tocas nada), **nula en lo conversacional** (Walmart habla con el cliente; tú no) |
| **3PL en EE. UU. + Seller Fulfilled** | Tú, en inglés, en Inbox, 48 h | Tú, con return center US propio, RSS/FedEx/UPS | **Alta** en orders/refunds; **nula** en mensajería |
| **Envío directo desde España** | Tú, con desfase horario de 6–9 h sobre el cliente | Return center US obligatorio igualmente | No recomendable: incumple plazos y multiplica INR/OTD |

### 10.3 Diseño recomendado del stack de atención al cliente

```
┌─────────────────────────────────────────────────────────────┐
│ CAPA AUTOMATIZABLE (API)                                    │
│                                                             │
│  Webhooks ──► ORDER_UPDATES / RETURN_CREATED /              │
│               SELLER_PERFORMANCE_ALARMS                      │
│       │                                                     │
│       ├─► Acknowledge ≤4h        (POST /orders/{id}/ack)    │
│       ├─► Ship + tracking válido (POST /orders/{id}/shipping)│
│       ├─► Cancel preventivo      (POST /orders/{id}/cancel)  │
│       ├─► Refund pedido          (POST /orders/{id}/refund)  │
│       └─► Refund devolución      (POST /returns/{id}/refund) │
│                                                             │
│  Cron 1/min ──► /insights/performance/*  (KPIs + alertas)    │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼  (handoff obligatorio)
┌─────────────────────────────────────────────────────────────┐
│ CAPA HUMANA (sin API)                                       │
│                                                             │
│  Seller Center Inbox  ──► respuesta en inglés ≤48h          │
│  Returns dashboard    ──► disputa ≤48h / ≤45d               │
│  Payments dashboard   ──► disputa failed delivery           │
│  WFS Seller Support   ──► disputas WFS                      │
│  Seller Support       ──► referral fee / apelaciones        │
└─────────────────────────────────────────────────────────────┘
```

### 10.4 Reglas de negocio que un agente debe codificar (y que ya están verificadas)

| Regla | Umbral/valor | Por qué |
|---|---|---|
| Acknowledge | ≤ 4 h desde `PO_CREATED` | Evita auto-cancelación por ship window vencido |
| Ship | ≤ Expected Ship Date | Late Shipment ≤ 5 % |
| Tracking | Validar `carrierName` contra la lista de 77 | VTR ≥ 99 %; valor inválido rompe el envío |
| Corrección de tracking | ≤ 24 h o antes del primer scan | Único margen para `PARTIAL_UPDATE` |
| Devolución recibida | Decidir en ≤ 48 h | Si no, Walmart reembolsa automáticamente y no puedes disputar |
| Disputa de devolución | ≤ 45 días desde la fecha de devolución | Después, denegación final |
| Keep It | Nunca en SKUs de alto valor o propensos a fraude | **No se puede disputar** |
| Return center | Nunca HI/AK/territorios, nunca PO box | Cargos no disputables si la dirección es inválida |
| Duty/import | Nunca repercutir al cliente post-compra | Walmart reembolsa y no puedes disputar |
| Respuesta a cliente | ≤ 48 h (≤ 1 h BBB/AG) | SRR ≥ 95 %; impago no disputable |

### 10.5 Recomendación estratégica

1. **WFS es la única vía realista para un vendedor español** que quiera operar sin 3PL propio en EE. UU.: Walmart asume devoluciones y atención transaccional. El coste es perder el control de la conversación y quedar expuesto solo a **Negative Feedback Rate** (la única métrica que WFS no cubre).
2. **No diseñes un agente de mensajería para Walmart.** Es técnicamente imposible hoy. Diseña un *agente de guardia* que: (a) automatice todo lo transaccional, (b) detecte por email/IMAP la llegada de mensajes, (c) prepare borradores y (d) exija aprobación humana antes de que alguien los pegue en el Inbox.
3. **El riesgo real no es tecnológico, es de cumplimiento**: 48 h en inglés con cobertura de fin de semana, y la imposibilidad de disputar nada derivado de un silencio. Un vendedor español sin turno de fin de semana en inglés incumplirá SRR de forma sistemática.
4. **Antes de invertir, valida dos cosas con Walmart directamente**: (a) que tu EIN/W-8ECI se acepta con sociedad española, y (b) si `POST /v3/returns/approve|reject` está realmente habilitado en tu cuenta (la prosa lo afirma, la referencia pública no lo lista).

---

## Anexo A. Mapa de endpoints verificados

| Área | Endpoint | Método | Límite | Fuente |
|---|---|---|---|---|
| Auth | `/v3/token` | POST | — | [Get started](https://developer.walmart.com/us-marketplace/docs/get-started-as-a-seller) |
| Auth | `/v3/token/detail` | GET | — | [Token Detail](https://developer.walmart.com/us-marketplace/reference/gettokendetail) |
| Orders | `/v3/orders` | GET | 5000/min | [Rate limiting](https://developer.walmart.com/us-marketplace/docs/rate-limiting) |
| Orders | `/v3/orders/{purchaseOrderId}` | GET | 5000/min | ídem |
| Orders | `/v3/orders/released` | GET | 60/min | ídem |
| Orders | `/v3/orders/{purchaseOrderId}/acknowledge` | POST | 60/min | ídem |
| Orders | `/v3/orders/{purchaseOrderId}/shipping` | POST | 60/min | ídem |
| Orders | `/v3/orders/{purchaseOrderId}/cancel` | POST | 60/min | ídem |
| Orders | `/v3/orders/{purchaseOrderId}/refund` | POST | 60/min | ídem |
| Returns | `/v3/returns` | GET | — | [Returns](https://developer.walmart.com/us-marketplace/reference/getreturns) |
| Returns | `/v3/returns/{returnOrderId}` | GET | — | [Returns API overview](https://developer.walmart.com/us-marketplace/docs/returns-and-refunds-api-overview) |
| Returns | `/v3/returns/{returnOrderId}/refund` | POST | 60/min | [Issue refund](https://developer.walmart.com/us-marketplace/reference/issuerefund) |
| Returns | `/v3/returns/approve` · `/v3/returns/reject` | POST | — | `⚠️ solo prosa` |
| Returns | `/v3/returns/{returnOrderId}/items/{returnOrderItemId}/shippinglabel` | POST | — | `⚠️ solo prosa` |
| Returns | `/v3/feeds?feedType=returnItemOverride` | POST | throttled | [Return item overrides](https://developer.walmart.com/us-marketplace/docs/process-return-overrides) |
| Disputes | `/v3/items/dispute/duplicates/contest` | POST | 10/min | [Rate limiting](https://developer.walmart.com/us-marketplace/docs/rate-limiting) |
| Disputes | `/v3/items/dispute/duplicates/status` | POST | 10/min | ídem |
| Webhooks | `/v3/webhooks/subscriptions` | GET/POST/PUT/DELETE | — | [Notifications](https://developer.walmart.com/us-marketplace/reference) |
| Webhooks | `/v3/webhooks/eventTypes` | GET | — | [Event Types](https://developer.walmart.com/us-marketplace/reference/geteventtypes) |
| Webhooks | `/v3/webhooks/test` | POST | — | [Notifications](https://developer.walmart.com/us-marketplace/reference) |
| Performance | `/v3/insights/performance/srr/summary` | GET | 1/min | [Rate limiting](https://developer.walmart.com/us-marketplace/docs/rate-limiting) |
| Performance | `/v3/insights/performance/otd/summary` | GET | 1/min | ídem |
| Performance | `/v3/insights/performance/vtr/summary` | GET | 1/min | ídem |
| Performance | `/v3/insights/performance/cancellations/summary` | GET | 1/min | ídem |
| Performance | `/v3/report/payment/performance` | GET | 15/min | ídem |
| Fulfillment | `/v3/fulfillment/shipment-tracking` | POST | **2/min** | ídem |
| Fulfillment | `/v3/fulfillment/return-orders` | GET/POST | 60/min | ídem |
| Labels | `/v3/fulfillment/carrier-label/{shipmentId}` | POST | 30/min | ídem |

## Anexo B. Lista de "no existe" (verificada negativamente)

| Lo que se suele asumir | Realidad | Cómo lo verifiqué |
|---|---|---|
| API de mensajes al comprador | **No existe** | Índice completo de la referencia US (330 entradas) — sin categoría de mensajería |
| Webhook de mensajes/casos | **No existe** | Catálogo `getEventTypes` — 14 tipos, ninguno de mensajería |
| API de chargebacks | **No existe** | Referencia: "Disputes" = solo duplicados de catálogo |
| API de disputas de performance | **No existe** | Solo apelación por Seller Support |
| API de disputas de devoluciones | **No existe** | Solo Returns/Payments dashboard |
| API de disputas WFS | **No existe** | Solo WFS Seller Support |
| Aprobar/rechazar devolución por API | **Documentado en prosa, ausente en la referencia** | `reference/approvereturn` → 404; sin ficha en el índice |
| Marketplace Walmart en Europa | **No existe** | Países: US, MX, CL, CA |
| Firma RSA (Consumer ID + Private Key) | **Retirada** | Doc de auth: "Remove legacy signature headers" |

---

*Informe elaborado con verificación directa sobre `developer.walmart.com/us-marketplace` y `marketplacelearn.walmart.com`. Las afirmaciones marcadas `⚠️ NO VERIFICADO` provienen de fuentes secundarias o de inferencia y deben confirmarse en una cuenta real antes de tomar decisiones de arquitectura.*

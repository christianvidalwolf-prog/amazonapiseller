# Estudio: equipo de agentes de IA para atención al cliente post-venta multi-marketplace

**Fecha:** 28 de noviembre de 2026
**Ámbito:** Amazon Seller (EU + US), Amazon Vendor, Temu, Kaufland, TikTok Shop, Allegro, Bol.com, Walmart US
**Estado:** estudio de viabilidad + arquitectura + plan de ejecución
**Anexos técnicos:** `investigacion/01..07-*.md` (≈4.000 líneas, 695 fuentes citadas)

---

## 0. Resumen ejecutivo

**La respuesta corta es sí, pero no como lo estás imaginando.**

Tu premisa era: "tenemos API con todos los marketplaces → podemos poner agentes que gestionen los tickets". La investigación desmonta la segunda mitad de esa frase:

> **Tener API de pedidos no es tener API de conversación.** Solo **3 de los 8 canales** tienen mensajería nativa por API; un cuarto (Amazon, el 68% del negocio) se abre **solo por email relay**, una vía no oficial. En los otros 3 el "ticket" vive en un portal web o en un buzón, y ningún agente puede entrar ahí legalmente; y 1 queda directamente fuera de alcance.

La matriz real (detalle y fuentes en `investigacion/`):

| Canal | Mensajería API | Leer inbox | Adjuntos/fotos | Refund por API | Devolución por API | Aviso de ticket nuevo | Automatizable |
|---|---|---|---|---|---|---|---|
| **Amazon Seller EU** | Parcial (solo plantillas) | ⚠️ **vía IMAP ✅** | Parcial | ✅ vía Feeds | ❌ solo lectura | ❌ | **Conversación vía email relay** |
| **Amazon Vendor** | n/a (no hay cliente final) | n/a | n/a | ❌ | ❌ | ❌ | **Fuera de alcance** |
| **Temu** | ❌ no existe | ❌ | ❌ | ✅ solo total | ⚠️ parcial | ⚠️ 4 eventos | **35–45% back-office (SEMI/LOCAL)** |
| **Kaufland** | ✅ API completa | ✅ | ✅ base64 | ✅ parcial libre | ✅ | ❌ (polling) | **90–95%** |
| **TikTok Shop** | ✅ 1:1 con imágenes/vídeo | ✅ | ✅ | ✅ | ✅ | ✅ NEW_MESSAGE | **70–85% — scope ✅ aprobado** |
| **Allegro** | ✅ Message Center | ✅ | ✅ ≤5 MB | ✅ | ✅ | ❌ (polling) | **80–90%** |
| **Bol.com** | ❌ no existe | ❌ | ❌ | ❌ (lo hace Bol) | ✅ | ❌ | **30–40%, 0% chat** |
| **Walmart US** | ❌ no existe | ❌ | ❌ | ✅ | ✅ | ❌ | **Back-office alto, 0% chat** (sociedad US ✅) |

Consecuencia directa: **un "equipo de agentes que conversa con el comprador en los 8 canales" no es construible.** Con las respuestas de la Fase 0 (§0.bis) el alcance real queda así: **4 de 8 canales con conversación** (Kaufland, Allegro, TikTok Shop y Amazon vía email relay), **3 en back-office sin chat** (Temu SEMI/LOCAL, Bol, Walmart) y **1 fuera de alcance** (Amazon Vendor). Y es donde está el 80% del ahorro real:

1. **Un panel único de casos** que agrega los 7 canales en alcance (unos por API, otros por email/IMAP, otros por importación del portal).
2. **Un motor determinista de investigación** que, solo, hace lo que hoy hacéis a mano: mirar el pedido, mirar el tracking, decidir si está entregado, comprobar plazos, montar el expediente con la agencia, pedir la foto al comprador y calcular qué dice la política de ese marketplace.
3. **Agentes LLM que redactan y clasifican**, con aprobación humana.
4. **Un gate humano de un clic** para el reembolso.

**El hallazgo que cambia el proyecto:** el 70% del tiempo de un ticket no es escribir la respuesta, es *investigar*. Y la investigación sí es 100% automatizable, determinista, sin alucinaciones y sin riesgo de política. Ese es el primer módulo que hay que construir, y aporta valor incluso si nunca activas la autonomía.

**Expectativa realista de automatización** (medida en la industria, no en marketing): **30–50% de deflexión** al año, **0% el primer mes**. No planifiques con el 76% que prometen los proveedores.

**Recomendación:** construir una plataforma interna por fases (12 semanas hasta MVP útil), empezando por "¿dónde está mi pedido?" y evidencias, y **no** empezar por reembolsos.

---

## 0.bis Fase 0 cerrada — 28-nov-2026

Las siete verificaciones de accesos se han resuelto. Resultado:

| # | Verificación | Respuesta | Consecuencia para el diseño |
|---|---|---|---|
| 1 | TikTok Shop · scope `seller.customer_service` para ES | ✅ **Concedido** | TikTok pasa de "condicional" a **canal de primera clase**: chat 1:1, imágenes, webhook `NEW_MESSAGE`. Es el único canal con mensajería nativa + webhook. |
| 2 | Temu · `mallType` | ⚠️ **Semi-managed local** (+ una tienda full-managed) | **Vuelve al alcance.** En SEMI/LOCAL el vendedor **sí** atiende al cliente y las APIs de pedido/envío/devolución funcionan. Sigue **sin chat por API** → conversación manual, back-office automatizable. |
| 3 | Walmart US · entidad legal | ✅ **Sociedad americana** | Desbloqueado el bloqueo fiscal (W-8ECI / EIN). Queda solo el límite real: **no hay API de mensajería** → carril C para conversación. |
| 4 | Amazon · email relay (IMAP) | ✅ **Disponible** | El canal más importante del negocio pasa de "no se puede leer" a **conversación viable vía email relay**. Es el mayor desbloqueo del estudio. |
| 5 | Kaufland + Allegro · credenciales y requisitos | ✅ **En orden** | Ambos entran sin bloqueo en la Fase 1–2. Kaufland sigue siendo el canal con mejor retorno por esfuerzo. |

### Qué cambia en el diseño

**Corrección (28-nov): Temu no es cross-border.** El store opera en modelo **semi-managed local**, y hay además una tienda **full-managed**. Eso significa que en la tienda SEMI/LOCAL **el vendedor sí es responsable** de atención al cliente, devoluciones y disputas, y **las APIs de pedido, envío y devoluciones sí funcionan** (no existe el bloqueo `140020001`). Lo que sigue sin existir es el chat por API.

**El mapa final de cobertura:**

```
  CONVERSACIÓN COMPLETA (leer + escribir)        4 canales
  ├── Kaufland         API nativa, adjuntos, refund parcial    90-95%
  ├── Allegro          Message Center + disputas, polling      80-90%
  ├── TikTok Shop      IM nativo + webhook NEW_MESSAGE         70-85%
  └── Amazon Seller    email relay IMAP (no oficial)           ~60-70%

  BACK-OFFICE SIN CHAT (investigar + borrador)   3 canales
  ├── Temu (SEMI/LOCAL) pedidos, tracking, devoluciones        35-45%
  ├── Bol.com          email + portal, auto-respuesta prohibida
  └── Walmart US       Seller Center inbox, SLA 48h / SRR>95%

  FUERA DE ALCANCE                               1 canal
  └── Amazon Vendor    1P: sin cliente final
```

**La noticia buena:** la carga de tickets se concentra precisamente en los canales que sí se automatizan. Amazon es el 68% de las ventas y ahora es conversacional (aunque por vía no oficial). TikTok y Kaufland son nativos. Y Temu, en SEMI/LOCAL, aporta toda su parte de investigación aunque el envío del mensaje sea manual.

**El matiz que hay que interiorizar:** en Temu el agente **no puede escribir al comprador**. Puede investigar el pedido, el tracking y la devolución, calcular la política, redactar la respuesta y dejar el expediente listo — pero una persona tiene que pegarla en el Seller Center. Es el mismo modelo que Bol y Walmart. Sigue ahorrando el 70% del tiempo (la investigación), no el 100%.

### Temu: dos tiendas, dos comportamientos (no mezclar tokens)

| Modelo | Quién atiende al cliente | API de pedidos | Qué hace el sistema |
|---|---|---|---|
| **Full-managed** | Temu | ❌ bloqueada (`140020001`) | Solo monitorización de devoluciones (vuelven a origen, caras) |
| **Semi-managed local** | **Vendedor** | ✅ operativa | Pedido, tracking, devolución, **reembolso total**, borrador y expediente |

**Regla de implementación:** el conector lee `mallType` del token en `bg.open.accesstoken.create` y enruta. Un token por tienda; nunca asumir que el modelo es el mismo en todas. La tienda SEMI/LOCAL es la que genera trabajo real y la que justifica el conector.

**Ventaja del modelo local:** el stock está en el mercado de destino, así que las devoluciones son **domésticas**, no vuelven a China. Eso abarata el retorno y hace viable el ciclo de evidencia + reembolso + reventa.

### Consecuencia sobre el orden de las fases

| Fase | Canales / pieza | Por qué este orden |
|---|---|---|
| 1 | **Buzón Graph** (Amazon, Bol, Walmart) + panel | No depende de ninguna aprobación y cubre el 66% de las ventas |
| 2 | Evidencias, plazos y tracking | Es la capa que recupera dinero y evita incumplimientos |
| 3 | IA en la sombra (borradores en Outlook) | Medir acierto antes de enviar nada |
| 4 | Autonomía controlada | Solo intenciones informativas, cero dinero |
| 5 | Conectores nativos: Kaufland, TikTok, Allegro, Temu | Máxima automatización, pero ya sin prisa: el modelo de caso existe |

### Reglas específicas del conector IMAP de Amazon (crítico)

Al no ser una API soportada, este conector necesita más ingeniería que los demás:

1. **Deduplicación por `Message-ID`**, no por asunto ni por fecha.
2. **Extracción del `order-id`** desde el asunto/cuerpo (formato `XXX-XXXXXXX-XXXXXXX`); sin él, el mensaje va a una cola de "sin clasificar" y no se toca.
3. **Eliminación del texto citado** antes de pasar el contenido al LLM (si no, el historial completo se reinyecta y se paga dos veces).
4. **Responder en el mismo hilo**, con `In-Reply-To`/`References`, o Amazon lo trata como mensaje nuevo.
5. **Nunca enviar adjuntos ejecutables ni enlaces externos** no solicitados: es motivo de suspensión.
6. **Monitorización de salud del relay**: si Amazon cambia el formato o bloquea, hay que detectarlo en horas, no en días. Alerta si la tasa de mensajes cae >50% respecto a la media de 7 días.
7. **Fallback documentado**: si el relay falla, el caso se marca "requiere Seller Central" y entra en la cola humana. Nunca se pierde en silencio.

---

## 1. Qué hemos verificado, canal por canal

### 1.1 El caso más duro: Amazon

Amazon es el canal más importante y el más cerrado. Lo que **no** existe (verificado contra la documentación oficial y el modelo OpenAPI, ver `investigacion/01-amazon.md`):

- **No se puede leer el mensaje del comprador por API.** No hay endpoint, ni notificación, ni reporte. Confirmado en el repositorio oficial de SP-API. El único canal real es el *email relay* `@marketplace.amazon.com` por IMAP: **no soportado oficialmente, pero operativo y ya confirmado disponible en nuestra cuenta** (Fase 0). Es lo que usan los helpdesks del mercado. Ver las 7 reglas de ingeniería en §0.bis.
- **No se puede responder libremente.** La Messaging API v1 solo envía 11 tipos de plantilla tasados, y `getMessagingActionsForOrder` decide cuáles están permitidos para ese pedido concreto. Hay que leer el schema en runtime; no se puede hardcodear.
- **`createUnexpectedProblem` (el único mensaje con texto libre) está vetado en la región EU.** Es decir: en España no puedes escribir un mensaje libre. Lo más libre que tienes es una plantilla de confirmación de pedido.
- **No hay API para autorizar una devolución.** Solo lectura de reportes (y solo MFN, 60 días). Aprobar/rechazar es Seller Central, a mano.
- **A-to-Z Guarantee y SAFE-T: cero API.** Ni ciclo de vida, ni motivo, ni apelación. Solo ves el impacto financiero *después*.
- **No existe notificación push de mensaje, devolución, A-to-Z ni chargeback.** No hay forma de saber en tiempo real que hay un ticket nuevo. Hay que hacer polling (y `searchOrders` está a ~20 llamadas/hora, inviable para eso).
- **El tracking no viene en `getOrder`.** Los 51 campos de `Order` no incluyen tracking. Es write-only (`confirmShipment`).
- **Los reembolsos sí, pero no por REST**: vía feed `POST_PAYMENT_ADJUSTMENT_DATA`, asíncrono y **revocable después** ("un reembolso puede ser denegado tras el envío correcto"). Hay que confirmar con Finances API.

**Implicación de negocio:** en Amazon, el agente puede (a) auto-responder temas cerrados con las nuevas *Messaging Automations* (lanzadas 28-oct-2026: `WHERES_MY_STUFF`, `RETURN_POLICY`…), (b) preparar el borrador y el expediente, (c) ejecutar el reembolso una vez aprobado. **No puede mantener una conversación.** Y en pedidos FBA, la respuesta correcta muchas veces es *derivar a Amazon*, no resolver.

### 1.2 Los canales donde sí se puede hacer casi todo

**Kaufland** es el mejor caso de toda la cartera: API de tickets completa (`GET /tickets?status=opened`, historial de mensajes, `POST /tickets/{id}/messages` con adjuntos base64, `PATCH /tickets/{id}/close`), reembolso parcial con **importe libre en céntimos** y 8 motivos, y capacidad de rechazar/aclarar devoluciones por API. El único hueco es el "Involve Customer Service" del portal y que **no hay webhook de tickets**, así que hay que hacer polling. Ojo con dos trampas: la devolución se **auto-confirma y reembolsa a los 3 días laborables** si no actúas, y desde **1-feb-2026 la primera respuesta a una solicitud de retorno debe incluir una opción válida de devolución** o Kaufland cancela y reembolsa por tu cuenta. Es el guardrail más delicado de automatizar de toda la lista.

**TikTok Shop** tiene lo que Amazon no tiene: mensajería 1:1 real (`/customer_service/...`), envío de imágenes (10 MB) y vídeo, webhook `NEW_MESSAGE`, y devoluciones con `APPROVE_REFUND | APPROVE_RETURN | OFFER_PARTIAL_REFUND | buyer_keep_item` (reembolso sin devolución). Plazos duros: 48 h para decidir o auto-aprobación, chat que se cierra a las 6 h si el comprador calla. **Riesgo a validar antes de diseñar nada:** el scope `seller.customer_service` es *custom* y exige revisión (1.000 sellers autorizados o 1M llamadas/día o demanda verificable), y no está documentado que esté disponible para el mercado ES. **Hay que comprobarlo en Manage API antes de invertir.**

**Allegro** es el segundo mejor: Message Center bidireccional con adjuntos ≤5 MB, refunds con `commandId` idempotente, y API de disputas (`/sale/issues` + chat + `decisionDueDate`). Sin webhooks: polling de hilos cada 60 s. Cambio estructural 2026: los "Problemy z zakupem" migran a `/messaging`, así que hay que leer dos superficies hasta 2027.

### 1.3 Los canales donde la conversación es imposible

- **Bol.com**: 57 paths en su OpenAPI, **ninguno de mensajes ni de refund**. La pregunta del cliente llega por email y tu respuesta llega al cliente por email; **está prohibido auto-responder**. SLA 24 h con penalización real (90% de consultas en 24 h o strike; quality score mínimo 65/100). Aquí el agente solo puede redactar el borrador para que un humano lo pegue.
- **Walmart US**: 330 entradas en la referencia y **ninguna categoría de mensajes/customer care**. La comunicación es Seller Center Inbox, manual, SLA 48 h y **SRR > 95%** (que es precisamente el KPI que un agente *no* puede mejorar sin poder responder). Además, vender a EE. UU. desde España tiene un problema previo: **España no está en la lista W-8BEN-E** → necesitas EIN + W-8ECI o entidad en país admitido, más un almacén B2C en EE. UU. con devoluciones. La vía realista es **WFS**, que además asume la atención al cliente (solo te quedan las consultas pre-compra y el Negative Feedback Rate).
- **Temu**: cero endpoints de chat de ~155 (no hay dominio `im`, `message`, `conversation` ni `customer_service`). Pero **en SEMI/LOCAL el vendedor sí atiende al cliente y las APIs de pedido, envío y devolución funcionan**; solo permite reembolso **total** y no permite rechazar devoluciones ni apelar. La tienda **full-managed** es la que Temu atiende y cuya API está bloqueada. Conector con enrutado por `mallType`.
- **Amazon Vendor**: el rol *Buyer Communication* no existe para vendors — no hay cliente final al que atender. Y las disputas de deducciones no tienen API.

### 1.4 La capa transversal: tracking y evidencias

Independiente de los marketplaces, hay una pieza que es la que más tiempo os quita hoy y la que mejor se automatiza:

- **Ningún agregador da prueba de entrega (POD) universal.** Ship24 la vende como add-on (~9 USD/mes) y 17TRACK solo para los carriers que la soportan (UPS/FedEx/DHL/USPS sí; Correos/SEUR/MRW casi nunca). AfterShip da firma/receptor en el checkpoint pero sin imagen descargable.
- **Los carriers españoles tienen el acceso cerrado por contrato**: Correos exige contrato de transporte firmado, GLS credenciales de expedidor, DPD NL prohíbe el polling masivo. La integración directa **no sustituye al agregador, lo complementa** para 2–3 carriers núcleo.
- **Coste**: ~56 USD/mes a 500 envíos, ~272 a 5.000, ~970 a 20.000 (agregador primario + failover al 20% + POD). **El coste de no tenerlo**: 3% de incidencias × 30 € de gestión × 20.000 envíos = **18.000 €/mes de exposición**.
- **Plazos que se pierden por despiste**: CMR daño oculto **7 días**, retraso 21 días, prescripción 1 año. SAFE-T 2026: **4 días** para decidir la devolución y **30 días** para reclamar. El plazo CMR es más corto que lo que tarda un comprador en abrir la caja → hay que pedir evidencias **en el evento `delivered`**, no cuando se queja. Esto es una regla de negocio que hoy casi seguro estáis incumpliendo.

### 1.5 El email como bus universal (y primer conector)

La vía más barata para los canales sin API de mensajería no es integrar cada portal: es **responder
por email a la dirección anonimizada del marketplace**. Nunca se escribe al comprador; se responde a
la dirección de relay (`…@marketplace.amazon.es`, la de Bol, etc.), que el marketplace reenvía. Eso
mantiene el canal oficial sin necesitar su API.

| Canal | Email sirve para | Límite real |
|---|---|---|
| **Amazon** | Leer y responder el hilo completo — es la función del relay | Amazon puede filtrar contenido; adjuntos restringidos |
| **Bol** | Leer y responder | **Auto-respuesta prohibida**: debe haber una persona detrás del envío |
| **Walmart** | Detectar y preparar | Responder por email **no** actualiza el SRR; hay que usar Seller Center |
| **Temu** | Detectar avisos | La respuesta va en el portal |

**La pieza clave: el agente no envía, crea el borrador.** La persona lo abre en su Outlook, lo corrige
y pulsa Enviar. Eso da la pantalla de aprobación gratis en los canales sin API, sin construir
interfaz ni cambiar hábitos. Al crear el borrador se añade una cabecera `X-Case-Id` que viaja con el
correo y deja la auditoría cerrada.

**Cuatro controles obligatorios:**

1. **Buzón dedicado** (`soporte@` compartido), nunca el Outlook de una persona.
2. **Permiso acotado**: Microsoft Graph con una *application access policy* de Exchange, de modo que
   la app solo pueda leer y enviar desde ese buzón. Sin esto, un fallo puede escribir a cualquier cliente.
3. **Lista blanca de destinatarios**: solo dominios de relay de marketplace, nunca un email personal ni un CC.
4. **Sanear antes de leer**: HTML a texto plano, eliminar contenido oculto, escanear adjuntos antes de
   que el modelo los vea. Un email es el vector de inyección de prompt más fácil del sistema: se extraen
   campos tipados y solo esos hechos llegan al redactor.

**Bloques técnicos:** suscripción a mensajes nuevos (webhook, no polling) → `Mail.Read` → normalización
y dedupe por `Message-ID` → enlace al caso por número de pedido → `Mail.ReadWrite` para el borrador →
`Mail.Send` solo si algún día se autoriza. Responder en el mismo hilo (`In-Reply-To` + `References`) o
el marketplace lo trata como un mensaje nuevo.

**Por qué va primero:** no depende de ninguna aprobación (ni scope, ni sandbox, ni partnership) y cubre
el canal del 66% de las ventas. Es la forma más rápida de tener el circuito completo funcionando, y los
conectores nativos se añaden después sin rehacer nada porque el modelo de caso es el mismo.

---

## 2. Reencuadre: qué automatizar de verdad

El error de planteamiento más caro sería intentar clonar un helpdesk conversacional en 8 canales. Lo que hay que construir son **tres carriles** con niveles de riesgo muy distintos:

### Carril A — Determinista, sin LLM, sin riesgo (el 60–70% del tiempo)

- Ingesta del caso desde cualquier canal.
- Lookup de pedido, pago, devolución, historial de reembolsos del comprador.
- **Investigación de envío**: tracking normalizado, estado canónico, prueba de entrega, detección de "entregado a vecino/portero", "devuelto al remitente", "retenido en aduana".
- **Motor de plazos**: cuántos días quedan para reclamar al carrier, para responder al marketplace, para decidir la devolución.
- **Motor de política**: qué permite ese marketplace, con qué importe máximo, con qué evidencia obligatoria. Regla nombrada y versionada (no un prompt).
- **Expediente de reclamación al carrier** generado automáticamente (POD + etiqueta + valor + fotos).
- **Petición de evidencia al comprador** con enlace de subida (no por chat, que casi nunca se puede).

> Este carril no necesita IA generativa. Es lo que convierte 12 minutos de investigación en 5 segundos. **Se puede construir y poner en producción sin ninguna decisión sobre autonomía.**

### Carril B — LLM con humano en el bucle (el 20–30% del tiempo)

- Clasificación del ticket (intención, urgencia, idioma, riesgo).
- Resumen de una línea para el humano.
- **Redacción del borrador** en el idioma del comprador, con el tono de la marca y las restricciones del canal.
- Verificación: toda afirmación factual del borrador debe mapear a un `evidence_id`; prohibido prometer ETA o plazos no verificados.
- Decisión recomendada (reembolso sí/no/parcial) con justificación y regla aplicada.

### Carril C — Humano puro (el 10%, y no se puede automatizar)

- Conversaciones en portales cerrados (chat de Temu, email de Bol, inbox de Walmart, e inbox de Amazon cuando el relay falla o el mensaje no se puede clasificar).
- Disputas y arbitrajes de marketplace.
- Casos de fraude o sospecha.
- Cualquier reembolso que supere el tope o que sea el segundo del mismo comprador.

---

## 3. Arquitectura propuesta

### 3.1 Principio

> **No montes un "equipo de agentes". Monta una máquina de estados durable con dos pasos LLM y tres componentes deterministas.** El orquestador es código versionado, nunca un LLM.

Un LLM orquestando a otros LLM es indepurable, no auditable y no se puede testear. La industria que ha hecho esto bien (y las implementaciones que han fracasado) coinciden: lo que da fiabilidad es el workflow durable y las reglas en código; el LLM solo donde aporta (entender y redactar).

### 3.2 Diagrama

```
    ┌─────────────────────────────────────────────────────────────────┐
    │  CAPA DE CONECTORES  (uno por marketplace, aislamiento total)    │
    │                                                                  │
    │  Amazon SP-API ─┐                                               │
    │  Kaufland API ──┤   ┌──────────────┐    ┌──────────────────┐    │
    │  TikTok API ────┼──▶│ Normalizador │───▶│  Case (Postgres) │    │
    │  Allegro API ───┤   │  → modelo    │    │  estado + SLA    │    │
    │  Temu API ──────┤   │    canónico  │    └────────┬─────────┘    │
    │  Walmart API ───┤   └──────────────┘             │              │
    │  Bol API ───────┤                                │              │
    │  Outlook/Graph ─┘   (buzón soporte@: Amazon, Bol, Walmart)       │
    └──────────────────────────────────────────────────┼──────────────┘
                                                       ▼
    ┌──────────────────────── MOTOR DE CASO (BullMQ + Postgres) ─────┐
    │                                                                 │
    │  [1] INTAKE → [2] TRIAGE (LLM pequeño) → [3] EVIDENCIA          │
    │        (determinista: pedido, tracking, devoluciones, historial)│
    │                                                                 │
    │  [4] POLÍTICA (determinista: regla nombrada + tope importe)     │
    │                                                                 │
    │  [5] RESOLUTOR (LLM grande: borrador + decisión recomendada)    │
    │                                                                 │
    │  [6] VERIFICADOR (claim→evidence + lista negra de promesas)     │
    │                                                                 │
    │  [7] GATE HUMANO ────────┐  (aprobación durable, expira)        │
    │                          │                                      │
    │  [8] EJECUTOR ───────────┴─▶ idempotente, con idempotency_key   │
    │                                                                 │
    │  [9] AUDITOR (todo append-only, con modelo y versión de regla)  │
    └─────────────────────────────────────────────────────────────────┘
                                     │
                                     ▼
                        ┌────────────────────────┐
                        │  PANEL DE DECISIÓN     │
                        │  una pantalla, 1 clic  │
                        └────────────────────────┘
```

### 3.3 Por qué esta arquitectura y no otra

| Opción | Veredicto | Motivo |
|---|---|---|
| **BullMQ + Postgres (lo que ya tenéis)** | ✅ **Recomendado** | 5–10 transiciones, equipo pequeño, ya hay BullMQ declarado y Prisma. Sin impuesto de framework. |
| Temporal | ❌ | Excelente, pero exige código determinista y un servidor más. No se justifica a esta escala. |
| LangGraph JS | ⚠️ Solo si el grafo pasa de ~6 nodos | Su `interrupt()` es el mejor HITL del mercado, pero checkpointa por *super-step*: un nodo que falla a los 89 s de una llamada de 90 s **se re-ejecuta entero**, efecto incluido (hay un caso documentado de doble cobro). |
| CrewAI / Google ADK / OpenAI Swarm | ❌ | Prototipos. Sin durabilidad ni auditoría. |
| "Un agente con todas las tools" | ❌ | No se puede acotar el radio de daño ni testear. |

### 3.4 Los agentes, en la práctica

No son "personas". Son pasos con contrato de entrada/salida:

| Paso | Tipo | Qué hace | Modelo |
|---|---|---|---|
| `triage` | LLM | intención, urgencia, idioma, riesgo, canal | pequeño (Haiku/mini) |
| `evidence` | Código | pedido, tracking, POD, devoluciones, reembolsos 90d | ninguno |
| `investigator` | Código | estado canónico del envío, plazos, culpabilidad probable | ninguno |
| `policy` | Código | regla nombrada + importe máximo + evidencia exigida | ninguno |
| `resolver` | LLM | borrador en idioma del comprador + decisión recomendada | grande |
| `verifier` | LLM + reglas | claim→evidence, promesas prohibidas, tono, cumplimiento del canal | pequeño |
| `executor` | Código | refund / respuesta / ticket / expediente, idempotente | ninguno |

**Regla de oro:** el `resolver` nunca inventa datos. Recibe el estado como hechos tipados (`{delivered: true, pod: "…", days_since: 9}`) y solo puede referirse a ellos. Esto elimina la clase de error más grave: "el agente dijo que estaba entregado y no lo estaba".

### 3.5 Human-in-the-loop

Cuatro niveles, concedidos **por intención, no por sistema**:

| Nivel | Qué hace | Cuándo se concede |
|---|---|---|
| **L0 — Sugerir** | Todo va al humano. El sistema solo prepara | Día 1 |
| **L1 — Auto en informativas** | Envía solo `ORDER_STATUS`, `RETURN_INSTRUCTIONS`, `TRACKING` | Tras 2 semanas en shadow con ≥95% de acierto |
| **L2 — Auto con tope** | Reembolso hasta 10–15 € en `DAMAGED_ON_ARRIVAL` con foto y 0 reembolsos previos | Tras 4 semanas limpias |
| **L3 — Autónomo total** | — | **Nunca.** No compensa el riesgo. |

Detalles que determinan si funciona:
- La pausa es **una fila en Postgres** (`approval` con `expires_at`), no estado en RAM. Sobrevive a reinicios y despliegues.
- Al reanudar, **relee pedido, tracking y política antes de actuar**. Lo que era cierto hace 6 horas no lo es ahora.
- `idempotency_key` con `UNIQUE` en la tabla de acciones es la última defensa contra el doble reembolso.
- El tope de reembolso no se inventa: `min(tope_marketplace, 0,5 × margen_contribución, 0,15 × valor_pedido, presupuesto_diario_restante)`, y exigir 0 reembolsos previos. Ya tenéis `UnitEconomics` en Prisma para calcularlo.

### 3.6 Modelo de datos (Prisma, nuevo schema)

| Tabla | Para qué |
|---|---|
| `Case` | ticket normalizado: marketplace, canal, intención, estado, SLA, importe en juego |
| `CaseMessage` | mensajes entrantes/salientes, con `channel` y `raw_payload` |
| `OrderRef` | pedido del marketplace, líneas, importes, margen |
| `ShipmentTrack` | eventos normalizados de tracking, estado canónico, POD |
| `Evidence` | fotos/documentos, hash, origen, timestamp, retención |
| `PolicyRule` | regla versionada por marketplace (importe, plazos, evidencia) |
| `PolicyEvaluation` | qué regla se aplicó, con qué datos y qué veredicto |
| `Decision` | recomendación + quién aprobó + cuándo |
| `ActionLog` | ejecuciones con `idempotency_key` único, resultado, rollback |
| `SlaTimer` | plazos por caso y por marketplace, con alerta |
| `ConnectorCursor` | estado de polling por conector (evita solapamientos) |

### 3.7 Panel de control

**Una pantalla, una decisión, sin scroll.** Lo que el humano necesita para decidir en <2 minutos:

1. Resumen de una línea ("Dice que no le ha llegado. Tracking: entregado hace 3 días a un vecino.").
2. Pedido con **margen**, no solo valor.
3. Historial de reembolsos del comprador (90 días).
4. Evidencia con **fuente y timestamp** (no "el sistema cree").
5. Veredicto de política con la **regla nombrada** ("Kaufland R-14: reembolso parcial ≤ importe, requiere foto").
6. Impacto en margen + alternativa propuesta.
7. Claims verificados N/N.
8. Motivos de rechazo predefinidos (cada rechazo es dato de entrenamiento).
9. Atajos de teclado: 45 s vs 90 s = **75 h/mes a 10.000 tickets**.

**No mostrar el chain-of-thought.** No aporta a la decisión y crea sesgo.

KPIs del panel: tickets por canal, tiempo hasta primera respuesta, % resueltos en <24 h, deflexión real (recontacto a 7 días sobre el mismo pedido), coste por ticket, importe reembolsado vs presupuesto, y **salud de SLA por marketplace** (que es lo que evita penalizaciones).

---

## 4. Economía

### 4.1 Vuestros datos reales (Amazon, 16-sep → 17-nov-2026)

| Dato | Valor |
|---|---|
| Pedidos Amazon | 2.205 en 2 meses (~1.100/mes) |
| Reparto | 62% FBM / 38% FBA |
| Mercados | ES 68%, DE 14%, FR 12%, IT 8% |
| Devoluciones | 107 en 11 semanas (~42/mes) |
| Tasa de devolución FBA | ~9,5% (alta; típico 5–8% en decoración) |
| **Devoluciones sin comentario del comprador** | **68%** ← esto es la prueba de que hoy no se investiga, se tramita |
| Motivos dominantes | `DAMAGED_BY_FC` 22%, `DEFECTIVE` 10%, `QUALITY_UNACCEPTABLE` 10%, `UNDELIVERABLE_UNKNOWN` 10% |

El 68% sin comentario es el dato más elocuente del estudio: **la mayoría de devoluciones se aceptan sin saber qué pasó**. Un sistema de evidencias convertiría esas 68 devoluciones en: 46 con foto y diagnóstico, y una parte reclamable al carrier o a Amazon (`DAMAGED_BY_FC` es reclamable vía SAFE-T).

### 4.2 Coste de la operación actual

Con 7–8 canales, estimación conservadora:

| Escenario | Tickets/mes | Min/ticket | Horas/mes | FTE equivalente |
|---|---|---|---|---|
| Hoy (conservador) | 300 | 12 | 60 h | 0,4 |
| Hoy (si cada incidencia de envío consume 25 min) | 300 | 25 | 125 h | 0,8 |
| 12 meses (7 canales + US) | 1.000 | 12 | 200 h | 1,25 |
| 24 meses (crecimiento) | 3.000 | 12 | 600 h | 3,75 |

Coste empresa España: 25–27,5 k€/año por FTE.

### 4.3 Coste del sistema

- **LLM:** 0,012 $ (lean) / 0,04 $ (típico) / 0,25 $ (agéntico pesado) por ticket. A 1.000 tickets/mes con enrutado típico: **~40 $/mes**. El LLM es ~1% del coste humano.
- **Tracking/evidencias:** 56–272 USD/mes según volumen (ver §1.4).
- **Infra:** el stack actual (Vercel + Supabase + Postgres/Redis) aguanta; +50–150 €/mes.
- **Construcción:** 1 dev senior × 12 semanas ≈ 40–60 k€ internos (o 65–95 k€ agencia).

### 4.4 ROI honesto

| Escenario | Ahorro anual (tiempo) | Coste build | Payback | Veredicto |
|---|---|---|---|---|
| 300 tickets/mes | 6–12 k€ | 40–60 k€ | >5 años | ❌ **No se paga solo por salario** |
| 1.000 tickets/mes | 20–30 k€ | 40–60 k€ | 18–30 meses | ✅ Se paga, con SLA |
| 3.000 tickets/mes | 60–90 k€ | 40–60 k€ | 9–12 meses | ✅✅ Claro |

**Pero el ROI por salario es la métrica equivocada.** La razón real para hacerlo:

- **Cumplir SLA es dinero.** Allegro: responder en 24 h/95% vale **+50 a −285 puntos** de 400. Bol: 90% en 24 h o strike, quality score mínimo 65. Walmart: SRR > 95%. Amazon: ODR y A-to-Z. Un solo strike o una pérdida de Buy Box cuesta más que el proyecto entero.
- **Capacidad de escalar sin contratar.** Pasar de 1.100 a 3.000 pedidos/mes con 7 canales sin sumar 3 FTE es el ahorro real.
- **Reclamaciones recuperadas.** El 22% de devoluciones `DAMAGED_BY_FC` y las `DAMAGED_BY_CARRIER` son reclamables. Hoy, sin expediente automático, se pierden. A 42 devoluciones/mes × 30% reclamable × 25 € = **~3.800 €/año solo en Amazon ES/DE/FR/IT**.
- **Datos.** Cada rechazo y cada caso etiquetado alimenta la decisión de qué producto devuelve demasiado. Eso vale más que el ahorro administrativo.

**Conclusión económica:** construir el **Carril A** (investigación determinista + panel + evidencias) se justifica **hoy**, sin esperar al volumen, porque ataca el 70% del tiempo y recupera reclamaciones. El **Carril B** (LLM) se justifica al llegar a ~1.000 tickets/mes o al abrir EE. UU. El **Carril C** nunca.

---

## 5. Plan de ejecución

### Fase 0 — Verificación de accesos — ✅ **CERRADA (28-nov-2026)**

Ningún bloqueo crítico. Resultado:

| # | Qué verificar | Resultado | Impacto |
|---|---|---|---|
| 1 | TikTok Shop · scope `seller.customer_service` ES | ✅ concedido | Canal de primera clase (Fase 2) |
| 2 | Temu · `mallType` | ⚠️ **SEMI/LOCAL** + full-managed | Back-office en SEMI/LOCAL; full-managed solo monitorización |
| 3 | TikTok Shop ES activo | ✅ | Sin bloqueo de alta |
| 4 | Walmart · entidad legal | ✅ sociedad americana | Sin W-8ECI; queda el límite de mensajería |
| 5 | Amazon · email relay IMAP | ✅ disponible | **Mayor desbloqueo**: Amazon conversacional |
| 6 | Kaufland · credenciales | ✅ en orden | Entra en Fase 1 |
| 7 | Allegro · User-Agent + docs públicas | ✅ en orden | Entra en Fase 3 |

**Único punto abierto:** confirmar cuántas tiendas Temu hay de cada tipo (`mallType` por token). El conector debe enrutar por tienda; no asumir que todas son iguales. 5 minutos.

### Fase 1 — Buzón + panel en solo lectura (3 semanas)

- **Conector Microsoft Graph** sobre un buzón dedicado (`soporte@`), no el Outlook de una persona:
  suscripción a mensajes nuevos, `Mail.Read`, saneado (HTML→texto, adjuntos escaneados),
  dedupe por `Message-ID`, enlace al caso por número de pedido y creación de **borradores**
  con cabecera `X-Case-Id`.
- Permiso acotado con *application access policy* de Exchange (la app solo ve ese buzón) y
  **lista blanca de dominios de relay** de marketplace.
- Modelo de datos (`Case`, `OrderRef`, `ShipmentTrack`, `Evidence`, `PolicyRule`).
- Panel de una pantalla, **sin LLM**, solo lectura.
- **Entregable:** Amazon, Bol y Walmart entran solos a un panel único, sin depender de ninguna
  aprobación de marketplace. Es el mayor ahorro de tiempo del proyecto y llega primero.

### Fase 2 — Evidencias, plazos y tracking (4 semanas)

- Petición de evidencia al comprador con enlace de subida (RGPD, retención, hash).
- Motor de plazos por marketplace (CMR 7 días, SAFE-T 4/30, Kaufland 3 días, TikTok 48 h, Bol 24 h).
- Generación automática del expediente de reclamación al carrier.
- Alertas de SLA antes de que venzan.
- **Entregable:** recuperas reclamaciones que hoy pierdes y dejas de incumplir plazos.

### Fase 3 — LLM en shadow (3 semanas)

- Triage + borrador + verificador. **Todo en L0**, nada se envía.
- Golden set de 40–60 casos reales (tus `devoluciones_2026.csv` + hilos).
- Métricas: *action accuracy*, *edit distance* del borrador, coste por ticket.
- **Entregable:** números reales para decidir si el LLM aporta.

### Fase 4 — Autonomía controlada (2 semanas + rodaje)

- L1 en intenciones informativas (`ORDER_STATUS`, `RETURN_INSTRUCTIONS`).
- Gate humano en todo lo que mueva dinero.
- **Entregable:** primera deflexión medible, con red de seguridad.

### Fase 5 — Conectores nativos

**Kaufland** (tickets, mejor retorno por esfuerzo), **TikTok Shop** (IM + webhooks) y **Allegro**
(Message Center + disputas). Temu entra solo en modo back-office. La interfaz y el modelo de caso
ya existen: cada canal es un conector, no un proyecto.

> **Trade-off que conviene tener claro:** empezar por email no es empezar por lo más automatizable,
> es empezar por lo que ya tienes permiso para hacer. Kaufland y TikTok —los dos canales que más se
> automatizan— llegan al final. Si su volumen crece antes, se adelantan en paralelo sin tocar el resto.

**Total hasta MVP útil: 12 semanas.** Hasta autonomía real: 5–6 meses.

---

## 6. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| **Diseñar para un canal que no tiene API** | Baja | Alto | ✅ Fase 0 cerrada; Temu SEMI/LOCAL con API verificada |
| **Suspensión de cuenta por violar política de canal** | Media | **Crítico** | Validador por canal; nunca contacto fuera del canal oficial |
| **Amazon cambia o bloquea el email relay** | Media | **Alto** | Alerta si el volumen cae >50% en 7 días; fallback a cola "Seller Central" |
| **El agente escribe a un destinatario no permitido** | Media | **Crítico** | Buzón dedicado + *application access policy* de Exchange + lista blanca de dominios de relay |
| **Prompt injection desde el texto del comprador** | Alta | Alto | El `resolver` recibe hechos tipados, no texto libre; permisos en servidor, no en prompt |
| **Doble reembolso por reintento** | Media | Medio | `idempotency_key` UNIQUE + relectura antes de actuar |
| **El agente promete algo que no puede cumplir** | Media | Alto (caso Air Canada) | claim→evidence obligatorio; lista negra de promesas |
| **RGPD: fotos del comprador** | Media | Alto | Base jurídica, retención 12–24 m, cifrado, borrado programado |
| **Sobreestimar la deflexión** | Alta | Medio | Planificar 30–50%, medir recontacto a 7 días |
| **Dependencia de un agregador de tracking** | Media | Medio | Primario + secundario con circuit breaker |
| **Proveedor LLM cambia precio/modelo** | Media | Bajo | Abstracción de proveedor; el coste es el 1% |

---

## 7. Decisiones que necesitas tomar

1. **¿Construir o comprar?** Los helpdesks con IA (Gorgias, Intercom Fin, Decagon) resuelven el 30–40%… pero **ninguno se integra con Kaufland, Allegro, TikTok Shop ni Bol**, y todos asumen que puedes responder por API. En tu cartera, comprar cubre 2 canales de 8 y **ninguno** de los que dependen de portal. **Recomiendo construir, con el Carril A como producto mínimo.**
2. **¿Quién es el dueño del panel?** Una persona del equipo debe ser la "aprobadora" con criterio escrito. Sin eso, el gate humano se convierte en un cuello de botella.
3. **¿Cuál es el tope de reembolso autónomo?** Recomiendo **0 € durante los primeros 3 meses** y luego 10–15 € solo con foto.
4. **¿Aceptas que en Temu, Bol y Walmart el envío sea manual?** En esos tres el agente investiga, calcula la política y redacta, pero una persona pega el mensaje. Si la expectativa interna es "cero intervención", el proyecto fracasará por percepción, no por técnica.
5. **¿Asumimos el riesgo del email relay de Amazon?** Es la vía no oficial para el 68% de tu negocio. Funciona, pero no tiene SLA. Requiere monitorización activa y asumir que un día puede romperse.
6. **¿Arrancamos la Fase 1 ya?** La Fase 0 está cerrada. El siguiente paso es el modelo de datos y los dos primeros conectores (Amazon completo + Kaufland).

---

## 8. Veredicto

| Pregunta | Respuesta (actualizada tras la Fase 0) |
|---|---|
| ¿Es técnicamente posible? | **Sí, con conversación en 4 de 8 canales** (Kaufland, Allegro, TikTok, Amazon vía IMAP). Back-office en 3 más (Temu SEMI/LOCAL, Bol, Walmart). Fuera: Vendor. |
| ¿Se puede tener un panel único? | **Sí**, con 3 vías de ingesta (API, IMAP, importación/portal). |
| ¿Pueden los agentes gestionar toda la comunicación? | **No, pero sí la mayoría del volumen.** Amazon (68% de ventas) vía relay, TikTok nativo, Kaufland nativo. |
| ¿Puede el humano decidir el reembolso en 1 clic? | **Sí**, y es el diseño correcto. |
| ¿Se quita carga administrativa alta? | **Sí, el 60–70%**, y sobre todo la parte de investigar. |
| ¿Cuánto tarda el MVP útil? | **12 semanas.** |
| ¿Qué haría primero? | **Buzón Graph + panel + investigación.** El canal de mayor volumen, sin depender de aprobaciones, con la capa que más tiempo quita. |

> **La conclusión que me llevaría a la reunión:** el proyecto no es "poner agentes a hablar con clientes". Es **construir la capa de investigación que hoy no tenéis**, porque es la que consume el tiempo, la que se puede automatizar sin riesgo y la que además recupera dinero. La conversación automática funciona en 4 de tus 8 canales —incluidos los dos que más pesan— y en los otros tres el agente investiga y redacta, y el humano solo pega y aprueba.

---

## Anexos

| Documento | Contenido |
|---|---|
| [`investigacion/01-amazon.md`](investigacion/01-amazon.md) | 31 endpoints, restricciones EU, refunds por feed, A-to-Z/SAFE-T, rate limits |
| [`investigacion/02-temu-kaufland.md`](investigacion/02-temu-kaufland.md) | Temu sin chat, 3 modelos de negocio; Kaufland API de tickets completa |
| [`investigacion/03-tiktok-shop.md`](investigacion/03-tiktok-shop.md) | IM API, scope restringido, returns con `buyer_keep_item`, webhooks |
| [`investigacion/04-allegro-bol.md`](investigacion/04-allegro-bol.md) | Allegro Message Center + disputas; bol sin mensajería y con strikes |
| [`investigacion/05-walmart-us.md`](investigacion/05-walmart-us.md) | Sin chat, WFS, W-8ECI, umbrales de performance |
| [`investigacion/06-tracking-y-evidencias.md`](investigacion/06-tracking-y-evidencias.md) | Agregadores, POD, modelo canónico, plazos, costes, RGPD |
| [`investigacion/07-arquitectura-multiagente.md`](investigacion/07-arquitectura-multiagente.md) | Frameworks, HITL, guardrails, evals, economía, panel |

### Pendiente de verificar (marcado en los anexos)

- **Temu: `mallType` por tienda.** Hay al menos una tienda **SEMI/LOCAL** (API operativa, vendedor atiende) y una **full-managed** (Temu atiende, API bloqueada). Confirmar cuántas tiendas hay de cada tipo: el conector debe enrutar por `mallType`, con un token por tienda.
- ¿TikTok Shop habilita `AFTERSALES`/arbitraje por API para ES o sigue siendo solo Seller Center?
- Si Walmart habilita `POST /v3/returns/approve|reject` (la prosa lo afirma, la referencia pública no lo lista).
- Políticas de prueba de TikTok, Bol y Walmart para evidencias.
- POD real en Correos/SEUR/MRW/GLS ES vía agregador: requiere probar con ~20 envíos reales por carrier antes de prometerlo.

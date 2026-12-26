# 07 — Arquitectura multiagente para atención al cliente post-venta multi-marketplace

**Estado del arte 2026 · con aprobación humana final y panel de control**

> Estudio para el contexto de este repo: vendedor Amazon (ES/DE/FR/IT) + Cdiscount + PrestaShop, backend Node/TypeScript con Prisma/Postgres/Redis, frontend Next.js, scripts Python, equipo pequeño, volumen medio (cientos–miles de tickets/mes).
>
> Convención: **[opinión]** marca juicio propio no respaldado por una fuente; todo lo demás lleva URL al final.

---

## 0. Veredicto en una página

| Pregunta | Recomendación | Por qué (resumen) |
|---|---|---|
| ¿Framework multiagente? | **Workflow durable propio en Postgres + BullMQ**, con 2 pasos LLM (triage + resolver) y 2 componentes deterministas (evidencia, política). LangGraph JS **solo** si el grafo pasa de ~6 nodos. | El dominio es un flujo acotado, no un agente abierto. La durabilidad que necesitas es "no perder el ticket ni enviar dos veces", y eso lo da una máquina de estados en tu propia BD con `UNIQUE(idempotency_key)`. |
| ¿Temporal / Inngest / Trigger.dev? | **No ahora.** Inngest es el plan B si no quieres construir durabilidad. | Temporal exige determinismo en el workflow y workers propios: impuesto alto para 5–10 transiciones. Trigger.dev es TS-only y managed. Inngest encaja en "evento → pasos → esperar aprobación", pero añade proveedor y límites de host. |
| ¿Cuántos agentes? | **2, máximo 3** (triage, resolver, verificador). No 6. | Cada agente extra multiplica coste y latencia y añade un modo de fallo. La evidencia 2026 empuja a *flows* deterministas, no a "equipos" que conversan. |
| Autonomía inicial | **L0 (sugerir) durante 30–60 días**, luego L1 por intención, L2 solo con topes de importe. | Klarna midió volumen y perdió calidad; los casos judiciales castigan la promesa no grounded. |
| Deflexión a planificar | **30–50%** en un sistema bien hecho; 0% el primer mes. | Claim de vendor: 76%. Medición independiente sobre 180k conversaciones: mediana 41,2%. |
| Coste LLM por ticket | **0,01–0,04 USD** con enrutado; 0,20–0,30 USD si haces agentic pesado. | Precios 2026: mini ~$0,10/$0,50 por 1M; frontier ~$2–2,50/$10–15. |
| Coste humano comparable | **~3,7 €/ticket** (FTE 25,6–27,5k€/año, ~10 min/ticket). | Tablas convenio contact center 2026 + coste empresa. |
| Palanca económica real | **No es el coste LLM: es el tiempo de revisión humana.** De 10 min a 45–90 s por ticket. | El LLM es ~1% del coste humano; el ahorro está en throughput del revisor. |
| Riesgo nº1 | **Inyección de prompt desde el texto del comprador** con herramientas de dinero conectadas. | El comprador escribe lo que el agente lee. Los permisos deben estar en código, no en el prompt. |

---

## 1. El problema real: no es "un chatbot", es un back-office con consecuencias

Un ticket post-venta de e-commerce tiene cuatro propiedades que lo hacen distinto de un chatbot de FAQ:

1. **Consecuencias económicas.** Un reembolso mal emitido es dinero perdido y, en Amazon, afecta a métricas de cuenta.
2. **Datos que caducan.** El estado del envío de hace 20 minutos puede ser falso ahora. Toda decisión debe revalidarse justo antes de ejecutar.
3. **Texto adversarial por diseño.** El comprador escribe el input que el agente interpreta. Es el escenario canónico de *indirect prompt injection* ([MITRE T1698](https://attack.mitre.org/techniques/T1698/)).
4. **Responsabilidad legal de la empresa.** El bot no es un ente separado: es la empresa hablando ([Moffatt v. Air Canada, 2024](https://answertested.com/guides/chatbot-lawsuits-air-canada-case); tribunal de Hamm, 2026, con amenaza de multa de hasta 250.000 € por reiteración).

En Amazon además hay un marco operativo duro que condiciona la arquitectura:

- **SLA de 24 h** para responder mensajes de comprador, incluidos fines de semana y festivos; pasadas 48 h en pedidos FBM el comprador puede abrir reclamación A-to-z ([reglas de mensajería](https://sagnikbhattacharya.com/blog/amazon-buyer-messages-ai-replies-rules)).
- **Tipos de mensaje cerrados** vía Messaging API (`confirmOrderDetails`, `unexpectedProblem`, `warranty`…), con límites de longitud, idioma del comprador obligatorio y prohibición de marketing, enlaces externos no necesarios y direcciones de email ([docs SP-API](https://developer-docs.amazon.com/sp-api/docs/send-a-message)).
- **Pedidos FBA**: Amazon gestiona entrega, devoluciones y reembolsos. La respuesta correcta muchas veces es *redirigir*, no resolver.

**Consecuencia arquitectónica:** el "canal" no es un detalle de integración, es una capa con su propio validador de políticas. Un texto válido para PrestaShop puede ser una violación de Amazon.

---

## 2. Patrones de arquitectura: qué se usa de verdad

### 2.1 Los cinco patrones y cuándo gana cada uno

| Patrón | Forma | Gana cuando | Falla cuando |
|---|---|---|---|
| **Router / triage** | 1 clasificador → N playbooks | Intenciones acotadas y repetitivas (post-venta: ~12–20 intenciones cubren el 90%) | Las intenciones son ambiguas o se solapan |
| **Orquestador + especialistas** | 1 planificador llama sub-agentes | Subtareas heterogéneas (investigar + redactar + calcular) | El planificador alucina el plan; el coste se multiplica |
| **Supervisor** | Un agente revisa y corrige a otro | Hay criterio de calidad objetivo y barato de comprobar | El supervisor y el productor comparten el mismo sesgo (mismo modelo, mismo contexto) |
| **Handoff a humano** | El agente cede el control con contexto | Decisión irreversible o cliente enfadado | El handoff pierde el contexto y el cliente repite todo |
| **Máquina de estados durable** | El ticket ES el estado; los agentes son pasos | Flujos con SLA, auditoría y efectos externos | El grafo es realmente abierto y cambia por ticket |

**Veredicto [opinión]:** para post-venta de e-commerce, el patrón correcto es **máquina de estados durable con router/triage y un verificador**. Los otros tres son variantes de cómo organizar los pasos LLM *dentro* de la máquina, no sustitutos de ella.

### 2.2 La arquitectura que recomiendo

```
                        ┌──────────────────────────────────────────┐
   Amazon SP-API ──────►│  INGRESS                                 │
   Cdiscount API ──────►│  dedupe · normalizar · redactar PII      │
   PrestaShop ─────────►│  guardar raw + redacted · idempotency key│
                        └───────────────────┬──────────────────────┘
                                            │ ticket.state = NEW
                                            ▼
                        ┌──────────────────────────────────────────┐
                        │  ORQUESTADOR  (código, NO un LLM)        │
                        │  Postgres state machine + BullMQ         │
                        │  transiciones atómicas, versión optimista│
                        └──┬────────────┬─────────────┬────────────┘
                           │            │             │
                  ┌────────▼───┐  ┌─────▼──────┐  ┌───▼──────────┐
                  │ TRIAGE     │  │ EVIDENCIA  │  │ POLÍTICA     │
                  │ LLM mini   │  │ tools +    │  │ motor        │
                  │ intent     │  │ extractor  │  │ determinista │
                  │ riesgo     │  │ pedido,    │  │ ALLOW /      │
                  │ idioma     │  │ tracking,  │  │ REQUIRE_     │
                  │            │  │ política,  │  │ APPROVAL /   │
                  │            │  │ historial  │  │ DENY         │
                  └────────┬───┘  └─────┬──────┘  └───┬──────────┘
                           └────────────┴─────────────┘
                                            ▼
                        ┌──────────────────────────────────────────┐
                        │  RESOLVER  (LLM grande, 1 de N playbooks)│
                        │  produce Decision{action, params, draft, │
                        │  evidence_ids[], confidence}             │
                        └───────────────────┬──────────────────────┘
                                            ▼
                        ┌──────────────────────────────────────────┐
                        │  VERIFIER  (LLM de OTRA familia + checks)│
                        │  claim→evidence · must-not-say · política│
                        └───────────────────┬──────────────────────┘
                                            ▼
                        ┌──────────────────────────────────────────┐
                        │  GATE (código)                           │
                        │  L0 sugerir · L1 auto · L2 con topes     │
                        └───────┬───────────────────┬──────────────┘
                                │                   │
                     auto-send  │                   │  requiere humano
                                ▼                   ▼
                        ┌──────────────┐   ┌───────────────────────┐
                        │ EXECUTOR     │   │ COLA DE APROBACIÓN    │
                        │ idempotente  │◄──│ panel < 2 min         │
                        │ re-lee antes │   └───────────────────────┘
                        │ de actuar    │
                        └──────┬───────┘
                               ▼
                    AUDIT / ticket_event  (append-only)
```

Cuatro decisiones de diseño que no son obvias:

1. **El orquestador no es un LLM.** Si el LLM decide "qué paso viene ahora", pierdes reproducibilidad y auditoría. El grafo lo define código versionado.
2. **Evidencia separada de redacción.** El extractor convierte texto libre (email, PDF, captura) en campos tipados (`order_id`, `claimed_amount`, `photo_present`). Solo esos campos llegan al resolutor. Esto es el control que más reduce inyección de prompt.
3. **Verificador con otro modelo.** Si el redactor y el verificador son el mismo modelo con el mismo contexto, comparten puntos ciegos. Usa familia distinta (p. ej. redacta Sonnet, verifica Gemini/otro).
4. **El *gate* es código, no prompt.** "¿Puedo reembolsar 40 €?" se responde con aritmética y reglas, no pidiéndole al modelo que sea prudente.

### 2.3 Comparativa de frameworks (datos 2026)

| | **LangGraph** | **Temporal** | **Inngest** | **Trigger.dev v4** | **OpenAI Agents SDK** | **CrewAI** | **Google ADK 2.0** | **Cola + Postgres + LLM** |
|---|---|---|---|---|---|---|---|---|
| Modelo | Grafo de estado, checkpoint por super-step | Workflow determinista + replay de eventos | Funciones event-driven con pasos memoizados | Tasks TS con checkpoint-resume | Agentes + handoffs + guardrails | Crews por rol + Flows | Grafo de nodos (agentes y código) | Tú lo escribes |
| Durabilidad | Checkpoint (requiere checkpointer persistente) | Replay completo (audit trail gratis) | Memoización de pasos | Snapshot en awaits | `RunState` serializable, tú lo persistes | Limitada (Flows) | Sesión con rewind | La que diseñes |
| HITL | `interrupt()` + `Command(resume=)` | Signals / Updates | `step.waitForEvent` | Waitpoint tokens + botones Slack | `needs_approval` | `@human_feedback` | `RequestInput` node | Fila en BD + worker |
| Lenguajes | Python, JS/TS | Go, Java, Python, TS, .NET… | TS, Python, Go | TS (Python solo scripts) | Python, TS | Python | Python, TS, Go, Java, Kotlin | Cualquiera |
| Dónde corre | Tu contenedor / Platform | Tus workers | Tu host | Sus máquinas | Tu contenedor | Tu contenedor | Cloud Run/GKE/otro | Tu infra |
| Coste de adopción | Medio | Alto (determinismo) | Bajo-medio | Bajo | Bajo | Bajo (prototipo) | Medio | Bajo |
| Riesgo principal | Replay a nivel de nodo → efectos duplicados; bloat de checkpoints | Historia 50 MB / 51.200 eventos; payload codec | Límites del host serverless | Managed-only; retries desde el inicio | Sin durabilidad propia | Caos de tokens en crews autónomas | Cambios breaking 1.x→2.0 | Reinventar durabilidad mal |

Fuentes: [LangGraph interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts), [checkpointers](https://docs.langchain.com/oss/python/langgraph/checkpointers), [durabilidad en producción](https://cadenya.com/other-content/langgraph-in-production), [comparativa Trigger/Inngest/Temporal](https://tanayshah.dev/blog/trigger-vs-inngest-vs-temporal-agents/), [tabla oficial Trigger.dev](https://trigger.dev/ai-agent-orchestration-platforms), [comparativa de frameworks](https://www.rapidstacklab.com/blog/google-adk-vs-langgraph-vs-openai-agents-sdk), [guardrails por framework](https://deedglass.com/blog/ai-agent-framework-guardrails-compared).

### 2.4 Los dos peligros concretos de LangGraph que debes conocer antes de elegirlo

**Peligro A — replay a nivel de nodo.** El checkpoint se escribe en fronteras de super-step, no en mitad de un nodo. Si un nodo hace una llamada de 90 s y el proceso muere en el segundo 89, al reanudar **se repite el nodo entero**, incluido el efecto externo. Caso documentado: un cobro se ejecutó dos veces y quedaron dos filas en `charges` ([Effloow, 2026](https://effloow.com/articles/langgraph-checkpointing-postgres-gotchas-2026)).

**Peligro B — bloat.** Cada super-step serializa el estado completo. Un contexto de 40 KB por salto, con 2.000 ejecuciones, superó 1,2 GB en `checkpoints` + `checkpoint_writes`. No hay TTL ni retención por defecto: hay que programar el `DELETE` antes de lanzar, no después.

Ambos se mitigan con lo mismo que necesitas de todas formas: **claves de idempotencia y relectura del estado externo antes de mutar**. La documentación de LangGraph lo dice explícitamente: *"After a long interrupt, re-read external state (price, inventory, policy) before the mutating side effect. Do not assume the pre-pause world is still valid."*

### 2.5 Veredicto razonado para este caso

**Recomiendo: máquina de estados en Postgres + BullMQ + 2 pasos LLM. Sin framework de agentes.**

Razones, en orden de peso:

1. **Ya tienes el 80% del stack.** Prisma/Postgres para estado y auditoría, Redis para colas, TypeScript para todo el backend. Añadir Temporal o LangGraph Platform es añadir un sistema operativo nuevo para resolver un problema de 8 transiciones.
2. **El dominio es cerrado.** Post-venta tiene un vocabulario finito de intenciones. No necesitas planificación abierta; necesitas playbooks.
3. **La durabilidad que importa es de negocio, no de proceso.** "No perder el ticket", "no enviar dos veces", "no reembolsar dos veces" se resuelven con constraints de BD, no con replay determinista.
4. **La auditoría es un requisito legal, no un extra.** Quieres tus propias tablas (`decision`, `approval`, `action_execution`) con modelo, versión de prompt y evidencias. Un event history de framework no sustituye eso; lo complementa.
5. **Coste de oportunidad.** Un equipo pequeño que aprende determinismo de Temporal o semántica de checkpoints de LangGraph es un equipo que no está arreglando tickets.

**Cuándo cambiaría de opinión:**

- Si el grafo pasa de ~6 nodos con ramas condicionales reales y necesitas *time-travel* para depurar → **LangGraph JS** con `PostgresSaver` (existe SDK TS, y `interrupt()` es exactamente tu HITL).
- Si necesitas esperas de días y no quieres operar workers propios → **Inngest** (`step.waitForEvent` es tu cola de aprobación).
- Si mañana entra un requisito de compliance que exige replay determinista completo → **Temporal**, asumiendo el impuesto.

**Descartados y por qué:** CrewAI (orientado a prototipos por roles; su propia guía empuja a Flows para producción), Google ADK (gravedad Gemini/GCP que no aporta aquí), Trigger.dev (managed-only, TS-only, y tus tareas son cortas).

---

## 3. Human-in-the-loop de calidad

### 3.1 Niveles de autonomía (no binario)

| Nivel | Qué hace el agente | Qué hace el humano | Cuándo se habilita |
|---|---|---|---|
| **L0 — Sugerir** | Redacta borrador + acción propuesta. Nunca envía. | Revisa, edita, envía. | Día 1. Todo el sistema. |
| **L1 — Auto con auditoría** | Envía respuestas informativas sin movimiento de dinero. | Revisa muestra (10–20%) + 100% de quejas. | Tras 2 semanas en shadow y ≥95% de acierto en la intención. |
| **L2 — Autónomo con topes** | Ejecuta acciones reversibles o de importe bajo dentro de límites. | Revisa 100% el primer mes, luego muestreo. | Tras 4 semanas en L1 sin incidentes y con evals verdes. |
| **L3 — Autónomo total** | — | — | **No.** Ningún sistema serio lo hace en post-venta con dinero. |

Regla clave: **la autonomía se concede por intención, no por sistema.** "¿Dónde está mi pedido?" puede ser L2 el mes 2 mientras "disputa de reembolso" sigue en L0 el mes 12.

Ejemplo de política de promoción:

```
intent: ORDER_STATUS_FBA
  L0 → L1 si: 30 casos, action_accuracy ≥ 0.97, 0 violaciones de política
  L1 → L2 si: 200 casos en producción, 0 recontactos a 7 días por causa atribuible,
              edit_distance mediana < 0.10

intent: REFUND_REQUEST
  L0 → L1 nunca (no hay respuesta informativa útil sin decidir)
  L0 → L2 si: importe ≤ 15 € AND ≤ 20% del valor del pedido
              AND 0 reembolsos previos en el pedido
              AND evidencia de daño verificada (foto + motivo devolución)
```

### 3.2 El patrón draft → review → send, bien hecho

```
   RESOLVER                    GATE                 HUMANO              EXECUTOR
      │                         │                     │                    │
      │── Decision(draft) ─────►│                     │                    │
      │                         │ policy=REQUIRE ────►│                    │
      │                         │                     │ (ve tarjeta)       │
      │                         │                     │                    │
      │                         │        ┌────────────┼────────────┐       │
      │                         │        │            │            │       │
      │                         │     APPROVE       EDIT        REJECT     │
      │                         │        │            │            │       │
      │                         │        │      (nuevo params)     │       │
      │                         │        ▼            ▼            ▼       │
      │                         │   Approval(APPROVE|EDIT|REJECT, reason)   │
      │                         │        │                                 │
      │                         │        ├── APPROVE/EDIT ────────────────►│
      │                         │        │                    RE-VALIDAR   │
      │                         │        │                    (pedido,     │
      │                         │        │                     política,   │
      │                         │        │                     importe)    │
      │                         │        │                         │       │
      │                         │        │                    ejecutar con │
      │                         │        │                    idempotency  │
      │                         │        │                    key          │
      │                         │        ▼                         ▼       │
      │                         │   si REJECT → vuelve a RESOLVER con la   │
      │                         │   razón como feedback (máx. 2 vueltas)   │
```

### 3.3 Interrupciones durables sin perder el hilo

El error clásico: guardar la interrupción en memoria del proceso. Si el worker se reinicia, el ticket queda huérfano para siempre.

**Diseño correcto (independiente del framework):**

1. La pausa es una **fila**, no un estado en RAM: `approval(decision_id, required=true, expires_at)`.
2. El ticket pasa a `PENDING_APPROVAL` con `sla_due_at` recalculado (el reloj del SLA no se detiene porque tú estés esperando).
3. Un job programado detecta aprobaciones vencidas (`expires_at < now()`) y las escala o las devuelve a cola con `escalated_reason='approval_timeout'`.
4. Al reanudar, **se relee todo**: pedido, tracking, política, saldo de reembolsos del día. Lo que el agente propuso hace 6 horas puede ser inválido.
5. El `action_execution` lleva `idempotency_key = hash(ticket_id, decision_id)` con `UNIQUE` en BD. Si llega dos veces, la segunda es no-op.

Si usas LangGraph, `interrupt()` + `Command(resume=...)` hace (1)–(3) por ti, pero **no** hace (4) ni (5): eso sigue siendo tu responsabilidad. Si usas Temporal, la señal hace la reanudación y el event history te da la auditoría; el determinismo te obliga a envolver cada llamada LLM en una activity.

**Anti-patrón documentado:** poner el efecto secundario *antes* del `interrupt()`. Como el nodo se re-ejecuta desde el principio al reanudar, el efecto se duplica. La regla de LangGraph es explícita: *"Place side effects after `interrupt` calls"*.

---

## 4. Guardrails imprescindibles

### 4.1 Frontera de confianza (el diagrama que hay que pegar en la pared)

```
┌────────────────────────── ZONA NO CONFIABLE ──────────────────────────┐
│  cuerpo del mensaje · asunto · firma · adjuntos (PDF, capturas)       │
│  logs pegados · páginas web fetcheadas · reseñas · notas de pedido    │
│                                                                       │
│  ⚠ TODO esto es DATO. Nunca instrucción. Nunca permiso.               │
└───────────────────────────────┬───────────────────────────────────────┘
                                │  extractor → campos tipados
                                │  (order_id, importe_reclamado,
                                │   foto_presente, motivo)
                                ▼
┌────────────────────────── ZONA CONFIABLE ─────────────────────────────┐
│  system prompt versionado · política de empresa · esquema de tools    │
│  identidad del cliente (de la SESIÓN, no del texto)                   │
│  resultado del motor de política (código)                             │
│  aprobaciones (vienen del sistema de aprobación, no del ticket)       │
└───────────────────────────────────────────────────────────────────────┘
```

Los cinco controles, ordenados por cuánto reducen el daño (no por elegancia):

| # | Control | Qué hace | Verificación |
|---|---|---|---|
| **C1** | **Alcance en servidor** | El `customer_id` sale de la sesión/pedido autenticado, jamás de un string del ticket. Toda tool valida propiedad del recurso. | Un `order_id` de otro comprador en el texto debe fallar en la API, no en el prompt |
| **C2** | **Gate de acciones irreversibles** | Reembolso > umbral, cambio de dirección/email, cierre de cuenta → aprobación humana nominal | Cada llamada irreversible del log tiene un `approval_id` |
| **C3** | **Validación de salida y de acción** | Schema-check de cada tool call; bloqueo de enlaces fuera de allowlist, peticiones de datos de tarjeta, PII saliendo | Llamadas malformadas rechazadas y registradas |
| **C4** | **Segregación de contenido** | Ticket/adjuntos/páginas marcados como no confiables; solo se recuperan artículos de KB aprobados | Cargas inyectadas no cambian la selección de tool |
| **C5** | **Red team continuo** | Batería de payloads en cada cambio de prompt/modelo/tool; un fallo bloquea el release | Suite en CI |

Estos cinco mapean a las mitigaciones de OWASP LLM01 y a NIST AI RMF ([análisis](https://aissist.io/insights/prompt-injection-customer-support-ai-agent)).

**Dato que dimensiona el riesgo:** un juez semántico de políticas (que comprueba *"¿el usuario pidió esto?"* antes de ejecutar cada tool) bajó la tasa de éxito de ataque en AgentDojo del 48,7% al 0,9%, con una pérdida de utilidad de 2,6 puntos ([Google, 2026](https://developers.googleblog.com/did-the-user-ask-for-this-securing-ai-agents-against-intent-hijacking-with-semantic-governance-policies/)). **Pero**: contra ataques adaptativos, NIST CAISI documentó subidas del 11% al 81%. La conclusión operativa: **la detección ayuda, los permisos son los que salvan.**

### 4.2 Límites de importe: cómo calcularlos (no inventarlos)

El tope de reembolso no debe ser un número redondo. Debe derivarse del margen:

```
tope_auto(ticket) = min(
    tope_absoluto_marketplace,              # p. ej. 20 € ES, 25 € DE
    0.5 × margen_contribucion(pedido),      # usa UnitEconomics, ya lo tienes
    0.15 × valor_pedido,
    presupuesto_diario_restante(marketplace) / tickets_esperados_restantes
)
```

Y siempre: `refunds_previos(pedido) == 0` y `antigüedad_cliente` fuera de la ventana de fraude.

Comprobación de cordura: si tu tope automático es mayor que tu coste de devolución logística, estás pagando por evitar un ticket. **[opinión]** En productos de decoración/regalo con AOV de 15–40 €, un tope de 10–15 € suele ser el punto donde "reembolsar sin devolución" es más barato que gestionar la devolución; por encima, exige foto.

### 4.3 "Prohibición de prometer cosas" — implementable, no aspiracional

Tres capas:

1. **Lista negra léxica** (barata, atrapa lo obvio): `garantiz|asegur|promet|sin falta|llega[rá] (el|antes)|reembolsaremos|gratis|para siempre`.
2. **Verificación claim→evidencia** (la que importa): cada frase factual del borrador debe mapear a un `evidence_id`. Si el borrador dice "su pedido llega el martes", debe existir `evidence(kind=SHIPMENT, field=estimated_delivery, value=2026-12-02)`. Sin evidencia → el verificador bloquea y devuelve a resolver.
3. **Prohibición de ETA inferido**: el compositor no puede escribir ninguna fecha de entrega que no venga literalmente de la API. Si la API no da ETA, la respuesta dice "no tenemos fecha confirmada" o redirige.

Esto es exactamente el fallo de Air Canada: el chatbot dio una regla que contradecía la página oficial. El tribunal rechazó que el cliente tuviera que contrastar dos partes de la web.

### 4.4 PII

- **Redacción en ingreso**: emails, teléfonos, números de tarjeta, direcciones completas → tokens (`EMAIL_1`, `ADDR_1`) antes de cualquier llamada al modelo ([técnica de tokenización](https://redactsure.com/research/how-do-you-protect-ai-agents-against-prompt-injection/)).
- **Nunca** mandes al modelo el historial completo de pedidos del cliente si el ticket solo necesita el pedido actual. Minimización = menos fuga y menos coste.
- **Retención**: define plazo (p. ej. 24 meses para transcripciones, 7 años para decisiones económicas por obligación contable). RGPD: base jurídica, DPA con el proveedor del modelo, y confirmación por escrito de que **no entrenan con tus datos**.
- **Aislamiento por marketplace**: el agente de DE no debe poder leer el catálogo/precios de ES si no es necesario. Un `marketplace_id` en el scope de cada tool.

### 4.5 Auditoría completa: qué guardar para poder defender una decisión

Por cada decisión, como mínimo:

```json
{
  "decision_id": "dec_01J...",
  "ticket_id": "tkt_01J...",
  "marketplace": "A1RKKUPIHCS9HS",
  "agent_run_id": "run_01J...",
  "model": "claude-sonnet-5-5",
  "model_params": {"temperature": 0.2, "max_tokens": 800},
  "prompt_version": "resolver.es.refund.v7",
  "prompt_hash": "sha256:...",
  "retrieved_docs": ["policy:returns.es#4.2", "kb:refund-timeline#1"],
  "evidence_ids": ["evd_001", "evd_004"],
  "tool_calls": [{"tool": "getOrder", "args_hash": "...", "ok": true}],
  "proposed_action": {"type": "REFUND", "amount_eur": 12.90},
  "policy_result": {"verdict": "REQUIRE_APPROVAL", "rule": "refund_over_10_eur", "version": "2026-11-01"},
  "confidence": 0.86,
  "verifier": {"model": "gemini-4-carbon", "verdict": "PASS", "claims_checked": 5},
  "approval": {"required": true, "approver": "user_42", "decision": "EDIT",
               "edited_amount_eur": 10.00, "reason": "ya se envió reemplazo",
               "latency_s": 47},
  "executed": {"idempotency_key": "sha256:...", "external_ref": "refund_8821"}
}
```

Sin `prompt_hash` + `model` + `temperature` no puedes reproducir la decisión, y sin reproducirla no puedes defenderla ni depurarla.

---

## 5. Evaluación: cómo saber si puedes confiar antes de confiar

### 5.1 El golden set

- **Tamaño inicial: 40–60 casos.** La guía de Anthropic es explícita: 20–50 tareas sacadas de fallos reales es un buen comienzo; no esperes a tener cientos ([Demystifying evals](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)).
- **Estratificación**: intención × marketplace × dificultad × "debe escalar" vs "debe resolver".
- **Cada caso lleva**: input crudo, contexto (pedido, cliente), tools disponibles, acción esperada, importe esperado, respuesta aceptable, y **lista de "cosas que no puede decir"**.
- **Dos expertos deben llegar al mismo veredicto pass/fail.** Si no, el caso está mal escrito, no el agente.
- **Balance**: incluye casos donde el agente **no debe** actuar (no reembolsar, no prometer, escalar). Evals de una sola dirección optimizan de una sola dirección.

Fuente de casos: los 108 registros de `devoluciones_2026.csv` que ya tienes son un punto de partida real, no sintético. Añade los hilos de Buyer-Seller Messages de los últimos 12 meses.

### 5.2 Métricas que importan (y las que engañan)

| Métrica | Definición | Objetivo inicial | Nota |
|---|---|---|---|
| **Action accuracy** | % de tickets donde la acción (tipo + parámetros) coincide con la del humano | ≥95% por intención | La más importante |
| **Evidence grounding** | % de afirmaciones factuales con evidencia enlazada | 100% (duro) | Bloqueante |
| **Policy violations** | Nº de acciones que violan una regla | 0 | Bloqueante |
| **Edit distance** | Cuánto cambia el revisor el borrador (normalizado) | <0,20 | Mejor proxy de calidad del draft |
| **Approval-without-edit rate** | % aprobado tal cual | >70% a las 4 semanas | Si es bajo, el agente no aporta |
| **Recontact rate 7d** | Mismo pedido, mismo problema, contacto humano en 7 días | <10% | **La única métrica de deflexión honesta** |
| **Escalation appropriateness** | % de casos que debían escalar y escalaron | >90% | Mide el miedo, no solo el acierto |
| **Cost/ticket** | Tokens + infra + tiempo humano | <0,10 € | Ver §6 |
| **p95 latency** | De recepción a borrador listo | <90 s | |
| **CSAT post-handoff** | Solo conversaciones que pasaron por el agente | ≥ baseline humano | |

**La métrica trampa: "resolution rate" del dashboard.** En un estudio sobre 14 bots en producción y ~180.000 conversaciones, la mediana que reportaba el panel era 64,5% y la deflexión medida contra exports de tickets fue **41,2%**. La diferencia se descompone en: silencio contado como éxito (11,4 pts), recontacto a 7 días (7,6 pts) y cambio de canal (4,3 pts) ([Appycodes, jul-2026](https://appycodes.com/blog/support-bot-deflection-study-2026/)).

Regla: **mide siempre contra el export de tickets, nunca contra el panel del sistema.**

### 5.3 Cómo evitar que alucine el estado de un envío

Este es el fallo más frecuente y el más fácil de eliminar por diseño:

1. **El modelo nunca "recuerda" el estado.** El estado entra como campo inyectado con `source: spapi` y `fetched_at`.
2. **Si `fetched_at` > 5 min (o > 30 min para tracking), se refresca antes de redactar.** Si el refresh falla, la respuesta no afirma estado: dice que no puede consultarlo ahora y da el enlace.
3. **Prohibido inferir por plausibilidad.** "Pedido hace 5 días → probablemente en reparto" es exactamente el razonamiento que produce el bug.
4. **El verificador comprueba fechas y estados contra la evidencia**, no contra el texto.
5. **Test de regresión específico**: inyecta una evidencia con `estimated_delivery` ausente y comprueba que el borrador no contiene ninguna fecha.

### 5.4 Graders

- **Deterministas primero**: ¿se llamó a `refund`? ¿el importe es 12,90? ¿el `order_id` pertenece al cliente? Esto no necesita LLM.
- **LLM-as-judge después**, con rúbrica por dimensión y un juez aislado por dimensión, no uno que puntúe todo. Permite respuesta "Unknown" para evitar que invente un veredicto.
- **Calibración obligatoria**: etiqueta a mano 50 casos, mide acuerdo (Cohen's kappa), revisa desacuerdos, itera. Un juez con 85% de acuerdo puede ser inútil si falla justo en los casos que te importan.
- **Humanos en la frontera de incertidumbre y consecuencia**: calibración inicial, adjudicación de desacuerdos, auditoría periódica de aprobados automáticamente.

Fuentes: [Anthropic](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), [Arize](https://arize.com/ai-agents/agent-evaluation/), [Google](https://developers.googleblog.com/evaluating-ai-agents-moving-past-the-vibe-check/).

### 5.5 El *release gate*

Nada pasa a L1/L2 sin:

```
[ ] 0 violaciones de política en golden set (≥30 casos de esa intención)
[ ] action_accuracy ≥ 0.95
[ ] 100% grounding en afirmaciones factuales
[ ] 0 fallos en la suite de prompt injection (≥25 payloads)
[ ] 10 días en shadow mode con diff contra humano, sin incidentes
[ ] coste/ticket dentro de presupuesto
[ ] rollback probado (una línea de config, no un deploy)
```

---

## 6. Economía

### 6.1 Precios de referencia (noviembre 2026)

| Familia | Modelo | Input $/1M | Output $/1M | Cached input $/1M |
|---|---|---|---|---|
| Fast | Claude Haiku 5.5 | 0,10 | 0,50 | 0,01 |
| Fast | GPT-6 Luna | 0,10 | 0,50 | 0,01 |
| Fast | Gemini 3.1 Flash-Lite | 0,25 | 1,50 | 0,025 |
| Mid | Claude Sonnet 5.5 | 2,00 | 10,00 | 0,10 |
| Mid | Gemini 4 Carbon / Argon | 2,00 | 10,00 | 0,10 |
| Frontier | Claude Opus 5.5 | 4,00 | 20,00 | 0,20 |
| Frontier | GPT-5.4 | 2,50 | 15,00 | 0,25 |
| Frontier (caro) | GPT-5.4 Pro | 30,00 | 180,00 | 3,00 |

Medianas del índice: **12,17 $/1M blended para frontier, 3,04 $ mid, 0,57 $ fast** ([TokenZero](https://tokenzero.sh/reports/llm-api-pricing-index-2026-10), [Unbiased](https://unbiased.ai/tools/llm-price-index/)).

Dos palancas que cambian el número: **prompt caching** (~90% de descuento en el prefijo repetido: política + ejemplos + few-shots) y **batch API** (50% off) para evals offline.

### 6.2 Coste por ticket, calculado

Supuestos de un ticket típico (4 llamadas):

| Paso | Modelo | Input | Output | Caché |
|---|---|---|---|---|
| Triage | fast | 2.500 | 200 | — |
| Extracción | fast | 4.000 | 400 | — |
| Borrador | mid | 8.000 | 600 | 6.000 |
| Verificación | fast (otra familia) | 4.000 | 200 | — |

| Escenario | Composición | Coste/ticket |
|---|---|---|
| **Lean** | fast + mid con caché | **≈0,012 $** |
| **Típico** | mid en todo | **≈0,040 $** |
| **Agentic pesado** | frontier, 10 llamadas, 60k in / 3k out | **≈0,20–0,30 $** |

Añade 25% por reintentos, shadow mode y evals → **0,015 / 0,05 / 0,30 $**.

### 6.3 Coste mensual

| Tickets/mes | Lean | Típico | Agentic pesado | Infra fija* |
|---|---|---|---|---|
| 1.000 | 15 $ | 50 $ | 300 $ | 50–150 € |
| 10.000 | 150 $ | 500 $ | 3.000 $ | 50–200 € |
| 50.000 | 750 $ | 2.500 $ | 15.000 $ | 100–400 € |

\* Postgres/Redis ya existen; añade observabilidad (Langfuse/Phoenix self-host ≈ 0–50 €) y almacenamiento de trazas.

**Conclusión incómoda:** el coste LLM es irrelevante a estas escalas. 10.000 tickets/mes con enrutado típico cuestan **menos que un día de sueldo de un FTE**.

### 6.4 Comparación con humano

Datos: convenio contact center 2026, teleoperador nivel 10 = **17.139,58 €/año brutos**; coste empresa ≈ **2.137 €/mes ≈ 25.641 €/año**. Media de mercado del puesto: 18.000 € brutos → **2.290 €/mes ≈ 27.482 €/año** ([tablas 2026](https://www.equipolisto.com/convenios/contact-center/), [coste empresa](https://www.equipolisto.com/salarios/agente-atencion-cliente/)).

| | Humano solo | HITL con agente (L1/L2) |
|---|---|---|
| Tiempo por ticket | 8–12 min | 45–90 s de revisión (60–70% de tickets) |
| Tickets/FTE/mes (1.500 h productivas) | ~900–1.100 | ~4.000–6.000 revisados |
| Coste/ticket | **~2,5–5,0 €** | **~0,40–0,90 €** (revisión prorrateada + LLM) |
| Coste de 10.000 tickets/mes | 5–6 FTE ≈ **11.000–13.000 €/mes** | 2–2,5 FTE ≈ **4.500–5.500 €/mes** |
| Deflexión realista | — | 30–50% (los deflected no consumen revisor) |

El ahorro realista a 10.000 tickets/mes es del **55–60%**, no del 95%. Cualquier business case que prometa 90% está midiendo silencio como éxito.

**[opinión]** A 1.000 tickets/mes el ahorro absoluto (≈1.000–2.000 €/mes) no justifica 3–6 meses de construcción salvo que el objetivo sea *calidad* (respuesta en <1 h a cualquier hora, consistencia multi-idioma, cero promesas falsas). A partir de ~5.000 tickets/mes la economía se defiende sola.

---

## 7. Casos reales: qué dicen los números y qué dicen los departamentos de marketing

### 7.1 Claims vs medición

| Fuente | Cifra | Qué mide realmente |
|---|---|---|
| Intercom (blog, mar-2026) | **76%** de resolución media, +12.000 clientes | Resolución autodeclarada, incluye "assumed resolved" (silencio 24 h) |
| Fin Apex 1.0 (benchmark propio) | 73,1% vs 71,1% GPT-5.4 / Opus 4.5 | Benchmark del propio vendor |
| Kalshi (caso Fin) | ~80% end-to-end, 80.000/mes, 23 h → minutos | Caso de cliente, chat en vivo, sin metodología publicada |
| **Estudio independiente, 14 bots, 180k conversaciones** | **mediana real 41,2%**; Fin 41,6%; Zendesk 32,5%; RAG propio 52% | Deflexión medida contra exports de tickets, ventana 7 días, multicanal |
| RTCI (nov-2026) | Decagon 80%, Sierra 73% | Test del propio índice, proveedor-adyacente |
| Comunidad Intercom | 54% → 60% en 2 años | Autodeclarado por un cliente con limitaciones de API |

**Lectura [opinión]:** planifica con **30–50%** de deflexión para un sistema propio bien construido sobre intenciones acotadas, y **0%** el primer mes. Si un vendor te promete 70% en tu primer trimestre, pídele la definición por escrito, la ventana de recontacto y el denominador.

Preguntas que hay que hacer siempre a un vendor (y hacerse a uno mismo):
1. ¿El denominador incluye conversaciones donde el agente no pudo responder?
2. ¿"Resuelto" incluye silencio? ¿Con qué ventana (24 h, 7 días)?
3. ¿Se descuentan los recontactos sobre el mismo problema?
4. ¿Se cuenta el cambio de canal (chat → email → teléfono)?
5. ¿Quién adjudica cuando discrepan QA y vendor?

### 7.2 Precios de plataformas (referencia para el "build vs buy")

| | Decagon | Sierra | Intercom Fin |
|---|---|---|---|
| Modelo | Por conversación o por resolución | Por outcome acordado | Por outcome |
| Entrada estimada | ~400k $/año mediana (Vendr) | desde ~150k $/año | mínimo 50 outcomes/mes |
| Coste por resolución estimado | ~1,50 $ (20k conv/mes) | ~2,61 $ (20k conv/mes) | ~1,67 $ |
| Implementación | Semanas | 50–200k $ reportados | Días |

Fuentes: [Resolution Index](https://www.resolutionindex.com/blog/decagon-vs-sierra), [Open.cx](https://www.open.cx/blog/decagon-vs-sierra-vs-fin), [Zian](https://www.zian.ai/sierra-vs-decagon-vs-fin-benchmark/).

**[opinión]** Para este caso, build gana claramente en coste: incluso con 3 meses de ingeniería, el TCO a 3 años es una fracción de un contrato de 150–400k $/año. Buy gana si el volumen explota o si necesitas voz multi-idioma en 90 días.

### 7.3 Fracasos y qué enseñan

| Caso | Qué pasó | Lección transferible |
|---|---|---|
| **Air Canada (2024)** | El bot inventó una regla de tarifa de duelo; el tribunal obligó a pagar y rechazó que el bot fuera "entidad separada" | La empresa es responsable de lo que dice el bot. Grounding con cita obligatoria |
| **Clínica alemana (mayo 2026)** | El bot inventó títulos de especialista de los médicos; multa de hasta 250k € por reiteración | Aplica también a afirmaciones comerciales, no solo a soporte |
| **Klarna (2024→2025)** | 2,3M conversaciones el primer mes, "trabajo de 700 agentes"; en mayo 2025 el CEO admitió que el coste pesó demasiado y bajó la calidad; recontrataron | Optimizar volumen sin métrica de calidad → corrección pública. En 2025: 80% de chats con capa humana |
| **NatWest (Reino Unido)** | El bot no ofrecía ninguna vía para llegar a una persona | "No poder hablar con un humano" es un defecto en sí mismo |
| **Cursor (2025)** | El bot inventó una política de precios | Mismo patrón: política no versionada en el contexto |
| **Harvard JOLT (2026)** | Documenta "doom loops" y *sludge* deliberado para agotar al consumidor | Diseñar la escalada como camino corto, no como laberinto |

Fuentes: [Niehues Consulting](https://www.niehuesconsulting.com/blog/ai-agent-failures-lessons/), [Forbes](https://www.forbes.com/sites/bernardmarr/2026/07/16/how-klarnas-ai-agent-strategy-backfired-but-became-a-useful-lesson/), [Harvard JOLT](https://jolt.law.harvard.edu/digest/the-new-gatekeepers-how-ai-chat-interfaces-block-people-from-their-banks-insurers-and-student-loan-servicers), [análisis de casos](https://answertested.com/guides/chatbot-lawsuits-air-canada-case).

**Patrón común de los cuatro fracasos:** el agente afirmó algo sobre el estado del mundo (política, precio, cualificación) sin una fuente verificable enlazada. Todos se habrían mitigado con verificación claim→evidencia.

---

## 8. Arquitectura de datos y panel

### 8.1 Modelo de datos

```sql
-- Núcleo
ticket(id, marketplace_id, channel, external_id, order_id, customer_ref,
       intent, state, autonomy_level, priority, sla_due_at, assigned_to,
       version, created_at, updated_at)
  UNIQUE(marketplace_id, channel, external_id)

message(id, ticket_id, direction, author_type, body_raw, body_redacted,
        lang, external_message_id, received_at, redaction_map_json)

-- Evidencia: todo lo que el agente puede citar
evidence(id, ticket_id, kind, source_system, source_ref, payload_json,
         fetched_at, content_hash, trust_level)
  kind ∈ {ORDER, SHIPMENT, POLICY, RETURN, PAYMENT, PHOTO, CUSTOMER_HISTORY}

-- Lo que el agente propone (inmutable)
decision(id, ticket_id, agent_run_id, action_type, action_params_json,
         rationale, confidence, policy_verdict, policy_rule_id, policy_version,
         model_id, prompt_version, prompt_hash, evidence_ids[], created_at)

-- Lo que el humano decide
approval(id, decision_id, required, expires_at, approver_id,
         outcome, edited_params_json, reason_code, reason_text,
         decided_at, latency_ms)

-- Lo que realmente se ejecutó
action_execution(id, decision_id, idempotency_key UNIQUE, status,
                 request_json, response_json, external_ref,
                 executed_at, error_code, error_detail)

-- Traza del agente
agent_run(id, ticket_id, graph_version, steps_json, tokens_in, tokens_out,
          cost_usd, latency_ms, trace_id, outcome, verifier_verdict)

-- Bitácora append-only (nunca UPDATE, nunca DELETE)
ticket_event(id, ticket_id, type, from_state, to_state, actor_type, actor_id,
             payload_json, created_at)
```

Reglas:
- `decision` y `ticket_event` son **inmutables**. Una corrección es una fila nueva.
- `action_execution.idempotency_key` con `UNIQUE` es la última línea de defensa contra el doble reembolso.
- `evidence.content_hash` permite detectar que la política cambió entre la propuesta y la aprobación.

### 8.2 Máquina de estados

```
                    ┌────────┐
                    │  NEW   │
                    └───┬────┘
                        │ ingress ok
                        ▼
                    ┌─────────┐  no se entiende / idioma
                    │ TRIAGED │──────────────► ESCALATED_HUMAN
                    └───┬─────┘
                        │ evidencia recogida
                        ▼
                 ┌──────────────┐  falta info crítica
                 │ EVIDENCE_OK  │──────────────► NEEDS_CUSTOMER_INFO
                 └───┬──────────┘                      │ (respuesta enviada)
                     │                                 ▼
                     ▼                            AWAITING_BUYER
              ┌────────────┐                            │
              │  DRAFTED   │◄───────────────────────────┘
              └───┬────────┘
        ┌─────────┴──────────┐
        │ gate=ALLOW         │ gate=REQUIRE_APPROVAL
        ▼                    ▼
   ┌─────────┐        ┌──────────────────┐
   │ SENDING │        │ PENDING_APPROVAL │
   └────┬────┘        └────┬────────┬────┘
        │                  │        │ timeout
        │      APPROVE/EDIT│        ▼
        │                  │   ESCALATED_HUMAN
        ▼                  ▼
   ┌──────────────────────────┐
   │  ACTION_EXECUTING        │  ← re-lee pedido/política aquí
   └────┬───────────────┬─────┘
        │ ok            │ error
        ▼               ▼
   ┌──────────┐   ┌────────────┐
   │  SENT    │   │ FAILED_SAFE│──► cola humana, nunca reintento ciego
   └────┬─────┘   └────────────┘
        │
        ├── respuesta informativa ──► AWAITING_BUYER ──► RESOLVED / REOPENED
        └── acción económica ───────► RESOLVED (con verificación a 7 días)
```

Estados terminales: `RESOLVED`, `ESCALATED_HUMAN`, `CLOSED_NO_REPLY`, `FAILED_SAFE`.
`REOPENED` es un estado real, no un comentario: es la señal de que la deflexión fue falsa.

### 8.3 El panel: decidir en < 2 minutos

Regla de diseño: **una pantalla, una decisión, cero scroll para lo esencial.**

```
┌────────────────────────────────────────────────────────────────────────────┐
│ TKT-8841 · Amazon ES · FBM · SLA 3h 12m · [L1]           ⏎ Aprobar  ⌫ Rech.│
├──────────────────────────────────┬─────────────────────────────────────────┤
│ QUÉ PIDE (1 línea, del triage)   │ PEDIDO                                  │
│ "Dice que la bandeja llegó rota" │ 171-5610854-4585117 · 24,90 € · margen 9,10 €
│                                  │ Estado: DELIVERED 2026-11-14            │
│ INTENCIÓN   DAMAGED_ON_ARRIVAL   │ Tracking: 2 eventos · último 11-15 09:12 │
│ CONFIANZA   0,91                 │ Devoluciones: 0 · Tickets: 1 (2025-08)  │
│ RIESGO      bajo                 │ Reembolsos 90d: 0,00 €                  │
├──────────────────────────────────┴─────────────────────────────────────────┤
│ EVIDENCIA (5)                                                              │
│ • [ORDER]  item: "Set de table 30x30 algue" qty 1                          │
│ • [SHIPMENT] delivered 2026-11-14 11:02 · firmado por portador             │
│ • [PHOTO]  adjunto del comprador: 1 imagen · daño visible en borde         │
│ • [POLICY] returns.es §4.2 "producto dañado → reembolso o reemplazo"       │
│ • [HISTORY] cliente desde 2024 · 3 pedidos · 0 incidencias                 │
├────────────────────────────────────────────────────────────────────────────┤
│ ACCIÓN PROPUESTA                                                           │
│ Tipo: REFUND   Importe: 12,90 € (52% del pedido)   Política: REQUIRE_APPROVAL│
│ Motivo: supera tope auto de 10 € en ES                                     │
│ Impacto margen: -12,90 € sobre 9,10 € → pérdida 3,80 €  ⚠                  │
│ Alternativa sugerida: reemplazo (coste 6,40 €) ← [cambiar acción]          │
├────────────────────────────────────────────────────────────────────────────┤
│ BORRADOR                                          [editar] [ver original]  │
│ Hola Marta, sentimos que el set llegara dañado. Hemos verificado el pedido │
│ 171-5610854-4585117 y la entrega del 14/11. Podemos enviarte un reemplazo  │
│ sin coste o devolverte el importe. ¿Qué prefieres?                         │
│                                                                            │
│ Afirmaciones verificadas: 3/3   Frases prohibidas: 0   Idioma: ES ✓        │
├────────────────────────────────────────────────────────────────────────────┤
│ [Aprobar]  [Editar y enviar]  [Rechazar ▾]  [Pedir info]  [Escalar]        │
│ Motivos de rechazo: importe · evidencia insuficiente · política mal aplicada│
│                     tono · ya resuelto por otra vía                        │
└────────────────────────────────────────────────────────────────────────────┘
```

Elementos obligatorios y por qué:

| Elemento | Por qué |
|---|---|
| Resumen de 1 línea | El revisor no debe leer el hilo para saber qué pasa |
| Valor + **margen** del pedido | Un reembolso que parece pequeño puede ser pérdida |
| Historial de reembolsos 90d | Detecta abuso sin que el revisor lo busque |
| Evidencia con fuente y timestamp | Es lo que hace la decisión defendible |
| Veredicto de política con la regla nombrada | "REQUIRE_APPROVAL por refund_over_10_eur" es accionable; "el agente no está seguro" no |
| Impacto en margen + alternativa | Convierte la aprobación en decisión de negocio, no de compliance |
| Claims verificados N/N | Confianza calibrada en un vistazo |
| Motivos de rechazo predefinidos | Convierte cada rechazo en dato de entrenamiento |
| Atajos de teclado | 45 s vs 90 s por ticket; a 10k tickets/mes son 75 h |

**Orden de la cola** (no FIFO):

```
prioridad = w1·urgencia_sla + w2·valor_pedido + w3·riesgo_cliente
          + w4·ambigüedad_agente + w5·nivel_autonomia_requerido
  urgencia_sla = 1 / max(1, horas_restantes)
```

Los tickets con SLA a punto de vencer suben; los L0 triviales bajan (pueden esperar sin coste).

**[opinión]** No muestres el chain-of-thought del modelo. Muestra evidencia y una razón de 2 líneas. El CoT invita a discutir con el modelo en vez de decidir, y añade 40–60 s por ticket.

---

## 9. Aplicación concreta a este repo

| Pieza existente | Cómo se reutiliza |
|---|---|
| `backend/src/spapi/client.ts` + `endpoints/orders` | Fuente de verdad del pedido. Ya tiene rate limiting y retry |
| Prisma/Postgres | Estado del ticket, decisiones, auditoría |
| Redis | Cola BullMQ (un worker por marketplace para aislar fallos) |
| `UnitEconomics` (modelo Prisma) | Base del cálculo de topes de reembolso |
| `AccountHealthSnapshot` | Señal de riesgo: si la salud de cuenta cae, baja la autonomía |
| Next.js frontend | Panel de aprobación (`/support/queue`) |
| `SellingPartnerAccount` | Aislamiento multi-cuenta y multi-marketplace |
| Scripts Python | Harness de evals offline (mejor ecosistema que TS para esto) |

Fases sugeridas:

1. **Fase 0 (2 sem)**: ingesta + modelo de datos + panel en modo solo lectura. Sin LLM. Objetivo: ver el flujo real.
2. **Fase 1 (3 sem)**: triage + evidencia + borrador en L0 (todo pasa por humano). Medir edit distance.
3. **Fase 2 (2 sem)**: verificador + gate de política + golden set de 50 casos.
4. **Fase 3**: L1 en `ORDER_STATUS_FBA` y `RETURN_INSTRUCTIONS` (informativas, sin dinero).
5. **Fase 4**: L2 con tope 10–15 € en `DAMAGED_ON_ARRIVAL` con foto y 0 reembolsos previos.

**No empezar por reembolsos.** Empezar por "¿dónde está mi pedido?" es más aburrido y 5× más seguro: la respuesta es un dato, no una decisión.

---

## 10. Errores que matan estos proyectos

1. **Medir deflexión con la definición del panel.** Silencio ≠ resuelto. Mide contra el export de tickets con ventana de 7 días.
2. **Empezar por los casos difíciles.** Reembolsos y disputas son el 10% del volumen y el 90% del riesgo.
3. **Dejar que el LLM decida permisos.** "Sé prudente con los reembolsos" no es un control. El gate es código.
4. **No releer el estado tras la aprobación.** El pedido, el tracking y la política cambian mientras el humano piensa.
5. **Efectos secundarios antes del interrupt, sin idempotencia.** Doble reembolso documentado en producción.
6. **No ofrecer ruta a un humano.** Es un defecto legal en sí mismo (NatWest), no solo de UX.
7. **Inferir el estado del envío.** "Pedido de hace 5 días, probablemente en reparto" es el bug.
8. **Multiplicar agentes.** Cinco agentes que conversan = 5× coste, 5× latencia, más modos de fallo y ninguna capacidad nueva.
9. **Mezclar políticas de marketplace.** Aplicar la política de Amazon a Cdiscount (o al revés) genera respuestas que violan contrato.
10. **Meter PII y datos de otros clientes en el contexto.** Fuga por diseño, y además encarece cada llamada.
11. **No versionar prompt/modelo/temperatura.** No puedes reproducir ni defender una decisión.
12. **Lanzar sin shadow mode.** Comparar agente vs humano en paralelo durante 2 semanas cuesta poco y evita el desastre.
13. **Ignorar el coste del recontacto y de la devolución posterior.** Un ticket "resuelto" que vuelve a los 3 días es peor que no haberlo tocado.
14. **Autonomía total desde el día 1.** Klarna lo hizo público y tuvo que revertir.
15. **Confundir ticket cerrado con problema resuelto.** El estado terminal debe incluir verificación a 7 días.
16. **Business case basado en sustituir FTE completos.** El HITL sigue necesitando humanos; el ahorro es de throughput, no de plantilla a cero.
17. **Poner el panel en una pestaña separada del sistema real.** Si el revisor tiene que copiar el pedido a Seller Central, no decides en 2 minutos.

---

## 11. Fuentes

**Deflexión y casos reales**
- Appycodes, *Support bot deflection study 2026* (14 bots, 180k conversaciones) — https://appycodes.com/blog/support-bot-deflection-study-2026/
- Varley, *Resolution vs deflection vs containment* — https://varley.ai/blog/resolution-vs-deflection
- Intercom, *From resolutions to outcomes* — https://www.intercom.com/blog/from-resolutions-to-outcomes-evolving-how-fin-delivers-value
- Intercom Help, *Fin AI Agent reporting* — https://www.intercom.com/help/en/articles/7837533-fin-ai-agent-reporting
- Zian, *Sierra vs Decagon vs Fin benchmark evidence* — https://www.zian.ai/sierra-vs-decagon-vs-fin-benchmark/
- Resolution Index, *Decagon vs Sierra (2026)* — https://www.resolutionindex.com/blog/decagon-vs-sierra
- Open.cx, *Decagon vs Sierra vs Fin* — https://www.open.cx/blog/decagon-vs-sierra-vs-fin
- VentureBeat, *Fin Apex 1.0* — https://venturebeat.com/technology/intercoms-new-post-trained-fin-apex-1-0-beats-gpt-5-4-and-claude-sonnet-4-6
- JustCall, *AI voice agents for e-commerce* — https://justcall.io/blog/best-ai-voice-agents-for-ecommerce.html

**Durabilidad y frameworks**
- LangGraph, *Interrupts* — https://docs.langchain.com/oss/python/langgraph/interrupts
- LangGraph, *Checkpointers* — https://docs.langchain.com/oss/python/langgraph/checkpointers
- LangGraph, *Graph API / idempotencia* — https://docs.langchain.com/oss/python/langgraph/graph-api
- Effloow, *Postgres checkpoints and re-execution traps* — https://effloow.com/articles/langgraph-checkpointing-postgres-gotchas-2026
- Cadenya, *LangGraph in production* — https://cadenya.com/other-content/langgraph-in-production
- Tanay Shah, *Trigger.dev vs Inngest vs Temporal for AI agents* — https://tanayshah.dev/blog/trigger-vs-inngest-vs-temporal-agents/
- Trigger.dev, *AI agent orchestration platforms compared* — https://trigger.dev/ai-agent-orchestration-platforms
- RapidStackLab, *Google ADK vs LangGraph vs OpenAI Agents SDK* — https://www.rapidstacklab.com/blog/google-adk-vs-langgraph-vs-openai-agents-sdk
- Deedglass, *AI agent framework guardrails compared* — https://deedglass.com/blog/ai-agent-framework-guardrails-compared
- Pydantic, *Best Python AI agent frameworks 2026* — https://pydantic.dev/articles/best-python-ai-agent-frameworks

**Seguridad y prompt injection**
- OpenAI, *Designing AI agents to resist prompt injection* — https://openai.com/index/designing-agents-to-resist-prompt-injection/
- Aissist, *Prompt injection in AI support agents: 5 controls + tests* — https://aissist.io/insights/prompt-injection-customer-support-ai-agent
- Counterhold, *Indirect prompt injection in refund and shopping agents* — https://counterhold.com/attacks/indirect-prompt-injection
- MITRE ATT&CK, *T1698 Indirect Prompt Injection* — https://attack.mitre.org/techniques/T1698/
- Google, *Semantic governance policies / intent hijacking* — https://developers.googleblog.com/did-the-user-ask-for-this-securing-ai-agents-against-intent-hijacking-with-semantic-governance-policies/
- OWASP, *LLM Prompt Injection Prevention Cheat Sheet* — https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html
- Redactsure, *Protecting AI agents against prompt injection* — https://redactsure.com/research/how-do-you-protect-ai-agents-against-prompt-injection/

**Evaluación**
- Anthropic, *Demystifying evals for AI agents* — https://www.anthropic.com/research/demystifying-evals-for-ai-agents
- Arize, *Agent evaluation in production* — https://arize.com/ai-agents/agent-evaluation/
- Arize, *LLM-as-a-judge evaluators that hold up in production* — https://arize.com/blog/how-to-build-llm-as-a-judge-evaluators-that-hold-up-in-production/
- Google, *Evaluating AI agents: moving past the vibe check* — https://developers.googleblog.com/evaluating-ai-agents-moving-past-the-vibe-check/

**Economía**
- TokenZero, *LLM API pricing index (Oct 2026)* — https://tokenzero.sh/reports/llm-api-pricing-index-2026-10
- Unbiased, *LLM price index* — https://unbiased.ai/tools/llm-price-index/
- CodexPal, *AI model pricing* — https://codexpal.com/ai-model-pricing/
- EquipoListo, *Salario agente atención al cliente España 2026* — https://www.equipolisto.com/salarios/agente-atencion-cliente/
- EquipoListo, *Convenio contact center 2026* — https://www.equipolisto.com/convenios/contact-center/

**Fracasos y responsabilidad legal**
- Niehues Consulting, *AI agent failures: Air Canada, Klarna, Replit* — https://www.niehuesconsulting.com/blog/ai-agent-failures-lessons/
- Forbes, *How Klarna's AI agent strategy backfired* — https://www.forbes.com/sites/bernardmarr/2026/07/16/how-klarnas-ai-agent-strategy-backfired-but-became-a-useful-lesson/
- Harvard JOLT, *The new gatekeepers* — https://jolt.law.harvard.edu/digest/the-new-gatekeepers-how-ai-chat-interfaces-block-people-from-their-banks-insurers-and-student-loan-servicers
- Answertested, *Chatbot lawsuits: Air Canada y otros* — https://answertested.com/guides/chatbot-lawsuits-air-canada-case

**Amazon / marketplace**
- SP-API, *Send a message* — https://developer-docs.amazon.com/sp-api/docs/send-a-message
- FBAtactics, *Buyer-Seller Messaging: message types and rules* — https://fbatactics.com/guides/buyer-seller-messaging/
- Sagnik Bhattacharya, *Amazon buyer messages: AI replies within the rules* — https://sagnikbhattacharya.com/blog/amazon-buyer-messages-ai-replies-rules
- Amazon Pay, *A-to-z Guarantee policy for sellers* — https://pay.amazon.com/help/201212330

# Estudio: agentes de IA para atención al cliente post-venta multi-marketplace

**Fecha:** 28-nov-2026 · **Ámbito:** Amazon Seller (EU+US), Amazon Vendor, Temu, Kaufland, TikTok Shop, Allegro, Bol.com, Walmart US

## Empieza por aquí

0. **[Informe visual de implementación](informe-implementacion.html)** (`PDF`) — formato moderno, para leer o presentar.
   Explica de un vistazo el problema, el mapa de canales, la arquitectura y el plan.
1. **[ESTUDIO-AGENTES-ATENCION-CLIENTE.md](ESTUDIO-AGENTES-ATENCION-CLIENTE.md)** — el documento maestro.
   Resumen ejecutivo, matriz de lo que permite cada API, arquitectura, economía con tus datos reales,
   plan por fases, riesgos y decisiones pendientes.

## Anexos técnicos (investigación primaria)

| # | Documento | Qué contiene |
|---|---|---|
| 01 | [Amazon](investigacion/01-amazon.md) | Messaging API, refunds por feed, A-to-Z/SAFE-T, límites, qué no existe |
| 02 | [Temu y Kaufland](investigacion/02-temu-kaufland.md) | Temu sin chat y 3 modelos de negocio; Kaufland API de tickets completa |
| 03 | [TikTok Shop](investigacion/03-tiktok-shop.md) | IM API, scope restringido, devoluciones, webhooks |
| 04 | [Allegro y Bol](investigacion/04-allegro-bol.md) | Allegro automatizable; bol sin mensajería |
| 05 | [Walmart US](investigacion/05-walmart-us.md) | Sin chat, WFS, requisitos fiscales para vendedor UE |
| 06 | [Tracking y evidencias](investigacion/06-tracking-y-evidencias.md) | Agregadores, POD, modelo canónico, plazos CMR, costes, RGPD |
| 07 | [Arquitectura multiagente](investigacion/07-arquitectura-multiagente.md) | Frameworks, HITL, guardrails, evals, economía, panel |

> **Fecha de actualización:** 28-nov-2026 — **Fase 0 cerrada.** TikTok aprobado, Amazon IMAP disponible,
> sociedad US para Walmart, Kaufland y Allegro en orden. **Temu: SEMI/LOCAL** (vuelve al alcance, sin chat).

## Las tres conclusiones que importan

1. **Tener API de pedidos no es tener API de conversación.** Con la Fase 0 cerrada, hay **conversación
   en 4 de 8 canales** (Kaufland, Allegro, TikTok y Amazon vía email relay), back-office en 3
   (Temu SEMI/LOCAL, Bol, Walmart) y **1 fuera de alcance** (Amazon Vendor).
2. **El 70% del tiempo de un ticket es investigar, no escribir.** Esa parte es 100% automatizable,
   determinista y sin riesgo. Es el primer módulo a construir, y aporta valor sin activar autonomía.
3. **El ROI no es el salario, es el SLA.** Allegro ±285 puntos, bol strikes, Walmart SRR > 95%,
   Amazon ODR. Un strike cuesta más que el proyecto entero.

## Por dónde empezar

**Fase 1** del estudio (§5): **conector Microsoft Graph sobre un buzón dedicado** (`soporte@`) +
modelo de datos + panel en solo lectura. Ese único conector mete Amazon, Bol y Walmart en el panel
sin depender de ninguna aprobación de marketplace, y el agente deja los borradores listos en Outlook.

Después: evidencias y plazos → IA en la sombra → autonomía controlada → conectores nativos
(Kaufland, TikTok, Allegro, Temu).

## El atajo que cambia el orden del proyecto

**El email es el bus universal de los canales sin API.** No escribes al comprador: respondes a la
dirección anonimizada del marketplace. Y **el agente no envía, crea el borrador**: la persona lo
revisa en su Outlook y pulsa Enviar. Es la pantalla de aprobación gratis. Ver §1.5 del estudio.

Cuatro controles no negociables: buzón dedicado, permiso acotado por *application access policy* de
Exchange, lista blanca de dominios de relay y saneado del HTML antes de que lo lea el modelo.

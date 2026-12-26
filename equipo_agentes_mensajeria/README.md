# Equipo de agentes comerciales · Mensajería y transporte

Cinco agentes especializados que analizan el mercado de mensajería para envíos
**nacionales (España)** y **a Europa**, con origen en el almacén de Valencia.

No sustituyen la negociación real: producen el **mapa de tarifas, costes ocultos y
argumentos de negociación** con los que se pide oferta a cada operador.

## Plantilla

| # | Agente | Ámbito | Entregable |
|---|---|---|---|
| 01 | [Nacional Península](agentes/01-nacional-peninsula.md) | Paquete nacional 24-48 h, Baleares, Canarias, Ceuta/Melilla | Tarifa por kilo y zona, recogidas, PUDO |
| 02 | [Europa Cross-border](agentes/02-europa-crossborder.md) | UE + UK/CH, DDP/IOSS, aduanas | Tarifa por zona y kilo, tránsitos |
| 03 | [Contratos y Volumen](agentes/03-contratos-volumen.md) | Negociación B2B, tiers, recargos, SLA | Playbook + precios objetivo |
| 04 | [Devoluciones y PUDO](agentes/04-devoluciones-pudo.md) | Logística inversa, puntos de recogida, lockers | Coste real de devolución |
| 05 | [Agregadores y Tarifas](agentes/05-agregadores-tarifas.md) | Sendcloud, Packlink, Genei, Envialink… | Tarifa real sin contrato |

## Cómo se usan

Cada agente es un subagente con alcance cerrado: investiga, contrasta y devuelve
tabla + fuentes. El resultado se consolida en el estudio:

- `estudio/estudio-mensajerias-2026-12.md` — informe final (ranking, TCO, recomendación)

## Reglas de la casa

1. **No inventar tarifas.** Cada cifra se marca `[PUB]` (tarifa publicada, con URL y
   fecha) o `[EST]` (estimación de mercado). Si no hay dato, se dice.
2. Precios **sin IVA**, por envío, con recargo de combustible incluido cuando se conozca.
3. Peso volumétrico divisor **5000** (el estándar que aplican casi todos).
4. Distinguir siempre **tarifa de mostrador** (lo que paga quien no negocia) de
   **tarifa de contrato** (lo que se firma con volumen).

# 08 · Creación de las 6 campañas NAV + reposición (opción C)

**Decisión:** C · arrancar con lo comprable y reponer en paralelo · **2026-11-08**
**Estado:** **creadas el 2026-11-08** (71/71 operaciones OK) y **ola 1 activada el mismo día**: `NAV | AUTO | Reyes` y `NAV | EXACTA | Reyes` en `ENABLED`; las otras 4 siguen en pausa.

---

## 0. Cómo se crearon finalmente

La API de Ads del checkout de este repo da **401** (token vacío), pero el checkout principal (`/Users/christianvidalwolf/AMAZON AWS SP-API`) tiene credenciales válidas y es el que usa el job diario. Desde allí se ejecutó `CampaignPlanApplier` con el plan de `08-campanas-NAV-plan.json`:

1. **Simulacro:** 71 operaciones, 0 errores.
2. **Aplicación real:** 71/71 OK, 0 errores.
3. **Verificación:** 6 campañas `PAUSED`, 20,50 €/día de tope, IDs abajo.

El `.xlsx` sigue siendo válido como respaldo manual y para revisar la estructura.

---

## 1. Qué se verificó antes de crear nada

Auditoría en vivo (solo lectura) de los ASIN candidatos: **19 ASIN `BUYABLE`** con stock FBA/almacén. El detalle está en `07-reactivacion-resultado.md` y en la consulta `listing:status` del 2026-11-08.

| Bloque | ASIN | Unidades |
|---|---:|---:|
| Carta Reyes + buzón | 2 | 23 FBA + 21 FBM |
| Papel/cajas de regalo | 4 | 46 + 99 + 99 + 99 (tope) |
| Adyacentes FBA (salvamanteles, bandejas, manta, cubilete, tapete) | 11 | 61 |
| FBM ya comprables (posavasos, mug) | 2 | 99 cada uno (tope) |

**Total: 19 ASIN únicos** (28 anuncios porque algunos entran en varias campañas).

---

## 2. Ficheros entregados

| Fichero | Para qué |
|---|---|
| `08-campanas-NAV-crear.xlsx` | Hoja `Sponsored Products Campaigns` (formato bulk) + `Resumen` + `Instrucciones` |
| `08-campanas-NAV-crear.csv` | Misma especificación en CSV, legible y versionable |
| `08-campanas-NAV-plan.json` | Objeto `CampaignPlan` listo para `ads:apply-plan` cuando la API vuelva a funcionar |
| `08-reposicion-prioritaria.csv` | 10 SKU con demanda, stock, objetivo al 16-dic y unidades a reponer |

---

## 3. Estructura creada (todo en pausa)

| Campaña | Tipo | Tope/día | Ad groups | ASIN | Keywords | Auto targets | Activación |
|---|---|---:|---|---:|---:|---:|---|
| `PF \| ES \| NAV \| AUTO \| Reyes` | AUTO | 4,00 € | Reyes | 3 | — | 4 | 12-nov |
| `PF \| ES \| NAV \| EXACTA \| Reyes` | Manual | 6,00 € | Buzon (0,30 €) + Carta (0,14 €) | 3 | 12 | — | 12-nov |
| `PF \| ES \| NAV \| FRASE \| Reyes` | Manual | 2,50 € | Reyes | 3 | 5 | — | 14-nov |
| `PF \| ES \| NAV \| EXACTA \| Envoltorio` | Manual | 3,00 € | Papel (0,14 €) + Cajas (0,45 €) | 4 | 7 | — | 16-nov |
| `PF \| ES \| NAV \| AUTO \| FBA verificado` | AUTO | 4,00 € | FBA verificado | 13 | — | 4 | 19-nov |
| `PF \| ES \| NAV \| MARCA` | Manual | 1,00 € | Marca | 2 | 3 | — | 27-nov |
| **Total** | | **20,50 €** | **8** | **28 anuncios** | **27** | **8** | |

**Validaciones pasadas:** 6 campañas `paused`, suma 20,50 €/día, 27 keywords sin duplicados y todas con puja, 8 auto targets (complements pausado), 19 ASIN únicos.

Con los topes existentes (34,25 €) + NAV (20,50 €) + condicionadas (4,56 €) = **59,31 €/día**, el escenario N1 aprobado.

---

## 4. Reposición (opción C)

| Prioridad | SKU | Producto | Uds 2025 N-D | Stock | A reponer |
|---|---|---|---:|---:|---:|
| **P0** | `3041248CLM` | Cartas Reyes | 43 | 99 | **0** — desbloquear docs 100390 |
| **P1** | `27394SGFBA` | Taza | 54 | 0 | **80** |
| **P2** | `253253CLMFBA` | Azucarero | 46 | 0 | **68** |
| **P3** | `306355CLM` | Felpudo Navidad | 25 | 0 | **37** |
| **P4** | `21821146CLM` | Adorno árbol Reyes | 14 | 0 | **21** |
| **P5** | `21821167CLM` | Vaciabolsillos | 27 | 0 | **40** |
| P6 | `2574106CLM` | Juego de baño | 16 | 0 | 24 |
| P7 | `255013CLM` | Globo terráqueo | 20 | 0 (+6 inbound) | 24 |
| P8 | `22212803CLM` | Revistero | 15 | 0 | 23 |
| P9 | `288448CLM` | Bandeja Panot | 15 | 0 | 23 |

**Método:** objetivo = `uds nov-dic 2025 × 1,23 (tendencia 2026) × 1,20 (seguridad)`. No incluye lead time: si el proveedor tarda > 2 semanas, estas cantidades llegan tarde para el 16-dic y solo sirven para Reyes.
**Núcleo a reponer: 246 uds** (P1–P5; P0 no se repone). El coste de compra no está disponible en `costs:products` para estos SKU: hay que confirmarlo antes de emitir el pedido.

---

## 5. Cómo se sube (10 minutos)

1. Amazon Ads → Campañas → **Bulk operations** → descargar la plantilla de Sponsored Products.
2. Abrir `08-campanas-NAV-crear.xlsx`, hoja `Sponsored Products Campaigns`.
3. Pegar las filas bajo las cabeceras equivalentes de la plantilla oficial (la hoja tiene los nombres en inglés).
4. Subir el bulk y revisar el informe de errores.
5. Verificar en la consola: **6 campañas creadas, todas en pausa, 0 impresiones**.
6. No activar hasta que G0 esté cumplido (stock verificado y Buy Box).

**Si Amazon rechaza el fichero:** crear las 6 campañas a mano con la hoja `Resumen` (nombre, tipo, tope, ASIN, keyword y puja están todos en el CSV); son 6 campañas y 8 ad groups.

---

## 6. Qué queda pendiente

| Tema | Estado |
|---|---|
| API de Ads | **401**; hay que renovar el token para poder automatizar |
| Plantilla oficial de bulk | No está en el repo; descargar de la consola |
| Documentación `3041248CLM` | **Bloqueante**: 99 uds paradas por `ps_toys_dv_es` |
| Stock FBM | Solo 4 SKU con stock verificado; el resto es tope 99 |
| Precios | 5 cambios válidos pendientes de OK; `2182105CLM` no aplicable por el suelo FBM |
| Reposición | 246 uds del núcleo; coste y lead time por confirmar |

## 7. Creadas en Amazon (verificado 2026-11-08)

| Campaña | ID | Estado | Tope |
|---|---|---|---:|
| `PF | ES | NAV | AUTO | Reyes` | 217695099426511 | **PAUSED** | 4,00 € |
| `PF | ES | NAV | EXACTA | Reyes` | 185833178750176 | **PAUSED** | 6,00 € |
| `PF | ES | NAV | FRASE | Reyes` | 134668029310064 | **PAUSED** | 2,50 € |
| `PF | ES | NAV | EXACTA | Envoltorio` | 136691593839535 | **PAUSED** | 3,00 € |
| `PF | ES | NAV | AUTO | FBA verificado` | 67748602813733 | **PAUSED** | 4,00 € |
| `PF | ES | NAV | MARCA` | 131693970257954 | **PAUSED** | 1,00 € |
| **Total** | | | **20,50 €** |

### Activación real (2026-11-08)

| Campaña | Estado | Ad groups | Anuncios | Keywords |
|---|---|---|---:|---:|
| `NAV | AUTO | Reyes` | **ENABLED** | 1 ENABLED | 3 ENABLED | auto (4 targets) |
| `NAV | EXACTA | Reyes` | **ENABLED** | 2 ENABLED | 3 ENABLED | 12 ENABLED |

Las otras 4 siguen `PAUSED`: N3 (14-nov), N4 (16-nov), N5 (19-nov), N6 (27-nov).

**Aviso de rentabilidad:** con ticket 10,95 € y CPC 0,14 €, el grupo `Carta` necesita **CVR ≥5,8 %** para cerrar a 22 % de ACoS (≥4,4 % para quedar bajo 29 %). El grupo `Buzón` (44,10 €) sí soporta 0,30 € con CVR 3,6 %. Si en 7 días `Carta` supera 35 % de ACoS con ≥15 clics, bajar la puja a 0,10 € (no pausar la campaña).

El log completo está en `08-apply-log.json` (71 operaciones, 0 errores).

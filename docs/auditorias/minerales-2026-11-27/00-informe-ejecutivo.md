# Auditoría del proveedor Minerales (Vives Cortada)

**Fecha:** 2026-11-27 · **Alcance:** catálogo Amazon ES completo + disponibilidad en vivo en ES/DE/FR/IT + precios y márgenes
**Modo:** solo lectura. No se ha modificado nada en Amazon, ni precios, ni listings, ni feeds.

---

## Titular

1. **El catálogo no tiene 7.969 productos vendibles: tiene ~2.400 con stock detrás.** De esos, 1.796 (74 %) son comprables. El resto de las 7.969 fichas son referencias sin stock del proveedor: existen, pero no hay nada que enviar.
2. **De los ~2.400 vendibles, sólo 136 (5,6 %) han vendido algo en 2026: 341 unidades en total.** El problema no es "vender poco de mucho", es que **el 95 % del catálogo vivo no vende ni una unidad**.
3. **La disponibilidad en España está rota por contenido, no por precio:** 1.355 SKU caen por imágenes (fondo no blanco, texto/logo, URLs muertas) y 273 por ofertas sobre ASIN sin ficha en ES. Son fallos de ficha, arreglables, no decisiones comerciales.

En DE/FR/IT el catálogo activo funciona razonablemente (**78–79 % comprable**). El agujero está en España y en el catálogo inactivo.

---

## 1. El embudo, sin maquillar

| Etapa | SKU | % de la etapa anterior |
|---|---:|---:|
| Fichas de Minerales en el catálogo ES | 7.969 | — |
| `Active` en el informe de catálogo | 1.903 | 24 % |
| … con stock del proveedor > 0 | 1.614 | 85 % |
| … **comprables de verdad** (BUYABLE en vivo) | **1.552** | **96 %** |

Visto desde el otro lado, que es lo que importa:

| Universo honesto | SKU |
|---|---:|
| **SKU con stock en el proveedor** | **2.414** |
| … comprables en Amazon.es | 1.796 (74 %) |
| … con ≥1 venta en 2026 | **136 (5,6 %)** |
| … con venta en los últimos 90 días | 86 |

Sobre todo el catálogo (7.969), la comprabilidad es del **22,8 %** (1.818 SKU). Ese 22,8 % asusta, pero es en parte aritmética: la mayoría de las 7.969 fichas no tienen stock detrás. **La cifra que hay que gestionar es el 5,6 % de SKU vendibles que venden.**

Rendimiento por SKU vendible: **0,14 unidades/año** y **~2 € de facturación/año** de media. Es un catálogo en estado de abandono comercial, no un catálogo con mal precio.

---

## 2. Las cinco causas, por orden de impacto

### 2.1. Imágenes de ficha (1.355 SKU distintos) — la mayor palanca
| Código | SKU | Qué es | Arreglo |
|---|---:|---|---|
| `100588` | 608 | Imagen principal no es fondo blanco puro | Reemplazar MAIN por foto limpia |
| `100581` | 425 | MAIN con texto, logo o marca de agua | Ídem |
| `18644` | 382 | MAIN sin fondo blanco | Ídem |
| `18027` | 204 | Imagen principal con texto | Ídem |
| `20000` / `300060` | 180 / 113 | URL de imagen no descargable o rota | Re-subir al bucket |
| `8541` | 139 | Datos distintos al catálogo/ASIN | Revisar ficha |

Herramientas ya existentes: `scripts/ops/set-images.ts`, `scripts/ops/remove-images.ts` (runbook §4).

### 2.2. Oferta sobre ASIN sin ficha en España (`13013`) — 273 SKU
Producto publicado como oferta sobre un ASIN que no tiene página en ES. Se arregla con ficha completa `LISTING` traducida (`scripts/ops/fix-full-listing.ts`). En DE/FR/IT el mismo código aparece en 25/21/15 SKU.

### 2.3. Documentación de categoría (`100390`) — 237 SKU
Joyería/minerales (`ps_jewelry_es`): falta documentación en Seller Central. **Es la única causa con reloj: sin documentos Amazon borra el ASIN** (ya hay 80 SKU que Amazon "no conoce"). No se arregla por API.

### 2.4. Stock inmovilizado con arreglo conocido — 242 SKU `Inactive` con stock
219 de ellos no son comprables. 18 son FBA, 224 FBM. Reactivar es la vía más rápida a ventas incrementales: `listings:reactivate` + `npm run listing:status -- <SKU>` para verificar.

### 2.5. Desincronización de stock y cantidad publicada sin criterio
- **932 SKU** con stock del proveedor pero agotados/en pausa en Amazon.
- **281 SKU** con Amazon stock y proveedor a 0 (riesgo de cancelación).
- **1.488 referencias del proveedor con stock que no están publicadas en absoluto** — no entran en ninguna de las cifras anteriores porque no existen como SKU.
- Publicamos stock **en bruto** como cantidad FBM, y ni siquiera es una copia fiel del proveedor: **sólo 99 de 2.045 SKU** tienen exactamente la misma cantidad que el feed. Hay 347 activos publicando más de 1.000 uds, **145 más de 10.000**, **47 más de 100.000**, y el máximo es **4.913.232 unidades** (`11940VC`), por encima del propio stock del proveedor. No es inventario nuestro, elimina cualquier señal de escasez y expone a cancelaciones.

---

## 3. Lo que NO es el problema

- **No es falta de oferta fuera de España.** DE 79,0 % · FR 78,5 % · IT 78,3 % comprable (N=1.903); 76,0 % comprable en los tres y 80,5 % en al menos uno. Sólo 1,3–1,7 % sin oferta. El mercado exterior está servido.
- **No es el precio, en términos generales.** Mediana de PVP 19,95 €; margen bruto mediano 47 % sobre PVP sin IVA. El 15 % de los SKU con margen computable está por debajo del 20 % (2,6 % en pérdida directa). Importante, pero no explica que 2.278 SKU vendibles no vendan nada.
- **No es un problema de competencia demostrado.** La única muestra disponible (26 ASIN, 5-nov) dice que 4 de 6 SKU comparables están por encima del precio más bajo de terceros. Es anecdótico y no permite concluir.

**Sí es un problema de ficha y de catálogo**: fichas que no pasan el filtro de Amazon, ofertas huérfanas, y un catálogo inflado con referencias sin stock.

---

## 4. Plan de acción

### Semana 1 — lo que no requiere decidir nada
1. **Documentación `100390` (237 SKU)**: subir `ps_jewelry_es` en Seller Central. Es el único bloque con riesgo de pérdida definitiva del ASIN.
2. **GPSR `100632`**: 35 SKU en ES y 12/16/16 en DE/FR/IT, todos no comprables. `scripts/ops/set-gpsr.ts <SKU> DE FR IT`.
3. **Reactivar los 242 `Inactive` con stock**: `listings:reactivate` por lotes, verificando con `listing:status`.

### Semana 2–4 — el bloque grande
4. **Campaña de imágenes** sobre los 1.355 SKU afectados: empezar por `100588`+`100581`+`18644` (1.415 incidencias) ordenados por stock del proveedor. Es trabajo de assets, no de desarrollo.
5. **Fichas completas `13013`** (273 ES + 61 EU) con `fix-full-listing.ts`.
6. **Saneamiento de precio**: los 22 SKU con contradicción entre catálogo y `fixed_prices.csv`, 439 desviaciones de la regla de país, 16 precios absurdos (hasta 18.003,80 €). Todo cambio debe registrarse en `fixed_prices.csv` y publicarse (`price_overrides.py publish-fixed`).

### Estructural — para que no vuelva a pasar
7. **Tope a la cantidad publicada en FBM** (p. ej. 999) en el feed diario, en vez de replicar el stock del proveedor.
8. **Arreglar `backend/scripts/audit-active.ts`**: `--match` se aplica a `item-name` en la línea 75, no al SKU como documenta su cabecera. Además su lector CSV es `split(';')` sin soporte de comillas y pierde ~145 SKU. Un `listing:audit` fiable es la base de cualquier control recurrente.
9. **Completar el coste del proveedor**: 3.891 SKU (45 %) sin coste utilizable; 835 con coste 0,00 explícito. Sin coste no hay política de precio posible. Respaldo disponible: `getSellerboardCost` + `npm run build:costs-index`.
10. **Validar el mapeo SKU → Referencia.** La regla "prefijo numérico = Referencia" produce 975 uniones dudosas (nombres que no coinciden, márgenes absurdos). Hay que validarla por nombre antes de usarla para decidir precios.
11. **Publicar los SKU con stock que no están listados** (1.488 referencias): el proveedor tiene mercancía que nunca llega al escaparate.

---

## 5. Límites de estos datos

- **Coste:** 45 % del catálogo sin coste fiable; el análisis de margen cubre 4.390 SKU y usa un 15 % de comisión de referidos como estimación (el repo tiene el estimador real por Product Fees API, no usado aquí para mantener el análisis offline).
- **Competencia:** única muestra de 26 ASIN. Para decidir precios hace falta un `scan:other-sellers` completo.
- **Ventas:** el snapshot de pedidos 2026 cubre 2026-09-16 → 2026-11-17 y la ventana de 90 días otra fecha distinta; no son ventanas anidadas (122 SKU venden en 90d pero no aparecen en el fichero 2026). Totales: 341–344 unidades, 3.300–5.100 € según filtro de cancelados.
- **Stock del proveedor:** el recuento que ves (2.904) no se reproduce con ninguna consulta directa al feed (3.599 referencias con `Cantidad > 0`, 3.071 si se exige coste). Queda documentado en `01-inventario/resumen.md` §7 sin forzar que cuadre.

---

## 6. Entregables

| Carpeta | Contenido |
|---|---|
| `01-inventario/` | `inventario_minerales.csv` (7.969 × 20), `build_inventario.py`, `resumen.md`, `hallazgos.md` |
| `02-disponibilidad-ES/` | `audit-ES.csv` (salida en vivo sin editar), `analisis.py`, `resumen.md`, `hallazgos.md` |
| `03-disponibilidad-EU/` | `audit-DE/FR/IT.csv`, `analisis.py`, `resumen.md`, `hallazgos.md` |
| `04-precios/` | `precios_margenes.csv`, `analiza_precios.py`, `resumen.md`, `hallazgos.md` |

Todo reproducible: cada carpeta tiene su script y sus fuentes citadas.

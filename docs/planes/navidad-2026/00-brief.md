# Brief · Operación Navidad y Reyes 2026 (Amazon.es)

**Fecha de corte:** 2026-11-08 · **Objetivo:** identificar todo el catálogo ES relacionado con Navidad/Reyes y construir un plan de Amazon Ads hasta **2026-12-16** que maximice ventas sin romper los guardrails de rentabilidad.

> Documento compartido por los 5 agentes. Cualquier cifra debe citar fuente y fecha. Si un dato no existe: **"no disponible"**, nunca estimado en silencio.

---

## 1. Reglas no negociables (skill `craze-b2mp-ads-optimization` + `specs/advertising`)

1. **No inventar el estado actual de la cuenta.** Qué ASINs hay en cada ad group, qué negativas existen, presupuestos y estados reales solo se afirman con un **bulk file de Amazon Ads del día**. Sin bulk se escribe: *"no verificable con los datos disponibles"*. Los informes de 30 días sí sirven para histórico de rendimiento.
2. **Umbral de confianza:** con **< 8 clics agregados por keyword** no se crean exactas ni se suben pujas; solo se permite bajar un **-5 % plano**. Para crear/subir hacen falta ≥ 8 clics y, en harvest, ≥ 2 ventas en la query concreta.
3. **El ACoS se juzga a nivel de keyword agregada**, nunca de una query suelta.
4. **Fórmula de puja:** `nueva = CPC real × (ACoS objetivo / ACoS actual)`, redondeando a 0,01 €. **Tope ±25 % por ciclo** y, en subidas, **+20 % máximo** (spec §3.1). **Puja máxima 1,50 €** (spec §3.2).
5. **No negativizar** un search term idéntico al texto de la keyword que lo generó.
6. **Harvest:** ventas ≥ 2 y ≥ 8 clics. La negativa de aislamiento solo tiene sentido si origen y destino están en campañas/ad groups distintos.
7. **ACoS objetivo ES:** 22 % (límite 25 %). Break-even ACoS = `margen unitario antes de Ads / precio con IVA`.
8. **Ninguna escritura en Amazon** en esta fase. Todo el plan se entrega en pausa / para revisión.

---

## 2. Mapa de datos (rutas exactas)

Repo: `/Users/christianvidalwolf/orca/amazonapiseller`

| Fichero | Contenido | Notas |
|---|---|---|
| `/Users/christianvidalwolf/AMAZON AWS SP-API/ventas_2025.csv` | Pedidos **todo 2025**, ES/DE/FR/IT | 12.254 filas; `Amazon.es` 7.864; **dic-2025 = 1.015 pedidos ES**; delimitador `;`, UTF-8 BOM |
| `ventas_2026.csv` | Pedidos 2026-09-16 → 2026-11-08 | 1.779 filas; ES 1.173; delimitador `;` |
| `ventas_90d_2026-07-26_2026-10-25.csv` | Ventana 90 días | misma estructura |
| `catalogo_completo.csv` | Listing report ES | 31.604 filas; `item-name;item-description;seller-sku;asin1;price;quantity;status;fulfillment-channel`; Active 12.613 filas / 12.468 ASIN |
| `inventario_fba_con_stock.csv` | Stock FBA | `SKU;ASIN;FNSKU;Nombre;Total;Disponible;Reservado;En camino (Inbound);No disponible;...` |
| `inventario_fba.csv` | Stock FBA completo | misma estructura, 535 KB |
| `devoluciones_2026.csv` | Devoluciones | **TSV (tabulado)**: `return-date, order-id, sku, asin, quantity, reason, ...` |
| `otros_vendedores_ES_2026-11-05.csv` | Competencia ES | `ASIN;SKU;...;Mi precio;Otros vendedores;Buy Box;Precio más bajo tercero;...` |
| `/Users/christianvidalwolf/AMAZON AWS SP-API/informes-ads/2026-11-08.html` | Informe diario Ads | ACoS 30 d por país, acciones, beneficio por producto |
| `docs/planes/ads-plan-fba-sin-ads-ES-2026-11-01.md` | Plan anterior | convención de nombres `PF \| ES \| ...` |
| `specs/advertising/advertising.spec.md` | Guardrails del sistema | §3 y §9 |
| `~/.claude/skills/synced/*/craze-b2mp-ads-optimization/references/` | `protocolo_craze.md`, `lecciones_aprendidas.md`, `bulk_file_schema.md` | metodología obligatoria |

### Supabase (solo lectura)

Snapshots reales de la cuenta. Leer con este patrón (el `.env` tiene valores con espacios: **no usar `source`**):

```python
import json, urllib.request
env = {}
for line in open('.env', encoding='utf-8'):
    line = line.strip()
    if not line or line.startswith('#') or '=' not in line: continue
    k, v = line.split('=', 1); env[k.strip()] = v.strip().strip('"').strip("'")
URL = env['SUPABASE_URL'].rstrip('/'); KEY = env['SUPABASE_SERVICE_ROLE_KEY']

def snap(key):
    req = urllib.request.Request(
        f"{URL}/rest/v1/snapshots?key=eq.{key}&select=data,updated_at",
        headers={'apikey': KEY, 'Authorization': 'Bearer ' + KEY})
    r = json.load(urllib.request.urlopen(req))
    return r[0] if r else None
```

Claves útiles (perfil ES = `762549976728574`; DE/FR/IT = `1704713640776262`, `3545924684988336`, `621908700055600`):

- `advertising:campaigns` → campañas ES con `state`, `dailyBudget`, métricas 30 d.
- `advertising:profitability` → por SKU: `spend`, `acos`, `alpha`, `buyBox`, `woc`, `verdict`, `targetAcos`, `price`, `returnRate`, `flags`.
- `advertising:keywords:harvest` → propuestas de negativas/cosecha.
- `ads:report:campaigns:762549976728574` → informe SP campañas 30 d (`startDate`/`endDate` reales, `rows`).
- `ads:report:searchTerms:762549976728574` → search terms con `keyword`, `matchType`, `searchTerm`, `clicks`, `cost`, `sales7d`, `purchases7d`.
- `ads:report:advertisedProducts:762549976728574` → SKU/ASIN anunciados por `campaignId`/`adGroupId` (ventana de 30 d).
- `ads:report:placements:762549976728574` → rendimiento por placement.
- `ads:margins:762549976728574` → por SKU: `price`, `vatRate`, `feesTotal`, `landedCost` (margen = precio/(1+IVA) − fees − coste).
- `ads:context:762549976728574` → stock/BuyBox/WOC por SKU.
- `costs:products:0000` … `costs:products:0196` → costes Sellerboard por SKU (9% de cobertura puede faltar; decirlo).

---

## 3. Convenciones de salida

- Carpeta: `docs/planes/navidad-2026/`.
- CSV: UTF-8, separador `;`, cabecera en la primera fila, decimales con punto.
- Markdown: cifras con fuente (`ventas_2025.csv`, `ads:report:searchTerms`, etc.) y fecha del dato.
- Cada agente escribe **solo** sus ficheros (`01-…`, `02-…`, etc.) y devuelve un resumen de ≤ 400 palabras.

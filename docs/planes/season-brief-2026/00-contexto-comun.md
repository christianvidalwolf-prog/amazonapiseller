# Contexto común · Auditoría del "CRAZE Season Brief" de behyped (29-oct-2026)

Documento compartido por los 5 agentes analistas y el juez. Todo lo que escribas debe
poder defenderse con una fuente y una fecha. **Si no puedes verificarlo, se escribe
"no verificable con los datos disponibles"** — nunca se estima en silencio.

## 1. Qué se audita

- Informe original (PDF): `/Users/christianvidalwolf/Downloads/CRAZE_Season-Brief.pdf`
- Texto extraído (misma información, más fácil de citar):
  `docs/planes/season-brief-2026/brief-behyped-texto.txt`
- Autor: agencia "behyped" (Edis), fechado 29-oct-2026. Es un documento comercial:
  termina con "con acceso de lectura podemos empezar ya" y vende servicios.
- Estructura: página 1 = diagnóstico (demanda de Adventskalender, visibilidad,
  contenido Amazon, Google, tienda). Página 2 = 15 "quick wins" con esfuerzo/efecto.

## 2. Qué se te pide (idéntico para los 5 analistas)

1. **Verificar o refutar cada afirmación cuantitativa** del informe contra los datos
   reales de la cuenta CRAZE. Clasifica cada una: `CONFIRMADO` / `MATIZADO` /
   `FALSO` / `NO VERIFICABLE` / `FUERA DE ALCANCE` (producto que no vendemos, categoría
   distinta, etc.).
2. **Rebatir** donde el dato no se sostenga, con la cifra real y su fuente.
3. **Evaluar los 15 quick wins** uno a uno: ¿aplica a nuestra cuenta? ¿ya está hecho?
   ¿el esfuerzo/efecto que declara el informe es creíble? Prioridad real (1-15) según
   nuestros datos, no según la agencia.
4. **Decir qué falta** en el informe (lo que un proveedor externo sin acceso a la
   cuenta no puede ver y sí importa: stock FBA, Buy Box, devoluciones, ACoS/TACoS,
   inactivos, precios, competencia real, estacionalidad de nuestro catálogo).
5. **Veredicto**: ¿contratar/ceder acceso de lectura?, ¿qué 3 cosas haríamos primero?,
   ¿qué es humo?

## 3. Reglas no negociables

- **Read-only.** No escribas en Amazon, no lances scripts con `*_APPLY=1`, no toques
  Supabase. Solo lees ficheros y snapshots y creas **tu** fichero de salida.
- **No modifiques** ficheros existentes del repo ni el trabajo de otros agentes.
  Tu único write permitido es tu ruta de salida (§6).
- **No inventes el estado actual de la cuenta** (qué ASINs hay en un ad group, qué
  negativas existen, presupuestos, si una campaña está activa, si un A+ está
  publicado). Eso solo se afirma con bulk file del día o snapshot con fecha. Si no lo
  tienes: "no verificable".
- **Distingue siempre** "dato de la cuenta" de "opinión/benchmark de mercado". El
  informe mezcla ambas cosas sin separarlas; tú no.
- **Ojo con la ventana temporal.** `ventas_2026.csv` cubre solo 2026-09-16 → 2026-11-17
  (2 meses). No anualices sin decirlo. Para año completo usa
  `/Users/christianvidalwolf/AMAZON AWS SP-API/ventas_2025.csv`.
- Idioma: **español**. Formato: Markdown. Extensión objetivo 900–1.600 palabras.
  Tablas para los veredictos. Sin relleno.

## 4. Mapa de datos (rutas exactas)

Repo de la cuenta (CRAZE / Rocking Gifts / Vidal Regalos):
`/Users/christianvidalwolf/orca/amazonapiseller`

| Fichero | Contenido | Notas |
|---|---|---|
| `ventas_2026.csv` | pedidos 2026-09-16 → 2026-11-17 | `;`, UTF-8 BOM. ES/DE/FR/IT/BE/NL |
| `/Users/christianvidalwolf/AMAZON AWS SP-API/ventas_2025.csv` | pedidos todo 2025 | 12.254 filas, dic-2025 = 1.015 pedidos ES |
| `ventas_90d_2026-07-26_2026-10-25.csv` | ventana 90 días | misma estructura |
| `catalogo_completo.csv` | listing report **ES** | 31.604 filas, 12.613 Active |
| `de_all_listing_report.tsv` | listing report **DE** | TSV, 32.338 filas, 12.041 Active |
| `inventario_fba_con_stock.csv` | stock FBA | `SKU;ASIN;...;Total;Disponible;...` |
| `devoluciones_2026.csv` | devoluciones | **TSV** |
| `otros_vendedores_ES_2026-11-05.csv` | competencia ES / Buy Box | `ASIN;...;Mi precio;Buy Box;Precio más bajo tercero` |
| `fixed_prices.csv` | precios fijados por SKU+país | se aplica en el feed diario |
| `/Users/christianvidalwolf/AMAZON AWS SP-API/informes-ads/2026-11-08.html` | informe diario Ads | ACoS 30 d por país |
| `specs/advertising/advertising.spec.md` | guardrails Ads | §3 y §9 |
| `docs/planes/navidad-2026/00-brief.md` | plan Navidad interno ES | mapa de datos y reglas ya consensuadas |
| `~/.claude/skills/synced/*/craze-b2mp-ads-optimization/references/` | `protocolo_craze.md`, `lecciones_aprendidas.md` | metodología obligatoria de la cuenta |
| `/Users/christianvidalwolf/github/CrazeAnalytix` | app de analítica de la cuenta | `Ads Weekly.xlsx`, `BSR.xlsx`, `Buy_Box_tracker.xlsx`, `Business_Central_Items.xlsx`, `reports/` |
| `/Users/christianvidalwolf/A+/` | biblioteca real de A+ / Brand Story / vídeos | ver `AMAZON_A_PLUS_METODO_AUDITORIA.md`, `asins.txt`, carpetas por ASIN |

### Supabase (solo lectura) — snapshots reales de la cuenta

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

Claves: `advertising:campaigns`, `advertising:profitability`,
`advertising:keywords:harvest`, `ads:report:campaigns:762549976728574`,
`ads:report:searchTerms:762549976728574`, `ads:report:advertisedProducts:762549976728574`,
`ads:report:placements:762549976728574`, `ads:margins:762549976728574`,
`ads:context:762549976728574`. Perfiles: ES `762549976728574`, DE `1704713640776262`,
FR `3545924684988336`, IT `621908700055600`.

## 5. Puntos de partida ya verificados (por el coordinador, 2026-11-17)

Úsalos como hipótesis a confirmar o refutar — están medidos, pero vuelve a comprobar
lo que uses como prueba y cita el fichero.

1. **Catálogo**: el grueso es decoración/hogar y regalo (ROCKING GIFTS, Vidal Regalos,
   Mineral…). En `de_all_listing_report.tsv` hay **27 listings** con "kalender" y de
   ellos **8 son Adventskalender** de ROCKING GIFTS (cajas de madera para rellenar,
   árbol con cajones, fieltro), a **47–200 €**, y **los 8 están Inactive con stock 0**.
   No hay ni un calendario infantil de juguete tipo "Adventskalender Kinder".
2. **Ventas 2026 (16-sep → 17-nov, 2.234 pedidos, ~59.800 €)**: ES 59,7 % · DE 15,0 %
   (8.970 €) · FR 14,8 % · IT 9,0 % · BE 1,4 % · NL 0,1 %.
3. **Tickets**: 6 % de los pedidos por debajo de 5 €; 36 % entre 20 y 40 €; 15 % >40 €.
   El "1 de cada 3 artículos por debajo de 5 €" del informe no sale con nuestros datos.
4. **Cero ventas** de cualquier producto con "kalender"/"adventskalender" en el nombre
   en `ventas_2026.csv`.
5. **A+**: existe biblioteca real de módulos A+ y Brand Story en `/Users/christianvidalwolf/A+/`
   (incluidos `craze-adventskalender-*`, `craze-top-fashion-adventskalender-b0hkk1jlq5-*`).
   El "0 Premium A+ / 0 Brand Story" del informe es, como mínimo, discutible: hay que
   separar "construido" de "publicado", y "publicado" solo se prueba con la cuenta.

## 6. Salida

Escribe **solo** tu fichero, en la ruta que indique tu encargo:

`docs/planes/season-brief-2026/analisis-<tu-nombre>.md`

Estructura obligatoria:

```markdown
# Análisis · <agente>
## Veredicto en 5 líneas
## 1. Afirmaciones del informe: verificación
| # | Afirmación (cita literal corta) | Veredicto | Dato real | Fuente |
## 2. Los 15 quick wins, uno a uno
| # | Quick win | ¿Aplica? | ¿Ya hecho? | Esfuerzo real | Efecto real | Prioridad |
## 3. Lo que el informe no ve (y debería)
## 4. Errores de razonamiento / señales de venta
## 5. Qué haría yo primero (3 acciones, con cifra y fuente)
## 6. Fuentes consultadas (ruta + fecha)
```

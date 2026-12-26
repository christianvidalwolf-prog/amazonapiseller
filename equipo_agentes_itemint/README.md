# 10 agentes · Scraping de itemint.com y detección de solape de catálogo

Detecta qué productos de [itemint.com](https://www.itemint.com/) son los mismos que ya
vendemos en Amazon, con precio del proveedor y referencia para comparar.

## Resultado (07/12/2026)

| Métrica | Valor |
|---|---|
| Productos revisados en Item | **59.840** (sitemap completo) |
| Títulos de nuestro catálogo | 31.535 |
| Referencias de Item que coinciden | **255** |
| SKU nuestros implicados | **106** |
| SKU inactivos con producto vivo en Item | **41** |
| Pares Item ↔ SKU | 519 |

Informe: [`data/informe_itemint_20261207.md`](data/informe_itemint_20261207.md)
Datos: `data/coincidencias_itemint_20261207.csv` · `.xlsx` (3 hojas)

## Los 10 agentes

Cada agente es un **shard de 5.984 productos** con su propio contador y log; el
coordinador fusiona, deduplica y puntúa. No son 10 LLM navegando: son 10 workers
deterministas en paralelo, que es lo que permite repetir el resultado y auditar cada par.

| Agente | Shard | Productos | Función |
|---|---|---|---|
| 01 | 1–5.984 | 5.984 | productos + referencias |
| 02 | 5.985–11.968 | 5.984 | productos + referencias |
| 03 | 11.969–17.952 | 5.984 | productos + referencias |
| 04 | 17.953–23.936 | 5.984 | productos + referencias |
| 05 | 23.937–29.920 | 5.984 | productos + referencias |
| 06 | 29.921–35.904 | 5.984 | productos + referencias |
| 07 | 35.905–41.888 | 5.984 | productos + referencias |
| 08 | 41.889–47.872 | 5.984 | productos + referencias |
| 09 | 47.873–53.856 | 5.984 | productos + referencias |
| 10 | 53.857–59.840 | 5.984 | productos + referencias |
| — | verificador | 255 fichas | lee precio, stock y nombre exacto en itemint.com |

El reparto es por rango del sitemap, y la cosecha es desigual: el shard 7
(regalo/papelería/cocina) concentra el solape y el 3 (muebles grandes) casi ninguno.

## Cómo funciona

1. **Sitemap como fuente**: 8 sitemaps → 61.353 URLs → 59.840 fichas de producto.
   El slug ya contiene nombre y referencia (`...-azucarero-acrilico-8x8x8-pc-156708.html`),
   así que no hace falta descargar 60.000 páginas para saber qué vende Item.
2. **Tokens raros**: se indexan solo palabras que aparecen en <0,5 % de nuestro catálogo
   (`borosilicato`, `ikat`, `embolo`). Se exige compartir ≥3 y cubrir ≥55 % del nombre del
   proveedor, más medida o volumen coincidente. Esto elimina los falsos positivos por
   material o color ("cualquier cosa de cristal").
3. **Verificación selectiva**: solo las 255 fichas que pasan el filtro se visitan.
   60.000 peticiones serían abusivas y no aportan nada.
4. **Tres niveles**: A mismo producto · B muy probable · C misma familia con otra medida.

## Límite conocido

El emparejamiento es textual. Si el mismo artículo se describe con otro vocabulario
(nosotros «jarrón», ellos «florero»; nosotros «cerámica», ellos «gres») queda fuera.
Los 519 pares son de **alta precisión, no de cobertura completa**. La siguiente mejora
es comparar imágenes (Item publica la foto con la referencia en el nombre del fichero).

## Reproducir

```bash
cd equipo_agentes_itemint
python3 scraper/itemint_pipeline.py --workers 10      # ~70 s con verificación
python3 scraper/generate_report.py                    # informe + xlsx
```

Dependencias: `requests`, `rapidfuzz`, `openpyxl`.

## Notas de uso responsable

- `robots.txt` de itemint.com permite el rastreo general (`User-agent: * / Allow: /`) pero
  bloquea crawlers de entrenamiento de IA. Aquí se usa para **referencia puntual** de
  precios de un proveedor, con 10 workers, una sola pasada y sin redistribuir el catálogo.
- El precio de Item es precio profesional sin IVA; nuestro `price` es PVP de listing.
  La comparación es de múltiplo bruto, no de margen (falta coste logístico y comisión Amazon).

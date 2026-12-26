# Resumen — disponibilidad real en Amazon.es (proveedor Minerales / Vives Cortada)

Fuente: `audit-ES.csv` (salida sin editar de `scripts/audit-active.ts`, solo lectura) · `catalogo_completo.csv` · `inventario_fba.csv`. Proveedor: SKU con sufijo `VC/VCI/VCT/VCFBA/VCIFBA/RGVC/RGVCFBA`. Fecha del análisis: reproducible con `python3 analisis.py`.

> Convenciones: **Comprable** = Amazon `summary.status` contiene `BUYABLE`. **NO DEVUELTO** = `searchListingsItems` no devuelve el SKU (Amazon ya no lo conoce). **Catálogo** = `status` en `catalogo_completo.csv`. **FBA** = `inventario_fba.csv`. **Stock FBA** = `Disponible` (fulfillable) > 0. **Cantidad FBM** = `quantity` > 0 en canal no-FBA. Canal `AMAZON_EU` = FBA; `DEFAULT` = FBM.

### Metodología — bug de `--match` en `audit-active.ts` y universo real auditado

- **Bug verificado (`backend/scripts/audit-active.ts` línea 75):** `--match` se aplica al campo **`item-name`**, NO al `seller-sku`. Con `--match="(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$"` sólo se auditarían ~97 fichas cuyo **título** acaba en VC/VCT/etc., no los 7.969 SKU del proveedor. El lector CSV del script es `split(";")` sin comillas + `split(/\r?\n/)`, y el `catalogo_completo.csv` original tiene campos citados con `;`/`"`, por lo que un filtrado ingenuo pierde ~145 SKU Minerales.
- **Auditoría lanzada UNA sola vez, solo lectura, sobre el universo exacto:** copia filtrada del catálogo en `.audit-input/catalogo_completo.csv`, SKU seleccionados por el sufijo regex del proveedor con parseo CSV correcto, cwd=`.audit-input`, `--status=all`, **sin `--match`**, `DOTENV_CONFIG_PATH=<backend>/.env`, `--out=audit-ES.csv`. Universo real auditado: **7.969 SKU** (`Active` 1.903 + `Inactive` 6.054 + `Incomplete` 12); la propia herramienta confirma `7969 SKU · 399 llamadas`. `audit-ES.csv` es salida **sin editar**. No se ha repetido la auditoría ni modificado ningún fichero del repo.

## 1. Embudo de comprabilidad

| Paso | SKU | % del universo |
|---|---|---|
| SKU en universo auditado (CSV) | 7969 | 100% |
| SKU devueltos por la API de Amazon | 7889 | 99.0% |
| `NO DEVUELTO` (Amazon no conoce el SKU) | 80 | 1.0% |
| Comprables (BUYABLE) | 1818 | 22.8% |
| No comprables | 6151 | 77.2% |

- **% comprables ES** = 22.8% del total auditado (1818/7969); 23.0% de los 7889 devueltos por la API (criterio de la propia herramienta).
- No comprables = 6151; `NO DEVUELTO` = 80.

### Embudo por estado de catálogo

| Estado catálogo | Auditados | Comprables | No comprables | % comprables |
|---|---|---|---|---|
| Inactive | 6054 | 251 | 5803 | 4.1% |
| Active | 1903 | 1567 | 336 | 82.3% |
| Incomplete | 12 | 0 | 12 | 0.0% |

## 2. Errores por código (severity=ERROR) — top 15

SKU con al menos un error: 2462. Códigos distintos: 61. Un SKU puede tener varios códigos; el conteo es por aparición. Ejemplo = un SKU con ese código.

| Código | Conteo | SKU ejemplo |
|---|---|---|
| 100588 | 608 | 1162VCFBA |
| 100581 | 425 | 1239VCI |
| 18644 | 382 | 1261VC |
| 13013 | 273 | 3360VC |
| 100390 | 237 | 16159VCI |
| 18027 | 204 | 3103VC |
| 20000 | 180 | 13035VCT |
| 19098 | 153 | 1697VCFBA |
| 8541 | 139 | 1102VC |
| 300060 | 113 | 10165VC |
| 100473 | 78 | 12969VC |
| 99022 | 76 | 1007VC |
| 18320 | 76 | 4696VCI |
| 101077 | 68 | 14807VCI |
| 5995 | 50 | 1103VC |

Avisos (severity=WARNING) distintos: 16; top 10: 18448=546, 100622=290, 100526=279, 100527=246, 100477=231, 100623=173, 100528=150, 100594=60, 18367=32, 8115=14.

## 3. No comprables por causa (cruce con catálogo + stock FBA)

Regla mutuamente excluyente (prioridad c-desconocido → b-error → a-sin-stock → c-sin-oferta):

- **(a) sin stock**: no comprable, sin issue ERROR, sin stock FBA disponible ni cantidad FBM > 0.
- **(b) error de contenido/precio/otro**: no comprable con ≥1 issue severity=ERROR (`Errores` no vacío).
- **(c) sin oferta/desconocido**: `NO DEVUELTO`, SKU desconocido, o no comprable sin error pero sin oferta activa (p. ej. DISCOVERABLE).

| Causa | No comprables | % no comprables |
|---|---|---|
| (a) sin stock | 3633 | 59.1% |
| (b) error contenido/precio/otro | 2155 | 35.0% |
| (c) sin oferta/desconocido | 363 | 5.9% |

Cruce de stock sobre no comprables (no excluyente): con stock=544, sin stock=5607; con FBA disponible=5; con FBM>0=539.

### No comprables por causa × estado de catálogo

| Estado catálogo | No comprables | (a) sin stock | (b) error | (c) sin oferta/desconocido |
|---|---|---|---|---|
| Active | 336 | 10 | 62 | 264 |
| Inactive | 5803 | 3613 | 2091 | 99 |
| Incomplete | 12 | 10 | 2 | 0 |

## 4. Reactivables con stock — SKU `Inactive` en catálogo con stock FBA o FBM > 0

SKU `Inactive` auditados: 6054. Con stock FBA o FBM > 0: **242** (FBA disponible=18; FBM cantidad>0=224). De éstos, no comprables hoy: 219. Total reactivables con stock listado = 242.

### Top 25 por unidades (unidades = FBA disponible + cantidad FBM)

| SKU | ASIN | Unidades | FBA disp. | FBM qty | Canal | Comprable | Estado Amazon | Errores | Título |
|---|---|---|---|---|---|---|---|---|---|
| 10343VCT | B0CV4FW16Q | 45644 | 0 | 45644 | DEFAULT | NO | DISCOVERABLE | 18701 18555 | ROCKING GIFTS Fluorita Arco Iris en Bruto Grande 25-35kg - C… |
| 9599VCI | B0GM8955LC | 26789 | 0 | 26789 | DEFAULT | NO | DISCOVERABLE | 8541 990003 100632 | ROCKING GIFTS Puntas Pulidas De Fluorita Arco Iris Mineral N… |
| 9230VCT | B0CV4FDWFZ | 20200 | 0 | 20200 | DEFAULT | NO | DISCOVERABLE | 300060 100390 | ROCKING GIFTS Pulsera de Malaquita Natural - Accesorio Elega… |
| 11625VC | B0CL3BTFHX | 6895 | 0 | 6895 | DEFAULT | NO | DISCOVERABLE | 19058 | ROCKING GIFTS Salvia Blanca con Sinuata Amarilla: Planta de … |
| 2190VCI | B0GM8CR39H | 5820 | 0 | 5820 | DEFAULT | NO | DISCOVERABLE | 990003 8541 100632 100893 | ROCKING GIFTS Shungit Cristalizado Calidad Extra Mineral 0.5… |
| 1178VCI | B0GM8CZ57G | 5360 | 0 | 5360 | DEFAULT | NO | DISCOVERABLE | 8541 990003 100632 | ROCKING GIFTS Rodado Plano Jaspe Rojo Piedra Natural 3.5-5cm… |
| 15904VCI | B0GM872WVY | 1593 | 0 | 1593 | DEFAULT | Sí | BUYABLE DISCOVERABLE | — | ROCKING GIFTS Rodados Naturales De Ámbar 1-3cm Pequeños Extr… |
| 5408VC | B088HK6HGM | 953 | 0 | 953 | DEFAULT | NO | DISCOVERABLE | 100390 | Pendientes de Turmalina en Bruto - Baño de Plata Minerales y… |
| 4535VCI | B0DFZV2M85 | 911 | 0 | 911 | DEFAULT | NO | (sin estado) | 100390 | ROCKING GIFTS Pulsera de Obsidiana Dorada 4mm, Pulsera Energ… |
| 6015VCI | B0DFZRKQ3V | 576 | 0 | 576 | DEFAULT | NO | (sin estado) | 100390 | ROCKING GIFTS Pendientes Punta de Cuarzo Cadena en Baño de P… |
| 1133VC | B010TMJ9N2 | 567 | 0 | 567 | DEFAULT | NO | DISCOVERABLE | 8541 100390 | Colgante Drusa de Amatista Pequeña con Baño de Plata Mineral… |
| 6016VCI | B0DFZQ2LR8 | 440 | 0 | 440 | DEFAULT | NO | (sin estado) | 100390 | ROCKING GIFTS Pendientes de Turmalina en Bruto Baño de Plata… |
| 6017VCI | B0DFZMXNMB | 406 | 0 | 406 | DEFAULT | NO | (sin estado) | 100390 | ROCKING GIFTS Pendientes de Amatista con Cadena: Elegancia y… |
| 6467VCT | B0CV4DQYLN | 384 | 0 | 384 | DEFAULT | Sí | DISCOVERABLE BUYABLE | — | Pulsera de Esmeralda Extra 8mm - Pulsera Energética de Piedr… |
| 12975VCT | B0CV4FFKCQ | 349 | 0 | 349 | DEFAULT | NO | DISCOVERABLE | 100390 300060 | ROCKING GIFTS Anillo de Citrino con Elegante Acabado en Plat… |
| 3792VCT | B0CV4FC53Y | 334 | 0 | 334 | DEFAULT | NO | DISCOVERABLE | 100390 | ROCKING GIFTS Pulsera de Cornalina 6MM - Pulsera de Energía … |
| 12974VCT | B0CV4DZJP2 | 308 | 0 | 308 | DEFAULT | NO | DISCOVERABLE | 100390 | ROCKING GIFTS Anillo de Turmalina Negra: Elegancia y Estilo … |
| 6018VCI | B0DFZT5BF9 | 289 | 0 | 289 | DEFAULT | NO | (sin estado) | 100390 | ROCKING GIFTS Pendientes Punta de Citrino Calentado en Baño … |
| 12963VCT | B0CV4G9GTM | 283 | 0 | 283 | DEFAULT | NO | DISCOVERABLE | 100390 | ROCKING GIFTS Anillo de Agata Lila Teñida - Elegante y Único |
| 12965VCT | B0CV44MKX7 | 273 | 0 | 273 | DEFAULT | NO | (sin estado) | 100390 | Anillo de Ágata Marrón Teñida en Baño de Plata - Piedra Natu… |
| 3771VCI | B0DFZWCKH1 | 269 | 0 | 269 | DEFAULT | NO | DISCOVERABLE | 100390 | ROCKING GIFTS Pendientes de Bronce - 4 cm: diseño Elegante, … |
| 6069VCT | B0CV4GPH3G | 259 | 0 | 259 | DEFAULT | NO | DISCOVERABLE | 100390 | ROCKING GIFTS Anillo de Amatista con Deslumbrante Drusa - El… |
| 8900VCT | B0CV4GZTPC | 259 | 0 | 259 | DEFAULT | NO | DISCOVERABLE | 100390 | ROCKING GIFTS Collar de piedras preciosas naturales - Elegan… |
| 7648VCT | B0CV4GCXVM | 245 | 0 | 245 | DEFAULT | NO | DISCOVERABLE | 100390 | ROCKING GIFTS Anillo de Bronce con Mineral Exclusivo para un… |
| 3753VCT | B0CV4GY9F6 | 240 | 0 | 240 | DEFAULT | NO | DISCOVERABLE | 300060 100390 | ROCKING GIFTS Anillo de Bronce con Diseño de Hoja - Elegante… |


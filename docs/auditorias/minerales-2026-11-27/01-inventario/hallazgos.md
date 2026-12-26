# Hallazgos — por qué no se vende el catálogo Minerales (Vives Cortada), Amazon ES

Auditoría 2026-11-27, solo lectura. Universo **Minerales** = `seller-sku` de `catalogo_completo.csv`
(catálogo Amazon ES, `;`, BOM UTF-8, **31.604 filas**) que casa `(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$`.
**7.969 SKU**. Tabla por SKU: `inventario_minerales.csv` (generada por `build_inventario.py`). Toda cifra es
reproducible con el fichero + cálculo citado. Ventas excluyen líneas canceladas (`order-status`/`item-status`
=='Cancelled'), suman `quantity`, ingreso = suma de `item-price` (**total de línea**, sin impuestos, sin aplicar
`item-promotion-discount`, que está siempre vacío/0), cuentan **todos** los `sales-channel`. Canal FBA en esta
cuenta = `AMAZON_EU` (no `AMAZON`); FBM = `DEFAULT`.

---

## Causas principales (5)

### 1. Alta masiva de cola larga: 7.969 SKU, solo 1.903 vendibles, y una conversión mínima
- **7.969 SKU Minerales** (7,969/31.604 = **25,2 %** del catálogo ES); `catalogo_completo.csv`, regex de sufijo.
  Sufijos: `VC` 4.736 · `VCI` 1.761 · `VCT` 1.131 · `VCFBA` 255 · `RGVC` 63 · `VCIFBA` 11 · `RGVCFBA` 12.
- `estado_catalogo`: **`Active` 1.903** (23,9 %) · **`Inactive` 6.054** (76,0 %) · **`Incomplete` 12** (0,2 %).
- Ventas Minerales 2026 (excl. canceladas, todos los marketplaces): **341 uds**, **5.133,88 €**; SKU con ≥1 venta
  **173/7.969 (2,2 %)**; dentro del embudo vendible (Active+stock+proveedor) **104/1.604 (6,5 %)**.
- **Causa probable:** se han dado de alta miles de referencias (la mayoría terminan `Inactive`), pero la demanda
  se concentra en una fracción mínima; la cantidad de SKU no implica ventas.
- Fuente: `inventario_minerales.csv` cols `estado_catalogo`,`activo`,`ventas2026_uds`,`ventas2026_ingresos`; `resumen.md` §1-2.

### 2. Cantidad publicada en Amazon (FBM) = stock del proveedor replicado (no es stock inmovilizado propio)
- **Cantidad publicada en Amazon (FBM) = stock del proveedor replicado**: Σ `qty_fbm` (`quantity` publicada en Amazon
  **FBM**, canal `DEFAULT`, **sin tope**; **no es inventario propio ni stock parado**) **29.539.303** + FBA
  `fba_disponible` **160** = Σ(`qty_fbm`+`fba_disponible`) **29.539.463** en Minerales; frente a **341 uds vendidas
  2026** = **0,0 %**. (`qty_fbm`=`quantity` del catálogo en `DEFAULT`; `fba_disponible`=`inventario_fba.csv`.`Disponible`.)
  La cifra es `Σ quantity` que publicamos, **no stock propio medido**.
- FBM `Active`: **1.847 SKU** con `qty_fbm`>0, Σ **29.401.261 uds**, **mediana 190 uds/SKU**; máximo **4.913.232** (`11940VC`; ver §8 `Calidad de la cantidad publicada`).
- SKU `Inactive` **con stock: 242**, **138.098 uds paradas** (138.042 FBM + 56 FBA); no cuentan como vendibles.
  Top `Inactive` con stock por unidades (`resumen.md` §3, top 20 completo): `10343VCT` **45.644** · `9599VCI`
  **26.789** · `9230VCT` **20.200** · `11625VC` **6.895** · `2190VCI` **5.820** · `1178VCI` **5.360** · `15904VCI`
  **1.593** · `5408VC` **953** · `4535VCI` **911** · `6015VCI` **576** …
- `Inactive` sin `tiene_stock` pero con `fba_en_camino`>0: **12 SKU, 44 uds en camino**. `Inactive` sin stock pero
  proveedor disponible: **651 SKU**; `Inactive` con stock y proveedor disponible: **148 SKU**.
- **Riesgo real de publicar stock ajeno como propio, sin tope:** no es medida de disponibilidad.
  (a) **Elimina cualquier señal de escasez**; (b) **arriesga cancelaciones si el proveedor no sirve** (`Cantidad`==0,
  no match, `disponible_proveedor`==false; §5/`resumen.md` §7); (c) **hace que `tiene_stock` sea siempre verdadero y
  por tanto inútil como medida de disponibilidad**. **La disponibilidad real la mide la auditoría en vivo
  (22,8 % comprable), no esta columna.** `quantity` del catálogo no está reconciliado con stock real del proveedor ni con venta.
  Unidades **paradas** en SKU `Inactive`: ver arriba.
- Fuente: `inventario_minerales.csv`, `inventario_fba.csv`, `resumen.md` §2-3.

### 3. Catálogo vendible que no convierte (y catálogo muerto)
- Embudo `Active` **1.903 → +stock 1.887 (99,2 %) → +proveedor `Cantidad`>0 1.604 (85,0 %) → +venta 2026 104
  (6,5 %) → +venta 90d 86 (82,7 % de la etapa; **1,1 % del total**)**. `resumen.md` §1.
- De los **1.604 Active+stock+proveedor**, **1.500 (93,5 %) no tienen ninguna venta 2026**.
- `Active` **sin stock en ningún sitio (`tiene_stock`==false): 16** (0,8 %); estado más estricto
  (`qty_fbm`==0∧`fba_disponible`==0∧`fba_total`==0∧`fba_en_camino`==0): **13**; de esos, **3** con `fba_en_camino`>0;
  **10** con `disponible_proveedor`==true (recuperables reabasteciendo); solo **1** había vendido en 2026.
- **Active+stock pero proveedor NO disponible: 283** (proveedor `Cantidad`==0: **280** · sin match proveedor: **2** ·
  `Cantidad` negativa: **1**): hay stock en Amazon pero sin reposición del proveedor.
- **Causa probable:** estar listado y tener stock no es tener demanda; mucho stock sin movimiento; huecos de
  reposición en el proveedor; poco `Active` sin stock (no es el problema principal).
- Fuente: `inventario_minerales.csv` (`tiene_stock`,`disponible_proveedor`,`ventas*`), `resumen.md` §1,§4.

### 4. Fragmentación de SKU y multi-canal (mismo producto repartido)
- Sufijos Minerales `VC/VCI/VCT` (FBM) + `VCFBA/VCIFBA/RGVCFBA` (FBA) + `RGVC/RGVCFBA`; SKU FBA-suffixed
  (`VCFBA|VCIFBA|RGVCFBA`, **278**) pero canal `AMAZON_EU` solo **224**: **54** FBA-suffixed están en canal `DEFAULT`
  (**51 `VCFBA` + 3 `RGVCFBA`**, sin `VCIFBA`).
- Misma `Referencia` del proveedor ↔ varios SKU: **4.676 referencias distintas** casadas → **5.198 SKU** Minerales
  con match. Canal `AMAZON_EU` (FBA): **224 SKU** (2,8 %); `Active` FBA **56**; `Active`+stock FBA **40**; pool FBA
  **160 uds**; SKU vendidos 2026 en canal FBA **66**. FBM `DEFAULT` **7.745 SKU**.
- Ventas 2026 Minerales por marketplace (excl. canceladas): `Amazon.es` **226 uds/127 SKU**, `Amazon.de` **45/30**,
  `Amazon.it` **31/25**, `Amazon.fr` **26/19**, `Amazon.com.be` **13/4**; ventana 90d: `Amazon.es` **447/203**,
  `Amazon.de` **72/44**, `Amazon.it` **54/38**, `Amazon.fr` **56/37**, `Amazon.com.be` **13/4**, `Amazon.nl` **1/1**.
  `ventas*_uds` del CSV cuentan **todos** los marketplaces; contando solo `Amazon.es` los SKU vendidos bajarían.
- **Causa probable:** la misma referencia se reparte en varios SKU/listados (FBM/FBA, variantes, `RG`) y el
  sell-through se diluye; el stock FBA pan-EU es pequeño; ventas también ocurren fuera de ES.
- Fuente: `catalogo_completo.csv`, `inventario_minerales.csv`, `ventas_2026.csv`, `ventas_90d_*.csv`, `resumen.md` §2.
- Cruce con `fba_sin_ventas_90d.csv` (provisto): 112 filas; Minerales **25** (15 `A_sin_ventas_vendible`, 9
  `B_sin_stock_vendible`, 1 `C_sku_parado_asin_vende`); usa ventas a nivel **ASIN** (`Uds_ASIN_90d`, `SKU_que_vende_el_ASIN`),
  no SKU; incluye `Inactive` y SKU no listados; **11** solapan con mi conjunto `AMAZON_EU`+`Active`+`fba_disponible`>0+
  `ventas90d_uds`==0. (Por eso 25 ≠ 11; semánticas distintas.)

### 5. FBA sin empuje comercial (sin Ads)
- FBA pool pequeño (`AMAZON_EU` **224 SKU**, **160 uds** disponibles, **40 Active+stock**) y muchos SKU FBA con
  stock sin venta 90d (**11** en mi cálculo SKU-level; ver solapamiento arriba).
- Auditoría previa `backend/data/audit-fba-no-ads/informe.md` (2026-11-01, ventana 2026-09-30→2026-10-29, 4 mercados
  ES/DE/FR/IT; pool EU idéntico, **no sumar** entre mercados): **201 ASIN FBA con stock**; **128 sin campaña Ads
  activa en ES**; **178 sin campaña activa en ≥1 mercado**; **98 sin campaña en ninguno**; **560 ASIN-mercado sin
  campaña**; **1.658 uds FBA paradas** (suma de 4 mercados sobre el mismo pool; no físicas reales). Entre ellos
  SKUs Minerales (`*VCFBA/*VCIFBA/*RGVCFBA`).
- **Causa probable:** stock FBA presente pero sin publicidad/discoverabilidad; sin campañas activas no hay tráfico;
  además unidades FBA en SKU `Inactive`.
- Fuente: `inventario_minerales.csv`, `fba_sin_ventas_90d.csv`, `backend/data/audit-fba-no-ads/informe.md`.

---

## Cifras adicionales con impacto

- **Concentración extrema (Pareto):** 341 uds 2026; top1 SKU **11** (`12890VCFBA`); top5 **46**; top20 **117**
  (34,3 %); **80 % de las unidades en 105 SKU**; mediana **0 uds/SKU `Active`** (n=1.903); mediana **1** entre los
  vendidos (n=173); solo **2 SKU con ≥10 uds** (`12890VCFBA`=11, `7490VCFBA`=10). `resumen.md` §6.
- **Cobertura de datos del proveedor:** SKU sin Referencia en `minerales_stock_20261127.csv` (9.000 registros):
  **2.771/7.969 (34,8 %)** — pero **2.766 son `Inactive`**; entre `Active` solo **3/1.903**; `Incomplete` **2**;
  match por `Referencia`==prefijo numérico `^\d+`, normalizando ceros. Feed completo: **94 sin Referencia**, **8 no
  numéricas** (`NO BORRAR`,`Maria`,`GEN_J`,`GEN_M`,`test`,…), **1 Referencia duplicada**. `resumen.md` §5.
- **Coste no informado:** `Precio (imp. excl.)`==0.00 ⇒ coste no informado: **798 SKU** / **754 referencias**
  (Minerales); **436 Active**; **382 Active+stock+proveedor** sin coste ⇒ **no se puede calcular margen** en ~24 %
  del vendible. Feed completo: **1.036 con coste 0,00**. `coste_proveedor_eur` vacío (sin match): **2.771**.
- **Stock del proveedor:** `Cantidad`==0 (agotado): **2.775 SKU** / **2.555 refs**; `Cantidad` negativa: **9 SKU**
  (feed: 13); `disponible_proveedor`==true (`Cantidad`>0): **2.414 SKU** (Active **1.614**; `Active`+stock+proveedor
  **1.604**). `resumen.md` §5.
- **Producto sin precio:** SKU sin `precio_es`: **13** (ninguno `Active`; son `Inactive`/`Incomplete`). `precio_fijo_es`
  (`fixed_prices.csv` pais=='ES'): **23 SKU** (24ª fila Minerales-ES `880VCIFBA` no está en el catálogo ES).
- **Cancelaciones:** `ventas_2026.csv` **2.254** líneas, **151 canceladas excluidas**; ventana 90d **3.162** líneas,
  **195 excluidas**. **`item-promotion-discount` siempre vacío/0** ⇒ sin efecto en ingreso. **`item-price` = total de
  línea** (unit×qty; verificado con `price` del catálogo), sin `item-tax`/`shipping`. `order-status` `Pending`/`Shipped`
  cuentan; Minerales 2026 = **328 uds Shipped + 13 Pending**; ventana 90d = **628 + 15**. `resumen.md` cabecera.
- **Ventana de ventas no es "todo 2026" en este snapshot:** `ventas_2026.csv` cubre **2026-09-16→2026-11-17**;
  ventana 90d **2026-07-26→2026-10-25**; no son anidadas: **122 SKU** Minerales venden en 90d pero no en
  `ventas_2026.csv`, **29** al revés (todas las fechas son 2026). `ventas2026_uds` usa `ventas_2026.csv`;
  `ventas90d_uds` usa la ventana 90d; embudo encadenado usa ambas por separado. `resumen.md` §1 notas.
- **Catálogo `Incomplete`:** **12 SKU**, sin stock, sin ventas, (2 sin match proveedor). No cuentan como `Active`.
- **`Active` sin stock reabastecible:** **10 SKU** `Active` sin `tiene_stock` con `disponible_proveedor`==true;
  **651 `Inactive` sin stock con proveedor disponible**; **148 `Inactive` con stock y proveedor disponible**.

---

## Método / reproducibilidad

```bash
python3 docs/auditorias/minerales-2026-11-27/01-inventario/build_inventario.py
```
Regenera `inventario_minerales.csv` (7.969 filas + cabecera, BOM UTF-8, `;`) y `resumen.md`. Constantes de ruta y
reglas en la cabecera del script. Ficheros de entrada intactos; sin red; sin `APPLY=1`; sin commits. Lectura
`utf-8-sig` (BOM) + `;` (TSV para `de_all_listing_report.tsv`, no usado aquí). `hallazgos.md` es interpretación
manual sobre las cifras reproducibles de `resumen.md`/`inventario_minerales.csv`.

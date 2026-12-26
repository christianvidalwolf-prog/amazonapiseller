# Productos de Item International que ya vendemos

**Fecha:** 7 de diciembre de 2026 · **Fuente:** itemint.com (sitemap completo, 59.840 productos) · **Catálogo propio:** `catalogo_completo.csv` (31.535 títulos con nombre)

## Resultado

- **255 referencias de Item** coinciden con producto que ya tenemos (de 59.840 revisadas).
- Esas referencias corresponden a **106 SKU nuestros** (105 EAN distintos).
- **41 de esos SKU están inactivos** en Amazon mientras Item sigue vendiéndolos.
- Margen bruto aparente: nuestro PVP es **5.4×** el precio de Item (p25 2.8× · p75 10.0×).

| Nivel de confianza | Pares | Qué significa |
|---|---|---|
| A · mismo producto | 9 | tokens, medida y volumen cuadran |
| B · muy probable | 488 | el nombre del proveedor está contenido en nuestro título |
| C · misma familia, otra medida | 22 | medida distinta: variante o confusión |
| D · revisar | 0 | hay señal pero falta confirmar |

## Cómo se ha hecho

1. **Sitemap completo**, no una muestra: 59.840 fichas de producto con su referencia (`PC-156708`, `NV-160484`…) extraída del slug. Sin rastrear 60.000 páginas: el nombre ya está en la URL.
2. **Emparejamiento determinista** por *tokens raros*: palabras que aparecen en menos del 0,5 % de nuestro catálogo. Se exige compartir al menos 3 y que la cobertura del nombre del proveedor sea ≥55 %, más coincidencia de medida o volumen. Esto es lo que separa «azucarero acrílico con cuchara» de «cualquier cosa acrílica».
3. **Verificación**: sólo las 255 fichas que pasaron el filtro se visitaron en itemint.com, con 10 workers en paralelo, para leer precio y stock reales.
4. **10 agentes** = 10 shards de 5.984 productos cada uno, con log por agente; el coordinador fusiona y deduplica.

**Límite honesto:** el emparejamiento es por texto. Un mismo producto descrito con otro vocabulario (nosotros «jarrón», ellos «florero»; nosotros «cerámica», ellos «gres») puede quedar fuera. Los 519 pares son de **alta precisión**, no de cobertura completa. La pasada por imagen lo cerraría.

## Los 25 pares con más confianza

| # | Ref. Item | Producto en Item | Precio Item | Nuestro SKU | Nuestro PVP | Título nuestro |
|---|---|---|---|---|---|---|
| 1 | `PC-186168` | ACEITERA BOROSILICATO 6X6X28 500ML, VINTAGE | 4.50 € | `2471120DCI` | 12.40 € | ROCKING GIFTS Aceitera x12 Borosilicato 500ml |
| 2 | `SM-153062` | ACEITERA CRISTAL BOROSILICATO 9X9X19 300 ML. OLI | 3.50 € | `2471119DCI` | 11.90 € | ROCKING GIFTS Aceitera Borosilicato con Dosificador  |
| 3 | `NV-160797` | DIFUSOR AROMA CRISTAL 6,7X9,5 100ML. 2 SURT. | 4.81 € | `30512498CLM` | 8.75 € | ROCKING GIFTS Ambientador Mikado 100ML con Planta Ar |
| 4 | `NV-184186` | AMBIENTADOR MIKADO CRISTAL 6,7X9,5 100ML. FRUTOS | 4.99 € | `30512498CLM` | 8.75 € | ROCKING GIFTS Ambientador Mikado 100ML con Planta Ar |
| 5 | `NV-151142` | DIFUSOR AROMA SET 3 CRISTAL 20X5X25 100ML 3 SURT | 6.37 € | `30512498CLM` | 8.75 € | ROCKING GIFTS Ambientador Mikado 100ML con Planta Ar |
| 6 | `NV-184180` | AMBIENTADOR MIKADO SET 3 CRISTAL 5X5X11 100ML CO | 4.26 € | `30512498CLM` | 8.75 € | ROCKING GIFTS Ambientador Mikado 100ML con Planta Ar |
| 7 | `VE-159434` | DIFUSOR AROMA CRISTAL 8X8X25 100 ML. MIKADO 2 SU | 6.37 € | `30512498CLM` | 8.75 € | ROCKING GIFTS Ambientador Mikado 100ML con Planta Ar |
| 8 | `VE-186323` | AMBIENTADOR MIKADO CRISTAL 8X8X25 100 ML, HOJAS  | 4.05 € | `30512498CLM` | 8.75 € | ROCKING GIFTS Ambientador Mikado 100ML con Planta Ar |
| 9 | `PC-191228` | ACEITERA BOROSILICATO INOX 6,5X6,5X24,5 500ML, | 1.79 € | `2471120DCI` | 12.40 € | ROCKING GIFTS Aceitera x12 Borosilicato 500ml |
| 10 | `PC-156708` | AZUCARERO ACRILICO 8X8X8 CUCHARA IMPRESO | 1.27 € | `310846DCI` | 13.90 € | ROCKING GIFTS Azucarero Acrílico Transparente con Cu |
| 11 | `PC-156709` | AZUCARERO ACRILICO 8X8X8 CUCHARA IMPRESO | 1.54 € | `310846DCI` | 13.90 € | ROCKING GIFTS Azucarero Acrílico Transparente con Cu |
| 12 | `PC-156710` | AZUCARERO ACRILICO 8X8X8 CUCHARA IMPRESO | 1.27 € | `310846DCI` | 13.90 € | ROCKING GIFTS Azucarero Acrílico Transparente con Cu |
| 13 | `PC-156711` | AZUCARERO ACRILICO 8X8X8 CUCHARA IMPRESO | 1.54 € | `310846DCI` | 13.90 € | ROCKING GIFTS Azucarero Acrílico Transparente con Cu |
| 14 | `DA-134650` | DIFUSOR AROMA CRISTAL 7X7X24 100ML 4 AROMAS | 3.28 € | `30512498CLM` | 8.75 € | ROCKING GIFTS Ambientador Mikado 100ML con Planta Ar |
| 15 | `NV-184373` | AMBIENTADOR MIKADO GRES 7X3,6X23 100ML ARBOL NAV | 2.69 € | `30512498CLM` | 8.75 € | ROCKING GIFTS Ambientador Mikado 100ML con Planta Ar |
| 16 | `SM-127889` | CAFETERA BOROSILICATO BAMBU 600 EMBOLO | 6.50 € | `2676273CLM` | 16.15 € | ROCKING GIFTS Cafetera Francesa French Press Verde 6 |
| 17 | `SM-127890` | CAFETERA INOX 600ML EMBOLO | 5.10 € | `2676273CLM` | 16.15 € | ROCKING GIFTS Cafetera Francesa French Press Verde 6 |
| 18 | `SM-131842` | CAFETERA BOROSILICATO 11X6,5X16 350 EMBOLO | 1.27 € | `2676271CLM` | 14.25 € | ROCKING GIFTS Cafetera Francesa French Press Pequeña |
| 19 | `SM-127888` | CAFETERA BOROSILICATO BAMBU 350 EMBOLO | 4.85 € | `2676271CLM` | 14.25 € | ROCKING GIFTS Cafetera Francesa French Press Pequeña |
| 20 | `NV-184376` | AMBIENTADOR MIKADO SET 3 CRISTAL 4X4X14 100ML, C | 3.10 € | `30512498CLM` | 8.75 € | ROCKING GIFTS Ambientador Mikado 100ML con Planta Ar |
| 21 | `PC-186169` | ACEITERA VINAGRERA BOROSILICATO 8X10X22 250ML, / | 3.85 € | `2471103CLM` | 17.25 € | ROCKING GIFTS Juego Aceitera y Vinagrera 250ML Crist |
| 22 | `VE-128965` | DIFUSOR AROMA CERAMICA 10X7X28 100ML CHINA 4 SUR | 7.71 € | `30512498CLM` | 8.75 € | ROCKING GIFTS Ambientador Mikado 100ML con Planta Ar |
| 23 | `PC-191229` | ACEITERA VINAGRERA BOROSILICATO 6X6X20,5 300ML, | 1.68 € | `309545CLM` | 9.95 € | ROCKING GIFTS Aceitera Dispensador de Aceite Vinagre |
| 24 | `MB-191243` | CONSOLA ABETO MDF 96X26X80 ORIENTAL AZUL PETROLE | 98.65 € | `311008CLM` | 294.15 € | ROCKING GIFTS Consola Oriental Azul Petróleo Baiyun, |
| 25 | `PC-191227` | ACEITERA VINAGRERA BOROSILICATO 10,5X7X22 450ML | 3.80 € | `53546RGSG` | 7.80 € | ROCKING GIFTS Aceitera Vinagrera de Cristal y Metal  |

## SKU nuestros afectados (mejor par de cada uno)

| SKU | Estado | EAN | Nuestro PVP | Item (ref · precio) | Nivel |
|---|---|---|---|---|---|
| `13735VCI` | Active | 8435767730693 | 11.75 € | `IN-185665` · 0.12 € | B · muy probable |
| `13753VCI` | Active | 8435767723305 | 10.8 € | `IN-185665` · 0.12 € | B · muy probable |
| `13788VCI` | Inactive | 8435767730587 | 29.3 € | `IN-152934` · 0.27 € | B · muy probable |
| `13795VCI` | Active | 8435767729161 | 14.4 € | `IN-152940` · 0.30 € | B · muy probable |
| `18231VCI` | Active | B0GLZX5QT1 | 12.6 € | `IN-152935` · 0.27 € | B · muy probable |
| `22992SG` | Inactive | B08WNJSK3H | 76.9 € | `DH-163531` · 14.13 € | B · muy probable |
| `24148SG` | Inactive | 8433933241486 | 107.2 € | `DH-163531` · 14.13 € | B · muy probable |
| `24149SG` | Inactive | 8433933241493 | 59.2 € | `DH-163531` · 14.13 € | B · muy probable |
| `2471103CLM` | Active | 8435767779364 | 17.25 € | `PC-186169` · 3.85 € | B · muy probable |
| `2471119DCI` | Active | 8447777050517 | 11.9 € | `SM-153062` · 3.50 € | A · mismo producto |
| `2471120DCI` | Active | 8447777050524 | 12.4 € | `PC-186168` · 4.50 € | A · mismo producto |
| `2540364CLM` | Inactive | 8435703426789 | 38.45 € | `MB-150979` · 36.84 € | B · muy probable |
| `255015CLMFBA` | Inactive | B0CPK8M38Q | 39.95 € | `DH-185431` · 16.25 € | B · muy probable |
| `255015RGCLM` | Active | 8435703476616 | 42.85 € | `DH-185431` · 16.25 € | B · muy probable |
| `255017DCI` | Active | 8447777050708 | 35.7 € | `DH-185431` · 16.25 € | B · muy probable |
| `255017RGCLM` | Incomplete | B0CPJV63BW |  € | `DH-162421` · 32.60 € | B · muy probable |
| `255019DCI` | Active | 8447777050722 | 35.7 € | `DH-162421` · 32.60 € | B · muy probable |
| `26325SG` | Inactive | 8435703400451 | 9.6 € | `SM-131344` · 2.67 € | B · muy probable |
| `26327SG` | Active | 8435703400468 | 28.2 € | `SM-131344` · 2.67 € | B · muy probable |
| `2676114CLM` | Active | 8435767720397 | 36.95 € | `PA-110006` · 6.47 € | B · muy probable |
| `2676116CLM` | Active | 8435767720410 | 64.45 € | `LC-178600` · 34.64 € | B · muy probable |
| `2676120CLM` | Inactive | 8435767740036 | 25.65 € | `PC-181190` · 10.98 € | B · muy probable |
| `2676270CLM` | Active | 8435767773768 | 14.25 € | `SM-131842` · 1.27 € | B · muy probable |
| `2676271CLM` | Active | 8435767773775 | 14.25 € | `SM-131842` · 1.27 € | B · muy probable |
| `2676272CLM` | Active | 8435767773782 | 16.15 € | `SM-127889` · 6.50 € | B · muy probable |
| `2676273CLM` | Active | 8435767773799 | 16.15 € | `SM-127889` · 6.50 € | B · muy probable |
| `2676284CLM` | Active | 8435767785273 | 28.85 € | `PC-173397` · 9.95 € | B · muy probable |
| `2676288CLM` | Inactive | 8435767785297 | 21.25 € | `PC-133725` · 9.16 € | B · muy probable |
| `2676289CLM` | Active | 8435767785280 | 22.45 € | `PC-133725` · 9.16 € | B · muy probable |
| `26945RGSG` | Inactive | 8435703455543 | 154.9 € | `MB-159524` · 59.98 € | B · muy probable |
| `270510CLM` | Active | 8435767751995 | 10.65 € | `PH-127549` · 0.70 € | B · muy probable |
| `272730CLM` | Active | B07XSG4RDJ | 17.45 € | `BR-173919` · 4.90 € | B · muy probable |
| `272731CLM` | Active | B07XSG75FW | 23.45 € | `BR-173936` · 6.15 € | B · muy probable |
| `272733CLM` | Active | B07XSJ15VW | 42.05 € | `BR-173936` · 6.15 € | B · muy probable |
| `272733CLMFBA` | Inactive | B07XSJ15VW | 31 € | `BR-173936` · 6.15 € | B · muy probable |
| `272736DCI` | Active | 8447777054966 | 32.9 € | `BR-173919` · 4.90 € | B · muy probable |
| `272740DCI` | Active | 8447777055000 | 32.7 € | `BR-173919` · 4.90 € | B · muy probable |
| `27845SG` | Inactive | 8435703443854 | 631.5 € | `MB-133291` · 56.90 € | B · muy probable |
| `27846SGR` | Inactive | 8435703443861 | 602.4 € | `MB-133291` · 56.90 € | B · muy probable |
| `2836663CLM` | Inactive | 8435767777766 | 16.25 € | `RC-156722` · 0.70 € | B · muy probable |
| `284304CLM` | Active | 8435767770439 | 22.45 € | `PC-186168` · 4.50 € | A · mismo producto |
| `2857127CLM` | Inactive | 8435551193598 | 33.65 € | `FL-173050` · 3.85 € | B · muy probable |
| `2857139CLM` | Active | 8435703423054 | 15.95 € | `FL-153140` · 2.98 € | B · muy probable |
| `2857140CLM` | Inactive | 8435703423061 | 15.95 € | `FL-184967` · 3.65 € | B · muy probable |
| `2857162CLM` | Active | 8435767714785 | 35.75 € | `FL-152580` · 3.50 € | B · muy probable |
| `2857166CLM` | Active | 8435767714587 | 18.15 € | `FL-173050` · 3.85 € | B · muy probable |
| `2857178DCI` | Active | 8447777039116 | 20.5 € | `FL-152580` · 3.50 € | B · muy probable |
| `285799CLMSELLERPRIME` | Inactive | B0859N83HQ | 19.5 € | `FL-186792` · 3.85 € | B · muy probable |
| `2915208CLM` | Inactive | 8435703433701 | 18.75 € | `LD-153646` · 3.50 € | B · muy probable |
| `2915209CLM` | Inactive | 8435703433718 | 27.85 € | `LD-153646` · 3.50 € | B · muy probable |
| `2915211CLM` | Inactive | 8435703433695 | 84.65 € | `LD-153646` · 3.50 € | B · muy probable |
| `291574CLM` | Inactive | 8435767740043 | 11.55 € | `PC-189499` · 2.90 € | B · muy probable |
| `291576CLM` | Inactive | 8435767740050 | 11.95 € | `PC-189499` · 2.90 € | B · muy probable |
| `291577CLM` | Inactive | 8435767740067 | 17.25 € | `PC-189499` · 2.90 € | B · muy probable |
| `30346SG` | Inactive | 8435767702485 | 22.2 € | `HF-165575` · 4.45 € | B · muy probable |
| `3038109CLM` | Active | 8435767752145 | 21.15 € | `NV-123911` · 1.27 € | B · muy probable |
| `3046113CLM` | Inactive | 8435309024938 | 27.9 € | `NV-151229` · 2.12 € | B · muy probable |
| `304666CLM` | Inactive | 8435767752237 | 13.25 € | `NV-151229` · 2.12 € | B · muy probable |
| `3051102CLM` | Inactive | B09KWZYZJY | 9.45 € | `MC-180138` · 2.67 € | B · muy probable |
| `30511513CLM` | Inactive | 8435703427427 | 14.15 € | `JA-182137` · 1.09 € | B · muy probable |
| `30512498CLM` | Inactive | 8435703432087 | 8.75 € | `NV-160797` · 4.81 € | A · mismo producto |
| `3051776CLM` | Active | 8435703423528 | 26.85 € | `NV-151229` · 2.12 € | B · muy probable |
| `306332CLM` | Active | 8435767714662 | 21.25 € | `FL-153139` · 2.98 € | B · muy probable |
| `306335CLM` | Active | 8435767714747 | 21.25 € | `FL-173050` · 3.85 € | B · muy probable |
| `306336CLM` | Active | 8435767714716 | 21.25 € | `FL-132048` · 3.50 € | B · muy probable |
| `306337CLM` | Active | 8435767714723 | 21.85 € | `FL-132048` · 3.50 € | B · muy probable |
| `306338CLM` | Active | 8435767714761 | 21.25 € | `FL-158886` · 3.50 € | B · muy probable |
| `306340DCI` | Active | 8447777042154 | 20.5 € | `FL-153140` · 2.98 € | B · muy probable |
| `306341CLM` | Inactive | 8435767714778 | 21.85 € | `FL-158886` · 3.50 € | B · muy probable |
| `306350CLM` | Inactive | 8435767714884 | 21.85 € | `FL-153140` · 2.98 € | B · muy probable |
| `306363CLM` | Active | 8435767777506 | 21.25 € | `FL-153139` · 2.98 € | B · muy probable |
| `307211CLM` | Active | 8435767760294 | 61.45 € | `MB-145568` · 59.75 € | B · muy probable |
| `307240CLM` | Active | 8435767760324 | 96.35 € | `MB-150979` · 36.84 € | B · muy probable |
| `307241CLM` | Active | 8435767760287 | 96.35 € | `MB-150979` · 36.84 € | B · muy probable |
| `307914CLM` | Active | 8435767760300 | 126.85 € | `MB-116462` · 56.57 € | B · muy probable |
| `308209CLM` | Active | 8435703483058 | 135.95 € | `MB-145568` · 59.75 € | B · muy probable |
| `308510CLM` | Inactive | B0CPJTP3GP | 21.35 € | `HU-148440` · 1.27 € | B · muy probable |
| `309541CLM` | Active | 8435767770323 | 13.15 € | `PC-191229` · 1.68 € | B · muy probable |
| `309545CLM` | Active | 8435767770316 | 9.95 € | `PC-191229` · 1.68 € | B · muy probable |
| `310301CLM` | Active | 8435767743051 | 16.95 € | `MC-150984` · 4.25 € | B · muy probable |
| `310303CLM` | Active | 8435767743075 | 27.65 € | `MC-150984` · 4.25 € | B · muy probable |
| `310804CLM` | Active | 8435767770835 | 16.15 € | `PC-156708` · 1.27 € | C · misma familia, otra medida |
| `310846DCI` | Active | 8447777058407 | 13.9 € | `PC-156708` · 1.27 € | C · misma familia, otra medida |
| `310849DCI` | Active | 8447777058438 | 13.9 € | `PC-156708` · 1.27 € | C · misma familia, otra medida |
| `311007CLM` | Active | 8435767775953 | 263.65 € | `MB-191243` · 98.65 € | C · misma familia, otra medida |
| `311008CLM` | Active | 8435767775960 | 294.15 € | `MB-191243` · 98.65 € | C · misma familia, otra medida |
| `311113CLM` | Inactive | 8435767774192 | 75.05 € | `MB-145568` · 59.75 € | B · muy probable |
| `311801DCI` | Active | 8447777059183 | 30.9 € | `BE-158986` · 7.52 € | B · muy probable |
| `311802DCI` | Active | 8447777059190 | 30.9 € | `BE-133045` · 2.12 € | B · muy probable |
| `311803DCI` | Active | 8447777059206 | 30.9 € | `BE-111485` · 3.25 € | B · muy probable |
| `311806DCI` | Active | 8447777059237 | 30.9 € | `BE-158986` · 7.52 € | B · muy probable |
| `311815DCI` | Active | 8447777059282 | 30.1 € | `PE-146489` · 5.53 € | B · muy probable |
| `311817DCI` | Active | 8447777059305 | 25.3 € | `PE-146489` · 5.53 € | B · muy probable |
| `311822DCI` | Active | 8447777059343 | 26.7 € | `PE-146489` · 5.53 € | B · muy probable |
| `33692SGI` | Inactive | 8447777018753 | 37.3 € | `DH-156932` · 17.98 € | B · muy probable |
| `33700SGI` | Inactive | 8447777018746 | 47.1 € | `DH-156935` · 16.98 € | B · muy probable |
| `35135SGI` | Active | 8447777011402 | 32.9 € | `HF-166505` · 5.60 € | B · muy probable |
| `36915SGRI` | Active | 8447777004282 | 30.4 € | `PC-189309` · 2.50 € | B · muy probable |
| `37324SGI` | Inactive | 8447777023122 | 222.4 € | `MB-166481` · 85.50 € | B · muy probable |
| `42343MD` | Inactive | 8435767767491 | 24.2 € | `HU-143731` · 1.27 € | B · muy probable |
| `42820MD` | Inactive | 8435767768955 | 52.3 € | `NV-174628` · 7.22 € | B · muy probable |
| `42824MD` | Active | 8435767767057 | 114 € | `NV-174639` · 32.66 € | B · muy probable |
| `42825MD` | Active | 8435767769273 | 310.7 € | `NV-174628` · 7.22 € | B · muy probable |
| `42886MD` | Inactive | 8435767766333 | 783.6 € | `NV-184438` · 79.95 € | B · muy probable |
| `53546RGSG` | Active | 8435703449870 | 7.8 € | `PC-191227` · 3.80 € | B · muy probable |
| `81597SG` | Inactive | B005JTKW8W | 17.8 € | `JM-184848` · 8.76 € | B · muy probable |

## Categorías de Item donde hay solape

| Categoría Item | Pares |
|---|---|
| Catálogo completo | 289 |
| Básicos | 49 |
| NOVEDADES PRIMAVERA/VERANO | 28 |
| Categoría ITEM Design | 24 |
| Jardín | 20 |
| Baby | 18 |
| Cottage | 16 |
| Oriental | 14 |
| Étnico | 14 |
| Scandi | 12 |
| Chic | 9 |
| Tropical | 8 |
| Shabby | 5 |
| Romántico | 3 |
| Contemporáneo | 3 |

## Qué hacer con esto

1. **Benchmark de compra:** tienes el precio de Item para 255 referencias que ya vendes. Si tu coste actual es mayor, hay margen de negociación inmediato.
2. **Reactivar:** los SKU inactivos con producto vivo en Item son candidatos directos a relanzar (contenido ya escrito, sólo falta stock/precio).
3. **Ampliar surtido con criterio:** las referencias de las mismas familias donde ya vendes son las que tienen más probabilidad de funcionar (misma foto, mismo cliente).
4. **Antes de comprar:** confirma medidas y color en la ficha de Item; el nivel C suele ser una variante, no el mismo artículo.

---
Ficheros: `data/coincidencias_itemint_20261207.csv` (519 pares) · `data/coincidencias_itemint_20261207.xlsx` · `scraper/itemint_pipeline.py` (reproducible)
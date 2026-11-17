# Especificación SDD: Advertising (Amazon Ads & PPC)
**Módulo:** `advertising`  
**Versión:** 1.9.0  
**Estado:** Activo  

---

## 1. Propósito y Alcance
Gestión algorítmica y supervisión de campañas publicitarias en Amazon Ads (Sponsored Products, Sponsored Brands y Sponsored Display) con enfoque *Profit-First*. Maximiza ventas orgánicas y de pago manteniendo el ACoS y TACoS dentro de los márgenes rentables.

## 2. Métricas y Fórmulas Contractuales
- **CTR (Click-Through Rate):** `Clicks / Impressions`
- **CPC (Cost Per Click):** `Spend / Clicks`
- **ACoS (Advertising Cost of Sales):** `(Spend / Sales) * 100`
- **ROAS (Return on Ad Spend):** `Sales / Spend`
- **Conversion Rate (CVR):** `Orders / Clicks`
- **TACoS (Total ACoS):** `(Total Ad Spend / Total Organic & Ad Sales) * 100`

## 3. Guardrails de Seguridad (Protección de Presupuesto)
1. **Límite de Incremento de Puja:** Ningún ajuste automático puede aumentar una puja más del **20%** en una sola iteración.
2. **Puja Máxima Absoluta (Max Bid Ceiling):** Por defecto **1.50 €** a menos que se defina un límite específico por SKU/Campaña.
3. **Keywords Negativas:** solo en modo propuesta y con el criterio estadístico de §7 (sustituye a la regla fija «> 15 clics y 0 ventas», que con conversiones del 1-3 % niega términos por azar). Ninguna negativa se aplica en Amazon sin aprobación humana registrada.
4. **Registro de Auditoría:** Toda mutación de puja o estado de campaña debe persistirse con timestamp, valor anterior, nuevo valor y motivo algorítmico.

## 4. Endpoints y Operaciones
- `GET /api/advertising/summary`: KPIs del último informe de campañas guardado (ventana de 30 días que acaba hace 3 días).
- `GET /api/advertising/campaigns`: Todas las campañas SP con las métricas del mismo informe.
- `GET /api/advertising/profitability`: Puente de rentabilidad por SKU (§6).
- `GET /api/advertising/keywords/harvest`: Informe de fuga por términos de búsqueda y propuestas de negativas (§7); la cosecha (Proceso 3) se añadirá en el mismo payload.
- `PATCH /api/advertising/keywords/harvest` `{ id, decision: "approved" | "rejected" }`: registra la decisión humana sobre una propuesta vigente (negativa, cosecha o ACoS alto; 404 si no existe) y su asiento en el Change Log. No escribe en Amazon.
- `GET /api/advertising/changelog`: registro de decisiones del perfil (§9.6).
- `PATCH /api/advertising/bids`: Actualización por lotes de pujas con validación previa de los guardrails.
- Sincronización de informes: script `npm run ads:sync-reports` en el workflow programado (no endpoint HTTP: Amazon tarda minutos en generarlos).

## 5. Calidad del Dato (Proceso 0 — Regla de Oro)
**Cero datos o datos DEMO ⇒ "no concluyente". Nunca es permiso para cambiar nada en Amazon.**

1. **Sin datos simulados:** el backend no genera métricas ni campañas de demostración. Si falta el dato real, la respuesta lo dice.
2. **Contrato de estado:** `GET /api/advertising/summary` y `GET /api/advertising/campaigns` devuelven `dataStatus: "ok" | "inconclusive"` y, si es `inconclusive`, `inconclusiveReason`:
   - `not_configured`: faltan `ADS_API_CLIENT_ID`, `ADS_API_CLIENT_SECRET` o `ADS_API_REFRESH_TOKEN`.
   - `connection_error`: falló la llamada a Amazon Ads; `error.kind` indica la causa.
   - `no_performance_data`: conectado, pero sin informe de rendimiento para el periodo, o todas las métricas son cero.
   Con `inconclusive`, `metrics` es `null` (nunca ceros) y las campañas llevan `metrics: null`. Los conteos de campañas sí son reales.
3. **Errores clasificados, nunca silenciados:** `error.kind` ∈ `not_configured | auth (401/403) | throttled (429) | client (otros 4xx) | server (5xx) | network`. Todo error se registra en log con su tipo y viaja en la respuesta.
4. **Publicación:** `publish-snapshots` rechaza cualquier payload con `isDemoData: true`. El panel descarta snapshots antiguos sin `dataStatus`.
5. **Cliente Amazon Ads:** limitador token-bucket por operación (`ADS_API_RATE_LIMITS`: `ads.getProfiles`, `ads.listSpCampaigns`); reintentos ante 429/5xx/red con `Retry-After` o backoff exponencial con jitter (máx. 5); 401/403 no se reintentan. Las campañas SP se listan con v3 `/sp/campaigns/list` siguiendo `nextToken`.
6. **Perfil:** se listan todos los perfiles autorizados de la región (`/v2/profiles`). `ADS_API_PROFILE_ID` debe estar entre ellos; si no está definido, se usa el perfil cuyo `marketplaceStringId` coincide con el marketplace principal. Nunca "el primero".

## 6. Puente de Rentabilidad (Proceso 1)
1. **Informes (Reporting v3, Sponsored Products, `GZIP_JSON`, `SUMMARY`):** `spCampaigns` (por campaña), `spAdvertisedProduct` (por SKU anunciado, incluye `unitsSoldSameSku7d`/`attributedSalesSameSku7d`) y `spSearchTerm` (base de los Procesos 2 y 3). Atribución de ventas a 7 días.
2. **Ventana:** 30 días que acaban **3 días antes de hoy** (los datos de atribución llegan con ~72 h de retraso; nunca se decide sobre los últimos 3 días).
3. **Almacenamiento:** Supabase `snapshots`, clave `ads:report:<campaigns|advertisedProducts|searchTerms>:<profileId>` con `{profileId, kind, startDate, endDate, generatedAt, rows}`; sin Supabase, `backend/data/ads-reports/`. Un informe que falla o no termina en `ADS_SYNC_MAX_WAIT_MIN` (30) conserva la copia anterior y el script sale con error.
4. **Margen antes de publicidad por unidad:** `ads:sync-reports` calcula el margen de **cada SKU anunciado** (FBM y FBA sin stock incluidos) en `ads:margins:<profileId>`; `margins:products` (solo inventario FBA activo) completa lo que falte. Fórmula: `precio / (1 + IVA) − comisiones Amazon − coste puesto` (coste Sellerboard + envío doméstico). IVA de Sellerboard; si falta, 21 %. El precio es el de la oferta al consumidor (oferta activa si la hay).
5. **Por SKU:** `beneficio tras Ads = unidades del mismo SKU × margen unitario − gasto`. Las ventas halo (otros SKUs) no cuentan: su margen es desconocido y así el veredicto es conservador. `break-even ACoS = margen unitario / precio con IVA × 100` (comparable con el ACoS de Amazon, que usa ventas con IVA). Veredicto: `profitable`, `leak` (beneficio tras Ads < 0) o `no_cost` (sin margen completo: fuera de la automatización).
6. **Cobertura:** `gasto de SKUs con coste / gasto total`. Por debajo de **90 %** la respuesta es `inconclusive` con motivo `low_cost_coverage` (se muestran los datos, no se decide sobre ellos).
7. **TACoS:** gasto / ventas del canal del perfil (p. ej. `Amazon.es`) del informe de pedidos en la misma ventana. Si no hay ventas, `tacos` y `totalStoreSales` son `null`, nunca estimados.

## 7. Fuga por Términos de Búsqueda y Negativas en Modo Propuesta (Proceso 2)
1. **Fuente:** informe `spSearchTerm` de la ventana de §6. El mismo término dentro del mismo grupo de anuncios (alcanzado por varios targets) es un único candidato. Solo son candidatos los términos con gasto y 0 pedidos.
2. **Conversión base del grupo:** pedidos/clics del informe `spAdvertisedProduct` del grupo, suavizada hacia la conversión de la cuenta con 50 clics de prior: `(pedidos + 50 × cvr_cuenta) / (clics + 50)`.
3. **Beneficio de una unidad del grupo:** media ponderada por clics del margen unitario antes de Ads (§6.4) de sus SKUs. Si ningún SKU del grupo tiene coste, el término queda **fuera de la automatización** (`noCost`).
4. **Criterio:** se propone negar si `P(0 ventas) = (1 − cvr_grupo)^clics < 0,05` **y** `gasto > beneficio de una unidad`. Si no, es `insufficient` (nunca "negar" por defecto).
5. **Tipo:** búsqueda de ASIN (`B0` + 8) → `NEGATIVE_PRODUCT_TARGET` (target negativo de producto); resto → `NEGATIVE_EXACT` (keyword negativa exacta) en el grupo de anuncios del término.
6. **Registro:** cada propuesta lleva `id` estable (`adGroupId|tipo|texto`), evidencia (clics, gasto, conversión base, `pNoSale`, beneficio por unidad) y motivo. Las decisiones se guardan en Supabase `ads:decisions:negatives:<profileId>` (`{ [id]: { decision, decidedAt } }`), separadas del snapshot `advertising:keywords:harvest`, y se conservan mientras la propuesta siga existiendo.
7. **Informe de fuga:** `gasto sin venta` = propuestas (recuperable) + `insufficient` + `noCost` (fuga dispersa). La fuga dispersa no se ataca con negativas sino con pujas (Proceso 4) y con los SKUs en fuga del puente (§6).
8. **Aplicación en Amazon:** fuera de este proceso. Solo propuestas `approved` podrán enviarse, por lote explícito y con log de auditoría (§3.4).

## 8. Multipaís (ES, DE, FR, IT)
1. **Perfiles:** la autorización de Amazon Ads da acceso a un perfil por país. Todos los endpoints de §4 aceptan `?country=XX`: se usa el perfil cuyo `countryCode` coincide (si no hay perfil autorizado, `connection_error`). Sin `country`, el perfil por defecto (§5.6, ES).
2. **Ingesta:** `ads:sync-reports` procesa `ADS_SYNC_COUNTRIES` (por defecto `ES,DE,FR,IT`). Los informes de todos los países se piden en paralelo; los márgenes se calculan después, país a país, para respetar los límites de SP-API del vendedor.
3. **Margen por país:** precio y comisiones del marketplace del perfil (`accountInfo.marketplaceStringId`), coste Sellerboard (común) e **IVA estándar del país** (ES 21, DE 19, FR 20, IT 22), que prevalece sobre el IVA por SKU de Sellerboard (el español). `margins:products` (precios de ES) solo se usa para el perfil de ES.
4. **TACoS:** ventas del canal del país (`Amazon.de`, `Amazon.fr`, `Amazon.it`).
5. **Snapshots:** las claves por defecto (`advertising:summary`, `:campaigns`, `:profitability`, `:keywords:harvest`) son ES; los demás países llevan sufijo `:<CC>` (p. ej. `advertising:summary:DE`). Las decisiones de negativas se guardan por perfil (`ads:decisions:negatives:<profileId>`).

## 9. Reglas incorporadas de la skill `amazon-ads-spapi-optimizer` (lo mejor de ambas)
Se adoptan las reglas de la skill que el sistema no tenía; donde chocan, prevalece la versión más segura y se documenta el motivo.

1. **Frenos por stock y Buy Box (`ads:context:<profileId>`, `adContext.ts`).** Por SKU anunciado: unidades FBA vendibles del marketplace (FBA Inventory), unidades vendidas en el canal en 30 días (velocidad) y Buy Box propia (`getItemOffers`, solo SKUs con gasto). `WOC = vendibles / (unidades 30 d / 30 × 7)`. Factor `alpha`: sin Buy Box o sin stock → **0 (pausar)**; WOC < 2 → 0,1; 2-4 → 0,5; 4-6 → 0,8; ≥ 6 → 1. SKUs sin registro FBA (FBM): `alpha` 1 con aviso `STOCK_NO_VERIFICADO`. Las alertas críticas (sin Buy Box, sin stock, WOC < 4) con gasto en la ventana se devuelven en `/profitability` (`alerts`).
2. **Devoluciones.** Tasa de devolución por SKU y canal en 90 días (devoluciones atribuidas al canal de su pedido), solo con ≥ 10 unidades vendidas. El beneficio unitario antes de Ads se multiplica por `(1 − tasa)`: una venta devuelta no deja beneficio (aproximación).
3. **ACoS objetivo y CPC sostenible (`bidAdvice.ts`).** `ACoS objetivo = 65 % del ACoS de equilibrio` (fase de madurez, 60-70 %). Con ≥ 15 clics: `CPC sostenible = ventas del mismo SKU / clics × ACoS objetivo × alpha`, con techo 1,50 €. Acción propuesta frente al CPC real: `bajar` (libre), `subir` (máx. +20 % por cambio), `mantener`, `pausar` (alpha 0) o `sin_datos`. En Amazon la puja vive en keywords/targets/grupos, no en SKUs: sirve para retirar SKUs y agruparlos por nivel de puja.
4. **Negativas (complementa §7).** Se **rechaza** la regla fija de la skill «≥ 10-15 clics y 0 ventas» (con CVR 1-3 % niega por azar). Se **adopta** su stop-loss: gasto ≥ 1,5 × beneficio de una unidad, 0 ventas y al menos 1 venta esperada (`clics × CVR_grupo ≥ 1`) → propuesta `stop_loss`.
5. **Cosecha y ACoS alto (Proceso 3, `harvest.ts`).** El ACoS de equilibrio de un término es la media ponderada por clics del de los SKUs de su grupo (≤ 100 %).
   - **Graduación:** término de descubrimiento (auto/broad/phrase) con ≥ 3 pedidos, CVR ≥ 1,5 × CVR de la cuenta y ACoS ≤ equilibrio → `HARVEST_EXACT` (o `HARVEST_PRODUCT_TARGET` si es un ASIN) con puja inicial = ingreso por clic × ACoS objetivo (≤ 1,50 €) y negativa exacta en el grupo de origen.
   - **ACoS alto:** ≥ 5 pedidos y ACoS > 2 × objetivo → desde descubrimiento `NEGATIVE_EXACT_ORIGIN` (y probar en Exacta con puja reducida); ya en Exacta `BID_DOWN` gradual, nunca pausar de golpe.
6. **Change Log (`ads:changelog:<profileId>`, `changelog.ts`).** Cada decisión registra entidad, acción, valor nuevo, métrica baseline, motivo y **revisión a +14 días**. Una entidad aprobada o aplicada hace < 14 días está **en maduración** (`maturingUntil`) y no debe cambiarse de nuevo.
7. **Ubicaciones.** Informe `spCampaigns` agrupado por `campaignPlacement` (`placements`). El resumen devuelve gasto, ventas, clics, pedidos, ACoS y CVR por ubicación; la auditoría señala las que superan 1,5 × el ACoS medio. Los modificadores de Top of Search se proponen solo si su conversión lo respalda.
8. **Auditoría semanal (`npm run ads:audit`, `audit.ts`).** Por país, las 5 secciones de la skill: (1) resumen de salud, (2) alertas críticas (incluye campañas activas sin impresiones), (3) corte de fugas, (4) escalado, (5) filas para el Change Log. Solo lectura.
9. **Pendiente (no adoptado aún):** dayparting con Marketing Stream (requiere infraestructura de streaming, §Proceso 7) y diagnóstico cruzado con SQP (ya existe `brand-analytics`; se integrará en la sección 4 de la auditoría).

## 10. Estructura profit-first desde cero (`npm run ads:plan` → `npm run ads:apply-plan`)
1. **Candidatos (por país):** SKUs FBA con stock vendible (más los SKUs **FBM** que el puente §6 marca como rentables en ese país y tienen stock en STOCK AMZ: los FBM solo entran como ganadores demostrados) (pool paneuropeo) que en ese país tengan oferta con precio, Buy Box propia y cobertura de stock (factor `alpha` > 0, §9.1). Se excluyen, con motivo registrado: sin Buy Box, sin stock, sin precio, margen incompleto, beneficio por unidad < **3 €** (neto de IVA del país y devoluciones) o CPC sostenible < **0,05 €**.
2. **Reglas de evidencia:** se excluye el SKU que sin ninguna venta propia ya acumuló los clics en los que se esperaba ≥ 1 (`clics × CVR país ≥ 1`); con < 15 clics el CPC se limita al nivel B (≤ 0,29 €), su precio no prueba que convierta; con ≥ 15 clics y beneficio tras Ads negativo, al nivel C (≤ 0,14 €). El historial (clics, gasto, unidades y ventas propias) se recalcula del informe en cada ejecución.
2b. **CPC sostenible:** `(ventas mismo SKU + 50 × precio × CVR país) / (clics + 50) × 65 % del ACoS de equilibrio × alpha`, entre 0,05 € y 1,50 €.
3. **Campañas (prefijo `PF`; separador ` | `: Amazon rechaza «·» en los nombres, y los nombres de grupo se sanean a letras, números y signos básicos):**
   - `PF | <CC> | AUTO | <familia>`: familia = grupo de display del catálogo de Amazon (ES); el número de campañas AUTO lo limita el presupuesto (≥ 3 €/día cada una): las familias mayores tienen campaña propia y el resto comparte «Varios» (o una única «Catálogo»); dentro de una campaña compartida, las familias con < 3 SKUs se agrupan en «Otros». Grupos de anuncios por **nivel de puja** (A ≥ 0,30 €, B ≥ 0,15 €, C ≥ 0,05 €), puja = mediana del grupo. Pujas por segmentación automática = puja × multiplicador del historial del país (`ACoS medio / ACoS del grupo`, entre 0,5 y 1,2; ≥ 5 € sin ventas → pausa; sin datos: cercana y sustitutos 1, amplia 0,6, complementos en pausa).
   - `PF | <CC> | MANUAL | EXACTA`: términos con ≥ 1 pedido y ACoS ≤ equilibrio, con los ≤ 5 SKUs que más vendieron en su grupo de origen. Puja inicial = ingreso por clic suavizado (100 clics de prior hacia el grupo) × ACoS objetivo, con techo **2 × CPC medio del país**.
   - `PF | <CC> | MANUAL | ASIN`: igual, para búsquedas de ASIN de competidores (targeting `ASIN_SAME_AS`).
   - `PF | <CC> | MARCA`: los términos que contienen una marca propia van solo aquí (exacta); marcas propias (`ADS_BRANDS`, por defecto «Rocking Gifts») en concordancia de frase, puja = 50 % de la mediana de sus SKUs.
   - Las AUTO llevan como **negativas de campaña** los términos (exacta) y ASIN de las manuales: cada búsqueda se paga una sola vez.
4. **Presupuesto diario por país:** por defecto 70 % del gasto real diario de la ventana (mín. 5 €; `ADS_PLAN_BUDGET_<CC>` lo fija). Reparto: EXACTA 15 %, ASIN 20 %, MARCA 5 %, el resto entre las AUTO según su capacidad (suma de CPC sostenibles); mínimo 1 € por campaña.
5. **Plan revisable:** `ads:plan:<profileId>` + markdown en `backend/data/ads-plan-<fecha>.md`. `ADS_STORE=file` lo guarda solo en local.
6. **Ejecución (`ads:apply-plan`, Ads API v3):** simulacro por defecto; `ADS_APPLY=1` crea. Las campañas se crean **EN PAUSA**; grupos, anuncios, keywords, targets, pujas automáticas (`PUT /sp/targets`) y negativas de campaña dentro. Idempotente por nombre (relanzar reanuda sin duplicar) y **reconcilia** lo existente con el plan: presupuesto de cada campaña, puja y estado de cada grupo (los que ya no están en el plan se pausan), anuncios que entran (se crean o reactivan) o salen (se pausan). Las negativas de campaña se listan antes de crear (Amazon admite duplicados sin error); las copias sobrantes se eliminan (quedan ARCHIVED) y solo cuentan las activas. Nada se borra salvo esas copias. `ADS_MODE=activate` activa las nuevas y pausa a la vez las antiguas activas (`pauseOld`); `ADS_MODE=rollback` lo revierte. Cada ejecución aplicada queda en el Change Log con revisión a +14 días. Las campañas antiguas nunca se archivan ni se borran.
7. **Productos no elegibles:** Amazon puede rechazar un anuncio de producto con `AD_INELIGIBLE` (categoría restringida o listing no apto); se registra en el log de ejecución y el resto continúa.

## 11. Control diario y regulador de ACoS (campañas `PF |`, lanzadas el 2026-10-18)
**Objetivo fijado por el usuario:** el ACoS de cada **país**, medido sobre **30 días** (ventana que acaba hace 3 días), no debe superar el **25 %**. No se juzga producto a producto. El regulador apunta al **22 %** para dejar margen al ruido.

1. **Ejecución:** agente launchd `com.christianvidalwolf.adsdaily` a las **9:00** en el Mac → `run_ads_daily.sh`: `ads:sync-reports` (informes + contexto; lunes también márgenes), `ads:daily` y `ads:audit`, todo con `ADS_STORE=file` (`backend/data`). Notificación del Mac con el resultado. Log: `backend/data/logs/ads-daily.log`.
2. **Guardia diaria (automática, `guard.ts`):** el anuncio de un producto sin stock (FBA: vendibles del marketplace; FBM: STOCK AMZ) o sin Buy Box propia se **pausa**; se **reactiva** cuando vuelve a estar disponible. Solo reactiva lo que pausó ella (`ads:guard:<profileId>`); nunca toca anuncios pausados por otros motivos.
3. **Regulador por entidad (automático, `regulator.ts`, desde 2026-11-15):** desde el **día 14** tras el lanzamiento, **cada día**. Trabaja sobre las entidades de puja de las campañas `PF` (keywords, targets manuales y cláusulas automáticas) con su gasto y ventas del informe de términos, juzgando a cada una por **sus propios números**:
   - Con ventas y ACoS > 22 % → puja × máx(0,70, 22 / su ACoS): **máx. −30 % por paso**.
   - Sin ventas → −50 % con ≥ 15 clics y ≥ 5 €; −30 % con ≥ 8 clics o ≥ 2 €; −15 % con ≥ 1 €. Suelo 0,10 €.
   - Ganadoras: ACoS < 15 % y ≥ 2 pedidos → **+10 %**; ACoS 15-20 % y ≥ 3 pedidos → **+5 %**; a la mitad si el ACoS país > 25 %. Techo 1,50 €.
   - **Ritmo de gasto (rentabilidad primero):** si el país gasta < 85 % de su presupuesto activo (gasto medio diario desde el lanzamiento / presupuesto), entidades con ACoS < 25 % +12 % (mín. 0,15 €); si además el ACoS país < 30 %, entidades sin veredicto (< 10 clics, < 1 €) suben a 0,15 € o +12 % (máx. 0,40 €). Nunca se paga exploración con el país por encima del 30 %.
   - Una entidad cambiada hace < **4 días** no se toca (enfriamiento); una entidad nunca se recorta y se sube el mismo día. `ADS_FORCE_REGULATOR=1` repite el regulador el mismo día.
4. **Negativas:** las que pasan la prueba estadística o el stop-loss de §7 se **aplican automáticamente** cada día (`ADS_AUTO_NEGATIVES=0` las devuelve a modo propuesta); las «insuficientes» y las cosechas siguen en modo propuesta (§7 y §9). Todo queda en el Change Log marcado «automática».
5. **Resumen diario:** informe PDF de §12 e histórico `backend/data/ads-daily-history.jsonl` (un punto por día; una re-ejecución el mismo día lo sustituye).
6. **Informe de 30 días:** se genera solo el día de lanzamiento + 33 (ventana completa post-lanzamiento): `informes-ads/informe-30-dias.pdf` con la evolución del ACoS por país frente a la línea base (ES 26,9 %, DE 25,2 %, FR 29,2 %, IT 20,8 %). `ADS_DAILY_APPLY=0` ejecuta todo sin aplicar cambios.

## 12. Informe diario en PDF y decisiones del usuario

1. **Ubicación:** `informes-ads/AAAA-MM-DD.pdf` (+ `.html` fuente) en la raíz del repo, generado por `ads:daily` con Chrome headless (`--print-to-pdf`). Carpeta ignorada por git (contiene datos de negocio). Si Chrome falla, queda el HTML y el log avisa.
2. **Contenido:** portada con estado por país (✓ en objetivo ≤ 22 %, ! vigilar 22-25 %, × por encima del 25 %; siempre icono + texto, nunca solo color), recuadro de cómo decidir si hay propuestas, gráfico de evolución del ACoS 30 días por país con líneas de objetivo (22 %) y límite (25 %), etiquetas directas y tabla de valores. Después, una sección por país: KPIs (ACoS, gasto, ventas, ACoS antes del lanzamiento, presupuesto), beneficio tras publicidad por producto (barras divergentes), «Qué he detectado», «Qué he hecho y por qué» (guardia, regulador, decisiones procesadas) y «Pendiente de tu aprobación».
3. **Colores:** país ES #2a78d6, DE #eb6834, FR #1baf7a, IT #eda100 (orden fijo); estados good #0ca30c, warning #fab219, critical #d03b3b, reservados para estado.
4. **Propuestas:** solo de campañas `PF |` (negativas, cosechas EXACTA/ASIN, bajadas de puja por ACoS alto), excluidas las que están en maduración. Código estable `<PAÍS>-<6 hex>` = sha1 del id de la propuesta.
5. **Decidir:** (a) añadir `ES-3f9a2c SI` / `ES-3f9a2c NO` (también `aprobar`/`rechazar`, mayúsculas indiferentes) en `informes-ads/decisiones.txt`; se procesa en la siguiente ejecución diaria y cada línea pasa a comentario fechado con el resultado; o (b) `cd backend && npm run ads:decide -- ES-3f9a2c si` aplica al momento y lo anota en el mismo fichero. Lo no decidido sigue apareciendo mientras sea válido; un código cuya propuesta ya no existe se informa como caducado. Líneas ilegibles aparecen en el informe.
6. **Aplicar una aprobación:** negativa exacta/ASIN en el grupo de origen; cosecha = grupo nuevo en `PF | <país> | MANUAL | EXACTA` o `ASIN` con los SKUs que vendieron (máx. 5) + negativa en origen; bajada de puja = PUT de la keyword. Todo queda en el Change Log con revisión a +14 días. Rechazar = no volver a proponer.

## 13. Optimizador diario de presupuesto (`npm run ads:optimizer`)

1. **Qué hace:** después del regulador de pujas (§11), redistribuye el presupuesto ENTRE las campañas `PF |` activas del país hacia las de mejor ACoS. El regulador mueve pujas; el optimizador mueve dinero de campaña. `run_ads_daily.sh` lo ejecuta con `ADS_APPLY=1` tras `ads:daily`; por defecto es simulacro.
2. **Reglas por campaña** (ventana del informe de campañas, 30 días; gasto diario real = gasto de la ventana ÷ días desde `startDate`, máx. 30):
   - **Ganadora** (ACoS ≤ 20 % con ≥ 10 clics) y **limitada por presupuesto** (gasta ≥ 80 % de su presupuesto): hasta **+25 % al día**, financiado por el dinero liberado, repartido entre ganadoras proporcionalmente a sus ventas.
   - **Perdedora** (ACoS > 30 % con ≥ 30 clics, o ≥ 2 € gastados sin ventas): **−25 %** (mínimo 1 €).
   - **Ociosa** (no ganadora y gasta < 50 % de su presupuesto): **−25 %**; dinero que de todos modos no se gasta.
   - **Intacta:** ganadora sin límite de presupuesto (crecer es trabajo de pujas, §11) o estable.
3. **Protecciones:** campañas con menos de 7 días de vida (aprendizaje) y campañas cuyo presupuesto ajustó el propio optimizador hace < 7 días no se tocan («no cambiar dos veces la misma variable», §9.4). El total activo nunca sube salvo tope explícito `ADS_OPTIMIZER_BUDGET_<CC>` (ES = 42 €/día desde el 2026-10-26); con el tope por debajo del total actual, solo recorta y no redistribuye.
4. **Trazabilidad:** cada cambio de presupuesto es una entrada `CAMPAIGN_BUDGET` en el Change Log (entidad `budget:<campaignId>`, revisión a +14 días, motivo algorítmico con ACoS/utilización). Simulacro imprime cada movimiento sin enviar nada.
5. **Límites:** `ADS_OPTIMIZER_COUNTRIES` (por defecto ES,DE,FR,IT), `ADS_OPTIMIZER_BUDGET_<CC>` (tope de presupuesto activo del país), `ADS_APPLY=1` para aplicar. Constantes en `budgetOptimizer.ts` (`WINNER_ACOS` 20 %, `LOSER_ACOS` 30 %, `MAX_STEP` 25 %, `PROTECT_DAYS` 7).

## 14. Piloto exacto de un ganador SQP

1. `backend/ads/keywords/sqp-pilot-*.json` define pilotos exactos por ASIN/mercado. La señal SQP prioriza términos solo cuando las compras del ASIN superan su cuota de clics; SQP no se interpreta como CVR ni ACoS. Para B07TFBJCZF ES se evalúa `espejos decorativos de pared`; para B0CW6M5LDL ES, `salamandra pared`; para B0F1TYC1BW ES, `saleros de cocina de ceramica`; y para B09X21YQH3 ES, `escoba de bruja piedra amuleto`.
2. Antes de crear/activar, `ads-sqp-pilot.ts` revalida perfil/marketplace, stock fresco (FBM snapshot <48 h o FBA Inventory API), Buy Box propia y margen con Product Fees API. Puja 0,20 €, presupuesto 1 €/día y techo absoluto 1,50 €. Un país sobre 25 % solo admite excepción si el ASIN supera SQP y sus ventas Ads del mismo SKU tienen ACoS ≤25 %, al menos 10 clics y 2 pedidos en un informe reciente. La campaña lleva prefijo `PF |` y respeta el tope diario ES de 42 €.
3. `npm run ads:sqp-pilot` es simulacro. `ADS_APPLY=1 ADS_SQP_SEED=ads/keywords/sqp-pilot-salero-es.json npm run ads:sqp-pilot` crea la campaña en pausa, la activa solo al superar todas las guardas y registra Change Log.
4. Sin excepción, solo lanzar cuando el informe de campañas sea reciente (≤4 días), tenga ventas PF y el ACoS PF del país sea ≤25 %. Si el país supera el límite, solo se permite el piloto que cumpla la guardia de ACoS del mismo SKU del punto 2. El watcher pausa por falta/antigüedad de informes, guardas de ACoS, gasto ≥3 € sin pedidos o señal SQP >14 días. Puede crear y activar un seed autorizado sin campaña previa, solo tras superar las mismas guardas y el tope de presupuesto. `ads:sqp-sync` actualiza semanalmente el SQP de los ASIN de la tabla, repartiendo ES/DE/FR/IT entre lunes y jueves para respetar las cuotas de informes. Restaura el presupuesto a 1 €/día tras el optimizador. Solo reactiva pausas propias por ACoS PF cuando todas las guardas vuelven a cumplirse; nunca pausas manuales/otras causas. Todo queda en Change Log. `run_ads_daily.sh` ejecuta el watcher con apply tras sincronizar Ads.
5. Evidencia del piloto lagarto (2026-10-31): stock FBM 170; oferta y Buy Box propias; precio 28,34 €; margen estimado 13,11 € (46,3 % ACoS de equilibrio). El término ya existía en un grupo pausado que no incluía el ASIN objetivo; otras campañas activas no lo anunciaban. Campaña aislada `PF | ES | MANUAL | EXACTA | SQP | B0CW6M5LDL` (ID `138860688204874`), grupo `44465191050544`, keyword `192262399570675`. El watcher la pausó al medir ACoS PF ES de 33,6 % (>25 %). SQP semanal 2026-10-18/24 ya no contiene la fila `salamandra pared` para el ASIN, por lo que tampoco supera la guardia de ganador para reactivarse.


6. Piloto salero ES: ASIN B0F1TYC1BW, SKU FBA 2546235CLMFBA, término exacto `saleros de cocina de ceramica`. SQP semanal 2026-10-18/24: 1 compra del ASIN, cuota de clics 25 %, cuota de compras 100 % (volumen de búsqueda 10). Ads 2026-09-29/10-28: 38 clics, 4,60 € de gasto, 49,89 € de ventas del mismo SKU (ACoS 9,2 %). Verificación SP-API: 4 unidades FBA vendibles, Buy Box propia, precio 17,50 €, margen 9,14 € (52,2 %). Lanzado y verificado el 2026-10-31: campaña `PF | ES | MANUAL | EXACTA | SQP | B0F1TYC1BW` ID `273164678376069`, grupo `154823961947675`, keyword EXACT `130139051662900` a 0,20 €, anuncio SKU `2546235CLMFBA` ID `347320487352674`, todos ENABLED; presupuesto 1 €/día y PF ES total 39,63 €/día (<42 €).

7. Cianita negra B09X21YQH3: SQP semanal ES 2026-10-18/24 dio 2 compras y cuota de compras 100 % frente a cuota de clics 42,9 % para `escoba de bruja piedra amuleto`; se retiene el lanzamiento porque SP-API confirmó 0 unidades FBA vendibles (1 unidad total/reservada), aunque Buy Box propia y margen 44,5 % sigan positivos. Seed exacto queda preparado para auto-lanzarse solo tras recuperar stock vendible y cumplir el ACoS país ≤25 %.

## 15. Embudo de cosecha Auto → Frase → Exacta (en curso)
1. **Fase A (2026-11-15):** `npm run ads:create-phrase` crea por país `PF | <CC> | MANUAL | FRASE` PAUSADA, sin keywords ni anuncios, grupo «Frase» a 0,30 € (ES 3 €/día, DE/FR 2, IT 1,5). Idempotente; simulacro salvo `ADS_APPLY=1`. `ads:sync-reports` archiva cada día el informe de términos en `backend/data/ads-reports/history/searchTerms_<profileId>_<fecha>.json` (120 días).
2. **Fase B — agente autónomo (desde 2026-11-15, decisión del usuario: sin propuestas ni aprobaciones):** `npm run ads:funnel` (`funnel.ts` + `scripts/ads-funnel.ts`) corre a diario en `run_ads_daily.sh` tras el optimizador y aplica en Amazon (`ADS_FUNNEL_APPLY=0` → solo plan).
   - Reglas: → EXACTA con ≥ 2 pedidos, ACoS < 25 % y ≥ 8 clics en Auto+Frase, o salto desde Auto con ≥ 3 pedidos y ACoS < 15 % (puja CPC + 10 %, 0,15-1,50 €); → FRASE desde Auto con ≥ 1 pedido y ACoS < 35 % (puja = CPC, mín. 0,15 €); búsquedas de ASIN que cumplen la regla exacta → campaña ASIN. Se omite lo que ya existe en destino.
   - Aplicación: grupo nuevo «<Nivel> | <búsqueda>» en la campaña destino con hasta 5 SKUs que vendieron con esa búsqueda y tienen stock + Buy Box (si ninguno, espera sin consumir cupo), keyword/target a la puja de entrada, y después negativa exacta / de producto en cada grupo de origen. Activa la campaña FRASE si estaba pausada.
   - Cupo: 10 subidas/país/día, 5 si el ACoS país > 35 % (cuentan las ya hechas ese día).
   - Prueba de 14 días: fracaso (ACoS > 40 % o ≥ 2 € sin ventas) → pausa el grupo, borra las negativas de origen y bloquea la búsqueda 60 días; con ventas y ACoS ≤ 40 % → consolidada (las de FRASE siguen optando a EXACTA); sin datos → sigue en prueba. Estado en `ads_funnel-state_<profileId>.json`; todo al Change Log.
3. **Fase C — Brand Analytics × Ads (desde 2026-11-15):** `ads:sqp-sync` (un país por día, lunes-jueves) descarga Search Query Performance de los ASINs del piloto + los 36 anunciados con más ventas/gasto del país (hasta 3 informes por ejecución). `npm run ads:funnel-insights` (`brand-analytics/funnelInsights.ts`) corre a diario antes del embudo: suma las últimas 4 semanas por (ASIN, búsqueda) y cruza con los términos de Ads. Guarda `ads_sqp-insights_<profileId>.json` y los viernes (o `ADS_INSIGHTS_PDF=1`) el informe `informes-ads/embudo-AAAA-MM-DD.pdf` con: 1) escalar (≥ 2 compras y cuota de compras ≥ cuota de clics → EXACTA; 1 compra → FRASE; incluye orgánico), 2) listing (fuga por ASIN frente a las tasas del mercado en las mismas búsquedas: CTR, carrito/clic, compra/carrito < 0,5 × mercado con ≥ 300 impresiones / 20 clics / 5 carritos; y fugas de clic en búsquedas concretas), 3) oportunidades (vende pero < 5 % de impresiones con ≥ 200 búsquedas), 4) cortar (Ads ≥ 2 € sin ventas y SQP ≥ 10 clics del ASIN sin compras), 5) evolución de la cuota de compras. Los cambios de listing quedan como recomendación (no se tocan fichas).
4. **Fase D — SQP como segunda señal del agente (desde 2026-11-15):** `ads:funnel` añade como candidatas las búsquedas «escalar» del análisis (< 8 días), anunciadas con los SKU de ese ASIN con stock y Buy Box, puja = CPC de Ads + 10 % o 0,25 € (exacta) / 0,20 € (frase) sin historial, y con negativa en los grupos Auto/Frase donde Ads ya la pagaba. Las búsquedas «cortar» se negativizan (exacta) en los grupos Auto/Frase que gastaron en ellas, máx. 10 búsquedas/día. Mismo cupo diario, prueba de 14 días y reversión que la Fase B.
5. **Pendiente:** ajuste de puja por ubicación (parte superior de búsqueda) para ganadoras, puja sugerida de Amazon como techo y presupuesto intradía.

## 16. Agente de listings: título y bullets (autónomo)

`npm run listings:copy-agent` (`backend/scripts/listing-copy-agent.ts`, lógica en `backend/src/modules/listing-copy/listingCopy.ts`), diario en `run_ads_daily.sh` tras `ads:funnel`.

- **Alcance:** solo listings con `brand` = ROCKING GIFTS, en ES/DE/FR/IT. Solo `item_name` y `bullet_point`. **Nunca precios ni imágenes.**
- **Candidatos** (Search Query Performance, 12 semanas): fuga de CTR o de carrito frente al mercado (`listingLeaks`, salvo las de precio), o búsquedas que convierten y cuyas palabras no aparecen en el título ni en los bullets. Ordenados por impresiones.
- **Límites:** 3 ASINs por país y semana; 28 días de enfriamiento por ASIN; un ASIN con un cambio en prueba no se vuelve a tocar.
- **Redacción:** Claude Code (`claude -p --model sonnet`, suscripción del usuario; `CLAUDE_BIN` para otra ruta) en el idioma del marketplace, solo con datos del texto actual.
- **Controles:** el título empieza por la marca, ≤ 200 caracteres, sin caracteres prohibidos ni palabras repetidas > 2 veces; 3–5 bullets ≤ 500 caracteres; sin precios ni palabras promocionales (ES/DE/FR/IT/EN). Después, `PATCH` con `mode=VALIDATION_PREVIEW`; solo se publica si Amazon no devuelve errores.
- **Copia y reversión:** el título y los bullets originales se guardan en el snapshot `listing-copy:state:<CC>`. A los 28 días se comparan compras/impresión (CTR si antes no había compras) frente a los 28 días anteriores. Si caen más de un 15 %, se restaura el original. Con menos de 300 impresiones se espera hasta 56 días y luego se mantiene. Si el título publicado ya no es el del agente, se marca `overridden` y no se toca.
- `LISTING_COPY_APPLY=0` solo propone. Informe: `informes-ads/listing-copy-AAAA-MM-DD.txt`.

### 11.x Pausa en el mínimo de puja
Si una keyword o segmentación ya está en la puja mínima (≤ 0,10 €) y sigue perdiendo (≥ 2 € sin ventas, o ACoS > 50 % con ≥ 2 €), recortar ya no sirve: el regulador la pausa (`state: PAUSED`) y lo registra en el changelog como «pausada».

### 11.y Pausa por pérdidas del producto
`backend/src/modules/advertising/profitPause.ts`, en `ads:daily` tras la guardia de stock. Si un SKU pierde ≥ 10 € tras publicidad en 30 días, con gasto ≥ 8 € y sin ventas o ACoS > 50 %, se pausan todos sus anuncios en las campañas PF (estado en `ads:guard:<pid>` → `profitPaused`; la guardia de stock no los reactiva). A los 30 días en pausa (ventana limpia) se reactiva una vez para reintentar con las pujas ya recortadas; si a los ≥ 14 días vuelve a perder, la pausa es definitiva. `ADS_PROFIT_PAUSE=0` lo desactiva.

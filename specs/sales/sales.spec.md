# Especificación SDD: Sales (Ventas y Pedidos)
**Módulo:** `sales`  
**Versión:** 1.4.0  
**Estado:** Activo  

---

## 1. Propósito y Alcance
Ingesta, normalización y análisis de pedidos (Orders API y Reports API). Seguimiento de facturación bruta, unidades vendidas, ticket medio y velocidad de venta por marketplace y ASIN.

## 2. Reglas de Negocio
1. **Estados de Pedido:**
   - `Pending`: No sumar a ingresos definitivos (aún no se ha verificado el pago del cliente).
   - `Shipped`: Confirmado y facturable.
   - `Canceled`: Excluir de métricas de facturación real.
2. **Atribución de Ventas:** Separación transparente entre ventas orgánicas y ventas atribuidas a publicidad (PPC).
3. **Consolidación Multidivisa:** Normalización a divisa base (`EUR`) utilizando tipos de cambio diarios si se opera en múltiples marketplaces europeos.
4. **Facturación bruta = columna «Ventas» de Sellerboard:** Para cada línea de pedido, la facturación bruta es `item-price + shipping-price` (ambos con IVA incluido, tal como los da el informe de Amazon). Las promociones (`item-promotion-discount`, `ship-promotion-discount`), el envoltorio de regalo y los impuestos (`item-tax`, `shipping-tax`) se muestran como desglose, pero no se suman. Los pedidos cancelados quedan excluidos y las devoluciones se restan de la facturación neta. Comprobado contra Sellerboard el 2026-12-10 (pedido de 2 × 19,95 € + 3,99 € de envío = 43,89 € de «Ventas»). Si faltan días en `ventas_2026.csv`, se rellenan lanzando el workflow `sync-snapshots.yml` a mano con `sales_days` mayor (p. ej. 90).

5. **Mismas cifras en web (PrestaShop), Cdiscount y Temu que en Amazon:** `sync_external_sales.py` escribe sus pedidos en el formato del informe de pedidos de Amazon y sus reembolsos en el de `devoluciones_<año>.csv`, de modo que la facturación bruta, devoluciones, neta, IVA, unidades, pedidos, ticket medio y comparativa con el año anterior se calculan igual en todos los canales.
   - Precios con IVA en `item-price`/`shipping-price`; el IVA incluido va en `item-tax`/`shipping-tax` (Cdiscount: tipo de la línea, 20 % por defecto; Temu: IVA ES 21 % por defecto cuando `bg.order.amount.query` no está autorizado en el token).
   - Fechas en UTC (PrestaShop guarda hora de la tienda, `PS_TIMEZONE`, por defecto Europe/Madrid; Temu devuelve timestamps epoch UTC).
   - Estados: cancelado/error de pago → `Cancelled`; pagado → `Shipped`; sin pagar → `Pending` y, pasados 15 días, `Cancelled` (no se cobró). Cdiscount: rechazado/cancelado → `Cancelled`, pendiente de aceptar/enviar → `Pending`. Temu (`parentOrderStatus` / `orderStatus`): `3` (cancelado) → `Cancelled`; `1`/`2` (pendiente/sin enviar) → `Pending`; `4`/`5`/`41`/`51` (enviado/recibido/parcial) → `Shipped`.
   - Precios de Temu: se intenta primero `bg.order.amount.query` por `parentOrderSn` para obtener el importe exacto cobrado; si el `access_token` devuelve `3000032` (sin permiso), se recurre al precio de venta actual (`price.retailPrice`) de `bg.local.goods.detail.query` dejando aviso en logs, y se guarda sin envío ni descuentos históricos hasta que Seller Center autorice el permiso.
   - Reembolso (PrestaShop estado 7; línea Cdiscount reembolsada/devuelta): la venta se mantiene en su fecha y se escribe una devolución (`reason = REFUNDED`) en la fecha del reembolso en `devoluciones_prestashop_<año>.csv` / `devoluciones_cdiscount_<año>.csv` / `devoluciones_temu_<año>.csv`, que el backend lee junto a las de Amazon.
   - Una devolución se valora siempre con el precio del producto de su línea de pedido (sin envío), buscando el pedido en todos los ficheros de ventas 2025/2026, igual en la tabla y en el desglose aunque el pedido sea de otro periodo.

## 3. Endpoints y Operaciones
- `GET /api/sales/overview`: Resumen MTD (Month to Date), YTD (Year to Date) y comparativas interanuales.
- `GET /api/sales/by-asin`: Desglose de ventas, unidades e ingresos por producto.
- `GET /api/sales/forecast`: Previsión de cierre del mes en curso por canal, neta y bruta (§2.4).
- `GET /api/sales/hourly-velocity`: Velocidad de pedidos por franjas horarias (útil para dayparting de PPC).

### 2.1 Desglose de Logística (FBA vs FBM) en Ventas
- **Métrica de Despacho (Unidades Vendidas):** La tarjeta "Logística de Envíos (Ventas FBA vs FBM)" reporta las unidades de pedidos confirmados y despachados por Amazon (AFN / FBA) vs las despachadas directamente por el vendedor (MFN / FBM) dentro del periodo de tiempo seleccionado.
- **Diferenciación con Inventario Físico:** Esta métrica NO refleja el stock físico disponible en tiempo real en los almacenes (el cual reside en el módulo de inventario y oscila actualmente en ~691 uds FBA disponibles).

### 2.2 Desglose Detallado de Ventas por Producto
- **Columna Canal:** La vista de desglose por producto (`PeriodSalesDetailResult.products`) incluye los canales de venta (`channels: string[]`) donde se vendió cada referencia (p. ej. `Amazon.es`, `Amazon.de`, `PrestaShop`, `Cdiscount`, `Temu`). En la interfaz se presenta una columna "Canal" previa a "Producto / Referencia" mostrando badges identificativos con el marketplace/canal correspondiente.

### 2.3 Presentación del panel de Ventas
- **Neta / Bruta:** un único selector gobierna chips de canal, indicadores, gráfico y comparativa. El importe y su variación interanual se calculan siempre con la misma métrica (`frontend/lib/salesMetrics.ts`). Las tablas que muestran ambas columnas indican en la cabecera cuál es cada una.
- **YTD y MTD:** con «Todo el año» en curso, junto a la facturación del año (YTD) aparece la del mes en curso (MTD), del snapshot `sales:this_month`, comparada con los mismos días del año anterior. Sigue el canal y Neta/Bruta; en los demás periodos no se muestra.
- **Ticket medio:** el informe no trae pedidos de 2025, así que la variación interanual es la del precio por unidad y se rotula «Por unidad».
- **Devoluciones de 2025 ausentes:** si Amazon tiene ventas en 2025 y devoluciones en 2026, pero 0 € devueltos en 2025, los datos no se cargaron (falta `devoluciones_2025.csv`). El panel no muestra variación de devoluciones y avisa de que la neta de 2025 está sobrevalorada.
- **Composición:** producto + envíos = bruta. El IVA se muestra como incluido; promociones y otros, como informativos.

### 2.4 Previsión del mes en curso
Código: `backend/src/modules/sales/salesForecast*.ts` y `salesDaily.ts`; tarjeta `frontend/components/sales/SalesForecastCard.tsx`.
- **Cálculo:** vendido hasta el último día completo + para cada día restante, la media de ese día de la semana en los últimos 28 días × (temporada)^peso. Temporada = media de 7 días del año pasado alrededor del mismo día (364 días antes) ÷ media del año pasado en los mismos 28 días. El peso es 0 si el resto del mes difiere menos de un 16 % (e^0,15) de esas cuatro semanas, sube de forma lineal (en logaritmo) y es 1 a partir de un 49 % (e^0,40). Sin ventas el año pasado, el peso es 0.
- **Último día completo:** ayer, o el día anterior a la última venta cargada si los datos están atrasados (manda la última venta de Amazon, no la de otros canales). Hoy no cuenta nunca. Si no hay datos del mes, el endpoint falla y se conserva la previsión anterior.
- **Margen:** el mismo cálculo se repite en los meses anteriores (hasta 12, solo los que tienen un año de historia) como si solo se conociera hasta ese día. La amplitud es el percentil 80 del error (8 de cada 10 de esos meses acabaron dentro), tomando el máximo desde ese día hasta fin de mes para que nunca se ensanche. El mínimo no baja de lo ya vendido.
- **Datos insuficientes:** sin cifra si el canal tiene ventas en menos de 45 de los últimos 90 días, menos de 3 meses comprobables, margen > 50 % o error medio > 25 %.
- **Presentación:** una línea bajo los indicadores (importe, margen y variación sobre el año anterior); el gráfico y el error medio se abren con «Ver gráfico».
- **Canal y métrica:** respeta los filtros de canal y Neta/Bruta. Los canales se calculan por separado, así que su suma no coincide exactamente con el total. La tarjeta se oculta al ver un mes pasado o un rango a medida.
- **Control de acierto:** `publish-snapshots.ts` guarda cada día la previsión en `sales:forecast:history` (24 meses) y publica `sales:forecast` con la comprobación del mes anterior: la previsión más cercana al día 15 frente al cierre real. Si no puede leer el histórico, no escribe nada.
- **Referencia (neta, mar–nov 2026):** error medio 8,2 % el día 3, 5,1 % el día 10, 4,9 % el día 15, 3,6 % el día 20 y 1,8 % el día 25; peor caso, noviembre por el Black Friday (hasta 33 % a principios de mes).

### 2.5 Años naturales
Nada en el módulo depende de un año concreto; el 1 de enero no hay que tocar nada.
- **Ficheros:** uno por año (UTC) y origen: `ventas_<año>.csv`, `ventas_{prestashop,cdiscount,temu}_<año>.csv` y sus `devoluciones_*`. Cada línea va al fichero del año de su fecha (`sales_files.py`); un pedido de diciembre que cambia en enero se actualiza en el suyo. El backend los localiza con `backend/src/lib/salesFiles.ts` y un periodo a caballo de dos años lee ambos. El workflow los conserva en su caché con comodines (`ventas_*.csv`, `devoluciones_*.csv`).
- **Comparativa:** siempre con las mismas fechas del año anterior. 2025 no se ofrece como año propio porque no hay 2024.
- **Snapshots:** `sales:year-<año>` del año en curso y del anterior, y `sales:month-<año>-<mes>` desde el diciembre anterior; los más antiguos se quedan como se publicaron por última vez.
- **Panel:** se elige cualquier año desde 2026; el rango a medida y «Varios meses» tienen selector de año. Si el año nuevo aún no tiene datos (antes de la primera sincronización de enero), se abre el anterior. Los periodos que abarcan dos años se rotulan «actual» y «año anterior».
- **BSR y Funnels:** toman sus productos de las ventas de los últimos 365 días, no del año natural.

## Reposición FBA
Agregar en servidor las unidades Shipped de pedidos FBA Amazon.* de los
últimos 7, 30 y 60 días completos (Madrid), por SKU, sobre sales:details
mensual de informes SP-API. Sin PII al cliente. Si faltan meses, están
desactualizados o no hay coincidencias, indicar respaldo FbaStock.
365 días permanece en FbaStock. Excluir devoluciones del cálculo de demanda
bruta y excluir pedidos pendientes para no duplicar reservas.

## Inteligencia de producto (local)
Generar un corte privado a partir del Excel de clasificación, catálogo ES y ventas normalizadas. No publicar datos en public ni incluir identificadores de pedido. Grano SKU exacto, conservando ventas sin ficha. Proponer equivalencias FBA solo para clasificación, nunca duplicar ventas. Separar asignaciones por título, referencia, sufijo y corrección manual. Persistir cambios locales y exportarlos con el corte. Ranking por familia, subfamilia, proveedor y SKU. Comparar con el mismo intervalo de meses del año anterior según disponibilidad. Ventas en EUR Shipped según regla 4. Beneficio y margen ponderado solo en la vista independiente del histórico Ventas 365, sin acumular con pedidos. Señalar SKU activos sin ventas y pérdidas históricas, sin acciones automáticas.

## Inteligencia de producto en Supabase (sustituye la carga local en web)
GET /api/catalogo, tras autenticación, devuelve JSON comprimido con gzip (application/octet-stream): items por SKU y events [SKU, fecha UTC, canal, unidades, céntimos brutos, beneficio histórico o null]. Base privada en Storage product-intelligence/base.json.gz. Sustituir cada mes con sales:details:AAAA-MM disponible en snapshots, conservando el histórico independiente y los meses sin snapshot. Excluir Non-Amazon, divisas distintas de EUR y estados distintos de Shipped. No devolver pedidos, clientes ni ubicaciones. Nuevas referencias sin evidencia quedan pendientes. POST /api/catalogo con sku, familia, subfamilia y proveedor guarda una corrección compartida por SKU independiente del refresco de pedidos. Sin cambios en Amazon. La web no requiere archivo.

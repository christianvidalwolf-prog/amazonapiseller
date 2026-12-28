# Especificación SDD: Inventory (Stock FBA & FBM)
**Módulo:** `inventory`  
**Versión:** 1.0.0  
**Estado:** Activo  

---

## 1. Propósito y Alcance
Control bidireccional de existencias en almacenes de Amazon (FBA) y almacén propio (FBM). Sincronización con archivos locales/ERP (`signes_sgi_amazon.csv`) y previsión de días de cobertura para evitar roturas de stock o sobrecostes por almacenamiento prolongado (IPI score).

## 2. Métricas y Conceptos Clave
- **FBA Sellable Units:** Unidades disponibles para compra inmediata en centros logísticos.
- **FBA Reserved / Inbound:** Unidades en tránsito hacia los almacenes de Amazon o reservadas para pedidos de clientes.
- **Days of Supply (Días de Cobertura):** `(Stock Disponible + Stock en Tránsito) / Ventas Promedio Diarias (últimos 30 días)`.
- **Nivel de Alerta:**
  - `CRITICAL_LOW`: Días de cobertura < 14 días (riesgo inminente de perder ranking y Buy Box).
  - `OVERSTOCK`: Días de cobertura > 90 días (riesgo de cargos por almacenamiento de inventario envejecido).
  - `OPTIMAL`: Entre 30 y 60 días de cobertura.

## 3. Endpoints y Operaciones
- `GET /api/inventory/summary`: Estado global de inventario, valoración total de stock y distribución FBA vs FBM.
- `GET /api/inventory/alerts`: Productos en situación de rotura de stock inminente o sobrestock.
- `POST /api/inventory/sync-local`: Sincronización con los ficheros CSV locales de stock del almacén.

## 4. Envíos FBA entrantes y Discrepancias
- Especificación dedicada en `specs/inventory/fba-shipments.spec.md` (módulo `fba-shipments`, endpoints `/api/fba-shipments*`, Claim Pack y tracker en `fba-shipments:claims`).

## Vigilante FBA (listings inactivos con stock)
- Diario a las 7:00 (Europe/Madrid), `.github/workflows/agents-inactive-listings.yml` → `backend/scripts/agents/inactive-listings.ts`: escanea, clasifica, corrige por API y verifica en ES/DE/FR/IT. Contrato y guardrails en `specs/inventory/inactive-listings-agents.spec.md`.
- El vigilante anterior (`.github/workflows/watch-inactive-fba.yml`, solo lectura) queda para ejecución manual; escribe el mismo informe compatible en `alerts:fba-inactive:last-run`.
- Países ES/DE/FR/IT (`INACTIVE_AGENTS_COUNTRIES`). Por país: FBA Inventory `getInventorySummaries` (granularidad marketplace), SKU con `fulfillableQuantity > 0`; Listings Items `getListingsItem` (`summaries,issues,attributes`, `issueLocale=es_ES`). Inactivo = estado sin `BUYABLE` o SKU inexistente en ese marketplace; motivo = issues `ERROR`. Los `amzn.gr.*` (Grade and Resell, creados por Amazon) no cuentan cuando no existen en un marketplace.
- El correo diario sale del equipo de agentes (Gmail SMTP, `smtp.gmail.com:465`, `nodemailer`, secretos `GMAIL_USER` y `GMAIL_APP_PASSWORD`) a `ALERT_EMAIL_TO`; sin incidencias no envía. Informe completo en Supabase `rules:inactive-listings:last-run`, más el formato compatible `alerts:fba-inactive:last-run`.
- Guardrails: simulación por defecto, tope `INACTIVE_AGENTS_MAX_FIXES` (60/día), 2 intentos por caso, `VALIDATION_PREVIEW` antes de crear ofertas/GPSR, y nunca toca `blocked_skus.txt` ni el precio B2B.

## SKU bloqueados (`blocked_skus.txt`)

SKU retirados para siempre. Se borran a mano de Amazon en todos los países (Listings Items DELETE) y no se vuelven a listar:
- `sync_daily_stock_amz.py` (feed de las 9:00) los envía con stock 0 y sin precio aunque el STOCK AMZ traiga unidades, y así quedan también a 0 en la copia de Supabase `stock:latest:*`. Para un SKU ya borrado Amazon rechaza el `PARTIAL_UPDATE`, así que no lo recrea.
- `npm run listings:reactivate` nunca los recrea, ni siquiera con `SKUS=`.
- `create_listings_eu.py` no los da de alta.

Para retirar un SKU: añadirlo al fichero (uno por línea) y borrarlo en Amazon. Para volver a venderlo: quitarlo del fichero.

## Reposición FBA · /dashboard/replenishment

El Mac lee cada hora ~/Stock/fba-replenishment/public/data.json y publica en
snapshots (replenishment:v1) únicamente el resumen de fecha de Madrid y campos
de producto validados. Conservar la última versión válida ante errores o datos
anteriores. El panel autenticado lee desde servidor, avisa tras 30 horas y
permite actualizar. Sin pedidos, feeds ni cambios en Amazon.
Mostrar unidades por SKU en 7/30/60/365 días, proveedor, disponible Amazon,
enviado, reservado, cobertura y sugerencia original de FbaStock. Separar
reservas de envíos. Tratar cantidades negativas del proveedor como cero.
Agrupar duplicados idénticos y señalar los SKU ambiguos para revisión manual.
Excluir bloqueados de sugerencias. Filtrar por disponibilidad, proveedor,
texto, roturas con demanda, retorno de stock y baja rotación. Ordenar por
ventas del periodo elegido o urgencia. No sumar ventas entre filas ambiguas.

### Stock directo en reposición (sustituye el stock y la sugerencia anteriores)
El servidor consulta getInventorySummaries de España A1RKKUPIHCS9HS con
detalles y todas las páginas. POST /api/replenishment protegido por sesión
y mismo origen fuerza actualización. El Mac actualiza la copia de respaldo
replenishment:fba:es:v1 cada 15 min. Al abrir o refrescar el panel consultar
Amazon si la copia tiene más de 15 minutos. Identificar hora, fuente y errores.
No sustituir datos ausentes por ceros. Validar SKU y ASIN. Sin coincidencia
mostrar desconocido y omitir propuesta. Conservar bloqueos y ambigüedades.
Demanda diaria = 50% ventas7/7 + 30% ventas30/30 + 20% ventas60/60.
Objetivo 30 días redondeado hacia arriba. Restar disponible, enviado y en
recepción. Mostrar reservas y preparación por separado sin sumarlas. Limitar
por proveedor. Cobertura en días completos con el mismo stock proyectado.
Conservar ventas y proveedores del informe hasta validar ventas por SKU.
La demanda para los tres periodos procede del agregado descrito en
specs/sales/sales.spec.md. FbaStock queda como respaldo de ventas.

## Stock central (28-12-2026)
El cálculo de Amazon FBM, PrestaShop y Cdiscount reside en stock_central. El Mac conserva los datos, las plantillas aprobadas y las credenciales de proveedores. Durante la comparación, la ejecución productiva es única y se replica solo el cálculo en un directorio temporal con los mismos feeds, sin enviar a tiendas. Comparar por SKU y canal, con mínimos, máximos y precio base, incluyendo ausencias y duplicados. Presentar los cambios efectivos del feed Amazon ES/DE/FR/IT tras las reglas vigentes. Las salidas de prueba nunca son candidatas para la subida de las 09:00.

GET /api/stock-central entrega un informe privado comprimido, sin credenciales ni datos de compradores. Almacenar estados por día, fuentes y diferencias en un bucket privado de Supabase. Si falla el cálculo mostrar el error o la fecha del último informe válido. Un día cuenta una sola vez. No retirar la ejecución antigua hasta siete días consecutivos coincidentes, sin anomalías críticas ni cambios en las reglas comparadas. Mantener copias XLSM con macros, CSV y XLSX y posibilidad de reversión. No activar envíos adicionales ni modificar las existencias FBA.

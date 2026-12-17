# Especificación SDD: Envíos FBA y Control de Discrepancias (`fba-shipments`)
**Módulo:** `fba-shipments`  
**Versión:** 1.0.0  
**Estado:** Activo  

---

## 1. Propósito y Alcance
Control integral de todos los envíos entrantes (*Inbound Shipments*) enviados hacia los centros logísticos de Amazon FBA:
- Seguimiento de estado del envío (`WORKING`, `READY_TO_SHIP`, `SHIPPED`, `IN_TRANSIT`, `DELIVERED`, `CHECKED_IN`, `RECEIVING`, `CLOSED`, `CANCELLED`, `ERROR`).
- Comparativa por línea SKU / FNSKU entre unidades enviadas (`QuantityShipped`) y unidades recibidas (`QuantityReceived`).
- Detección automática de discrepancias, valoración económica mediante el coste unitario COGS (Sellerboard), cruce automático con reembolsos FBA de Amazon y flujo semi-automatizado de reclamación (*Claim Pack* + enlace directo a *Reconcile* + tracker persistente de casos).

---

## 2. Fuentes de Datos y Restricciones ToS / SP-API

### 2.1 Endpoints SP-API
- **Fulfillment Inbound API `v0`:**
  - `GET /fba/inbound/v0/shipments` (`rateLimitKey: "fulfillmentInbound.getShipments"`).
    - **Regla crítica:** cuando `QueryType=DATE_RANGE`, Amazon exige obligatoriamente `ShipmentStatusList` (`400 InvalidInput` si se omite). En `QueryType=NEXT_TOKEN`, solo enviar `QueryType`, `NextToken` y `MarketplaceId`.
  - `GET /fba/inbound/v0/shipmentItems` (`rateLimitKey: "fulfillmentInbound.getShipmentItems"`) en modo `DATE_RANGE` (200 ítems/página) para minimizar llamadas.
  - `GET /fba/inbound/v0/shipments/{shipmentId}/items` (`rateLimitKey: "fulfillmentInbound.getShipmentItemsByShipmentId"`) como fallback para envíos no cancelados que no devuelvan ítems en la consulta masiva.
- **Reembolsos FBA:**
  - Reutilizar primero el snapshot `finance:reimbursements` (o en su defecto el último reporte `DONE` de `GET_FBA_REIMBURSEMENTS_DATA`) para no agotar la cuota `reports.createReport`.
- **Fechas de creación:**
  - `v0` no incluye campo `CreatedDate`; extraer la fecha del `ShipmentName` cuando sigue el patrón `"FBA STA (DD/MM/YYYY HH:MM)-..."` o `"FBA (DD/MM/YYYY HH:MM)"`.

### 2.2 Restricción Amazon ToS (No automatización no autorizada de Seller Central)
- Amazon SP-API **no expone ningún endpoint público** para abrir casos de Seller Support programáticamente.
- Prohibido implementar scraping, bots de navegador ni envío automático de formularios en Seller Central.
- La automatización se resuelve de forma 100 % conforme a ToS mediante:
  1. Detección automática de discrepancias y cálculo de elegibilidad.
  2. **Generador de *Claim Pack* en 1 clic:** plantilla lista para copiar en español e inglés (`ES`/`EN`), tabla de SKUs afectados, checklist de documentación (factura comercial, POD/albarán, etiquetas de caja) y deep-link directo a `https://sellercentral.amazon.es/fba/inbound-shipment/summary/{shipmentId}/reconcile`.
  3. Persistencia de seguimiento (`caseId`, estado, notas, checklist, importe reembolsado) y auto-conciliación con reembolsos FBA.

### 2.3 Cumplimiento Amazon DPP / PII
- Prohibido persistir en Supabase o devolver en APIs los campos de dirección de origen (`ShipFromAddress`, nombres de contacto o direcciones físicas) devueltos por SP-API.

---

## 3. Reglas de Cálculo y Máquina de Estados

### 3.1 Discrepancias y Valoración Económica
- Por cada línea del envío:
  - `discrepancyUnits = quantityReceived - quantityShipped`
  - `missingUnits = Math.max(0, quantityShipped - quantityReceived)` (faltante reclamable)
  - `overageUnits = Math.max(0, quantityReceived - quantityShipped)` (excedente informativo)
- Valoración económica (`estimatedLossEur`):
  - Cruce en lote por SKU contra `costs:products:*` de Sellerboard (`getSellerboardCostsBatch`).
  - Si existe `unitCost`, `estimatedLossEur = round2(missingUnits * unitCost)`.
  - Si falta el coste en Sellerboard, `cogsMissing = true` y `estimatedLossEur = null` (**nunca** inventar `0 €` ni rellenar datos simulados). En el agregado del envío se suma el coste conocido y se reporta `cogsMissingSkus`.

### 3.2 Cruce Automático con Reembolsos FBA
- Solo son elegibles para conciliación de entrada los registros de `GET_FBA_REIMBURSEMENTS_DATA` sin `amazonOrderId` (o cuyo motivo no sea `CustomerReturn` ni `Reimbursement_Reversal`) y con motivo compatible con inventario/entrada (`/inbound|lost|damaged|missing/i`).
- Cada `reimbursementId` se asigna como máximo a **un único envío**:
  1. Prioridad 1 (`CASE_ID`): coincidencia exacta con el `caseId` guardado manualmente en el seguimiento del envío.
  2. Prioridad 2 (`SKU_DATE`): SKU o FNSKU presente en las líneas con faltantes del envío y `approvalDate >= createdAt` (con margen de -24h por zonas horarias).

### 3.3 Máquina de Estados de Reclamación (`FbaClaimStatus`)
1. `REIMBURSED`: existe seguimiento manual `REIMBURSED`, o hay reembolso automático conciliado que cubre el importe/unidades o supera 0 € sin caso rechazado/cerrado.
2. `CASE_OPENED` / `REJECTED` / `CLOSED_NO_ACTION`: prevalece el estado registrado manualmente por el usuario si no se ha conciliado un reembolso.
3. `NO_DISCREPANCY`: `totalMissingUnits === 0`.
4. `PENDING_RECEIVING`: `totalMissingUnits > 0` pero el envío sigue activo (`WORKING`, `READY_TO_SHIP`, `SHIPPED`, `IN_TRANSIT`, `DELIVERED`, `CHECKED_IN`, `RECEIVING`).
5. Para envíos `CLOSED` o `ERROR` con faltantes (`totalMissingUnits > 0`):
   - `DETECTED`: `< 14` días desde `createdAt` (o fecha desconocida).
   - `ELIGIBLE`: entre `14` y `270` días desde `createdAt` (ventana activa; `claimDeadlineAt = createdAt + 270 días`).
   - `EXPIRED`: `> 270` días desde `createdAt` sin caso abierto ni reembolso.

---

## 4. Contratos HTTP y Persistencia Supabase

### 4.1 Claves en tabla `snapshots` de Supabase
- `fba-shipments:snapshot`: payload completo del panel generado por `publish-snapshots.ts`.
- `fba-shipments:claims`: diccionario `{ [shipmentId]: FbaShipmentClaimRecord }` con las acciones humanas (persistencia local de respaldo en `backend/data/fba-shipments-claims.json`).

### 4.2 Endpoints Backend (`/api/fba-shipments`)
- `GET /api/fba-shipments?days=365&refresh=false&status=&claimStatus=&onlyDiscrepancies=&search=`: devuelve `FbaShipmentsDashboardResponse`.
- `GET /api/fba-shipments/:shipmentId`: devuelve detalle de un envío (`FbaShipmentRecord`).
- `POST /api/fba-shipments/sync`: fuerza refresco contra SP-API y devuelve `FbaShipmentsDashboardResponse`.
- `PATCH /api/fba-shipments/:shipmentId/claim`: actualiza `status` (`DETECTED | ELIGIBLE | CASE_OPENED | REIMBURSED | REJECTED | CLOSED_NO_ACTION`), `caseId`, `notes`, `checklist` (`{ invoice, pod, boxLabels }`) y `reimbursedAmountManual`.

### 4.3 Regla de No Datos Simulados
- Si SP-API o Supabase fallan, el backend/API de Next.js debe responder con error clasificado (`4xx`/`5xx`) y mensaje explícito en español. Nunca devolver datos demo o inventados.

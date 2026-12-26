# Especificación SDD: Sincronización Local de Stock & ERP
**Módulo:** `external-integrations/stock-sync`  
**Scripts vinculados:** `auto_update_stock.py`, `auto_update_stock_fast.py`  
**Ficheros de datos:** `signes_sgi_amazon.csv`  
**Versión:** 1.0.0  

---

## 1. Propósito y Alcance
Gobierna la integración y sincronización de stock físico procedente del sistema ERP/proveedor (`signes_sgi_amazon.csv`) hacia el inventario FBM/FBA de Amazon Seller Central mediante feeds SP-API.

## 2. Reglas Contractuales de Negocio
1. **Regla de Stock Cero (Protección contra roturas):**
   - Si un SKU aparece en el catálogo pero no existe en el CSV local, o su cantidad es `<= 0`, su stock publicado en Amazon debe actualizarse a `0` para evitar cancelaciones involuntarias de pedidos.
2. **Buffer de Seguridad (Safety Stock):**
   - Posibilidad de aplicar un factor de reserva: `stock_amazon = max(0, stock_csv - safety_buffer)`.
3. **Idempotencia y Lotes:**
   - La ingesta procesa cambios en lotes atómicos (chunks) evitando duplicar feeds si las cantidades no han variado desde la última comprobación (*diff check*).
4. **SKUs protegidos de la sincronización FBM diaria:**
   - Todo SKU incluido en `protected_stock_skus.txt` se excluye de los feeds diarios que publican `fulfillment_channel_code=DEFAULT`; la sincronización no cambia sus existencias ni su precio FBM.
   - Esta exclusión no crea ni repone inventario FBA. El stock gestionado por Amazon se mantiene desde el inventario de Amazon y no debe ser sobrescrito por el feed FBM.

## 3. Manejo de Errores
- Si el archivo CSV está corrupto, vacío o con menos columnas de las esperadas, abortar la sincronización sin alterar el inventario existente y generar alerta inmediata.
- La subida local de las 09:00 mantiene intacto `purchasable_offer` en cada par SKU/país con precio manual o fijo publicado en Supabase. Continúa enviando stock y plazo de preparación. Así conserva precio normal, límites, promociones y B2B ya aceptados, aunque STOCK AMZ contenga importes anteriores.
- Si faltan credenciales o falla la lectura completa de reglas, el feed pasa a solo stock para todos los SKU durante esa ejecución. Nunca usa el precio del fichero como sustituto de unas reglas que no ha podido consultar.
- El paso posterior `sync_prices_stock.py --skip-manual` debe detenerse antes de enviar cambios si no puede cargar las reglas manuales. Nunca interpreta ese fallo como ausencia de precios manuales.

### Promociones FBM
En ES, DE, FR e IT solo incluir discounted_price para una promoción registrada
vigente e inferior al PVP. Sin promoción se omite el atributo. Nunca fabricar
descuentos a PVP con fechas del 1 al 2 de enero de 2026. La omisión en el
feed parcial no garantiza la retirada de descuentos ya publicados. Comprobar
por lectura posterior y preservar precios, límites y descuentos por cantidad.

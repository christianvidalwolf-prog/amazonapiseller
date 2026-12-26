#!/bin/bash
# ==============================================================================
# Envío Horario de Nuevas Fichas y Activación de Ofertas a Cdiscount Marketplace
# ==============================================================================

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
BASE_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API"
PYTHON="$BASE_DIR/.venv/bin/python"
LOG_DIR="/Users/christianvidalwolf/Stock/logs"
LOG_FILE="$LOG_DIR/cdiscount_hourly_creation.log"
LOCK_DIR="$LOG_DIR/.cdiscount_hourly_creation.lock"

# launchd puede volver a disparar la tarea mientras una reconciliación lenta
# sigue activa. En ese caso dejamos la ejecución actual y esperamos al siguiente
# intervalo, evitando carreras sobre el fichero de progreso y doble consumo de cuota.
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  echo "[$(date)] ⏭️ Ya hay una ejecución en curso; se omite este intervalo." >> "$LOG_FILE"
  exit 0
fi
trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT

mkdir -p "$LOG_DIR"

echo "" >> "$LOG_FILE"
echo "======================================================================" >> "$LOG_FILE"
echo "EJECUCIÓN HORARIA CDISCOUNT - $(date)" >> "$LOG_FILE"
echo "======================================================================" >> "$LOG_FILE"

cd "$BASE_DIR" || exit 1

# Mantener fresca la fuente de productos: sin este paso los artículos nuevos de
# Amazon FR no pueden entrar en la cola de Cdiscount aunque tengan stock.
CATALOG_FILE="$BASE_DIR/catalogo_amazon_fr.csv"
if [ ! -f "$CATALOG_FILE" ] || [ $(( $(date +%s) - $(stat -f %m "$CATALOG_FILE" 2>/dev/null || echo 0) )) -gt 86400 ]; then
  echo "[$(date)] 🔄 Actualizando catálogo Amazon FR para detectar productos nuevos..." >> "$LOG_FILE"
  "$PYTHON" "$BASE_DIR/download_amazon_fr_catalog.py" >> "$LOG_FILE" 2>&1 || \
    echo "[$(date)] ⚠️ No se pudo actualizar Amazon FR; se conserva el catálogo anterior." >> "$LOG_FILE"
fi

# 1. Refrescar la cola una vez por cada nuevo fichero diario de stock.
echo "[$(date)] 🔎 Comprobando catálogo/stock para actualizar la cola Cdiscount..." >> "$LOG_FILE"
"$PYTHON" "$BASE_DIR/refresh_cdiscount_candidates.py" --apply --if-stock-changed >> "$LOG_FILE" 2>&1
REFRESH_EXIT_CODE=$?
if [ "$REFRESH_EXIT_CODE" -ne 0 ]; then
  echo "[$(date)] ⚠️ Falló la reconciliación de catálogo/stock; se omiten altas nuevas por seguridad." >> "$LOG_FILE"
  "$PYTHON" "$BASE_DIR/push_all_product_sheets.py" --reconcile-only >> "$LOG_FILE" 2>&1
  exit "$REFRESH_EXIT_CODE"
fi

# 2. Enviar lote horario verificable (máximo 25 fichas por el límite del informe)
echo "[$(date)] 📤 Enviando lote de hasta 25 fichas de producto..." >> "$LOG_FILE"
"$PYTHON" "$BASE_DIR/push_all_product_sheets.py" --batch-limit 25 >> "$LOG_FILE" 2>&1
EXIT_CODE=$?

# 3. Reconciliar y sincronizar ofertas pendientes / nuevas
echo "[$(date)] 🔄 Sincronizando estado y ofertas en Cdiscount..." >> "$LOG_FILE"
"$PYTHON" "$BASE_DIR/push_all_product_sheets.py" --reconcile-only >> "$LOG_FILE" 2>&1

echo "[$(date)] 🏁 Fin de ejecución horaria (Código: $EXIT_CODE)" >> "$LOG_FILE"
exit $EXIT_CODE

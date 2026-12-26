#!/bin/bash
# Ejecutar todas las familias DCI para España en lotes de 20

SCRIPT_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
cd "$SCRIPT_DIR"

LOG_FILE="execution_es.log"
MP_ID="A1RKKUPIHCS9HS"
MP_NAME="ES"

echo "INICIO - $(date)" > "$LOG_FILE"

# Procesar en preview primero
for i in {1..13}; do
    echo "" >> "$LOG_FILE"
    echo "=== LOTE $i - PREVIEW ===" >> "$LOG_FILE"
    python3 run_dci_batch.py "$MP_ID" preview >> "$LOG_FILE" 2>&1
    # Si completó todas, salir
    if ! grep -q "Familias pendientes" progress_dci_$MP_NAME.json 2>/dev/null; then
        break
    fi
    sleep 5
done

# Procesar en submit
# Primero limpiar progreso
rm -f progress_dci_$MP_NAME.json

for i in {1..13}; do
    echo "" >> "$LOG_FILE"
    echo "=== LOTE $i - SUBMIT ===" >> "$LOG_FILE"
    python3 run_dci_batch.py "$MP_ID" submit >> "$LOG_FILE" 2>&1
    # Si completó todas, salir
    if ! grep -q "Familias pendientes" progress_dci_$MP_NAME.json 2>/dev/null; then
        break
    fi
    sleep 10
done

echo "" >> "$LOG_FILE"
echo "FIN - $(date)" >> "$LOG_FILE"

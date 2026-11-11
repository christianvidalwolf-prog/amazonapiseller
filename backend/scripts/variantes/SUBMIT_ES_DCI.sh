#!/bin/bash
# Script para ejecutar SUBMIT de familias DCI para España
# Usa solo familias con hijos DCI

SCRIPT_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
cd "$SCRIPT_DIR"

LOG_FILE="SUBMIT_ES_DCI.log"
MP_ID="A1RKKUPIHCS9HS"
MP_NAME="ES"

echo "===============================================================================" > "$LOG_FILE"
echo "INICIANDO SUBMIT DCI PARA $MP_NAME ($MP_ID) - $(date)" >> "$LOG_FILE"
echo "===============================================================================" >> "$LOG_FILE"

# Leer familias del spec DCI only (sin SOCKS)
python3 -c "
import json
with open('$SCRIPT_DIR/pilot_spec_dci_only_no_socks.json') as f:
    spec = json.load(f)
familias = [k for k, v in spec.items() if isinstance(v, dict) and 'children' in v]
for f in familias:
    print(f)
" > "$SCRIPT_DIR/families_es_dci.txt"

# Contar total
TOTAL=$(wc -l < "$SCRIPT_DIR/families_es_dci.txt")
echo "Total familias DCI a procesar: $TOTAL"
echo "Total familias DCI a procesar: $TOTAL" >> "$LOG_FILE"

# Procesar cada familia
COUNT=0
SUCCESS=0
FAILED=0

while read -r family; do
    if [ -z "$family" ]; then
        continue
    fi
    
    COUNT=$((COUNT + 1))
    echo "[$(date)] Submit $COUNT/$TOTAL: $family" | tee -a "$LOG_FILE"
    
    # Ejecutar submit y capturar resultado
    RESULT=$(python3 "$SCRIPT_DIR/run_single_family.py" "$MP_ID" "$family" submit 2>&1 | tee -a "$LOG_FILE")
    
    # Verificar resultado en el output directo
    if echo "$RESULT" | grep -q "✅ FAMILIA COMPLETADA CORRECTAMENTE"; then
        SUCCESS=$((SUCCESS + 1))
    else
        FAILED=$((FAILED + 1))
        echo "  ⚠️  FALLIDA" | tee -a "$LOG_FILE"
    fi
    
    # Esperar entre familias (reducido para mayor velocidad)
    sleep 0.1
done < "$SCRIPT_DIR/families_es_dci.txt"

echo "" >> "$LOG_FILE"
echo "===============================================================================" >> "$LOG_FILE"
echo "SUBMIT $MP_NAME COMPLETADO - $(date)" >> "$LOG_FILE"
echo "Éxitos: $SUCCESS, Fallos: $FAILED" >> "$LOG_FILE"
echo "===============================================================================" >> "$LOG_FILE"

echo ""
echo "==============================================================================="
echo "✅ SUBMIT $MP_NAME COMPLETADO"
echo "Éxitos: $SUCCESS, Fallos: $FAILED"
echo "Log: $LOG_FILE"
echo "==============================================================================="

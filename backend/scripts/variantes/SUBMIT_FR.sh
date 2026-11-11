#!/bin/bash
SCRIPT_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
cd "$SCRIPT_DIR"
LOG_FILE="SUBMIT_FR.log"
MP_ID="A13V1IB3VIYZZH"
MP_NAME="FR"

echo "================================================================================" > "$LOG_FILE"
echo "INICIANDO SUBMIT PARA $MP_NAME ($MP_ID) - $(date)" >> "$LOG_FILE"
echo "================================================================================" >> "$LOG_FILE"

python3 -c "
import json
with open('$SCRIPT_DIR/pilot_spec_dci.json') as f:
    spec = json.load(f)
familias = [k for k, v in spec.items() if isinstance(v, dict) and 'children' in v]
for f in familias:
    print(f)
" > "$SCRIPT_DIR/families_fr.txt"

TOTAL=$(wc -l < "$SCRIPT_DIR/families_fr.txt")
echo "Total familias: $TOTAL" >> "$LOG_FILE"

COUNT=0
SUCCESS=0
FAILED=0

while read -r family; do
    [ -z "$family" ] && continue
    COUNT=$((COUNT + 1))
    echo "[$(date)] Submit $COUNT/$TOTAL: $family" >> "$LOG_FILE"
    RESULT=$(python3 "$SCRIPT_DIR/run_single_family.py" "$MP_ID" "$family" submit 2>&1 | tee -a "$LOG_FILE")
    echo "$RESULT" | grep -q "✅ FAMILIA COMPLETADA CORRECTAMENTE" && SUCCESS=$((SUCCESS + 1)) || FAILED=$((FAILED + 1))
    sleep 1.5
done < "$SCRIPT_DIR/families_fr.txt"

echo "" >> "$LOG_FILE"
echo "================================================================================" >> "$LOG_FILE"
echo "SUBMIT $MP_NAME: Éxitos: $SUCCESS, Fallos: $FAILED - $(date)" >> "$LOG_FILE"
echo "================================================================================" >> "$LOG_FILE"

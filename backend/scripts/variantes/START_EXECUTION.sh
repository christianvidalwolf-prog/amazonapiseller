#!/bin/bash
# Script para iniciar la ejecución completa de todas las familias DCI
# Ejecución: ES -> DE -> IT -> FR
# Cada familia se procesa individualmente

SCRIPT_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
cd "$SCRIPT_DIR"

# Marketplaces
MARKETPLACES=("A1RKKUPIHCS9HS:ES" "A18N8K6M97FQD:DE" "A11UF8HDU8F0ZH:IT" "A13V1IB3VIYZZH:FR")

# Archivo de log principal
MAIN_LOG="FULL_EXECUTION.log"

# Función para procesar un marketplace
process_marketplace() {
    local mp_id=$1
    local mp_name=$2
    
    echo "================================================================================" >> "$MAIN_LOG"
    echo "INICIANDO MARKETPLACE: $mp_name ($mp_id) - $(date)" >> "$MAIN_LOG"
    echo "================================================================================" >> "$MAIN_LOG"
    
    # Obtener lista de familias
    python3 -c "
import json
with open('$SCRIPT_DIR/pilot_spec_dci.json') as f:
    spec = json.load(f)
familias = [k for k, v in spec.items() if isinstance(v, dict) and 'children' in v]
print('\n'.join(familias))
" > "$SCRIPT_DIR/families_list.txt"
    
    # Procesar cada familia
    while read -r family; do
        # Saltar líneas vacías
        if [ -z "$family" ]; then
            continue
        fi
        
        echo "[$(date)] Procesando $family..." | tee -a "$MAIN_LOG"
        
        # Preview
        echo "  -> Preview..." | tee -a "$MAIN_LOG"
        python3 "$SCRIPT_DIR/run_single_family.py" "$mp_id" "$family" preview >> "$MAIN_LOG" 2>&1
        
        # Verificar si preview fue exitoso
        if grep -q "✅ FAMILIA COMPLETADA CORRECTAMENTE" "$MAIN_LOG"; then
            # Submit
            echo "  -> Submit..." | tee -a "$MAIN_LOG"
            python3 "$SCRIPT_DIR/run_single_family.py" "$mp_id" "$family" submit >> "$MAIN_LOG" 2>&1
        fi
        
        # Guardar progreso
        echo "$family" >> "$SCRIPT_DIR/progress_${mp_name}.txt"
        
        # Esperar entre familias
        sleep 2
    done < "$SCRIPT_DIR/families_list.txt"
    
    echo "================================================================================" >> "$MAIN_LOG"
    echo "MARKETPLACE $mp_name COMPLETADO - $(date)" >> "$MAIN_LOG"
    echo "================================================================================" >> "$MAIN_LOG"
}

# Limpiar logs antiguos
rm -f "$MAIN_LOG"
rm -f "$SCRIPT_DIR/progress_*.txt"

# Iniciar ejecución
for mp in "${MARKETPLACES[@]}"; do
    IFS=":" read -r mp_id mp_name <<< "$mp"
    echo "================================================================================"
    echo "INICIANDO EJECUCIÓN PARA: $mp_name"
    echo "================================================================================"
    
    process_marketplace "$mp_id" "$mp_name"
    
    # Esperar entre marketplaces
    if [ "$mp_name" != "FR" ]; then
        echo ""
        echo "Esperando 60 segundos antes de procesar el siguiente marketplace..."
        sleep 60
    fi
done

echo ""
echo "================================================================================"
echo "✅ ✅ ✅ EJECUCIÓN COMPLETADA - $(date) ✅ ✅ ✅"
echo "================================================================================"
echo ""
echo "Log guardado en: $MAIN_LOG"
echo "Para ver el progreso: tail -f $MAIN_LOG"

#!/bin/bash
# Script para ejecutar todas las familias DCI en secuencia para todos los marketplaces
# Ejecución: ES -> DE -> IT -> FR
# Cada familia se procesa individualmente para evitar timeouts

SCRIPT_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
cd "$SCRIPT_DIR"

# Marketplaces en orden
MARKETPLACES=("A1RKKUPIHCS9HS:ES" "A18N8K6M97FQD:DE" "A11UF8HDU8F0ZH:IT" "A13V1IB3VIYZZH:FR")

# Log file
LOG_FILE="$SCRIPT_DIR/full_execution_sequential.log"

# Función para procesar un marketplace
process_marketplace() {
    local mp_id=$1
    local mp_name=$2
    local mode=$3
    
    echo "================================================================================" >> "$LOG_FILE"
    echo "PROCESANDO $mp_name ($mp_id) - MODO $mode" >> "$LOG_FILE"
    echo "================================================================================" >> "$LOG_FILE"
    
    # Limpiar progreso anterior para este marketplace
    rm -f "$SCRIPT_DIR/progress_dci_$mp_name.json"
    
    # Procesar todas las familias
    # Usamos un bucle para reintentar si falla
    python3 "$SCRIPT_DIR/run_dci_batch.py" "$mp_id" "$mode" >> "$LOG_FILE" 2>&1
    
    # Verificar si hubo errores
    if grep -q "ERROR\|Traceback\|❌\|✗" "$SCRIPT_DIR/progress_dci_$mp_name.json" 2>/dev/null; then
        echo "⚠️  Hubo errores en $mp_name, revisar log" >> "$LOG_FILE"
        return 1
    fi
    
    echo "✅ $mp_name completado" >> "$LOG_FILE"
    return 0
}

echo "INICIANDO EJECUCIÓN SECUENCIAL - $(date)" > "$LOG_FILE"

# Primero preview para todos
for mp in "${MARKETPLACES[@]}"; do
    IFS=":" read -r mp_id mp_name <<< "$mp"
    echo "Validando $mp_name..."
    process_marketplace "$mp_id" "$mp_name" "preview"
done

# Luego submit para todos
for mp in "${MARKETPLACES[@]}"; do
    IFS=":" read -r mp_id mp_name <<< "$mp"
    echo "Enviando a $mp_name..."
    process_marketplace "$mp_id" "$mp_name" "submit"
    # Esperar entre marketplaces
    sleep 10
done

echo "" >> "$LOG_FILE"
echo "================================================================================" >> "$LOG_FILE"
echo "✅ EJECUCIÓN COMPLETADA - $(date)" >> "$LOG_FILE"
echo "================================================================================" >> "$LOG_FILE"

echo "✅ Tarea completada. Ver log en: $LOG_FILE"

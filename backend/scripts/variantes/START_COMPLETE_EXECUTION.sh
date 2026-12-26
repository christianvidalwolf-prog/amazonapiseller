#!/bin/bash
# Script maestro para ejecutar SUBMIT de familias DCI en todos los marketplaces
# Orden: ES -> DE -> IT -> FR
# Esto asegura que primero se creen las familias en España, luego en los otros marketplaces

SCRIPT_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
cd "$SCRIPT_DIR"

echo "================================================================================"
echo "INICIANDO EJECUCIÓN COMPLETA DE FAMILIAS DCI"
echo "Fecha: $(date)"
echo "================================================================================"
echo ""

# Función para ejecutar un script de submit
execute_submit() {
    local mp_name=$1
    local mp_file=$2
    local mp_id=$3
    
    echo "================================================================================"
    echo "INICIANDO SUBMIT PARA $mp_name ($mp_id)"
    echo "Fecha: $(date)"
    echo "================================================================================"
    echo ""
    
    # Ejecutar el script
    bash "$SCRIPT_DIR/$mp_file" 2>&1 | tee "${SCRIPT_DIR}/SUBMIT_${mp_name}_COMPLETE.log"
    
    local exit_code=${PIPESTATUS[0]}
    
    echo ""
    echo "================================================================================"
    if [ $exit_code -eq 0 ]; then
        echo "✅ SUBMIT $mp_name COMPLETADO CON ÉXITO"
    else
        echo "⚠️  SUBMIT $mp_name FINALIZADO CON ERRORES (exit code: $exit_code)"
    fi
    echo "================================================================================"
    echo ""
    
    return $exit_code
}

# 1. Ejecutar para España
execute_submit "ES" "SUBMIT_ES.sh" "A1RKKUPIHCS9HS"

# 2. Ejecutar para Alemania
execute_submit "DE" "SUBMIT_DE.sh" "A18N8K6M97FQD"

# 3. Ejecutar para Italia
execute_submit "IT" "SUBMIT_IT.sh" "A11UF8HDU8F0ZH"

# 4. Ejecutar para Francia
execute_submit "FR" "SUBMIT_FR.sh" "A13V1IB3VIYZZH"

echo "================================================================================"
echo "✅ TODOS LOS SUBMITS HAN FINALIZADO"
echo "Fecha: $(date)"
echo "================================================================================"

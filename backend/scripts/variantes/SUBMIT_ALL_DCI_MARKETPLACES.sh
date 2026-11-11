#!/bin/bash
# Script maestro para ejecutar SUBMIT de familias DCI en todos los marketplaces
# Ejecuta: ES -> DE -> IT -> FR

SCRIPT_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
cd "$SCRIPT_DIR"

echo "==============================================================================="
echo "INICIANDO SUBMIT DCI PARA TODOS LOS MARKETPLACES"
echo "Fecha: $(date)"
echo "==============================================================================="

# Función para ejecutar un marketplace
run_marketplace() {
    local mp_script=$1
    local mp_name=$2
    
    echo ""
    echo "==============================================================================="
    echo "INICIANDO SUBMIT PARA $mp_name"
    echo "==============================================================================="
    
    # Detener cualquier instancia anterior
    pkill -9 -f "${mp_script}" 2>/dev/null
    pkill -9 -f "run_single_family" 2>/dev/null
    sleep 2
    
    # Limpiar logs antiguos
    rm -f "${mp_script}.log" "${mp_script}_output.log"
    
    # Ejecutar el script
    bash "$mp_script" 2>&1 | tee "${mp_script}_output.log"
    
    # Verificar resultado
    if grep -q "✅ SUBMIT $mp_name COMPLETADO" "${mp_script}_output.log"; then
        echo ""
        echo "✅ $mp_name COMPLETADO CON ÉXITO"
        return 0
    else
        echo ""
        echo "❌ $mp_name FALLÓ"
        return 1
    fi
}

# Ejecutar en secuencia: ES -> DE -> IT -> FR
echo ""
echo "Procesando España (ES)..."
if ! run_marketplace "SUBMIT_ES_DCI.sh" "ES"; then
    echo "ERROR: Falló ES, deteniendo todo"
    exit 1
fi

echo ""
echo "Procesando Alemania (DE)..."
if ! run_marketplace "SUBMIT_DE_DCI.sh" "DE"; then
    echo "ERROR: Falló DE, deteniendo todo"
    exit 1
fi

echo ""
echo "Procesando Italia (IT)..."
if ! run_marketplace "SUBMIT_IT_DCI.sh" "IT"; then
    echo "ERROR: Falló IT, deteniendo todo"
    exit 1
fi

echo ""
echo "Procesando Francia (FR)..."
if ! run_marketplace "SUBMIT_FR_DCI.sh" "FR"; then
    echo "ERROR: Falló FR"
    exit 1
fi

echo ""
echo "==============================================================================="
echo "✅ TODOS LOS MARKETPLACES COMPLETADOS CON ÉXITO"
echo "==============================================================================="

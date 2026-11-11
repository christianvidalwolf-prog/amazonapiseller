#!/bin/bash
# Script para monitorear la ejecución y notificar cuando termine

SCRIPT_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
LOG_FILE="$SCRIPT_DIR/START_EXECUTION_OUTPUT.log"
NOTIFICATION_FILE="$SCRIPT_DIR/EXECUTION_COMPLETED.txt"

# Función para notificar
notify() {
    echo "$(date): ✅ ✅ ✅ EJECUCIÓN COMPLETADA ✅ ✅ ✅" >> "$LOG_FILE"
    echo "✅ ✅ ✅ TODAS LAS VARIANTES DCI HAN SIDO CREADAS EN ES, DE, IT, FR ✅ ✅ ✅" > "$NOTIFICATION_FILE"
    
    # Notificar por terminal
    echo ""
    echo "================================================================================"
    echo "✅ ✅ ✅ EJECUCIÓN COMPLETADA ✅ ✅ ✅"
    echo "================================================================================"
    echo "Todas las variantes DCI han sido creadas para:"
    echo "  ✅ España (ES)"
    echo "  ✅ Alemania (DE)"
    echo "  ✅ Italia (IT)"
    echo "  ✅ Francia (FR)"
    echo "================================================================================"
    echo "Ver log completo en: $LOG_FILE"
    echo "================================================================================"
    echo ""
    
    # Usar say para notificación por voz (macOS)
    if command -v say &> /dev/null; then
        say "Ejecución de variantes DCI completada. Todas las familias han sido creadas en los cuatro marketplaces."
    fi
}

echo "Monitoreando ejecución de variantes DCI..."
echo "Presiona Ctrl+C para detener el monitoreo"
echo ""

while true; do
    # Verificar si el proceso de ejecución está corriendo
    if pgrep -f "START_EXECUTION.sh" > /dev/null; then
        # Proceso está corriendo, esperar
        sleep 60
    else
        # Proceso terminó, verificar si fue exitoso
        if [ -f "$LOG_FILE" ]; then
            if grep -q "EJECUCIÓN COMPLETADA" "$LOG_FILE"; then
                notify
                exit 0
            else
                # Verificar si hay errores
                if grep -q "ERROR\|Traceback\|❌" "$LOG_FILE"; then
                    echo "❌ La ejecución terminó con errores"
                    exit 1
                fi
            fi
        fi
    fi
done

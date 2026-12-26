#!/bin/bash
# Script maestro para completar el proceso de subida de familias DCI

SCRIPT_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
cd "$SCRIPT_DIR"

echo "================================================================================"
echo "INICIO DE PROCESO COMPLETO DCI FINAL"
echo "Fecha: $(date)"
echo "================================================================================"
echo ""

# Función para esperar a que ES complete familias DCI
echo "Esperando a que ES complete al menos 50 familias DCI..."
while true; do
    # Contar familias DCI completadas en ES
    DCI_COMPLETED=$(python3 << 'PYEOF'
import json
spec = json.load(open('pilot_spec_dci.json'))
completed = []
with open('SUBMIT_ES.log') as f:
    lines = f.readlines()
    for i, line in enumerate(lines):
        if '✅ FAMILIA COMPLETADA CORRECTAMENTE' in line:
            for j in range(i-1, max(0, i-20), -1):
                if 'Submit' in lines[j] and ':' in lines[j]:
                    family = lines[j].split(':')[1].strip().split()[0]
                    completed.append(family)
                    break
dci_completed = 0
for name in completed:
    if name in spec and 'children' in spec[name]:
        children = spec[name]['children']
        dci_count = sum(1 for s in children.keys() if 'DCI' in s)
        if dci_count > 0:
            dci_completed += 1
print(dci_completed)
PYEOF
)
    
    echo "[$(date)] ES: $DCI_COMPLETED familias DCI completadas"
    
    if [ $DCI_COMPLETED -ge 50 ]; then
        echo "Suficientes familias DCI completadas en ES. Continuando..."
        break
    fi
    
    # Verificar si ES terminó
    if ! ps aux | grep -v grep | grep -q "SUBMIT_ES.sh"; then
        echo "SUBMIT_ES.sh ha terminado. Continuando..."
        break
    fi
    
    sleep 60
done

echo ""
echo "================================================================================"
echo "ES HAS COMPLETADO FAMILIAS DCI O HA TERMINADO"
echo "================================================================================"
echo ""

# Ahora replicar productos DCI a DE e IT
echo "Replicando productos DCI a DE..."
python3 /Users/christianvidalwolf/orca/amazonapiseller/replicate_dci_simple.py DE > replicate_de.log 2>&1
echo "Replicación a DE completada. Ver replicate_de.log"
echo ""

echo "Replicando productos DCI a IT..."
python3 /Users/christianvidalwolf/orca/amazonapiseller/replicate_dci_simple.py IT > replicate_it.log 2>&1
echo "Replicación a IT completada. Ver replicate_it.log"
echo ""

# Ejecutar SUBMIT para DE, IT, FR (solo DCI)
echo "Ejecutando SUBMIT_DE_DCI.sh..."
bash SUBMIT_DE_DCI.sh

echo "Ejecutando SUBMIT_IT_DCI.sh..."
bash SUBMIT_IT_DCI.sh

echo "Ejecutando SUBMIT_FR_DCI.sh..."
bash SUBMIT_FR_DCI.sh

echo ""
echo "================================================================================"
echo "✅ ✅ ✅ TODOS LOS PROCESOS DCI HAN FINALIZADO ✅ ✅ ✅"
echo "================================================================================"

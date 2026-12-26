#!/bin/bash

# Script para ejecutar todos los batches DCI
# Este script debe ejecutarse desde el directorio: /Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes/

DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
cd "$DIR"

echo "================================================================================"
echo "EJECUTANDO BATCHES DCI - Prioridad Alta"
echo "================================================================================"

# Prioridad ALTA - Temporada Navideña
echo ""
echo "1. Peluche Reyes Magos..."
python3 ../../../run_group.py "$DIR" batch_peluche_reyes_magos.json preview

echo ""
echo "2. Decoración Reyes Magos..."
python3 ../../../run_group.py "$DIR" batch_decoracion_reyes_magos.json preview

echo ""
echo "3. Calcetín Reyes Magos..."
python3 ../../../run_group.py "$DIR" batch_calcetin_reyes_magos.json preview

echo ""
echo "4. Peluche Sant Jordi..."
python3 ../../../run_group.py "$DIR" batch_peluche_sant_jordi.json preview

echo ""
echo "5. Calcetín Navideño..."
python3 ../../../run_group.py "$DIR" batch_calcetin_navideno.json preview

echo ""
echo "================================================================================"
echo "EJECUTANDO BATCHES DCI - Prioridad Media"
echo "================================================================================"

echo ""
echo "6. Peluche Oso..."
python3 ../../../run_group.py "$DIR" batch_peluche_oso.json preview

echo ""
echo "7. Peluche Gato..."
python3 ../../../run_group.py "$DIR" batch_peluche_gato.json preview

echo ""
echo "8. Peluche Perro..."
python3 ../../../run_group.py "$DIR" batch_peluche_perro.json preview

echo ""
echo "9. Calcetín Gatos..."
python3 ../../../run_group.py "$DIR" batch_calcetin_gatos.json preview

echo ""
echo "10. Calcetín Perros..."
python3 ../../../run_group.py "$DIR" batch_calcetin_perros.json preview

echo ""
echo "11. Calcetín Elfo..."
python3 ../../../run_group.py "$DIR" batch_calcetin_elfo.json preview

echo ""
echo "12. Peluche Navideño..."
python3 ../../../run_group.py "$DIR" batch_peluche_navideno.json preview

echo ""
echo "13. Cojín/Almohada..."
python3 ../../../run_group.py "$DIR" batch_cojin_almohada.json preview

echo ""
echo "================================================================================"
echo "✅ PREVISUALIZACIÓN COMPLETADA"
echo "================================================================================"
echo ""
echo "Para enviar a Amazon, reemplaza 'preview' con 'submit' en este script."
echo "Ejemplo: python3 ../../../run_group.py \"$DIR\" batch_peluche_reyes_magos.json submit"

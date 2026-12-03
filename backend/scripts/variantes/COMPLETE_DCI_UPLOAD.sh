#!/bin/bash
# Script maestro completo para subir todas las familias DCI a ES, DE, IT, FR

SCRIPT_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
cd "$SCRIPT_DIR"

LOG_DIR="$SCRIPT_DIR/logs"
mkdir -p "$LOG_DIR"

echo "================================================================================"
echo "INICIO DE CARGA COMPLETA DE VARIANTES DCI"
echo "Fecha: $(date)"
echo "================================================================================"
echo ""

# Función para esperar que un proceso termine
wait_for_process() {
    local process_name=$1
    while ps aux | grep -v grep | grep -q "$process_name"; do
        sleep 10
        echo "[$(date)] Esperando a que $process_name termine..."
    done
}

# Función para ejecutar un script de submit
execute_submit() {
    local mp_name=$1
    local mp_file=$2
    local mp_id=$3
    
    echo "================================================================================"
    echo "INICIANDO SUBMIT PARA $mp_name ($mp_id)"
    echo "Fecha: $(date)"
    echo "================================================================================"
    
    bash "$SCRIPT_DIR/$mp_file" 2>&1 | tee "$LOG_DIR/SUBMIT_${mp_name}_FULL.log"
    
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

# 1. Esperar a que termine SUBMIT_ES.sh si está en ejecución
echo "[$(date)] Verificando si SUBMIT_ES.sh está en ejecución..."
if pgrep -f "SUBMIT_ES.sh" > /dev/null; then
    echo "[$(date)] SUBMIT_ES.sh ya está en ejecución. Esperando..."
    wait_for_process "SUBMIT_ES.sh"
    echo "[$(date)] SUBMIT_ES.sh ha terminado."
fi

# 2. Ejecutar SUBMIT_ES.sh
execute_submit "ES" "SUBMIT_ES.sh" "A1RKKUPIHCS9HS"

# 3. Replicar productos individuales a DE, IT, FR
echo "================================================================================"
echo "REPLICANDO PRODUCTOS INDIVIDUALES A DE, IT, FR"
echo "Fecha: $(date)"
echo "================================================================================"

# Obtener lista de todos los SKUs DCI del spec
python3 -c "
import json
spec = json.load(open('$SCRIPT_DIR/pilot_spec_dci.json'))
skus = set()
for name, data in spec.items():
    if 'children' in data:
        for s in data['children'].keys():
            if 'DCI' in s:
                skus.add(s)
with open('$SCRIPT_DIR/dci_skus_list.txt', 'w') as f:
    for s in sorted(skus):
        f.write(s + '\n')
print(f'Total SKUs DCI: {len(skus)}')
" 2>&1 | tee "$LOG_DIR/replicate_skus.log"

# Contar cuántos SKUs hay
TOTAL_SKUS=$(wc -l < "$SCRIPT_DIR/dci_skus_list.txt")
echo "Total SKUs DCI a replicar: $TOTAL_SKUS"

# Replicar a DE
echo "Replicando a DE..."
python3 -c "
import sys
sys.path.insert(0, '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes')
sys.path.insert(0, '/Users/christianvidalwolf/orca/amazonapiseller')
from sp import set_marketplace, call, get_full
import time

ES_MP = 'A1RKKUPIHCS9HS'
DE_MP = 'A18N8K6M97FQD'

with open('$SCRIPT_DIR/dci_skus_list.txt') as f:
    skus = [line.strip() for line in f if line.strip()]

created = 0
exists = 0
failed = 0

for i, sku in enumerate(skus, 1):
    set_marketplace(ES_MP)
    es_data = get_full(sku)
    if not es_data.get('sku'):
        print(f'  ⚠️  {sku} no existe en ES')
        continue
    
    set_marketplace(DE_MP)
    de_data = get_full(sku)
    if de_data.get('sku'):
        exists += 1
        continue
    
    # Replicar
    from create_listings_eu import build_target_attributes, create_listing
    from auth import get_access_token, get_base_url
    token = get_access_token()
    base_url = get_base_url()
    
    # Simplificar: solo replicar con atributos básicos
    attrs_es = es_data.get('attributes', {})
    product_type = es_data.get('summaries', [{}])[0].get('productType', 'PRODUCT')
    
    target_attrs = build_target_attributes(
        token, base_url, attrs_es, product_type, DE_MP, 'de_DE', 7.0
    )
    
    result = create_listing(token, base_url, sku, product_type, target_attrs, 'DE')
    if result.get('success'):
        created += 1
    else:
        failed += 1
    
    if i % 10 == 0:
        print(f'  [{i}/{len(skus)}] DE: {created} creados, {exists} existentes, {failed} fallidos')
    time.sleep(0.5)

print(f'DE: {created} creados, {exists} existentes, {failed} fallidos')
" 2>&1 | tee "$LOG_DIR/replicate_DE.log"

# Replicar a IT
echo "Replicando a IT..."
python3 -c "
import sys
sys.path.insert(0, '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes')
sys.path.insert(0, '/Users/christianvidalwolf/orca/amazonapiseller')
from sp import set_marketplace, call, get_full
from create_listings_eu import build_target_attributes, create_listing
from auth import get_access_token, get_base_url
import time

ES_MP = 'A1RKKUPIHCS9HS'
IT_MP = 'A11UF8HDU8F0ZH'

with open('$SCRIPT_DIR/dci_skus_list.txt') as f:
    skus = [line.strip() for line in f if line.strip()]

created = 0
exists = 0
failed = 0

for i, sku in enumerate(skus, 1):
    set_marketplace(ES_MP)
    es_data = get_full(sku)
    if not es_data.get('sku'):
        print(f'  ⚠️  {sku} no existe en ES')
        continue
    
    set_marketplace(IT_MP)
    it_data = get_full(sku)
    if it_data.get('sku'):
        exists += 1
        continue
    
    token = get_access_token()
    base_url = get_base_url()
    attrs_es = es_data.get('attributes', {})
    product_type = es_data.get('summaries', [{}])[0].get('productType', 'PRODUCT')
    
    target_attrs = build_target_attributes(
        token, base_url, attrs_es, product_type, IT_MP, 'it_IT', 7.0
    )
    
    result = create_listing(token, base_url, sku, product_type, target_attrs, 'IT')
    if result.get('success'):
        created += 1
    else:
        failed += 1
    
    if i % 10 == 0:
        print(f'  [{i}/{len(skus)}] IT: {created} creados, {exists} existentes, {failed} fallidos')
    time.sleep(0.5)

print(f'IT: {created} creados, {exists} existentes, {failed} fallidos')
" 2>&1 | tee "$LOG_DIR/replicate_IT.log"

# Replicar a FR
echo "Replicando a FR..."
python3 -c "
import sys
sys.path.insert(0, '/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes')
sys.path.insert(0, '/Users/christianvidalwolf/orca/amazonapiseller')
from sp import set_marketplace, call, get_full
from create_listings_eu import build_target_attributes, create_listing
from auth import get_access_token, get_base_url
import time

ES_MP = 'A1RKKUPIHCS9HS'
FR_MP = 'A13V1IB3VIYZZH'

with open('$SCRIPT_DIR/dci_skus_list.txt') as f:
    skus = [line.strip() for line in f if line.strip()]

created = 0
exists = 0
failed = 0

for i, sku in enumerate(skus, 1):
    set_marketplace(ES_MP)
    es_data = get_full(sku)
    if not es_data.get('sku'):
        print(f'  ⚠️  {sku} no existe en ES')
        continue
    
    set_marketplace(FR_MP)
    fr_data = get_full(sku)
    if fr_data.get('sku'):
        exists += 1
        continue
    
    token = get_access_token()
    base_url = get_base_url()
    attrs_es = es_data.get('attributes', {})
    product_type = es_data.get('summaries', [{}])[0].get('productType', 'PRODUCT')
    
    target_attrs = build_target_attributes(
        token, base_url, attrs_es, product_type, FR_MP, 'fr_FR', 6.0
    )
    
    result = create_listing(token, base_url, sku, product_type, target_attrs, 'FR')
    if result.get('success'):
        created += 1
    else:
        failed += 1
    
    if i % 10 == 0:
        print(f'  [{i}/{len(skus)}] FR: {created} creados, {exists} existentes, {failed} fallidos')
    time.sleep(0.5)

print(f'FR: {created} creados, {exists} existentes, {failed} fallidos')
" 2>&1 | tee "$LOG_DIR/replicate_FR.log"

echo ""
echo "================================================================================"
echo "REPLICACIÓN DE PRODUCTOS COMPLETADA"
echo "================================================================================"
echo ""

# 4. Ejecutar SUBMIT para DE, IT, FR
execute_submit "DE" "SUBMIT_DE.sh" "A18N8K6M97FQD"
execute_submit "IT" "SUBMIT_IT.sh" "A11UF8HDU8F0ZH"
execute_submit "FR" "SUBMIT_FR.sh" "A13V1IB3VIYZZH"

echo "================================================================================"
echo "✅ ✅ ✅ TODOS LOS MARKETPLACES HAN FINALIZADO ✅ ✅ ✅"
echo "Fecha: $(date)"
echo "================================================================================"

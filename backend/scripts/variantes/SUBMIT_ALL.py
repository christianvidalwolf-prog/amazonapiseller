#!/usr/bin/env python3
"""
Script para ejecutar SUBMIT de todas las familias DCI en los 4 marketplaces.
Como el preview ya está hecho, solo falta el submit.
"""
import subprocess
import sys
import json
import time
from datetime import datetime

SCRIPT_DIR = "/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
SINGLE_SCRIPT = f"{SCRIPT_DIR}/run_single_family.py"

# Marketplaces en orden: ES -> DE -> IT -> FR
MARKETPLACES = [
    ("A1RKKUPIHCS9HS", "ES"),
    ("A18N8K6M97FQD", "DE"),
    ("A11UF8HDU8F0ZH", "IT"),
    ("A13V1IB3VIYZZH", "FR")
]

def log(message, mp_name=None):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    prefix = f"[{timestamp}] [{mp_name}]" if mp_name else f"[{timestamp}]"
    print(f"{prefix} {message}")

def load_families():
    with open(f"{SCRIPT_DIR}/pilot_spec_dci.json", 'r') as f:
        spec = json.load(f)
    return [k for k, v in spec.items() if isinstance(v, dict) and 'children' in v]

def process_family(mp_id, mp_name, family_name, mode):
    """Procesar una familia individual"""
    cmd = [sys.executable, SINGLE_SCRIPT, mp_id, family_name, mode]
    
    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=600,
            cwd=SCRIPT_DIR
        )
        
        if result.returncode == 0 and "✅ FAMILIA COMPLETADA CORRECTAMENTE" in result.stdout:
            return True
        else:
            log(f"⚠️  {family_name}: {result.stdout[:200]}", mp_name)
            if result.stderr:
                log(f"   STDERR: {result.stderr[:200]}", mp_name)
            return False
    except subprocess.TimeoutExpired:
        log(f"⏰ TIMEOUT {family_name} (600s)", mp_name)
        return False
    except Exception as e:
        log(f"❌ ERROR {family_name}: {str(e)}", mp_name)
        return False

def process_marketplace(mp_id, mp_name):
    """Procesar todas las familias de un marketplace en modo SUBMIT"""
    log(f"Iniciando SUBMIT para {mp_name} ({mp_id})", mp_name)
    
    # Cargar familias
    all_families = load_families()
    log(f"Total familias: {len(all_families)}", mp_name)
    
    # Procesar cada familia en SUBMIT
    success_count = 0
    fail_count = 0
    
    for i, family_name in enumerate(all_families):
        log(f"Submit {i+1}/{len(all_families)}: {family_name}", mp_name)
        
        if process_family(mp_id, mp_name, family_name, 'submit'):
            success_count += 1
        else:
            fail_count += 1
        
        time.sleep(2)  # Esperar entre familias para no saturar la API
    
    log(f"\nResumen {mp_name}: {success_count} éxitos, {fail_count} fallos", mp_name)
    return success_count, fail_count

def main():
    print("="*80)
    print("EJECUCIÓN SUBMIT - TODOS LOS MARKETPLACES")
    print("="*80)
    print()
    
    for mp_id, mp_name in MARKETPLACES:
        print(f"\n{'='*80}")
        print(f"PROCESANDO SUBMIT: {mp_name} ({mp_id})")
        print(f"{'='*80}")
        
        success, failed = process_marketplace(mp_id, mp_name)
        
        # Esperar entre marketplaces
        if mp_name != "FR":
            print(f"\nEsperando 60 segundos antes de {MARKETPLACES[MARKETPLACES.index((mp_id, mp_name)) + 1][1]}...")
            time.sleep(60)
    
    print(f"\n{'='*80}")
    print("✅ ✅ ✅ EJECUCIÓN SUBMIT COMPLETADA ✅ ✅ ✅")
    print(f"{'='*80}")

if __name__ == "__main__":
    main()

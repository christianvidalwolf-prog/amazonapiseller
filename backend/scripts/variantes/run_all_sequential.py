#!/usr/bin/env python3
"""
Script para procesar TODAS las familias DCI en secuencia.
Procesa una familia por vez, guarda progreso y permite reanudación.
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

def load_spec():
    with open(f"{SCRIPT_DIR}/pilot_spec_dci.json", 'r') as f:
        spec = json.load(f)
    return [k for k, v in spec.items() if isinstance(v, dict) and 'children' in v]

def load_progress(mp_name):
    try:
        with open(f"{SCRIPT_DIR}/progress_sequential_{mp_name}.json", 'r') as f:
            return json.load(f)
    except:
        return {"processed": [], "success": [], "failed": []}

def save_progress(mp_name, progress):
    with open(f"{SCRIPT_DIR}/progress_sequential_{mp_name}.json", 'w') as f:
        json.dump(progress, f, indent=2)

def process_family(mp_id, mp_name, family_name, mode):
    """Procesar una familia individual"""
    cmd = [sys.executable, SINGLE_SCRIPT, mp_id, family_name, mode]
    
    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=300,
            cwd=SCRIPT_DIR
        )
        
        # Guardar output en log específico
        with open(f"{SCRIPT_DIR}/{mode}_{mp_name}_{family_name}.log", 'w') as f:
            f.write(result.stdout)
            if result.stderr:
                f.write(f"\nSTDERR:\n{result.stderr}\n")
        
        # Verificar resultado
        if result.returncode == 0 and "✅ FAMILIA COMPLETADA" in result.stdout:
            log(f"✅ {family_name} COMPLETADA", mp_name)
            return True
        else:
            log(f"⚠️  {family_name} CON ERRORES", mp_name)
            if result.stderr:
                log(f"   Error: {result.stderr[:100]}", mp_name)
            return False
    except subprocess.TimeoutExpired:
        log(f"⏰ TIMEOUT {family_name} (300s)", mp_name)
        return False
    except Exception as e:
        log(f"❌ ERROR {family_name}: {str(e)}", mp_name)
        return False

def process_marketplace(mp_id, mp_name):
    """Procesar todas las familias de un marketplace"""
    log(f"Iniciando marketplace: {mp_name}", mp_name)
    
    # Cargar familias
    all_families = load_spec()
    log(f"Total familias en spec: {len(all_families)}", mp_name)
    
    # Cargar progreso
    progress = load_progress(mp_name)
    already_processed = progress.get('processed', [])
    families_to_process = [f for f in all_families if f not in already_processed]
    
    log(f"Ya procesadas: {len(already_processed)}", mp_name)
    log(f"Pendientes: {len(families_to_process)}", mp_name)
    
    # Procesar cada familia
    success_count = 0
    fail_count = 0
    
    for i, family_name in enumerate(families_to_process):
        log(f"Procesando {i+1}/{len(families_to_process)}: {family_name}", mp_name)
        
        # Preview
        if family_name not in progress.get('preview', []):
            if process_family(mp_id, mp_name, family_name, 'preview'):
                progress.setdefault('preview', []).append(family_name)
                save_progress(mp_name, progress)
                success_count += 1
            else:
                progress.setdefault('failed_preview', []).append(family_name)
                save_progress(mp_name, progress)
                fail_count += 1
            time.sleep(1)  # Esperar entre familias
        else:
            log(f"✅ Preview ya completado: {family_name}", mp_name)
        
        # Submit
        if family_name in progress.get('preview', []):
            if family_name not in progress.get('submit', []):
                if process_family(mp_id, mp_name, family_name, 'submit'):
                    progress.setdefault('submit', []).append(family_name)
                    save_progress(mp_name, progress)
                else:
                    progress.setdefault('failed_submit', []).append(family_name)
                    save_progress(mp_name, progress)
                    fail_count += 1
                time.sleep(1)
            else:
                log(f"✅ Submit ya completado: {family_name}", mp_name)
    
    log(f"\nResumen {mp_name}: {success_count} éxitos, {fail_count} fallos", mp_name)
    return success_count, fail_count

def main():
    print("="*80)
    print("EJECUCIÓN SECUENCIAL - TODOS LOS MARKETPLACES")
    print("="*80)
    print()
    
    for mp_id, mp_name in MARKETPLACES:
        print(f"\n{'='*80}")
        print(f"PROCESANDO: {mp_name} ({mp_id})")
        print(f"{'='*80}")
        
        success, failed = process_marketplace(mp_id, mp_name)
        
        # Esperar entre marketplaces
        if mp_name != "FR":
            print(f"\nEsperando 60 segundos antes de {MARKETPLACES[MARKETPLACES.index((mp_id, mp_name)) + 1][1]}...")
            time.sleep(60)
    
    print(f"\n{'='*80}")
    print("✅ ✅ ✅ EJECUCIÓN COMPLETADA ✅ ✅ ✅")
    print(f"{'='*80}")

if __name__ == "__main__":
    main()

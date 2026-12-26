#!/usr/bin/env python3
"""
Script de ejecución completa para todas las familias DCI en todos los marketplaces.
Procesa en secuencia: ES -> DE -> IT -> FR
Guarda progreso y permite reanudación.
"""
import subprocess
import sys
import json
import time
from datetime import datetime

# Configuración
SCRIPT_DIR = "/Users/christianvidalwolf/AMAZON AWS SP-API/backend/scripts/variantes"
MARKETPLACES = [
    ("A1RKKUPIHCS9HS", "ES"),
    ("A18N8K6M97FQD", "DE"),
    ("A11UF8HDU8F0ZH", "IT"),
    ("A13V1IB3VIYZZH", "FR")
]

BATCH_SCRIPT = f"{SCRIPT_DIR}/run_dci_batch.py"

# Archivos de log y progreso
MAIN_LOG = f"{SCRIPT_DIR}/EXECUTION_COMPLETE.log"
PROGRESS_FILE = f"{SCRIPT_DIR}/MASTER_PROGRESS.json"

def load_progress():
    """Cargar progreso desde archivo"""
    try:
        with open(PROGRESS_FILE, 'r') as f:
            return json.load(f)
    except:
        return {
            "completed_marketplaces": {},
            "current_marketplace": None,
            "started_at": datetime.now().isoformat()
        }

def save_progress(progress):
    """Guardar progreso en archivo"""
    with open(PROGRESS_FILE, 'w') as f:
        json.dump(progress, f, indent=2)

def run_command(cmd, timeout=600):
    """Ejecutar comando con timeout"""
    result = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        timeout=timeout,
        cwd=SCRIPT_DIR
    )
    return result

def log(message):
    """Log mensaje con timestamp"""
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with open(MAIN_LOG, 'a') as f:
        f.write(f"[{timestamp}] {message}\n")
    print(f"[{timestamp}] {message}")

def process_marketplace(mp_id, mp_name, mode):
    """Procesar un marketplace completo"""
    log(f"Iniciando {mode.upper()} para {mp_name} ({mp_id})")
    
    cmd = [sys.executable, BATCH_SCRIPT, mp_id, mode]
    
    try:
        result = run_command(cmd, timeout=600)
        
        # Guardar output en log específico
        with open(f"{SCRIPT_DIR}/{mode}_{mp_name}.log", 'w') as f:
            f.write(result.stdout)
            if result.stderr:
                f.write(f"\nSTDERR:\n{result.stderr}\n")
        
        # Verificar si fue exitoso
        if result.returncode == 0 and "FALLOS" not in result.stdout:
            log(f"✅ {mode.upper()} completado para {mp_name}")
            return True
        else:
            log(f"⚠️  {mode.upper()} con errores para {mp_name}")
            log(f"   Return code: {result.returncode}")
            if result.stderr:
                log(f"   Error: {result.stderr[:200]}")
            return False
    except subprocess.TimeoutExpired:
        log(f"⏰ TIMEOUT en {mode.upper()} para {mp_name} (más de 10 minutos)")
        return False
    except Exception as e:
        log(f"❌ ERROR en {mode.upper()} para {mp_name}: {str(e)}")
        return False

def main():
    # Cargar progreso
    progress = load_progress()
    
    # Inicializar log
    with open(MAIN_LOG, 'w') as f:
        f.write("="*80 + "\n")
        f.write("EJECUCIÓN COMPLETA - TODOS LOS MARKETPLACES\n")
        f.write(f"Iniciado: {datetime.now().isoformat()}\n")
        f.write("="*80 + "\n\n")
    
    log("Cargando spec...")
    try:
        with open(f"{SCRIPT_DIR}/pilot_spec_dci.json", 'r') as f:
            spec = json.load(f)
        
        familias_con_children = [k for k, v in spec.items() if isinstance(v, dict) and 'children' in v]
        total_familias = len(familias_con_children)
        total_skus = sum(len(spec[f]['children']) for f in familias_con_children)
        
        log(f"Spec cargado: {total_familias} familias, {total_skus} SKUs")
    except Exception as e:
        log(f"❌ Error cargando spec: {e}")
        return
    
    # Procesar cada marketplace en secuencia
    for mp_id, mp_name in MARKETPLACES:
        log("")
        log("="*80)
        log(f"PROCESANDO MARKETPLACE: {mp_name} ({mp_id})")
        log("="*80)
        
        # Limpiar progreso anterior para este marketplace
        subprocess.run(['rm', '-f', f"{SCRIPT_DIR}/progress_dci_{mp_name}.json"])
        
        # Paso 1: Preview
        if mp_name not in progress.get('completed_marketplaces', {}).get('preview', []):
            preview_ok = process_marketplace(mp_id, mp_name, 'preview')
            if preview_ok:
                progress.setdefault('completed_marketplaces', {}).setdefault('preview', []).append(mp_name)
                save_progress(progress)
            else:
                log(f"⚠️  Preview falló para {mp_name}, no continuando con submit")
                continue
        else:
            log(f"✅ Preview ya completado para {mp_name}")
        
        # Paso 2: Submit
        if mp_name not in progress.get('completed_marketplaces', {}).get('submit', []):
            submit_ok = process_marketplace(mp_id, mp_name, 'submit')
            if submit_ok:
                progress.setdefault('completed_marketplaces', {}).setdefault('submit', []).append(mp_name)
                save_progress(progress)
            else:
                log(f"⚠️  Submit falló para {mp_name}")
        else:
            log(f"✅ Submit ya completado para {mp_name}")
        
        # Esperar entre marketplaces
        if mp_name != "FR":
            log(f"\nEsperando 30 segundos antes de procesar el siguiente marketplace...")
            time.sleep(30)
    
    # Guardar progreso final
    progress['completed_at'] = datetime.now().isoformat()
    save_progress(progress)
    
    # Resumen final
    log("")
    log("="*80)
    log("RESUMEN FINAL")
    log("="*80)
    
    preview_completed = progress.get('completed_marketplaces', {}).get('preview', [])
    submit_completed = progress.get('completed_marketplaces', {}).get('submit', [])
    
    log(f"Preview completado: {', '.join(preview_completed) if preview_completed else 'Ninguno'}")
    log(f"Submit completado: {', '.join(submit_completed) if submit_completed else 'Ninguno'}")
    log(f"\nTotal familias en spec: {total_familias}")
    log(f"Total SKUs: {total_skus}")
    
    if len(submit_completed) == len(MARKETPLACES):
        log("\n✅ ✅ ✅ TODOS LOS MARKETPLACES PROCESADOS CORRECTAMENTE ✅ ✅ ✅")
    else:
        log("\n⚠️  Ejecución incompleta. Reanudar ejecutando este script nuevamente.")
    
    log("="*80)

if __name__ == "__main__":
    main()

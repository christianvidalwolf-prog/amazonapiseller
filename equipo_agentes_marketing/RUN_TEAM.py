#!/usr/bin/env python3
"""
🚀 SCRIPT PRINCIPAL DE EJECUCIÓN - EQUIPO DE AGENTES DE MARKETING AMAZON

Este script permite ejecutar todos los agentes del equipo de marketing de forma
centralizada, paso a paso o completamente automática.

Agentes disponibles:
1. Lightning Deals Agent - Configuración de Lightning Deals
2. Coupons Agent - Configuración de Cupones  
3. Listings Optimization Agent - Optimización de Listings
4. Monitoring Agent - Monitoreo y Reportes

NOTA: Este script NO ejecuta campañas de publicidad (PPC) según solicitud del usuario.
"""

import os
import sys
import subprocess
import time
from datetime import datetime

# Configuración
BASE_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing"


def get_timestamp():
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S')


def log(message, level="INFO"):
    """Logging simple"""
    timestamp = get_timestamp()
    print(f"[{timestamp}] [{level}] {message}")


def run_agent(agent_name, agent_file):
    """Ejecutar un agente"""
    log(f"🚀 Iniciando {agent_name}...")
    
    full_path = os.path.join(BASE_DIR, agent_file)
    
    if not os.path.exists(full_path):
        log(f"❌ Error: Archivo no encontrado: {full_path}", "ERROR")
        return False
    
    try:
        # Ejecutar el agente
        log(f"📝 Ejecutando: python3 {full_path}")
        result = subprocess.run(
            ["python3", full_path],
            capture_output=True,
            text=True,
            timeout=300  # 5 minutos de timeout
        )
        
        # Mostrar salida
        if result.stdout:
            print(result.stdout)
        
        if result.stderr:
            print(f"⚠️  Stderr: {result.stderr}", "WARNING")
        
        if result.returncode == 0:
            log(f"✅ {agent_name} completado con éxito", "SUCCESS")
            return True
        else:
            log(f"❌ {agent_name} falló con código {result.returncode}", "ERROR")
            return False
            
    except subprocess.TimeoutExpired:
        log(f"❌ {agent_name} excedió el tiempo límite (5 minutos)", "ERROR")
        return False
    except Exception as e:
        log(f"❌ Error ejecutando {agent_name}: {e}", "ERROR")
        return False


def check_requirements():
    """Verificar que todos los archivos necesarios existen"""
    log("🔍 Verificando requisitos...")
    
    agents = {
        "Lightning Deals Agent": "lightning_deals/DEALS_AGENT.py",
        "Coupons Agent": "coupons/COUPONS_AGENT.py",
        "Listings Optimization Agent": "listings_optimization/LISTINGS_AGENT.py",
        "Monitoring Agent": "monitoring/MONITOR_AGENT.py"
    }
    
    missing = []
    for name, path in agents.items():
        full_path = os.path.join(BASE_DIR, path)
        if not os.path.exists(full_path):
            missing.append(name)
            log(f"   ❌ Falta: {path}", "ERROR")
        else:
            log(f"   ✅ {name}: {path}", "INFO")
    
    # Verificar catálogo
    catalog_path = "/Users/christianvidalwolf/orca/amazonapiseller/catalogo_completo.csv"
    if not os.path.exists(catalog_path):
        log(f"   ⚠️  Advertencia: Catálogo no encontrado en {catalog_path}", "WARNING")
        log("   Algunos agentes pueden no funcionar correctamente", "WARNING")
    else:
        log(f"   ✅ Catálogo encontrado", "INFO")
    
    # Verificar plan estratégico
    plan_path = "/Users/christianvidalwolf/orca/amazonapiseller/plan_estratejico_marketing/plan_estratejico_marketing.json"
    if not os.path.exists(plan_path):
        log(f"   ⚠️  Advertencia: Plan estratégico no encontrado", "WARNING")
        log("   Algunos agentes pueden no funcionar correctamente", "WARNING")
    else:
        log(f"   ✅ Plan estratégico encontrado", "INFO")
    
    return len(missing) == 0, missing


def show_menu():
    """Mostrar menú principal"""
    print("\n" + "=" * 80)
    print("🚀 EQUIPO DE AGENTES DE MARKETING AMAZON")
    print("=" * 80)
    print(f"📅 {get_timestamp()}")
    print()
    print("🎯 Estrategia: Descuentos segmentados para aumentar tráfico hasta 1 Noviembre 2026")
    print("📊 Catálogo: 31,604 productos | Inversión: ~€82,600 | ROI Esperado: 599%")
    print()
    print("📋 OPCIONES:")
    print()
    print("1. 🔥 Ejecutar Lightning Deals Agent")
    print("2. 🏷️  Ejecutar Coupons Agent")
    print("3. ✨ Ejecutar Listings Optimization Agent")
    print("4. 📊 Ejecutar Monitoring Agent")
    print()
    print("5. ⚡ Ejecutar TODOS los agentes automáticamente")
    print("6. 📝 Ejecutar paso a paso (recomendado para primera vez)")
    print()
    print("7. 🎯 Ejecutar COORDINATOR (interfaz interactiva)")
    print()
    print("8. ℹ️  Ver estado y resumen")
    print("9. 📁 Ver archivos generados")
    print()
    print("0. 🚪 Salir")
    print()


def show_summary():
    """Mostrar resumen de la estrategia"""
    print("\n" + "=" * 80)
    print("📊 RESUMEN DE LA ESTRATEGIA DE MARKETING")
    print("=" * 80)
    print()
    print("🎯 OBJETIVO PRINCIPAL:")
    print("   Aumentar tráfico y conversiones en Amazon hasta el 1 de Noviembre 2026")
    print()
    print("📊 DATOS DEL CATÁLOGO:")
    print("   - Productos totales: 31,604")
    print("   - Productos vendidos en 2026: 377")
    print("   - Productos SIN ventas: 31,230")
    print()
    print("🔥 ESTRATEGIA DE DESCUENTOS:")
    print()
    print("   🟢 Grupo A: Alto Potencial - Precio Alto (>€50)")
    print("      - Productos: 1,707 (5.4% del catálogo)")
    print("      - Descuento: 20% OFF")
    print("      - Inversión: €39,404")
    print("      - ROI Esperado: 20%")
    print()
    print("   🟢 Grupo B: Alto Potencial - Precio Medio (€20-50)")
    print("      - Productos: 4,416 (14.0% del catálogo)")
    print("      - Descuento: 20% OFF")
    print("      - Inversión: €26,643")
    print("      - ROI Esperado: 20%")
    print()
    print("   🟢 Grupo C: Alto Potencial - Precio Bajo (<€20)")
    print("      - Productos: 6,076 (19.2% del catálogo)")
    print("      - Descuento: 20% OFF")
    print("      - Inversión: €16,184")
    print("      - ROI Esperado: 20%")
    print()
    print("   🟡 Grupo D: Productos Vendidos - Protección Margen")
    print("      - Productos: 249 (0.8% del catálogo)")
    print("      - Descuento: 5% OFF")
    print("      - Inversión: €369")
    print("      - ROI Esperado: 470%")
    print()
    print("   ⚪ Grupo E: Otros / Bajo Stock")
    print("      - Productos: 19,156 (60.6% del catálogo)")
    print("      - Descuento: 0% OFF")
    print("      - Inversión: €0")
    print()
    print("💰 INVERSIÓN TOTAL:")
    print("   - Total: €82,599.88")
    print("   - ROI Esperado Promedio: 599%")
    print()
    print("⏱️ CALENDARIO:")
    print("   - Preparación: 12-14 Octubre")
    print("   - Lanzamiento: 15 Octubre")
    print("   - Monitoreo: 15 Oct - 1 Nov")
    print("   - Análisis Final: 2-5 Noviembre")
    print()
    print("❌ EXCLUIDO (por solicitud):")
    print("   - Campañas de Publicidad (PPC)")
    print("   - No hay conexión API con Amazon para PPC")
    print()


def show_files():
    """Mostrar archivos generados por los agentes"""
    print("\n" + "=" * 80)
    print("📁 ARCHIVOS GENERADOS POR LOS AGENTES")
    print("=" * 80)
    print()
    
    agents_dirs = [
        ("Lightning Deals", "lightning_deals"),
        ("Coupons", "coupons"),
        ("Listings Optimization", "listings_optimization"),
        ("Monitoring", "monitoring"),
        ("Coordinator", "coordinator")
    ]
    
    for name, dir_name in agents_dirs:
        dir_path = os.path.join(BASE_DIR, dir_name)
        if os.path.exists(dir_path):
            print(f"📂 {name} ({dir_name}/):")
            files = os.listdir(dir_path)
            for file in files:
                file_path = os.path.join(dir_path, file)
                if os.path.isfile(file_path):
                    size = os.path.getsize(file_path)
                    print(f"   ├─ {file} ({size:,} bytes)")
            print()


def run_all_automatic():
    """Ejecutar todos los agentes automáticamente"""
    log("⚡ EJECUTANDO TODOS LOS AGENTES AUTOMÁTICAMENTE")
    log("=" * 80)
    
    agents = [
        ("Lightning Deals Agent", "lightning_deals/DEALS_AGENT.py"),
        ("Coupons Agent", "coupons/COUPONS_AGENT.py"),
        ("Listings Optimization Agent", "listings_optimization/LISTINGS_AGENT.py"),
        ("Monitoring Agent", "monitoring/MONITOR_AGENT.py")
    ]
    
    results = []
    for name, path in agents:
        log(f"\n{'=' * 60}")
        success = run_agent(name, path)
        results.append((name, success))
        time.sleep(2)  # Pausa entre agentes
    
    # Resumen
    log("\n" + "=" * 80)
    log("📊 RESUMEN DE EJECUCIÓN")
    log("=" * 80)
    
    completed = sum(1 for _, success in results if success)
    failed = sum(1 for _, success in results if not success)
    
    for name, success in results:
        status = "✅" if success else "❌"
        log(f"{status} {name}")
    
    log(f"\n✅ Completados: {completed}/4")
    log(f"❌ Fallados: {failed}/4")
    
    return completed == 4


def run_step_by_step():
    """Ejecutar agentes paso a paso"""
    log("📝 EJECUCIÓN PASO A PASO")
    log("=" * 80)
    
    agents = [
        ("Lightning Deals Agent", "lightning_deals/DEALS_AGENT.py"),
        ("Coupons Agent", "coupons/COUPONS_AGENT.py"),
        ("Listings Optimization Agent", "listings_optimization/LISTINGS_AGENT.py"),
        ("Monitoring Agent", "monitoring/MONITOR_AGENT.py")
    ]
    
    for i, (name, path) in enumerate(agents, 1):
        log(f"\n{'=' * 80}")
        log(f"Paso {i}/4: {name}")
        log("=" * 80)
        
        success = run_agent(name, path)
        
        if success:
            log(f"✅ {name} completado con éxito")
        else:
            log(f"❌ {name} falló")
        
        # Preguntar si continuar
        if i < len(agents):
            print()
            choice = input("¿Continuar con el siguiente agente? (s/n): ").strip().lower()
            if choice != 's':
                log("🛑 Ejecución cancelada por el usuario")
                return False
        
        time.sleep(1)
    
    log("\n✅ TODOS LOS AGENTES COMPLETADOS")
    return True


def main():
    """Función principal"""
    # Verificar requisitos
    requirements_ok, missing = check_requirements()
    
    if not requirements_ok:
        log(f"❌ Faltan archivos: {', '.join(missing)}", "ERROR")
        return False
    
    # Mostrar menú
    while True:
        show_menu()
        
        try:
            choice = input("Selecciona una opción (0-9): ").strip()
        except (KeyboardInterrupt, EOFError):
            print("\n👋 Saliendo...")
            return True
        
        if choice == "0":
            print("👋 Saliendo...")
            return True
        
        elif choice == "1":
            run_agent("Lightning Deals Agent", "lightning_deals/DEALS_AGENT.py")
        
        elif choice == "2":
            run_agent("Coupons Agent", "coupons/COUPONS_AGENT.py")
        
        elif choice == "3":
            run_agent("Listings Optimization Agent", "listings_optimization/LISTINGS_AGENT.py")
        
        elif choice == "4":
            run_agent("Monitoring Agent", "monitoring/MONITOR_AGENT.py")
        
        elif choice == "5":
            run_all_automatic()
        
        elif choice == "6":
            run_step_by_step()
        
        elif choice == "7":
            # Ejecutar COORDINATOR
            coordinator_path = os.path.join(BASE_DIR, "coordinator/COORDINATOR.py")
            if os.path.exists(coordinator_path):
                log(f"Ejecutando COORDINATOR...")
                result = subprocess.run(["python3", coordinator_path], capture_output=True, text=True)
                print(result.stdout)
                if result.stderr:
                    print(f"Error: {result.stderr}", "ERROR")
            else:
                log("COORDINATOR no encontrado", "ERROR")
        
        elif choice == "8":
            show_summary()
        
        elif choice == "9":
            show_files()
        
        else:
            print("❌ Opción no válida. Intenta de nuevo.")
        
        input("\nPresiona ENTER para continuar...")
        print()


if __name__ == "__main__":
    print("🚀 BIENVENIDO AL SISTEMA DE AGENTES DE MARKETING AMAZON")
    print("=" * 80)
    print()
    main()

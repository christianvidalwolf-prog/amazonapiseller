#!/usr/bin/env python3
"""
🎯 AGENTE COORDINATOR - EQUIPO DE MARKETING AMAZON

Orquestador principal que gestiona todos los agentes para:
- Configuración de Lightning Deals
- Configuración de Coupons  
- Optimización de Listings
- Monitoreo de Rendimiento

Este agente NO gestiona PPC (excluido por solicitud del usuario)
"""

import os
import sys
import json
import subprocess
import time
from datetime import datetime
from pathlib import Path

# Ruta base
BASE_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing"
PLAN_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/plan_estratejico_marketing"


def get_timestamp():
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S')


def log(message, level="INFO"):
    """Logging simple"""
    timestamp = get_timestamp()
    print(f"[{timestamp}] [{level}] {message}")


class AgentStatus:
    """Estado de un agente"""
    def __init__(self, name, status="PENDING", progress=0, errors=[]):
        self.name = name
        self.status = status
        self.progress = progress
        self.errors = errors
        self.start_time = None
        self.end_time = None
        self.results = {}
    
    def to_dict(self):
        return {
            "name": self.name,
            "status": self.status,
            "progress": self.progress,
            "errors": self.errors,
            "start_time": self.start_time,
            "end_time": self.end_time,
            "results": self.results
        }


class MarketingCoordinator:
    """Coordinador del equipo de marketing"""
    
    def __init__(self):
        self.agents = {
            "lightning_deals": AgentStatus("Lightning Deals Agent"),
            "coupons": AgentStatus("Coupons Agent"),
            "listings_optimization": AgentStatus("Listings Optimization Agent"),
            "monitoring": AgentStatus("Monitoring Agent")
        }
        self.plan_data = self._load_plan_data()
        self.start_time = datetime.now()
    
    def _load_plan_data(self):
        """Cargar datos del plan estratégico"""
        try:
            json_file = os.path.join(PLAN_DIR, "plan_estratejico_marketing.json")
            with open(json_file, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception as e:
            log(f"Error cargando plan: {e}", "ERROR")
            return {}
    
    def get_agent_status(self, agent_name):
        """Obtener estado de un agente"""
        return self.agents.get(agent_name)
    
    def get_all_status(self):
        """Obtener estado de todos los agentes"""
        return {name: agent.to_dict() for name, agent in self.agents.items()}
    
    def run_agent(self, agent_name, command):
        """Ejecutar un agente"""
        agent = self.agents.get(agent_name)
        if not agent:
            log(f"Agente {agent_name} no encontrado", "ERROR")
            return False
        
        log(f"🚀 Iniciando agente: {agent_name}", "INFO")
        agent.status = "RUNNING"
        agent.start_time = get_timestamp()
        agent.errors = []
        
        try:
            # Ejecutar comando
            log(f"📝 Ejecutando: {command}", "INFO")
            result = subprocess.run(command, shell=True, capture_output=True, text=True)
            
            if result.returncode == 0:
                agent.status = "COMPLETED"
                agent.progress = 100
                agent.end_time = get_timestamp()
                agent.results = {"output": result.stdout}
                log(f"✅ Agente {agent_name} completado con éxito", "INFO")
                return True
            else:
                agent.status = "ERROR"
                agent.errors = [result.stderr]
                agent.end_time = get_timestamp()
                log(f"❌ Agente {agent_name} falló: {result.stderr}", "ERROR")
                return False
                
        except Exception as e:
            agent.status = "ERROR"
            agent.errors = [str(e)]
            agent.end_time = get_timestamp()
            log(f"❌ Error en agente {agent_name}: {e}", "ERROR")
            return False
    
    def run_all_agents(self):
        """Ejecutar todos los agentes"""
        log("🎯 INICIANDO EQUIPO DE AGENTES DE MARKETING", "INFO")
        log("=" * 80, "INFO")
        
        # 1. Lightning Deals Agent
        log("\n🔥 AGENTE 1: Configuración de Lightning Deals", "INFO")
        lightning_cmd = "python3 " + os.path.join(BASE_DIR, "lightning_deals/DEALS_AGENT.py")
        self.run_agent("lightning_deals", lightning_cmd)
        time.sleep(2)
        
        # 2. Coupons Agent
        log("\n🏷️ AGENTE 2: Configuración de Coupons", "INFO")
        coupons_cmd = "python3 " + os.path.join(BASE_DIR, "coupons/COUPONS_AGENT.py")
        self.run_agent("coupons", coupons_cmd)
        time.sleep(2)
        
        # 3. Listings Optimization Agent
        log("\n✨ AGENTE 3: Optimización de Listings", "INFO")
        listings_cmd = "python3 " + os.path.join(BASE_DIR, "listings_optimization/LISTINGS_AGENT.py")
        self.run_agent("listings_optimization", listings_cmd)
        time.sleep(2)
        
        # 4. Monitoring Agent
        log("\n📊 AGENTE 4: Monitoreo y Reportes", "INFO")
        monitoring_cmd = "python3 " + os.path.join(BASE_DIR, "monitoring/MONITOR_AGENT.py")
        self.run_agent("monitoring", monitoring_cmd)
        
        # Resumen
        log("\n" + "=" * 80, "INFO")
        log("📊 RESUMEN DE EJECUCIÓN", "INFO")
        log("=" * 80, "INFO")
        
        completed = sum(1 for a in self.agents.values() if a.status == "COMPLETED")
        errors = sum(1 for a in self.agents.values() if a.status == "ERROR")
        running = sum(1 for a in self.agents.values() if a.status == "RUNNING")
        
        log(f"✅ Completados: {completed}/4", "INFO")
        log(f"❌ Errores: {errors}/4", "INFO")
        log(f"🔄 En ejecución: {running}/4", "INFO")
        
        # Guardar estado
        self._save_status()
        
        return completed == 4
    
    def run_step_by_step(self):
        """Ejecutar agentes paso a paso"""
        log("🎯 EJECUCIÓN PASO A PASO", "INFO")
        log("=" * 80, "INFO")
        
        agents_order = [
            ("lightning_deals", "Configuración de Lightning Deals"),
            ("coupons", "Configuración de Coupons"),
            ("listings_optimization", "Optimización de Listings"),
            ("monitoring", "Monitoreo y Reportes")
        ]
        
        for agent_name, description in agents_order:
            log(f"\n📌 Paso {agents_order.index((agent_name, description)) + 1}: {description}", "INFO")
            
            if agent_name == "lightning_deals":
                cmd = f"python3 {os.path.join(BASE_DIR, 'lightning_deals/DEALS_AGENT.py')}"
            elif agent_name == "coupons":
                cmd = f"python3 {os.path.join(BASE_DIR, 'coupons/COUPONS_AGENT.py')}"
            elif agent_name == "listings_optimization":
                cmd = f"python3 {os.path.join(BASE_DIR, 'listings_optimization/LISTINGS_AGENT.py')}"
            elif agent_name == "monitoring":
                cmd = f"python3 {os.path.join(BASE_DIR, 'monitoring/MONITOR_AGENT.py')}"
            
            self.run_agent(agent_name, cmd)
            
            # Mostrar estado
            agent = self.agents[agent_name]
            log(f"   Estado: {agent.status}", "INFO")
            
            if agent.status == "COMPLETED":
                log(f"   ✅ {description} completado", "INFO")
            elif agent.status == "ERROR":
                log(f"   ❌ Error: {agent.errors}", "ERROR")
                if input("   ¿Continuar con el siguiente agente? (s/n): ").lower() != 's':
                    break
            
            time.sleep(1)
        
        # Resumen final
        log("\n" + "=" * 80, "INFO")
        log("🎉 EJECUCIÓN PASO A PASO COMPLETADA", "INFO")
        self._save_status()
    
    def _save_status(self):
        """Guardar estado"""
        status_file = os.path.join(BASE_DIR, "coordinator/AGENTS_STATUS.json")
        with open(status_file, 'w', encoding='utf-8') as f:
            json.dump(self.get_all_status(), f, indent=2, ensure_ascii=False)
        log(f"💾 Estado guardado en: {status_file}", "INFO")
    
    def generate_report(self):
        """Generar reporte de ejecución"""
        report = {
            "coordinator": {
                "start_time": self.start_time.isoformat(),
                "end_time": datetime.now().isoformat(),
                "duration_seconds": (datetime.now() - self.start_time).total_seconds()
            },
            "agents": self.get_all_status(),
            "plan_summary": self.plan_data.get("summary", {}),
            "segmentation": self.plan_data.get("segmentation", {}),
            "financial_analysis": self.plan_data.get("financial_analysis", {})
        }
        
        report_file = os.path.join(BASE_DIR, "coordinator/EXECUTION_REPORT.json")
        with open(report_file, 'w', encoding='utf-8') as f:
            json.dump(report, f, indent=2, ensure_ascii=False)
        
        log(f"📄 Reporte generado: {report_file}", "INFO")
        return report_file
    
    def show_dashboard(self):
        """Mostrar dashboard de estado"""
        print("\n" + "=" * 80)
        print("📊 DASHBOARD EQUIPO DE AGENTES DE MARKETING AMAZON")
        print("=" * 80)
        print(f"📅 Fecha: {get_timestamp()}")
        print()
        
        for name, agent in self.agents.items():
            status_color = {
                "PENDING": "⏳",
                "RUNNING": "🔄",
                "COMPLETED": "✅",
                "ERROR": "❌"
            }.get(agent.status, "⚪")
            
            print(f"{status_color} {agent.name}")
            print(f"   Estado: {agent.status}")
            print(f"   Progreso: {agent.progress}%")
            if agent.errors:
                print(f"   Errores: {len(agent.errors)}")
            print()
        
        # Plan summary
        if self.plan_data:
            summary = self.plan_data.get("summary", {})
            print("📊 RESUMEN DEL PLAN:")
            print(f"   Productos totales: {summary.get('total_products', 0):,}")
            print(f"   Inversión estimada: €{summary.get('investment', 0):,.2f}")
            print(f"   ROI esperado: {summary.get('roi', 0)}%")
            print()


def main():
    """Función principal"""
    print("🚀 COORDINADOR - EQUIPO DE AGENTES DE MARKETING AMAZON")
    print("=" * 80)
    print(f"📅 {get_timestamp()}")
    print()
    
    coordinator = MarketingCoordinator()
    
    # Mostrar opciones
    print("📋 OPCIONES:")
    print("1. Ejecutar TODOS los agentes automáticamente")
    print("2. Ejecutar paso a paso (recomendado para primera vez)")
    print("3. Ver estado actual")
    print("4. Generar reporte")
    print("5. Salir")
    print()
    
    choice = input("Selecciona una opción (1-5): ")
    
    if choice == "1":
        coordinator.run_all_agents()
        coordinator.generate_report()
        coordinator.show_dashboard()
    elif choice == "2":
        coordinator.run_step_by_step()
        coordinator.generate_report()
        coordinator.show_dashboard()
    elif choice == "3":
        coordinator.show_dashboard()
    elif choice == "4":
        report_file = coordinator.generate_report()
        print(f"\n✅ Reporte generado: {report_file}")
    elif choice == "5":
        print("👋 Saliendo...")
        return
    else:
        print("❌ Opción no válida")


if __name__ == "__main__":
    main()
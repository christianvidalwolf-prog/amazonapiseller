#!/usr/bin/env python3
"""
AGENTE DE MONITOREO - ESTRATEGIA DE MARKETING AMAZON
Monitorea y analiza el rendimiento de la estrategia implementada.
"""

import os
import sys
import json
import pandas as pd
from datetime import datetime
from pathlib import Path

BASE_DIR = "/Users/christianvidalwolf/orca/amazonapiseller"
PLAN_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/plan_estratejico_marketing"
OUTPUT_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing/monitoring"
DATA_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing/monitoring/data"

Path(OUTPUT_DIR).mkdir(parents=True, exist_ok=True)
Path(DATA_DIR).mkdir(parents=True, exist_ok=True)


def log(message, level="INFO"):
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    print(f"[{timestamp}] [MonitorAgent] [{level}] {message}")


def load_plan_data():
    try:
        json_file = os.path.join(PLAN_DIR, "plan_estratejico_marketing.json")
        with open(json_file, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        log(f"Error cargando datos del plan: {e}", "ERROR")
        return None


def create_monitoring_template():
    log("Creando plantillas de monitoreo...")
    
    daily_template = os.path.join(DATA_DIR, "daily_sales_template.csv")
    weekly_template = os.path.join(DATA_DIR, "weekly_summary_template.csv")
    
    daily_columns = [
        "Fecha", "SKU", "Nombre Producto", "Grupo", "Unidades Vendidas",
        "Ingresos", "Descuento Aplicado", "Sessions", "Conversion Rate",
        "Ranking Principal", "Impresiones", "Clics", "CTR", "Stock Actual",
        "Has Coupon", "Has Lightning Deal", "Notas"
    ]
    
    pd.DataFrame(columns=daily_columns).to_csv(daily_template, index=False, encoding='utf-8-sig')
    
    weekly_columns = [
        "Semana", "Grupo", "Productos Activos", "Total Unidades",
        "Total Ingresos", "Avg Conversion", "Avg Ranking", "ROI",
        "Inversion", "Notas"
    ]
    
    pd.DataFrame(columns=weekly_columns).to_csv(weekly_template, index=False, encoding='utf-8-sig')
    
    log(f"Plantillas guardadas: {daily_template}, {weekly_template}")
    return daily_template, weekly_template


def create_dashboard():
    log("Creando dashboard de monitoreo...")
    
    dashboard_file = os.path.join(OUTPUT_DIR, "DASHBOARD_MONITOREO.html")
    
    plan_data = load_plan_data()
    metadata = plan_data.get("metadata", {})
    segmentation = plan_data.get("segmentation", {})
    financial = plan_data.get("financial_analysis", {})
    
    current_date = datetime.now().strftime('%d %B %Y %H:%M:%S')
    total_products = metadata.get('total_products', 0)
    total_investment = financial.get('TOTAL', {}).get('investment', 0)
    total_roi = financial.get('TOTAL', {}).get('roi_pct', 599)
    
    group_a_count = segmentation.get('A', {}).get('product_count', 0)
    group_b_count = segmentation.get('B', {}).get('product_count', 0)
    group_c_count = segmentation.get('C', {}).get('product_count', 0)
    group_d_count = segmentation.get('D', {}).get('product_count', 0)
    
    html_lines = []
    html_lines.append("<!DOCTYPE html>")
    html_lines.append("<html lang='es'>")
    html_lines.append("<head>")
    html_lines.append("    <meta charset='UTF-8'>")
    html_lines.append("    <title>Dashboard de Monitoreo</title>")
    html_lines.append("    <style>")
    html_lines.append("        body { font-family: Arial, sans-serif; background: #f5f5f5; margin: 0; padding: 20px; }")
    html_lines.append("        .container { max-width: 1400px; margin: 0 auto; }")
    html_lines.append("        .header { background: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); margin-bottom: 20px; text-align: center; }")
    html_lines.append("        .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 20px; margin-bottom: 20px; }")
    html_lines.append("        .stat-card { background: white; padding: 20px; border-radius: 10px; box-shadow: 0 2px 5px rgba(0,0,0,0.1); }")
    html_lines.append("        .stat-card h3 { color: #666; margin: 0 0 10px 0; font-size: 0.9em; }")
    html_lines.append("        .stat-card .value { font-size: 2em; font-weight: bold; color: #28a745; }")
    html_lines.append("        .section { background: white; padding: 20px; border-radius: 10px; box-shadow: 0 2px 5px rgba(0,0,0,0.1); margin-bottom: 20px; }")
    html_lines.append("        .section h2 { color: #333; margin: 0 0 15px 0; }")
    html_lines.append("        table { width: 100%; border-collapse: collapse; }")
    html_lines.append("        th, td { padding: 10px; text-align: left; border-bottom: 1px solid #ddd; }")
    html_lines.append("        th { background: #f8f9fa; }")
    html_lines.append("    </style>")
    html_lines.append("</head>")
    html_lines.append("<body>")
    html_lines.append("    <div class='container'>")
    html_lines.append("        <div class='header'>")
    html_lines.append(f"            <h1>Dashboard de Monitoreo</h1>")
    html_lines.append(f"            <p>Estrategia de Marketing Amazon - Octubre/Noviembre 2026</p>")
    html_lines.append(f"            <p>Generado: {current_date}</p>")
    html_lines.append("        </div>")
    html_lines.append("")
    html_lines.append("        <div class='section'>")
    html_lines.append("            <h2>Resumen Ejecutivo</h2>")
    html_lines.append("            <div class='stats-grid'>")
    html_lines.append("                <div class='stat-card'>")
    html_lines.append("                    <h3>Productos Totales</h3>")
    html_lines.append(f"                    <div class='value'>{total_products:,}</div>")
    html_lines.append("                </div>")
    html_lines.append("                <div class='stat-card'>")
    html_lines.append("                    <h3>Inversion Total</h3>")
    html_lines.append(f"                    <div class='value'>euro{total_investment:,.0f}</div>")
    html_lines.append("                </div>")
    html_lines.append("                <div class='stat-card'>")
    html_lines.append("                    <h3>ROI Esperado</h3>")
    html_lines.append(f"                    <div class='value'>{total_roi:.0f}%</div>")
    html_lines.append("                </div>")
    html_lines.append("                <div class='stat-card'>")
    html_lines.append("                    <h3>Duracion</h3>")
    html_lines.append("                    <div class='value'>17 dias</div>")
    html_lines.append("                </div>")
    html_lines.append("            </div>")
    html_lines.append("        </div>")
    html_lines.append("")
    html_lines.append("        <div class='section'>")
    html_lines.append("            <h2>Segmentacion de Productos</h2>")
    html_lines.append(f"            <p><strong>Grupo A:</strong> {group_a_count:,} productos - 20% OFF - Alto Potencial</p>")
    html_lines.append(f"            <p><strong>Grupo B:</strong> {group_b_count:,} productos - 20% OFF - Precio Medio</p>")
    html_lines.append(f"            <p><strong>Grupo C:</strong> {group_c_count:,} productos - 20% OFF - Precio Bajo</p>")
    html_lines.append(f"            <p><strong>Grupo D:</strong> {group_d_count:,} productos - 5% OFF - Vendidos</p>")
    html_lines.append("        </div>")
    html_lines.append("")
    html_lines.append("        <div class='section'>")
    html_lines.append("            <h2>Calendario de Monitoreo</h2>")
    html_lines.append("            <table>")
    html_lines.append("                <tr><th>Fecha</th><th>Accion</th><th>Responsable</th></tr>")
    html_lines.append("                <tr><td>15 Oct</td><td>Lanzamiento</td><td>Amazon</td></tr>")
    html_lines.append("                <tr><td>21 Oct</td><td>Reporte Semanal #1</td><td>Direccion</td></tr>")
    html_lines.append("                <tr><td>28 Oct</td><td>Reporte Semanal #2</td><td>Direccion</td></tr>")
    html_lines.append("                <tr><td>1 Nov</td><td>Finalizacion</td><td>Amazon</td></tr>")
    html_lines.append("            </table>")
    html_lines.append("        </div>")
    html_lines.append("")
    html_lines.append("        <div class='section'>")
    html_lines.append("            <h2>Sistema de Alertas</h2>")
    html_lines.append("            <p><strong>Criticas:</strong> Stock agotado, Caida de ranking > 10 posiciones</p>")
    html_lines.append("            <p><strong>Altas:</strong> Stock < 5 unidades, Conversion < 1%</p>")
    html_lines.append("            <p><strong>Medias:</strong> Stock < 10 unidades, CTR alto pero conversion baja</p>")
    html_lines.append("            <p><strong>Oportunidades:</strong> ROI > 200%, Conversion > 2.5%</p>")
    html_lines.append("        </div>")
    html_lines.append("")
    html_lines.append(f"        <div style='text-align: center; color: #666; padding: 20px;'>")
    html_lines.append(f"            Dashboard generado automaticamente - {current_date}")
    html_lines.append("        </div>")
    html_lines.append("    </div>")
    html_lines.append("</body>")
    html_lines.append("</html>")
    
    with open(dashboard_file, 'w', encoding='utf-8') as f:
        f.write('\n'.join(html_lines))
    
    log(f"Dashboard guardado: {dashboard_file}")
    return dashboard_file


def create_monitoring_guide():
    log("Creando guia de monitoreo...")
    
    guide_file = os.path.join(OUTPUT_DIR, "GUIA_MONITOREO_COMPLETA.md")
    
    current_date = datetime.now().strftime('%d %B %Y')
    
    guide_lines = []
    guide_lines.append("# GUIA COMPLETA DE MONITOREO - ESTRATEGIA DE MARKETING AMAZON")
    guide_lines.append("")
    guide_lines.append(f"**Fecha:** {current_date}")
    guide_lines.append("**Campana:** Octubre-Noviembre 2026")
    guide_lines.append("**Duracion:** 17 dias (15 Oct - 1 Nov)")
    guide_lines.append("")
    guide_lines.append("---")
    guide_lines.append("")
    guide_lines.append("## OBJETIVOS DEL MONITOREO")
    guide_lines.append("1. Identificar oportunidades")
    guide_lines.append("2. Detectar problemas")
    guide_lines.append("3. Optimizar recursos")
    guide_lines.append("4. Maximizar ROI")
    guide_lines.append("")
    guide_lines.append("## KPIs PRINCIPALES")
    guide_lines.append("### Metricas de Ventas:")
    guide_lines.append("- Unidades Vendidas: +20-40% vs baseline")
    guide_lines.append("- Ingresos Totales: +25-50% vs baseline")
    guide_lines.append("")
    guide_lines.append("### Metricas de Conversion:")
    guide_lines.append("- Tasa de Conversion: +15-30%")
    guide_lines.append("- Sessions: +15-25%")
    guide_lines.append("")
    guide_lines.append("## SISTEMA DE ALERTAS")
    guide_lines.append("### Alertas Criticas:")
    guide_lines.append("- Stock Agotado: Desactivar cupón")
    guide_lines.append("- Caída de Ranking > 10: Verificar competencia")
    guide_lines.append("")
    guide_lines.append("### Alertas Altas:")
    guide_lines.append("- Stock < 5 unidades")
    guide_lines.append("- Conversion < 1%")
    guide_lines.append("")
    guide_lines.append("## HERRAMIENTAS RECOMENDADAS")
    guide_lines.append("- Amazon Seller Central Reports")
    guide_lines.append("- Helium 10 (Recomendado)")
    guide_lines.append("- Jungle Scout")
    guide_lines.append("- SellerBoard")
    guide_lines.append("")
    guide_lines.append("## ACCIONES SIGUIENTES")
    guide_lines.append("1. Configurar alert_system.py")
    guide_lines.append("2. Comenzar monitoreo el 15 de Octubre")
    guide_lines.append("3. Ejecutar alert_system.py diariamente")
    guide_lines.append("4. Generar reportes semanales")
    
    with open(guide_file, 'w', encoding='utf-8') as f:
        f.write('\n'.join(guide_lines))
    
    log(f"Guia guardada: {guide_file}")
    return guide_file


def create_alert_script():
    log("Creando script de alertas...")
    
    script_file = os.path.join(OUTPUT_DIR, "alert_system.py")
    
    script_lines = []
    script_lines.append("#!/usr/bin/env python3")
    script_lines.append('"""Script para detectar alertas"""')
    script_lines.append("")
    script_lines.append("import pandas as pd")
    script_lines.append("import os")
    script_lines.append("import sys")
    script_lines.append("")
    script_lines.append("DATA_DIR = '/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing/monitoring/data'")
    script_lines.append("")
    script_lines.append("def check_alerts():")
    script_lines.append("    print('Verificando alertas...')")
    script_lines.append("    daily_file = os.path.join(DATA_DIR, 'daily_sales_template.csv')")
    script_lines.append("    if os.path.exists(daily_file):")
    script_lines.append("        df = pd.read_csv(daily_file, encoding='utf-8-sig')")
    script_lines.append("        if 'Stock Actual' in df.columns:")
    script_lines.append("            out_of_stock = df[df['Stock Actual'] == 0]")
    script_lines.append("            if len(out_of_stock) > 0:")
    script_lines.append("                print(f'CRITICAL: {len(out_of_stock)} productos AGOTADOS')")
    script_lines.append("            low_stock = df[(df['Stock Actual'] > 0) & (df['Stock Actual'] < 10)]")
    script_lines.append("            if len(low_stock) > 0:")
    script_lines.append("                print(f'WARNING: {len(low_stock)} productos con STOCK BAJO')")
    script_lines.append("    else:")
    script_lines.append("        print('No data file found')")
    script_lines.append("")
    script_lines.append("if __name__ == '__main__':")
    script_lines.append("    check_alerts()")
    
    with open(script_file, 'w', encoding='utf-8') as f:
        f.write('\n'.join(script_lines))
    
    log(f"Script de alertas guardado: {script_file}")
    return script_file


def create_summary():
    log("Creando resumen...")
    
    summary_file = os.path.join(OUTPUT_DIR, "MONITORING_SYSTEM_SUMMARY.txt")
    
    plan_data = load_plan_data()
    metadata = plan_data.get("metadata", {})
    financial = plan_data.get("financial_analysis", {})
    
    total_investment = sum(g.get('investment', 0) for g in [financial.get('A', {}), financial.get('B', {}),
                                                         financial.get('C', {}), financial.get('D', {})])
    
    total_roi = financial.get('TOTAL', {}).get('roi_pct', 599)
    
    summary_lines = []
    summary_lines.append("RESUMEN: SISTEMA DE MONITOREO - ESTRATEGIA DE MARKETING AMAZON")
    summary_lines.append("")
    summary_lines.append(f"Fecha: {datetime.now().strftime('%d %B %Y')}")
    summary_lines.append("Campana: 15 Octubre - 1 Noviembre 2026")
    summary_lines.append("")
    summary_lines.append("DATOS GENERALES:")
    summary_lines.append(f"- Productos en catalogo: {metadata.get('total_products', 0):,}")
    summary_lines.append(f"- Inversion en descuentos: euro{total_investment:,.2f}")
    summary_lines.append(f"- ROI esperado: {total_roi:.1f}%")
    summary_lines.append("")
    summary_lines.append("ARCHIVOS GENERADOS:")
    summary_lines.append("1. DASHBOARD_MONITOREO.html - Dashboard visual")
    summary_lines.append("2. GUIA_MONITOREO_COMPLETA.md - Guia completa")
    summary_lines.append("3. daily_sales_template.csv - Plantilla datos diarios")
    summary_lines.append("4. weekly_summary_template.csv - Plantilla datos semanales")
    summary_lines.append("5. alert_system.py - Script de alertas")
    summary_lines.append("6. MONITORING_SYSTEM_SUMMARY.txt - Este resumen")
    summary_lines.append("")
    summary_lines.append("ACCIONES SIGUIENTES:")
    summary_lines.append("1. Revisar GUIA_MONITOREO_COMPLETA.md")
    summary_lines.append("2. Configurar plantillas con datos reales")
    summary_lines.append("3. Comenzar monitoreo el 15 de Octubre")
    summary_lines.append("4. Ejecutar alert_system.py diariamente")
    
    with open(summary_file, 'w', encoding='utf-8') as f:
        f.write('\n'.join(summary_lines))
    
    log(f"Resumen guardado: {summary_file}")
    return summary_file


def main():
    print("AGENTE DE MONITOREO - EJECUTANDOSE")
    print("=" * 80)
    print(f"Fecha: {datetime.now().strftime('%d %B %Y %H:%M:%S')}")
    print()
    
    try:
        plan_data = load_plan_data()
        if plan_data is None:
            log("Error: No se pudo cargar datos del plan", "ERROR")
            return False
        
        daily_template, weekly_template = create_monitoring_template()
        dashboard_file = create_dashboard()
        guide_file = create_monitoring_guide()
        alert_script = create_alert_script()
        summary_file = create_summary()
        
        log("\n" + "=" * 80)
        log("AGENTE DE MONITOREO COMPLETADO")
        log("=" * 80)
        log(f"Dashboard: {dashboard_file}")
        log(f"Guia: {guide_file}")
        log(f"Plantillas: {daily_template}, {weekly_template}")
        log(f"Script de alertas: {alert_script}")
        log(f"Resumen: {summary_file}")
        
        log("\nACCIONES SIGUIENTES:")
        log("   1. Revisar GUIA_MONITOREO_COMPLETA.md")
        log("   2. Configurar plantillas con datos reales")
        log("   3. Comenzar monitoreo el 15 de Octubre")
        
        return True
        
    except Exception as e:
        log(f"Error: {e}", "ERROR")
        import traceback
        traceback.print_exc()
        return False


if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)

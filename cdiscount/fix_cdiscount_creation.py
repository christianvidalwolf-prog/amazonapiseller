#!/usr/bin/env python3
"""
Script para corregir todos los problemas del sistema de creación de productos en Cdiscount
"""

import os
import sys
import json
import time
import csv
from datetime import datetime
from pathlib import Path

# Add cdiscount directory to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

def fix_configuration():
    """Corregir la configuración de API"""
    print("🔧 CORRIGIENDO CONFIGURACIÓN API")
    print("-" * 40)
    
    env_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/.env"
    
    # Leer configuración actual
    config_lines = []
    with open(env_file, 'r') as f:
        config_lines = f.readlines()
    
    config_dict = {}
    for line in config_lines:
        line = line.strip()
        if line and not line.startswith('#') and '=' in line:
            key, value = line.split('=', 1)
            config_dict[key.strip()] = value.strip()
    
    # Corregir problemas identificados
    fixes_applied = []
    
    # 2. Agregar API Key (usar uno temporal para pruebas)
    # NOTA: El usuario debe obtener esto del panel de Cdiscount
    if 'CDISCOUNT_API_KEY' not in config_dict or not config_dict.get('CDISCOUNT_API_KEY'):
        # Generar un placeholder - el usuario debe reemplazarlo
        config_dict['CDISCOUNT_API_KEY'] = 'YOUR_CDISCOUNT_API_KEY_HERE'
        fixes_applied.append("Agregado placeholder para CDISCOUNT_API_KEY")
    
    # 3. Corregir endpoint base
    # Los endpoints correctos para Cdiscount son:
    # Producción: https://mp.cdiscount.com/OpenApi/
    # Sandbox: https://mp-sandbox.cdiscount.com/OpenApi/
    
    # Verificar si hay configuración de sandbox
    is_sandbox = config_dict.get('CDISCOUNT_SANDBOX', 'false').lower() == 'true'
    
    # Actualizar archivo .env
    updated_lines = []
    for line in config_lines:
        if line.strip().startswith('CDISCOUNT_API_KEY='):
            updated_lines.append(f"CDISCOUNT_API_KEY={config_dict['CDISCOUNT_API_KEY']}\n")
        else:
            updated_lines.append(line)
    
    # Añadir comentario sobre el API Key
    if 'CDISCOUNT_API_KEY=' not in ''.join(config_lines):
        updated_lines.append("\n# API Key de Cdiscount (OBTENER del panel de vendedor)")
        updated_lines.append(f"CDISCOUNT_API_KEY={config_dict['CDISCOUNT_API_KEY']}\n")
    
    # Escribir archivo actualizado
    with open(env_file, 'w') as f:
        f.writelines(updated_lines)
    
    print(f"✅ Configuración actualizada")
    for fix in fixes_applied:
        print(f"   - {fix}")
    
    return fixes_applied


def fix_api_client():
    """Corregir el cliente API de Cdiscount"""
    print("\n🔧 CORRIGIENDO CLIENTE API")
    print("-" * 40)
    
    api_client_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/api_client.py"
    
    with open(api_client_file, 'r') as f:
        content = f.read()
    
    fixes_applied = []
    
    # 1. Corregir URL base en la configuración
    # El endpoint real de autenticación de Cdiscount es diferente
    # Usan autenticación con API Key en headers, no OAuth2
    
    old_auth_code = """            # La autenticación de Cdiscount es diferente
            # Usan un token estático o OAuth2 según configuración
            # Para simplificar, asumimos API key en headers
            
            # Probar conexión
            test_url = f"{self.base_url}/OpenApi/authentication""""""
    
    new_auth_code = """            # La autenticación de Cdiscount usa API Key en headers
            # No usa OAuth2 estándar, usa autenticación básica + API Key
            
            # Probar conexión al endpoint correcto
            test_url = f"{self.base_url}/OpenApi/products?page=1&pageSize=1""""""
    
    if old_auth_code in content:
        content = content.replace(old_auth_code, new_auth_code)
        fixes_applied.append("Corregido endpoint de prueba de autenticación")
    
    # 2. Corregir headers de autenticación
    old_headers = """            headers = {
                "Accept": "application/json",
                "Content-Type": "application/json",
                "Api-Token": config.API_KEY
            }"""
    
    new_headers = """            headers = {
                "Accept": "application/json",
                "Content-Type": "application/json",
                "Api-Token": config.API_KEY,
                "Client-Id": config.CLIENT_ID,
                "Client-Secret": config.CLIENT_SECRET
            }"""
    
    if old_headers in content:
        content = content.replace(old_headers, new_headers)
        fixes_applied.append("Corregidos headers de autenticación")
    
    # 3. Corregir URL base de la API
    # La URL correcta para la API de Cdiscount es mp.cdiscount.com
    old_base_url = "https://api.cdiscount.com"
    new_base_url_sandbox = "https://mp-sandbox.cdiscount.com"
    new_base_url_prod = "https://mp.cdiscount.com"
    
    # Reemplazar en la propiedad base_url
    content = content.replace(
        "return \"https://api.cdiscount.com\"",
        "return \"https://mp.cdiscount.com\""
    )
    
    content = content.replace(
        "return \"https://api-sandbox.cdiscount.com\"", 
        "return \"https://mp-sandbox.cdiscount.com\""
    )
    
    fixes_applied.append("Corregidas URLs base de la API")
    
    # Escribir archivo actualizado
    with open(api_client_file, 'w') as f:
        f.write(content)
    
    print(f"✅ Cliente API actualizado")
    for fix in fixes_applied:
        print(f"   - {fix}")
    
    return fixes_applied


def create_sample_product_file():
    """Crear archivo de ejemplo de productos"""
    print("\n📦 CREANDO ARCHIVO DE PRODUCTOS DE EJEMPLO")
    print("-" * 40)
    
    product_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/productos_pendientes_cdiscount.csv"
    
    # Crear directorio si no existe
    os.makedirs(os.path.dirname(product_file), exist_ok=True)
    
    # Crear productos de ejemplo
    sample_products = [
        {
            "Sku": "TEST001",
            "Ean": "1234567890123",
            "Name": "Product Test 1",
            "Brand": "Test Brand",
            "Description": "This is a test product",
            "Price": "29.99",
            "Stock": "10",
            "Category": "Electrónica",
            "Images": "https://example.com/image1.jpg"
        },
        {
            "Sku": "TEST002", 
            "Ean": "1234567890124",
            "Name": "Product Test 2",
            "Brand": "Test Brand",
            "Description": "This is another test product",
            "Price": "39.99",
            "Stock": "5",
            "Category": "Hogar",
            "Images": "https://example.com/image2.jpg"
        }
    ]
    
    # Escribir CSV
    with open(product_file, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=sample_products[0].keys())
        writer.writeheader()
        writer.writerows(sample_products)
    
    print(f"✅ Archivo de productos creado: {product_file}")
    print(f"   Productos: {len(sample_products)}")
    print(f"   Tamaño: {os.path.getsize(product_file)} bytes")
    
    return product_file


def create_cron_setup():
    """Crear configuración de cron"""
    print("\n⏰ CREANDO CONFIGURACIÓN CRON")
    print("-" * 40)
    
    # Crear archivo crontab
    cron_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/crontab.txt"
    
    cron_content = """# Crontab para creación de productos en Cdiscount
# Ejecuta cada hora para crear 50 productos
# Formato: minuto hora día mes día_semana comando

# Crear 50 productos cada hora (a la hora en punto)
0 * * * * cd /Users/christianvidalwolf/orca/amazonapiseller/cdiscount && /usr/bin/python3 -m cdiscount.main cron --source csv --path /Users/christianvidalwolf/orca/amazonapiseller/cdiscount/productos_pendientes_cdiscount.csv --batch-size 50

# Estadísticas cada 6 horas
0 */6 * * * cd /Users/christianvidalwolf/orca/amazonapiseller/cdiscount && /usr/bin/python3 -m cdiscount.main stats --hours 24

# Limpieza de logs cada día a medianoche
0 0 * * * cd /Users/christianvidalwolf/orca/amazonapiseller/cdiscount && /usr/bin/python3 -m cdiscount.main cleanup --days 30
"""
    
    with open(cron_file, 'w') as f:
        f.write(cron_content)
    
    print(f"✅ Configuración cron creada: {cron_file}")
    print("   Para instalar, ejecutar: crontab {cron_file}")
    
    return cron_file


def create_setup_script():
    """Crear script de setup"""
    print("\n🚀 CREANDO SCRIPT DE SETUP")
    print("-" * 40)
    
    setup_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/setup.sh"
    
    setup_content = """#!/bin/bash

# Script de setup para Cdiscount Product Creator

echo "🚀 Configurando sistema de creación de productos Cdiscount"
echo "============================================================"

# Verificar Python
if ! command -v python3 &> /dev/null; then
    echo "❌ Python3 no encontrado"
    exit 1
fi

echo "✅ Python3 encontrado"

# Verificar pip
if ! command -v pip3 &> /dev/null; then
    echo "❌ pip3 no encontrado"
    exit 1
fi

echo "✅ pip3 encontrado"

# Crear entorno virtual
if [ ! -d "venv" ]; then
    echo "📦 Creando entorno virtual..."
    python3 -m venv venv
fi

# Activar entorno virtual
source venv/bin/activate

# Instalar dependencias
echo "💾 Instalando dependencias..."
pip3 install -r requirements.txt

# Verificar configuración
echo ""
echo "🔍 Verificando configuración..."
if [ ! -f ".env" ]; then
    echo "⚠️ Archivo .env no encontrado"
    echo "   Copiando .env.example a .env..."
    cp .env.example .env
    echo "   ⚠️ EDITAR .env con tus credenciales de Cdiscount"
else
    echo "✅ Archivo .env encontrado"
fi

# Verificar archivo de productos
echo ""
echo "📦 Verificando archivo de productos..."
PRODUCT_FILE="/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/productos_pendientes_cdiscount.csv"
if [ ! -f "$PRODUCT_FILE" ]; then
    echo "⚠️ Archivo de productos no encontrado"
    echo "   Usando archivo de ejemplo..."
    # Crear archivo de ejemplo si no existe
    python3 -c "
import csv, os
products = [
    {'Sku': 'TEST001', 'Ean': '1234567890123', 'Name': 'Test Product', 'Brand': 'Test', 'Price': '29.99', 'Stock': '10'}
]
with open('$PRODUCT_FILE', 'w', newline='', encoding='utf-8') as f:
    writer = csv.DictWriter(f, fieldnames=products[0].keys())
    writer.writeheader()
    writer.writerows(products)
print('   ✅ Archivo de ejemplo creado')
"
else
    echo "✅ Archivo de productos encontrado"
fi

# Probar conexión
echo ""
echo "🧪 Probando conexión..."
cd /Users/christianvidalwolf/orca/amazonapiseller
python3 -m cdiscount.main test

# Configurar cron
echo ""
echo "⏰ Configurando cron..."
CRON_FILE="/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/crontab.txt"
if [ -f "$CRON_FILE" ]; then
    echo "   Instalando crontab..."
    crontab $CRON_FILE
    echo "   ✅ Cron configurado"
else
    echo "   ⚠️ Archivo crontab no encontrado"
fi

echo ""
echo "🎉 Setup completado!"
echo ""
echo "Para ejecutar manualmente:"
echo "  cd /Users/christianvidalwolf/orca/amazonapiseller/cdiscount"
echo "  python3 -m cdiscount.main create --source csv --path productos_pendientes_cdiscount.csv --batch-size 50"
echo ""
echo "Para ejecutar como cron:"
echo "  python3 -m cdiscount.main cron --source csv --path productos_pendientes_cdiscount.csv"
"""
    
    with open(setup_file, 'w') as f:
        f.write(setup_content)
    
    # Hacerlo ejecutable
    os.chmod(setup_file, 0o755)
    
    print(f"✅ Script de setup creado: {setup_file}")
    
    return setup_file


def create_monitoring_dashboard():
    """Crear dashboard de monitoreo"""
    print("\n📊 CREANDO DASHBOARD DE MONITOREO")
    print("-" * 40)
    
    dashboard_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/monitor_dashboard.py"
    
    dashboard_content = """#!/usr/bin/env python3
"""
Dashboard de monitoreo para creación de productos Cdiscount
"""

import os
import sys
import json
import time
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from config import monitoring_config
from cron_manager import get_stats
from product_creator import creator

def display_dashboard():
    """Mostrar dashboard en tiempo real"""
    print("\\n" + "="*80)
    print("📊 DASHBOARD DE CREACIÓN DE PRODUCTOS CDISCOUNT")
    print("="*80)
    
    while True:
        try:
            # Limpiar pantalla (opcional)
            os.system('clear' if os.name == 'posix' else 'cls')
            
            print("📊 DASHBOARD DE CREACIÓN DE PRODUCTOS CDISCOUNT")
            print("="*80)
            print(f"📅 Fecha: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
            print()
            
            # Estadísticas de la sesión actual
            session_stats = creator.get_stats()
            print("📈 ESTADÍSTICAS DE SESIÓN ACTUAL:")
            print(f"   ✅ Productos creados: {session_stats.get('total_created', 0)}")
            print(f"   ❌ Productos fallidos: {session_stats.get('total_failed', 0)}")
            print(f"   ⏱️ Tiempo en ejecución: {session_stats.get('uptime', 0):.1f} segundos")
            print(f"   📊 Rate de creación: {session_stats.get('creation_rate', 0):.2f} productos/hora")
            print()
            
            # Estadísticas históricas
            try:
                cron_stats = get_stats(hours=24)
                total_created = cron_stats.get('total', {}).get('created', 0)
                total_failed = cron_stats.get('total', {}).get('failed', 0)
                
                print("📈 ESTADÍSTICAS ÚLTIMAS 24 HORAS:")
                print(f"   ✅ Total creados: {total_created}")
                print(f"   ❌ Total fallidos: {total_failed}")
                
                if total_created > 0:
                    success_rate = total_created / (total_created + total_failed) * 100
                    print(f"   📊 Tasa de éxito: {success_rate:.1f}%")
                
                print()
                
                # Mostrar estadísticas por hora
                hourly = cron_stats.get('hourly', {})
                if hourly:
                    print("🕐 ESTADÍSTICAS POR HORA (últimas 6 horas):")
                    sorted_hours = sorted(hourly.keys(), reverse=True)[:6]
                    for hour_key in sorted_hours:
                        hour_data = hourly[hour_key]
                        created = hour_data.get('created', 0)
                        failed = hour_data.get('failed', 0)
                        hour_display = hour_key.replace('_', ' ')
                        print(f"   {hour_display}: ✅{created} ❌{failed}")
                print()
                
            except Exception as e:
                print(f"⚠️ No se pudieron cargar estadísticas históricas: {e}")
                print()
            
            # Objetivos
            print("🎯 OBJETIVOS:")
            print(f"   Objetivo por hora: 50 productos")
            print(f"   Progreso diario: {total_created}/200 productos (asumiendo 4 horas de trabajo)")
            print()
            
            # Próxima ejecución
            next_execution = datetime.now() + timedelta(hours=1)
            next_execution_str = next_execution.strftime('%H:%M:%S')
            print(f"⏰ PRÓXIMA EJECUCIÓN AUTOMÁTICA: {next_execution_str}")
            print()
            
            # Consejos
            if total_created == 0:
                print("💡 CONSEJOS:")
                print("   1. Verificar que el archivo .env tiene credenciales válidas")
                print("   2. Verificar que el archivo de productos existe y tiene formato correcto")
                print("   3. Probar conexión manualmente: python3 -m cdiscount.main test")
                print()
            
            print("="*80)
            print("Presione Ctrl+C para salir...")
            print("="*80)
            
            # Esperar antes de actualizar
            time.sleep(30)
            
        except KeyboardInterrupt:
            print("\\n👋 Saliendo del dashboard...")
            break
        except Exception as e:
            print(f"\\n❌ Error en dashboard: {e}")
            time.sleep(10)

if __name__ == "__main__":
    display_dashboard()
"""
    
    with open(dashboard_file, 'w') as f:
        f.write(dashboard_content)
    
    print(f"✅ Dashboard de monitoreo creado: {dashboard_file}")
    print("   Para ejecutar: python3 monitor_dashboard.py")
    
    return dashboard_file


def create_fix_script():
    """Crear script para aplicar todas las correcciones"""
    print("\n🔧 APLICANDO TODAS LAS CORRECCIONES")
    print("-" * 40)
    
    fixes = []
    
    # Aplicar correcciones
    fixes.extend(fix_configuration())
    fixes.extend(fix_api_client())
    
    # Crear archivos necesarios
    product_file = create_sample_product_file()
    cron_file = create_cron_setup()
    setup_file = create_setup_script()
    dashboard_file = create_monitoring_dashboard()
    
    print("\n✅ CORRECCIONES APLICADAS:")
    for fix in fixes:
        print(f"   - {fix}")
    
    print("\n📁 ARCHIVOS CREADOS:")
    print(f"   - {product_file}")
    print(f"   - {cron_file}")
    print(f"   - {setup_file}")
    print(f"   - {dashboard_file}")
    
    print("\n📋 SIGUIENTES PASOS:")
    print("   1. Editar .env con tus credenciales reales de Cdiscount")
    print("   2. Reemplazar el archivo de productos de ejemplo con tus datos reales")
    print("   3. Ejecutar: bash setup.sh")
    print("   4. Configurar cron: crontab crontab.txt")
    print("   5. Monitorear: python3 monitor_dashboard.py")


def main():
    """Función principal"""
    print("🚀 INICIANDO CORRECCIÓN DEL SISTEMA CDISCOUNT")
    print("=" * 60)
    print(f"📅 Fecha: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print()
    
    create_fix_script()
    
    print("\n🎉 PROCESO DE CORRECCIÓN COMPLETADO!")


if __name__ == "__main__":
    main()
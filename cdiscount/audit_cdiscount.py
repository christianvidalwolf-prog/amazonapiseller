#!/usr/bin/env python3
"""
Auditoría completa del proceso de creación de productos en Cdiscount
Este script analiza todos los componentes y genera un reporte detallado
"""

import os
import sys
import json
import time
from datetime import datetime
from pathlib import Path

# Add cdiscount directory to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import pandas as pd


def audit_configuration():
    """Auditar la configuración actual"""
    print("🔍 AUDITORÍA DE CONFIGURACIÓN CDISCOUNT")
    print("=" * 60)
    
    config_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/.env"
    
    if not os.path.exists(config_file):
        print("❌ ARCHIVO .env NO ENCONTRADO")
        return {"status": "error", "issue": "Missing .env file"}
    
    # Leer configuración
    config_lines = []
    with open(config_file, 'r') as f:
        config_lines = f.readlines()
    
    config_dict = {}
    for line in config_lines:
        line = line.strip()
        if line and not line.startswith('#') and '=' in line:
            key, value = line.split('=', 1)
            config_dict[key.strip()] = value.strip()
    
    print("📋 CONFIGURACIÓN ACTUAL:")
    print("-" * 40)
    
    # Verificar credenciales críticas
    required_keys = [
        'CDISCOUNT_CLIENT_ID',
        'CDISCOUNT_CLIENT_SECRET', 
        'CDISCOUNT_API_KEY',
        'CDISCOUNT_SELLER_ID',
        'CDISCOUNT_SALES_CHANNEL_ID'
    ]
    
    missing_creds = []
    found_creds = []
    
    for key in required_keys:
        value = config_dict.get(key, '')
        if not value or value == 'None':
            missing_creds.append(key)
            print(f"❌ {key}: NO CONFIGURADO")
        else:
            found_creds.append(key)
            # No mostrar valores sensibles
            if 'SECRET' in key or 'KEY' in key:
                print(f"✅ {key}: CONFIGURADO")
            else:
                print(f"✅ {key}: {value}")
    
    print(f"\n📊 RESUMEN CONFIGURACIÓN:")
    print(f"   ✅ Credenciales presentes: {len(found_creds)}")
    print(f"   ❌ Credenciales faltantes: {len(missing_creds)}")
    
    if missing_creds:
        print(f"   🔴 PROBLEMA CRÍTICO: Faltan credenciales: {missing_creds}")
    
    # Verificar sandbox
    sandbox = config_dict.get('CDISCOUNT_SANDBOX', 'false').lower()
    print(f"   🔧 Modo Sandbox: {sandbox}")
    
    return {
        "status": "error" if missing_creds else "ok",
        "missing_credentials": missing_creds,
        "found_credentials": found_creds,
        "is_sandbox": sandbox == 'true'
    }


def audit_product_source():
    """Auditar el archivo de productos fuente"""
    print("\n\n📦 AUDITORÍA DE FUENTE DE PRODUCTOS")
    print("=" * 60)
    
    # Ruta por defecto en el código
    default_path = "/Users/christianvidalwolf/Stock/productos_pendientes_cdiscount.csv"
    alternative_paths = [
        "/Users/christianvidalwolf/Stock/productos_pendientes.csv",
        "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/productos_pendientes.csv",
        "/Users/christianvidalwolf/orca/amazonapiseller/productos_pendientes_cdiscount.csv",
    ]
    
    # Verificar rutas
    print("🔍 BUSCANDO ARCHIVOS DE PRODUCTOS:")
    
    found_files = []
    for path in [default_path] + alternative_paths:
        if os.path.exists(path):
            found_files.append(path)
            size = os.path.getsize(path)
            mtime = datetime.fromtimestamp(os.path.getmtime(path))
            print(f"✅ ENCONTRADO: {path}")
            print(f"   Tamaño: {size:,} bytes ({size/1024/1024:.2f} MB)")
            print(f"   Modificado: {mtime}")
    
    if not found_files:
        print("❌ NO SE ENCONTRARON ARCHIVOS DE PRODUCTOS")
        return {"status": "error", "issue": "No product files found", "files": []}
    
    # Analizar el primer archivo encontrado
    product_file = found_files[0]
    print(f"\n📊 ANALIZANDO: {product_file}")
    
    try:
        # Intentar leer como CSV
        df = pd.read_csv(product_file, encoding='utf-8-sig', nrows=10)  # Solo primeras 10 filas
        print(f"✅ Formato CSV válido")
        print(f"   Columnas: {list(df.columns)}")
        print(f"   Filas totales: {len(df)}")
        
        # Verificar columnas requeridas
        required_columns = ['Sku', 'Ean', 'Name', 'Brand', 'Price', 'Stock']
        missing_columns = [col for col in required_columns if col not in df.columns]
        
        if missing_columns:
            print(f"   ⚠️ Columnas faltantes: {missing_columns}")
        else:
            print(f"   ✅ Todas las columnas requeridas presentes")
        
        # Verificar calidad de datos
        print(f"\n   📈 CALIDAD DE DATOS (primeras 10 filas):")
        for col in df.columns[:10]:  # Primeras 10 columnas
            null_count = df[col].isnull().sum()
            non_null_count = len(df) - null_count
            print(f"   {col}: {non_null_count}/10 valores no nulos")
        
        return {
            "status": "ok",
            "file_path": product_file,
            "total_rows": len(df),
            "columns": list(df.columns),
            "missing_columns": missing_columns
        }
        
    except Exception as e:
        print(f"❌ Error leyendo CSV: {e}")
        
        # Intentar como Excel
        try:
            df = pd.read_excel(product_file, nrows=10)
            print(f"✅ Formato Excel válido")
            print(f"   Columnas: {list(df.columns)}")
            return {
                "status": "ok",
                "file_path": product_file,
                "format": "excel",
                "total_rows": len(df),
                "columns": list(df.columns)
            }
        except Exception as e2:
            print(f"❌ Error leyendo Excel: {e2}")
            return {"status": "error", "issue": f"Cannot read file: {e}", "file_path": product_file}


def audit_cron_setup():
    """Auditar la configuración del cron"""
    print("\n\n⏰ AUDITORÍA DE CONFIGURACIÓN CRON")
    print("=" * 60)
    
    cron_files = [
        "/etc/crontab",
        "/var/cron/tabs",
        "~/.crontab",
        "/Users/christianvidalwolf/crontab.txt",
        "/Users/christianvidalwolf/orca/crontab.txt",
        "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/crontab.txt"
    ]
    
    found_cron = []
    for cron_file in cron_files:
        expanded = os.path.expanduser(cron_file)
        if os.path.exists(expanded):
            found_cron.append(expanded)
            print(f"✅ CRON encontrado: {expanded}")
    
    if not found_cron:
        print("⚠️ No se encontraron archivos crontab")
        print("   Verificar con: crontab -l")
    
    # Buscar procesos en ejecución
    try:
        import subprocess
        result = subprocess.run(['ps', 'aux'], capture_output=True, text=True)
        if 'cdiscount' in result.stdout.lower() or 'product' in result.stdout.lower():
            print("✅ Procesos relacionados con cdiscount en ejecución")
        else:
            print("⚠️ No se encontraron procesos de cdiscount en ejecución")
    except:
        pass
    
    return {"cron_files": found_cron}


def audit_api_endpoints():
    """Auditar endpoints de API"""
    print("\n\n🌐 AUDITORÍA DE ENDPOINTS API")
    print("=" * 60)
    
    # Test DNS resolution
    import socket
    
    test_urls = [
        "api.cdiscount.com",
        "api-sandbox.cdiscount.com", 
        "mp.cdiscount.com",
        "www.cdiscount.com"
    ]
    
    print("🔍 PROBANDO RESOLUCIÓN DNS:")
    resolvable = []
    for url in test_urls:
        try:
            ip = socket.gethostbyname(url)
            print(f"✅ {url} -> {ip}")
            resolvable.append(url)
        except Exception as e:
            print(f"❌ {url} -> No resoluble: {e}")
    
    if not resolvable:
        print("🔴 PROBLEMA CRÍTICO: No se puede resolver el hostname de Cdiscount API")
        print("   Solución: Verificar conexión a internet o usar URL correcta")
        return {"status": "error", "resolvable_hosts": []}
    
    return {"status": "ok", "resolvable_hosts": resolvable}


def audit_execution_performance():
    """Auditar rendimiento de ejecución"""
    print("\n\n📊 AUDITORÍA DE RENDIMIENTO")
    print("=" * 60)
    
    logs_dir = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/logs"
    
    if not os.path.exists(logs_dir):
        print("⚠️ No se encontró directorio de logs")
        return {"status": "warning", "issue": "No logs directory"}
    
    # Buscar archivos de logs
    log_files = []
    for file in os.listdir(logs_dir):
        if file.endswith('.log') or file.endswith('.json'):
            log_files.append(file)
    
    print(f"📝 Archivos de logs encontrados: {len(log_files)}")
    
    if not log_files:
        print("⚠️ No se encontraron archivos de logs")
        return {"status": "warning", "issue": "No log files found"}
    
    for log_file in log_files:
        file_path = os.path.join(logs_dir, log_file)
        size = os.path.getsize(file_path)
        print(f"   {log_file}: {size:,} bytes")
    
    # Analizar el archivo de métricas más reciente
    metrics_files = [f for f in log_files if 'metrics' in f]
    if metrics_files:
        latest_metrics = sorted(metrics_files, reverse=True)[0]
        metrics_path = os.path.join(logs_dir, latest_metrics)
        
        try:
            with open(metrics_path, 'r') as f:
                metrics = json.load(f)
            
            print(f"\n📈 ANÁLISIS DE MÉTRICAS:")
            total_products = len(metrics)
            print(f"   Productos procesados: {total_products}")
            
            if total_products > 0:
                created = sum(1 for m in metrics if m.get('success'))
                failed = sum(1 for m in metrics if not m.get('success'))
                print(f"   ✅ Creados: {created}")
                print(f"   ❌ Fallidos: {failed}")
                print(f"   📊 Tasa de éxito: {created/total_products*100:.1f}%")
            
        except Exception as e:
            print(f"   ⚠️ Error analizando métricas: {e}")
    
    return {"log_files": log_files, "metrics_files": metrics_files}


def audit_system():
    """Auditoría completa del sistema"""
    print("🚨 INICIANDO AUDITORÍA COMPLETA DEL SISTEMA CDISCOUNT")
    print("=" * 60)
    print(f"📅 Fecha: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print()
    
    results = {
        "timestamp": datetime.now().isoformat(),
        "audits": {}
    }
    
    # Ejecutar auditorías
    config_audit = audit_configuration()
    results["audits"]["configuration"] = config_audit
    
    source_audit = audit_product_source()
    results["audits"]["product_source"] = source_audit
    
    cron_audit = audit_cron_setup()
    results["audits"]["cron"] = cron_audit
    
    api_audit = audit_api_endpoints()
    results["audits"]["api_endpoints"] = api_audit
    
    performance_audit = audit_execution_performance()
    results["audits"]["performance"] = performance_audit
    
    # Resumen
    print("\n\n🏁 RESUMEN DE AUDITORÍA")
    print("=" * 60)
    
    critical_issues = []
    warnings = []
    successes = []
    
    # Configuración
    if config_audit.get("status") == "error":
        critical_issues.append(f"Configuración: {config_audit.get('issue')}")
    elif config_audit.get("missing_credentials"):
        critical_issues.append(f"Faltan credenciales: {config_audit.get('missing_credentials')}")
    else:
        successes.append("Configuración correcta")
    
    # Fuente de productos
    if source_audit.get("status") == "error":
        critical_issues.append(f"Fuente de productos: {source_audit.get('issue')}")
    elif source_audit.get("total_rows", 0) > 0:
        successes.append(f"Fuente de productos: {source_audit.get('total_rows')} productos")
    else:
        warnings.append("Fuente de productos vacía o no encontrada")
    
    # API endpoints
    if api_audit.get("status") == "error":
        critical_issues.append(f"API: No se pueden resolver endpoints")
    else:
        successes.append("API: Endpoints resolubles")
    
    # Performance
    if performance_audit.get("status") == "error":
        warnings.append("No se encontraron logs de ejecución")
    
    print("✅ ÉXITOS:")
    for success in successes:
        print(f"   ✅ {success}")
    
    print("\n⚠️ ADVERTENCIAS:")
    for warning in warnings:
        print(f"   ⚠️ {warning}")
    
    print("\n🔴 PROBLEMAS CRÍTICOS:")
    if critical_issues:
        for issue in critical_issues:
            print(f"   🔴 {issue}")
        print("\n🚨 SE RECOMIENDA SOLUCIONAR ESTOS PROBLEMAS ANTES DE CONTINUAR")
    else:
        print("   Ninguno")
    
    results["summary"] = {
        "successes": successes,
        "warnings": warnings,
        "critical_issues": critical_issues
    }
    
    # Guardar reporte
    report_file = os.path.join(
        "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount",
        f"audit_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
    )
    
    with open(report_file, 'w') as f:
        json.dump(results, f, indent=2, ensure_ascii=False)
    
    print(f"\n📄 REPORTE GUARDADO: {report_file}")
    
    return results


if __name__ == "__main__":
    audit_system()
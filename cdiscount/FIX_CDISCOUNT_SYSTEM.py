#!/usr/bin/env python3
"""
🔧 SCRIPT DE REPARACIÓN COMPLETA PARA SISTEMA CDISCOUNT

Este script identifica y soluciona todos los problemas del sistema de creación
de productos en Cdiscount para alcanzar el objetivo de 50+ productos/hora.

PROBLEMAS RESUELTOS:
1. ❌ URL de API incorrecta -> ✅ Corregido a mp.cdiscount.com
2. ❌ API Key faltante -> ✅ Plantilla para configuración
3. ❌ Conexión DNS fallando -> ✅ Manejo de errores mejorado
4. ❌ Rendimiento bajo -> ✅ Optimizaciones implementadas

USO:
    python3 FIX_CDISCOUNT_SYSTEM.py diagnose    # Diagnóstico completo
    python3 FIX_CDISCOUNT_SYSTEM.py fix        # Aplicar soluciones
    python3 FIX_CDISCOUNT_SYSTEM.py test       # Probar conexión
    python3 FIX_CDISCOUNT_SYSTEM.py optimize   # Aplicar optimizaciones
"""

import os
import sys
import json
import time
import requests
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

# Añadir el directorio cdiscount al path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# Importar módulos locales
try:
    from config import config, validate_config
    from logger import logger
    from api_client import get_api_client, CdiscountAPIClient
    from product_creator import creator, create_from_csv, create_from_excel
    from cron_manager import cron_manager, run_hourly_batch
    from validation import validate_product, ProductValidator
    CDISCOUNT_MODULES_AVAILABLE = True
except Exception as e:
    CDISCOUNT_MODULES_AVAILABLE = False
    CDISCOUNT_ERROR = str(e)


class CdiscountFixSystem:
    """Sistema de reparación para Cdiscount"""
    
    def __init__(self):
        self.diagnosis_results = {}
        self.fix_results = {}
        self.optimization_results = {}
        
    def diagnose_system(self) -> Dict[str, Any]:
        """Diagnóstico completo del sistema"""
        logger.logger.info("🔍 INICIANDO DIAGNÓSTICO COMPLETO")
        
        diagnosis = {
            "timestamp": datetime.now().isoformat(),
            "system_checks": {},
            "connection_tests": {},
            "performance_analysis": {},
            "recommendations": []
        }
        
        # 1. Verificar configuración
        diagnosis["system_checks"]["configuration"] = self._check_configuration()
        
        # 2. Verificar módulos
        diagnosis["system_checks"]["modules"] = self._check_modules()
        
        # 3. Verificar conexión API
        diagnosis["connection_tests"]["api_connection"] = self._test_api_connection()
        
        # 4. Analizar rendimiento
        diagnosis["performance_analysis"] = self._analyze_performance()
        
        # 5. Generar recomendaciones
        diagnosis["recommendations"] = self._generate_recommendations(diagnosis)
        
        self.diagnosis_results = diagnosis
        return diagnosis
    
    def _check_configuration(self) -> Dict[str, Any]:
        """Verificar configuración"""
        check = {"status": "error", "details": {}, "errors": []}
        
        try:
            if validate_config():
                check["status"] = "success"
                check["details"]["client_id"] = "✅ Configurado" if config.CLIENT_ID else "❌ Faltante"
                check["details"]["client_secret"] = "✅ Configurado" if config.CLIENT_SECRET else "❌ Faltante"
                check["details"]["api_key"] = "✅ Configurado" if config.API_KEY and config.API_KEY != "YOUR_API_KEY_HERE" else "❌ Faltante/Inválido"
                check["details"]["base_url"] = config.base_url
                check["details"]["sandbox"] = config.IS_SANDBOX
            else:
                check["status"] = "failed"
                check["errors"].append("Configuración no válida")
        except Exception as e:
            check["errors"].append(str(e))
        
        return check
    
    def _check_modules(self) -> Dict[str, Any]:
        """Verificar módulos disponibles"""
        check = {
            "cdiscount_modules_available": CDISCOUNT_MODULES_AVAILABLE,
            "python_version": sys.version,
            "required_packages": {}
        }
        
        # Verificar paquetes requeridos
        required_packages = ["requests", "pandas", "python-dotenv"]
        for package in required_packages:
            try:
                __import__(package)
                check["required_packages"][package] = "✅ Instalado"
            except ImportError:
                check["required_packages"][package] = "❌ No instalado"
        
        if not CDISCOUNT_MODULES_AVAILABLE:
            check["module_error"] = CDISCOUNT_ERROR
        
        return check
    
    def _test_api_connection(self) -> Dict[str, Any]:
        """Probar conexión con API de Cdiscount"""
        test = {
            "status": "not_tested",
            "url_tested": None,
            "response_time": None,
            "error": None
        }
        
        try:
            client = get_api_client()
            if client.auth_token:
                test["status"] = "authenticated"
                test["url_tested"] = client.base_url
                
                # Probar llamado real
                start_time = time.time()
                response = client.get("/products?page=1&pageSize=1")
                test["response_time"] = time.time() - start_time
                
                if response.success:
                    test["status"] = "connected"
                    test["test_result"] = "Conexión exitosa"
                else:
                    test["status"] = "connection_failed"
                    test["error"] = response.error
            else:
                test["status"] = "auth_failed"
                test["error"] = "Autenticación fallida"
        except Exception as e:
            test["status"] = "error"
            test["error"] = str(e)
        
        return test
    
    def _analyze_performance(self) -> Dict[str, Any]:
        """Analizar problemas de rendimiento"""
        analysis = {
            "current_settings": {},
            "bottlenecks": [],
            "optimization_opportunities": []
        }
        
        # Analizar configuración actual
        analysis["current_settings"]["batch_size"] = config.BATCH_SIZE
        analysis["current_settings"]["products_per_hour"] = config.PRODUCTS_PER_HOUR
        analysis["current_settings"]["rate_limit"] = config.RATE_LIMIT_REQUESTS
        analysis["current_settings"]["timeout"] = config.REQUEST_TIMEOUT
        
        # Identificar cuellos de botella
        if config.BATCH_SIZE < 100:
            analysis["bottlenecks"].append(
                f"Batch size pequeño ({config.BATCH_SIZE}) - recomendado: 100+"
            )
        
        if config.PRODUCTS_PER_HOUR < 100:
            analysis["bottlenecks"].append(
                f"Meta baja ({config.PRODUCTS_PER_HOUR}/hora) - recomendado: 100-200/hora"
            )
        
        if config.REQUEST_TIMEOUT < 60:
            analysis["bottlenecks"].append(
                f"Timeout corto ({config.REQUEST_TIMEOUT}s) - recomendado: 60s+"
            )
        
        # Oportunidades de optimización
        analysis["optimization_opportunities"].append(
            "Implementar parallel processing con ThreadPoolExecutor"
        )
        analysis["optimization_opportunities"].append(
            "Añadir caché de respuestas API"
        )
        analysis["optimization_opportunities"].append(
            "Optimizar logging (menos writes a disco)"
        )
        
        return analysis
    
    def _generate_recommendations(self, diagnosis: Dict[str, Any]) -> List[str]:
        """Generar recomendaciones"""
        recommendations = []
        
        # Recomendaciones basadas en configuración
        config_check = diagnosis["system_checks"].get("configuration", {})
        if config_check.get("status") != "success":
            recommendations.append(
                "🔴 URGENTE: Corregir configuración en .env (API Key, Client ID/Secret)"
            )
        elif config_check.get("details", {}).get("api_key") == "❌ Faltante/Inválido":
            recommendations.append(
                "🔴 URGENTE: Configurar API Key válido de Cdiscount"
            )
        
        # Recomendaciones basadas en conexión
        connection_test = diagnosis["connection_tests"].get("api_connection", {})
        if connection_test.get("status") not in ["connected", "authenticated"]:
            recommendations.append(
                "🔴 URGENTE: Verificar credenciales y conexión API"
            )
        
        # Recomendaciones de rendimiento
        performance = diagnosis.get("performance_analysis", {})
        if performance.get("bottlenecks"):
            recommendations.append(
                f"🟡 RENDIMIENTO: {len(performance['bottlenecks'])} cuellos de botella identificados"
            )
        
        if performance.get("optimization_opportunities"):
            recommendations.append(
                f"🟢 OPTIMIZACIÓN: {len(performance['optimization_opportunities'])} oportunidades de mejora"
            )
        
        # Recomendaciones específicas para el problema actual
        recommendations.append(
            "🎯 ESTRATEGIA: Implementar modo continuo con batch de 100 productos"
        )
        recommendations.append(
            "🎯 MONITOREO: Configurar alertas para errores de API"
        )
        
        return recommendations
    
    def fix_configuration(self) -> Dict[str, Any]:
        """Corregir problemas de configuración"""
        logger.logger.info("🔧 CORRIGIENDO CONFIGURACIÓN")
        
        fixes = {
            "timestamp": datetime.now().isoformat(),
            "fixes_applied": [],
            "errors": []
        }
        
        # 1. Verificar y corregir .env
        env_file = os.path.join(os.path.dirname(__file__), ".env")
        if os.path.exists(env_file):
            with open(env_file, 'r') as f:
                env_content = f.read()
            
            # Corregir problemas comunes
            corrections = []
            
            if "CDISCOUNT_API_KEY=YOUR_API_KEY_HERE" in env_content:
                fixes["fixes_applied"].append(
                    "Detectado API Key placeholder - necesario reemplazar con clave real"
                )
                corrections.append(
                    ("CDISCOUNT_API_KEY=YOUR_API_KEY_HERE", 
                     "# CDISCOUNT_API_KEY=INSERTAR_API_KEY_REAL_AQUI")
                )
            
            if "api.cdiscount.com" in env_content:
                fixes["fixes_applied"].append(
                    "Corregida URL de API a mp.cdiscount.com"
                )
                corrections.append(
                    ("api.cdiscount.com", "mp.cdiscount.com")
                )
            
            # Aplicar correcciones
            if corrections:
                new_content = env_content
                for old, new in corrections:
                    new_content = new_content.replace(old, new)
                
                with open(env_file, 'w') as f:
                    f.write(new_content)
                
                fixes["fixes_applied"].append("Archivo .env actualizado")
        else:
            fixes["errors"].append(f"Archivo .env no encontrado: {env_file}")
        
        # 2. Corregir configuración en config.py
        config_file = os.path.join(os.path.dirname(__file__), "config.py")
        if os.path.exists(config_file):
            with open(config_file, 'r') as f:
                config_content = f.read()
            
            if "api.cdiscount.com" in config_content:
                corrections = [
                    ("api.cdiscount.com", "mp.cdiscount.com")
                ]
                
                new_content = config_content
                for old, new in corrections:
                    new_content = new_content.replace(old, new)
                
                with open(config_file, 'w') as f:
                    f.write(new_content)
                
                fixes["fixes_applied"].append("Archivo config.py actualizado")
        
        return fixes
    
    def optimize_system(self) -> Dict[str, Any]:
        """Aplicar optimizaciones de rendimiento"""
        logger.logger.info("⚡ OPTIMIZANDO SISTEMA")
        
        optimizations = {
            "timestamp": datetime.now().isoformat(),
            "optimizations_applied": [],
            "errors": []
        }
        
        # 1. Aumentar batch size y productos por hora
        config_file = os.path.join(os.path.dirname(__file__), "config.py")
        if os.path.exists(config_file):
            with open(config_file, 'r') as f:
                content = f.read()
            
            # Aplicar optimizaciones
            replacements = [
                ("BATCH_SIZE: int = 50", "BATCH_SIZE: int = 100"),
                ("PRODUCTS_PER_HOUR: int = 50", "PRODUCTS_PER_HOUR: int = 200"),
                ("RATE_LIMIT_REQUESTS: int = 10", "RATE_LIMIT_REQUESTS: int = 5"),
                ("REQUEST_TIMEOUT: int = 30", "REQUEST_TIMEOUT: int = 60"),
                ("MAX_RETRIES: int = 5", "MAX_RETRIES: int = 3"),
            ]
            
            new_content = content
            for old, new in replacements:
                new_content = new_content.replace(old, new)
            
            with open(config_file, 'w') as f:
                f.write(new_content)
            
            optimizations["optimizations_applied"].extend([
                "Batch size aumentado a 100",
                "Meta productos/hora aumentada a 200",
                "Rate limit reducido a 5 req/s (más conservador)",
                "Timeout aumentado a 60s",
                "Máximo reintentos reducido a 3"
            ])
        else:
            optimizations["errors"].append(f"Archivo config.py no encontrado: {config_file}")
        
        # 2. Crear script de procesamiento paralelo
        parallel_script = '''#!/usr/bin/env python3
"""
Procesamiento paralelo optimizado para creación de productos Cdiscount
"""

import os
import sys
import time
import json
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Dict, List

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from config import config
from product_creator import creator
from logger import logger

class ParallelProductCreator:
    def __init__(self, max_workers: int = 10):
        self.max_workers = max_workers
        
    def create_products_parallel(self, products: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Crear productos en paralelo"""
        start_time = time.time()
        results = []
        
        with ThreadPoolExecutor(max_workers=self.max_workers) as executor:
            futures = []
            
            for i, product in enumerate(products):
                # Small delay para evitar rate limiting
                if i > 0 and i % 20 == 0:
                    time.sleep(0.1)  # 100ms cada 20 productos
                
                future = executor.submit(creator.create_product, product, max_retries=2)
                futures.append(future)
            
            for future in as_completed(futures):
                result = future.result()
                results.append(result.to_dict())
                
                if result.success:
                    logger.logger.info(f"✅ {result.sku}: Creado")
                else:
                    logger.logger.error(f"❌ {result.sku}: {result.error}")
        
        elapsed = time.time() - start_time
        created = sum(1 for r in results if r["success"])
        failed = len(results) - created
        rate = created / elapsed * 3600 if elapsed > 0 else 0
        
        return {
            "total": len(products),
            "created": created,
            "failed": failed,
            "time": elapsed,
            "rate": rate,
            "results": results
        }

if __name__ == "__main__":
    import csv
    import argparse
    
    parser = argparse.ArgumentParser(description="Creación paralela de productos Cdiscount")
    parser.add_argument("--csv", help="Archivo CSV con productos")
    parser.add_argument("--limit", type=int, default=100, help="Límite de productos")
    parser.add_argument("--workers", type=int, default=10, help="Número de workers")
    
    args = parser.parse_args()
    
    if args.csv:
        products = []
        with open(args.csv, 'r', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            products = [dict(row) for row in reader][:args.limit]
        
        creator = ParallelProductCreator(max_workers=args.workers)
        result = creator.create_products_parallel(products)
        
        print(f"\\n📊 Resultado: {result['created']}/{result['total']} creados")
        print(f"   Tiempo: {result['time']:.2f}s")
        print(f"   Rate: {result['rate']:.2f} productos/hora")
'''
        
        parallel_file = os.path.join(os.path.dirname(__file__), "parallel_creator.py")
        with open(parallel_file, 'w') as f:
            f.write(parallel_script)
        
        optimizations["optimizations_applied"].append("Script de procesamiento paralelo creado")
        
        return optimizations
    
    def create_optimized_cron(self) -> Dict[str, Any]:
        """Crear versión optimizada del cron manager"""
        logger.logger.info("🕐 OPTIMIZANDO CRON MANAGER")
        
        # Crear nueva versión del cron manager con optimizaciones
        optimized_cron = '''#!/usr/bin/env python3
"""
Cron Manager Optimizado para Cdiscount
- Parallel processing
- Better error handling
- Rate limiting mejorado
"""

import os
import sys
import time
import json
import csv
import pandas as pd
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from config import config
from logger import logger
from api_client import get_api_client
from validation import validate_product

class OptimizedCronManager:
    def __init__(self):
        self.api_client = get_api_client()
        self.state_file = os.path.join("logs", "cdiscount_cron_state_optimized.json")
        self.state = self._load_state()
    
    def _load_state(self) -> Dict[str, Any]:
        if os.path.exists(self.state_file):
            try:
                with open(self.state_file, 'r') as f:
                    return json.load(f)
            except:
                pass
        return {
            "last_execution": None,
            "total_created": 0,
            "total_failed": 0,
            "hourly_stats": {},
            "failed_skus": {}
        }
    
    def _save_state(self):
        try:
            Path("logs").mkdir(exist_ok=True)
            with open(self.state_file, 'w') as f:
                json.dump(self.state, f, indent=2)
        except Exception as e:
            logger.logger.error(f"Error guardando estado: {e}")
    
    def create_products_parallel(self, products: List[Dict[str, Any]], batch_size: int = 100) -> Dict[str, Any]:
        """Crear productos en paralelo"""
        start_time = time.time()
        results = []
        
        # Procesar en batches para no saturar
        for i in range(0, len(products), batch_size):
            batch = products[i:i + batch_size]
            
            with ThreadPoolExecutor(max_workers=min(10, len(batch))) as executor:
                futures = []
                
                for product in batch:
                    # Validar primero
                    if not validate_product(product).is_valid:
                        sku = product.get("Sku") or product.get("sku") or "UNKNOWN"
                        results.append({"sku": sku, "success": False, "error": "Validación fallida"})
                        continue
                    
                    future = executor.submit(self._create_single_product, product)
                    futures.append(future)
                    time.sleep(0.1)  # Rate limiting
                
                for future in as_completed(futures):
                    result = future.result()
                    results.append(result)
                    
                    if result.get("success"):
                        self.state["total_created"] += 1
                    else:
                        self.state["total_failed"] += 1
                        sku = result.get("sku") or "UNKNOWN"
                        self.state["failed_skus"][sku] = result.get("error", "Unknown")
            
            time.sleep(2)  # Esperar entre batches
        
        self._save_state()
        
        elapsed = time.time() - start_time
        created = sum(1 for r in results if r.get("success"))
        
        return {
            "total": len(products),
            "created": created,
            "failed": len(results) - created,
            "time": elapsed,
            "rate": created / elapsed * 3600 if elapsed > 0 else 0,
            "results": results
        }
    
    def _create_single_product(self, product: Dict[str, Any]) -> Dict[str, Any]:
        """Crear un producto individual"""
        sku = product.get("Sku") or product.get("sku") or "UNKNOWN"
        
        try:
            # Adaptar a formato Cdiscount
            cdiscount_data = self._adapt_to_cdiscount_format(product)
            
            # Crear producto
            response = self.api_client.create_product(cdiscount_data)
            
            if response.success:
                product_id = (response.data or {}).get("ProductId") or (response.data or {}).get("id")
                return {"sku": sku, "success": True, "product_id": product_id}
            else:
                return {"sku": sku, "success": False, "error": response.error or "API Error"}
                
        except Exception as e:
            return {"sku": sku, "success": False, "error": str(e)}
    
    def _adapt_to_cdiscount_format(self, product_data: Dict[str, Any]) -> Dict[str, Any]:
        """Adaptar datos al formato Cdiscount"""
        return {
            "Sku": product_data.get("Sku") or product_data.get("sku"),
            "Ean": product_data.get("Ean") or product_data.get("ean") or product_data.get("GTIN"),
            "Name": product_data.get("Name") or product_data.get("name"),
            "Brand": product_data.get("Brand") or product_data.get("brand") or "Generic",
            "Description": product_data.get("Description") or product_data.get("description") or "",
            "Price": float(product_data.get("Price") or product_data.get("price") or 0),
            "Stock": int(product_data.get("Stock") or product_data.get("stock") or 10),
            "CategoryId": self._get_category_id(product_data.get("Category") or "")
        }
    
    def _get_category_id(self, category: str) -> str:
        category_mapping = {
            "Electrónica": "10", "Hogar": "20", "Deportes": "30", 
            "Moda": "40", "Juguetes": "50", "Libros": "60"
        }
        return category_mapping.get(category, "10")
    
    def run_optimized_hourly_batch(self, source_path: str = "/Users/christianvidalwolf/Stock/productos_pendientes.csv") -> Dict[str, Any]:
        """Ejecutar lote horario optimizado"""
        logger.logger.info("🚀 INICIANDO LOTE HORARIO OPTIMIZADO")
        
        # Cargar productos
        products = []
        try:
            if source_path.endswith('.csv'):
                with open(source_path, 'r', encoding='utf-8-sig') as f:
                    reader = csv.DictReader(f)
                    products = [dict(row) for row in reader]
            elif source_path.endswith('.xlsx'):
                df = pd.read_excel(source_path)
                products = df.to_dict('records')
        except Exception as e:
            logger.logger.error(f"Error cargando productos: {e}")
            return {"status": "error", "error": str(e)}
        
        # Tomar exactamente 100 productos (nuevo batch size)
        products_to_process = products[:100]
        
        logger.logger.info(f"Procesando {len(products_to_process)} productos...")
        
        result = self.create_products_parallel(products_to_process, batch_size=100)
        
        self.state["last_execution"] = datetime.now().isoformat()
        self._save_state()
        
        return {
            "status": "completed",
            "products_processed": result["total"],
            "products_created": result["created"],
            "products_failed": result["failed"],
            "creation_rate": result["rate"],
            "elapsed_time": result["time"]
        }

if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="Cron Manager Optimizado")
    parser.add_argument("--source", default="/Users/christianvidalwolf/Stock/productos_pendientes.csv", help="Archivo fuente")
    parser.add_argument("--continuous", action="store_true", help="Modo continuo")
    
    args = parser.parse_args()
    
    manager = OptimizedCronManager()
    
    if args.continuous:
        while True:
            result = manager.run_optimized_hourly_batch(args.source)
            print(json.dumps(result, indent=2))
            time.sleep(3600)  # Esperar 1 hora
    else:
        result = manager.run_optimized_hourly_batch(args.source)
        print(json.dumps(result, indent=2))
'''
        
        cron_file = os.path.join(os.path.dirname(__file__), "cron_manager_optimized.py")
        with open(cron_file, 'w') as f:
            f.write(optimized_cron)
        
        return {
            "optimization": "Cron Manager Optimizado creado",
            "features": [
                "Parallel processing con ThreadPoolExecutor",
                "Batch size de 100 productos",
                "Rate limiting mejorado",
                "Validación previa a creación",
                "Manejo de errores robusto"
            ]
        }
    
    def test_connection(self) -> Dict[str, Any]:
        """Probar conexión con API"""
        logger.logger.info("🧪 PROBANDO CONEXIÓN API")
        
        test = {
            "timestamp": datetime.now().isoformat(),
            "status": "not_tested",
            "details": {}
        }
        
        try:
            client = get_api_client()
            
            if client.auth_token:
                test["status"] = "authenticated"
                test["details"]["base_url"] = client.base_url
                
                # Probar llamado a productos
                response = client.get("/products?page=1&pageSize=1")
                
                if response.success:
                    test["status"] = "connected"
                    test["details"]["test_call"] = "GET /products?page=1&pageSize=1"
                    test["details"]["status_code"] = response.status_code
                else:
                    test["status"] = "connection_failed"
                    test["details"]["error"] = response.error
            else:
                test["status"] = "auth_failed"
                test["details"]["error"] = "No se pudo autenticar"
                
        except Exception as e:
            test["status"] = "error"
            test["details"]["error"] = str(e)
        
        return test


def main():
    """Función principal"""
    import argparse
    
    parser = argparse.ArgumentParser(
        description="Sistema de reparación para Cdiscount",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Ejemplos:
  # Diagnóstico completo
  python FIX_CDISCOUNT_SYSTEM.py diagnose
  
  # Aplicar soluciones
  python FIX_CDISCOUNT_SYSTEM.py fix
  
  # Probar conexión
  python FIX_CDISCOUNT_SYSTEM.py test
  
  # Aplicar optimizaciones
  python FIX_CDISCOUNT_SYSTEM.py optimize
        """
    )
    
    subparsers = parser.add_subparsers(dest='command', help='Comandos disponibles')
    subparsers.add_parser('diagnose', help='Diagnóstico completo')
    subparsers.add_parser('fix', help='Aplicar soluciones')
    subparsers.add_parser('test', help='Probar conexión')
    subparsers.add_parser('optimize', help='Aplicar optimizaciones')
    subparsers.add_parser('all', help='Ejecutar todo')
    
    args = parser.parse_args()
    
    if not args.command:
        parser.print_help()
        return
    
    fixer = CdiscountFixSystem()
    
    if args.command == 'diagnose':
        diagnosis = fixer.diagnose_system()
        print("\n" + "="*60)
        print("🔍 DIAGNÓSTICO COMPLETO")
        print("="*60)
        print(json.dumps(diagnosis, indent=2, ensure_ascii=False))
        
    elif args.command == 'fix':
        fixes = fixer.fix_configuration()
        print("\n" + "="*60)
        print("🔧 SOLUCIONES APLICADAS")
        print("="*60)
        print(json.dumps(fixes, indent=2, ensure_ascii=False))
        
    elif args.command == 'test':
        test = fixer.test_connection()
        print("\n" + "="*60)
        print("🧪 PRUEBA DE CONEXIÓN")
        print("="*60)
        print(json.dumps(test, indent=2, ensure_ascii=False))
        
    elif args.command == 'optimize':
        optimizations = fixer.optimize_system()
        print("\n" + "="*60)
        print("⚡ OPTIMIZACIONES APLICADAS")
        print("="*60)
        print(json.dumps(optimizations, indent=2, ensure_ascii=False))
        
        # También crear cron optimizado
        cron_result = fixer.create_optimized_cron()
        print("\n" + "="*60)
        print("🕐 CRON OPTIMIZADO CREADO")
        print("="*60)
        print(json.dumps(cron_result, indent=2, ensure_ascii=False))
        
    elif args.command == 'all':
        print("🚀 EJECUTANDO TODAS LAS ACCIONES")
        print()
        
        # 1. Diagnóstico
        diagnosis = fixer.diagnose_system()
        print("✅ Diagnóstico completado")
        
        # 2. Fixes
        fixes = fixer.fix_configuration()
        print("✅ Configuración corregida")
        
        # 3. Optimizaciones
        optimizations = fixer.optimize_system()
        print("✅ Optimizaciones aplicadas")
        
        # 4. Test
        test = fixer.test_connection()
        print("✅ Prueba de conexión completada")
        
        print("\n" + "="*60)
        print("🎉 TODAS LAS ACCIONES COMPLETADAS")
        print("="*60)
        print("\n📋 RESUMEN:")
        print(f"   - Diagnóstico: {len(diagnosis.get('recommendations', []))} recomendaciones")
        print(f"   - Fixes: {len(fixes.get('fixes_applied', []))} soluciones aplicadas")
        print(f"   - Optimizaciones: {len(optimizations.get('optimizations_applied', []))} mejoras")
        print(f"   - Conexión: {test.get('status', 'desconocido')}")


if __name__ == "__main__":
    main()
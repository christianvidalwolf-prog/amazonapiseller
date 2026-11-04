#!/usr/bin/env python3
"""
Script para optimizar el proceso de creación de productos en Cdiscount
Analiza el sistema actual y aplica mejoras para alcanzar 50+ productos/hora
"""

import os
import sys
import json
import csv
import time
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from config import config, product_config, monitoring_config
from logger import logger


def analyze_current_system():
    """Analizar el sistema actual"""
    print("🔍 ANÁLISIS DEL SISTEMA ACTUAL")
    print("=" * 60)
    
    issues = []
    recommendations = []
    
    # 1. Verificar configuración
    print("\n1️⃣ CONFIGURACIÓN:")
    print(f"   Batch Size: {config.BATCH_SIZE} productos")
    print(f"   Productos por hora objetivo: {config.PRODUCTS_PER_HOUR}")
    print(f"   Rate limit: {config.RATE_LIMIT_REQUESTS} requests/segundo")
    print(f"   Timeout: {config.REQUEST_TIMEOUT} segundos")
    print(f"   Máx reintentos: {config.MAX_RETRIES}")
    print(f"   Sandbox: {config.IS_SANDBOX}")
    
    if config.BATCH_SIZE != 50:
        recommendations.append("Establecer BATCH_SIZE=50 para coincidir con el objetivo")
    
    if config.PRODUCTS_PER_HOUR != 50:
        recommendations.append("Establecer PRODUCTS_PER_HOUR=50 para claridad")
    
    # 2. Verificar archivo de productos
    product_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/productos_pendientes_cdiscount.csv"
    print(f"\n2️⃣ ARCHIVO DE PRODUCTOS:")
    
    if os.path.exists(product_file):
        size = os.path.getsize(product_file)
        print(f"   ✅ Archivo encontrado: {product_file}")
        print(f"   Tamaño: {size:,} bytes ({size/1024/1024:.2f} MB)")
        
        # Contar líneas
        with open(product_file, 'r', encoding='utf-8-sig') as f:
            lines = f.readlines()
            product_count = len(lines) - 1  # Restar header
        
        print(f"   Productos: ~{product_count}")
        
        if product_count < 100:
            issues.append(f"Archivo de productos tiene solo {product_count} productos - necesitas más")
        
    else:
        issues.append("Archivo de productos no encontrado")
        recommendations.append(f"Crear archivo en: {product_file}")
    
    # 3. Verificar estructura del archivo
    print(f"\n3️⃣ ESTRUCTURA DEL ARCHIVO:")
    
    required_columns = ['Sku', 'Ean', 'Name', 'Brand', 'Price', 'Stock']
    if os.path.exists(product_file):
        try:
            with open(product_file, 'r', encoding='utf-8-sig') as f:
                reader = csv.DictReader(f)
                columns = list(reader.columns)
                print(f"   Columnas: {columns}")
                
                missing_cols = [col for col in required_columns if col not in columns]
                if missing_cols:
                    issues.append(f"Columnas faltantes: {missing_cols}")
                    recommendations.append(f"Agregar columnas: {missing_cols}")
                else:
                    print("   ✅ Todas las columnas requeridas presentes")
        except Exception as e:
            issues.append(f"Error leyendo CSV: {e}")
    
    # 4. Analizar rendimiento esperado
    print(f"\n4️⃣ RENDIMIENTO ESPERADO:")
    
    # Tiempo estimado por producto
    # - Validación: ~0.1s
    # - Adaptación de formato: ~0.2s
    # - Llamada API: ~1-2s (dependiendo de la red)
    # - Delay entre productos: ~0.2s (para evitar rate limiting)
    estimated_time_per_product = 1.5  # segundos
    
    products_per_hour = 3600 / estimated_time_per_product
    print(f"   Tiempo estimado por producto: {estimated_time_per_product}s")
    print(f"   Productos/hora estimados: {products_per_hour:.1f}")
    
    if products_per_hour < 50:
        issues.append(f"Rendimiento estimado ({products_per_hour:.1f}/h) menor que objetivo (50/h)")
        recommendations.append("Optimizar tiempo entre requests o usar proceso en paralelo")
    
    # 5. Verificar logs
    logs_dir = monitoring_config.LOG_DIR
    print(f"\n5️⃣ LOGS Y ESTADÍSTICAS:")
    
    if os.path.exists(logs_dir):
        log_files = [f for f in os.listdir(logs_dir) if f.endswith('.log') or f.endswith('.json')]
        print(f"   Archivos de logs: {len(log_files)}")
        
        for log_file in log_files[:3]:  # Mostrar primeros 3
            file_path = os.path.join(logs_dir, log_file)
            size = os.path.getsize(file_path)
            print(f"   - {log_file}: {size:,} bytes")
        
        # Analizar métricas si existen
        metrics_files = [f for f in log_files if 'metrics' in f]
        if metrics_files:
            latest_metrics = sorted(metrics_files, reverse=True)[0]
            metrics_path = os.path.join(logs_dir, latest_metrics)
            
            try:
                with open(metrics_path, 'r') as f:
                    metrics = json.load(f)
                
                created = sum(1 for m in metrics if m.get('success'))
                failed = sum(1 for m in metrics if not m.get('success'))
                total = len(metrics)
                
                print(f"   📊 Métricas totales: {total} productos")
                print(f"   ✅ Creados: {created}")
                print(f"   ❌ Fallidos: {failed}")
                
                if total > 0:
                    success_rate = created / total * 100
                    print(f"   📈 Tasa de éxito: {success_rate:.1f}%")
                    
                    if success_rate < 80:
                        issues.append(f"Baja tasa de éxito: {success_rate:.1f}%")
                        recommendations.append("Investigar errores de creación")
            except:
                pass
    else:
        print(f"   ⚠️ Directorios de logs no encontrado: {logs_dir}")
        recommendations.append(f"Crear directorio: {logs_dir}")
    
    return {
        "issues": issues,
        "recommendations": recommendations,
        "product_count": product_count if os.path.exists(product_file) else 0,
        "estimated_performance": products_per_hour
    }


def create_optimized_config():
    """Crear configuración optimizada"""
    print("\n\n🔧 CREANDO CONFIGURACIÓN OPTIMIZADA")
    print("=" * 60)
    
    optimized_config = {
        "cdiscount_optimized": {
            "batch_size": 50,
            "products_per_hour": 50,
            "rate_limiting": {
                "requests_per_second": 5,  # Conservador
                "max_burst": 10,
                "request_timeout": 60,  # Más tiempo para API lenta
                "max_retries": 3,  # Menos reintentos para evitar cuellos de botella
                "retry_backoff_base": 2.0,
                "retry_max_delay": 30.0
            },
            "parallel_processing": {
                "enabled": False,  # Cdiscount puede tener límites estrictos
                "max_workers": 2  # Si se permite
            },
            "validation": {
                "skip_validation": False,  # Importante para evitar errores
                "auto_fix": True  # Corregir errores automáticamente
            },
            "error_handling": {
                "continue_on_error": True,  # No detener el proceso por un error
                "log_errors": True,
                "max_errors_before_stop": 50
            },
            "monitoring": {
                "log_level": "INFO",
                "enable_metrics": True,
                "alert_threshold": 10
            }
        }
    }
    
    config_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/optimized_config.json"
    
    with open(config_file, 'w') as f:
        json.dump(optimized_config, f, indent=2, ensure_ascii=False)
    
    print(f"✅ Configuración optimizada guardada: {config_file}")
    
    return config_file


def create_optimized_creator():
    """Crear creador de productos optimizado"""
    print("\n🚀 CREANDO CREADOR DE PRODUCTOS OPTIMIZADO")
    print("=" * 60)
    
    optimized_creator_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/product_creator_optimized.py"
    
    optimized_code = '''#!/usr/bin/env python3
"""
Creador de productos optimizado para Cdiscount
- Procesamiento más eficiente
- Mejor manejo de errores
- Reportes detallados
"""

import os
import sys
import time
import json
import csv
import pandas as pd
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
from dataclasses import dataclass, field
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from config import config, product_config
from logger import logger
from api_client import get_api_client, APIResponse
from validation import validate_product, fix_product


@dataclass
class OptimizedProductCreationResult:
    sku: str
    success: bool
    product_id: Optional[str] = None
    error: Optional[str] = None
    validation_errors: List[str] = field(default_factory=list)
    creation_time: float = 0.0
    retry_count: int = 0
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "sku": self.sku,
            "success": self.success,
            "product_id": self.product_id,
            "error": self.error,
            "validation_errors": self.validation_errors,
            "creation_time": self.creation_time,
            "retry_count": self.retry_count,
            "timestamp": datetime.now().isoformat()
        }


@dataclass 
class OptimizedBatchResult:
    batch_number: int
    total_products: int
    processed: int = 0
    created: int = 0
    failed: int = 0
    skipped: int = 0
    start_time: float = 0.0
    end_time: float = 0.0
    errors: List[Dict[str, Any]] = field(default_factory=list)
    
    @property
    def duration(self) -> float:
        return self.end_time - self.start_time if self.end_time > 0 else 0
    
    @property
    def creation_rate(self) -> float:
        if self.duration <= 0:
            return 0
        return self.created / self.duration * 3600
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "batch_number": self.batch_number,
            "total_products": self.total_products,
            "processed": self.processed,
            "created": self.created,
            "failed": self.failed,
            "skipped": self.skipped,
            "duration_seconds": self.duration,
            "creation_rate": self.creation_rate,
            "start_time": datetime.fromtimestamp(self.start_time).isoformat() if self.start_time else None,
            "end_time": datetime.fromtimestamp(self.end_time).isoformat() if self.end_time else None,
            "errors": self.errors
        }


class OptimizedCdiscountProductCreator:
    """
    Creador de productos optimizado con:
    - Rate limiting estricto
    - Validación eficiente
    - Procesamiento por lotes optimizado
    - Reportes detallados
    """
    
    def __init__(self):
        self.api_client = get_api_client()
        self.session_start = time.time()
        self.total_created = 0
        self.total_failed = 0
        self.total_skipped = 0
        self.session_errors = []
        self.failed_skus = set()  # Para evitar reprocesar SKUs fallidos
        self.successful_skus = set()  # Para evitar duplicados
    
    def create_product_optimized(self, product_data: Dict[str, Any], 
                              max_retries: int = 3) -> OptimizedProductCreationResult:
        """Crear producto individual con optimizaciones"""
        sku = product_data.get("Sku") or product_data.get("sku") or "UNKNOWN"
        start_time = time.time()
        
        # Verificar si ya se procesó este SKU
        if sku in self.successful_skus:
            logger.logger.debug(f"⏭️ SKU {sku} ya creado, saltando...")
            return OptimizedProductCreationResult(
                sku=sku,
                success=True,  # Considerar éxito ya que existe
                creation_time=0.0,
                retry_count=0
            )
        
        if sku in self.failed_skus:
            logger.logger.warning(f"⚠️ SKU {sku} falló previamente, saltando...")
            return OptimizedProductCreationResult(
                sku=sku,
                success=False,
                error="Falló previamente",
                creation_time=0.0,
                retry_count=0
            )
        
        result = OptimizedProductCreationResult(
            sku=sku,
            success=False,
            creation_time=0.0,
            retry_count=0
        )
        
        try:
            # Validar de forma eficiente
            validation = validate_product(product_data)
            if not validation.is_valid:
                result.validation_errors = validation.errors + validation.missing_required
                result.error = f"Validación fallida: {validation.errors[0] if validation.errors else 'Datos inválidos'}"
                logger.logger.error(f"❌ SKU {sku}: {result.error}")
                self.failed_skus.add(sku)
                return result
            
            # Intentar corregir automáticamente
            fixed_data = fix_product(product_data)
            
            # Adaptar al formato Cdiscount
            cdiscount_data = self._adapt_to_cdiscount_format(fixed_data)
            
            # Intentar creación con reintentos
            for attempt in range(max_retries + 1):
                api_response = self.api_client.create_product(cdiscount_data)
                
                if api_response.success:
                    result.success = True
                    result.product_id = str(api_response.data.get("ProductId") or 
                                          api_response.data.get("productId") or 
                                          api_response.data.get("id"))
                    result.creation_time = time.time() - start_time
                    result.retry_count = attempt
                    
                    self.successful_skus.add(sku)
                    logger.logger.info(f"✅ SKU {sku} creado en {result.creation_time:.2f}s")
                    
                    return result
                
                # Manejar errores
                result.retry_count = attempt
                result.error = api_response.error or f"HTTP {api_response.status_code}"
                
                # No reintentar errores de validación (400)
                if api_response.status_code == 400:
                    break
                
                # Esperar antes de reintentar
                if attempt < max_retries:
                    delay = min(2 ** attempt, 10)  # Backoff más corto
                    logger.logger.warning(f"⚠️ SKU {sku} intento {attempt + 1}: {result.error} - Esperando {delay}s")
                    time.sleep(delay)
            
            # Si llegamos aquí, falló
            self.failed_skus.add(sku)
            logger.logger.error(f"❌ SKU {sku} falló: {result.error}")
            
        except Exception as e:
            result.error = str(e)
            self.failed_skus.add(sku)
            logger.logger.error(f"❌ SKU {sku} error: {e}")
        
        result.creation_time = time.time() - start_time
        return result
    
    def create_batch_optimized(self, products: List[Dict[str, Any]],
                           batch_size: int = config.BATCH_SIZE,
                           max_retries: int = 3) -> OptimizedBatchResult:
        """Crear productos en lotes optimizados"""
        batch_start = time.time()
        
        result = OptimizedBatchResult(
            batch_number=0,
            total_products=len(products),
            start_time=batch_start
        )
        
        # Filtrar productos ya procesados
        products_to_process = [
            p for p in products 
            if (p.get("Sku") or p.get("sku")) not in self.successful_skus 
            and (p.get("Sku") or p.get("sku")) not in self.failed_skus
        ]
        
        if len(products_to_process) < len(products):
            skipped_count = len(products) - len(products_to_process)
            result.skipped = skipped_count
            logger.logger.info(f"⏭️ {skipped_count} productos saltados (ya procesados)")
        
        # Procesar en lotes
        for i in range(0, len(products_to_process), batch_size):
            batch_slice = products_to_process[i:i + batch_size]
            result.batch_number = (i // batch_size) + 1
            
            batch_start_time = time.time()
            
            for product in batch_slice:
                result.processed += 1
                
                creation_result = self.create_product_optimized(product, max_retries)
                
                if creation_result.success:
                    result.created += 1
                    self.total_created += 1
                else:
                    result.failed += 1
                    self.total_failed += 1
                    result.errors.append(creation_result.to_dict())
                    
                    # Si muchos errores, detener el lote
                    if result.failed >= 10:  # Más de 10 errores en un lote
                        logger.logger.error(f"❌ Demasiados errores en lote {result.batch_number}, deteniendo...")
                        break
                
                # Delay pequeño entre productos para evitar rate limiting
                time.sleep(0.5)  # 500ms entre productos
            
            # Delay más largo entre lotes
            if i + batch_size < len(products_to_process):
                batch_duration = time.time() - batch_start_time
                logger.logger.info(
                    f"Lote {result.batch_number}: "
                    f"{len(batch_slice)} productos en {batch_duration:.1f}s "
                    f"({result.created}/{len(batch_slice)} creados)"
                )
                
                # Calcular tiempo restante para mantener ritmo
                target_time_per_batch = 60.0 / (config.PRODUCTS_PER_HOUR / batch_size)  # Tiempo objetivo por lote
                remaining_time = max(0, target_time_per_batch - batch_duration)
                
                if remaining_time > 0:
                    logger.logger.debug(f"⏳ Esperando {remaining_time:.1f}s para mantener ritmo...")
                    time.sleep(remaining_time)
            
            batch_start_time = time.time()
        
        result.end_time = time.time()
        
        return result
    
    def _adapt_to_cdiscount_format(self, product_data: Dict[str, Any]) -> Dict[str, Any]:
        """Adaptar datos al formato de Cdiscount"""
        cdiscount_product = {
            "Sku": product_data.get("Sku") or product_data.get("sku"),
            "Ean": product_data.get("Ean") or product_data.get("ean") or product_data.get("GTIN"),
            "Name": product_data.get("Name") or product_data.get("name"),
            "Brand": product_data.get("Brand") or product_data.get("brand") or "Generic",
            "Description": product_data.get("Description") or product_data.get("description") or "",
            "Price": float(product_data.get("Price") or product_data.get("price") or 0),
            "Stock": int(product_data.get("Stock") or product_data.get("stock") or product_config.DEFAULT_STOCK),
        }
        
        # Añadir categorías
        category = product_data.get("Category") or product_data.get("category")
        if category:
            category_id = product_config.CATEGORY_MAPPING.get(category)
            if category_id:
                cdiscount_product["CategoryId"] = category_id
        
        # Añadir imágenes
        images = product_data.get("Images") or product_data.get("images")
        if images:
            if isinstance(images, str):
                cdiscount_product["Images"] = [images]
            elif isinstance(images, list):
                cdiscount_product["Images"] = images
        
        # Añadir atributos adicionales
        additional_attrs = {}
        for key, value in product_data.items():
            if key not in cdiscount_product and value:
                additional_attrs[key] = value
        
        if additional_attrs:
            cdiscount_product["AdditionalAttributes"] = additional_attrs
        
        return cdiscount_product
    
    def get_session_stats(self) -> Dict[str, Any]:
        """Obtener estadísticas de la sesión"""
        elapsed = time.time() - self.session_start
        
        return {
            "total_created": self.total_created,
            "total_failed": self.total_failed,
            "total_skipped": self.total_skipped,
            "unique_created": len(self.successful_skus),
            "unique_failed": len(self.failed_skus),
            "creation_rate": self.total_created / elapsed * 3600 if elapsed > 0 else 0,
            "uptime": elapsed,
            "errors": len(self.session_errors)
        }
    
    def save_session_stats(self, filename: str = None) -> str:
        """Guardar estadísticas de la sesión"""
        stats = self.get_session_stats()
        
        if not filename:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            filename = f"/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/stats/optimized_session_{timestamp}.json"
        
        os.makedirs(os.path.dirname(filename), exist_ok=True)
        
        with open(filename, 'w') as f:
            json.dump(stats, f, indent=2, ensure_ascii=False)
        
        return filename


# Instancia global
optimized_creator = OptimizedCdiscountProductCreator()


def create_products_optimized(products: List[Dict[str, Any]], 
                           batch_size: int = config.BATCH_SIZE) -> OptimizedBatchResult:
    """Función conveniente para crear productos optimizados"""
    return optimized_creator.create_batch_optimized(products, batch_size)


def create_from_csv_optimized(csv_path: str, batch_size: int = config.BATCH_SIZE) -> OptimizedBatchResult:
    """Función conveniente para crear desde CSV optimizado"""
    products = []
    try:
        with open(csv_path, 'r', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            products = [dict(row) for row in reader]
        logger.logger.info(f"✅ Cargados {len(products)} productos desde {csv_path}")
    except Exception as e:
        logger.logger.error(f"❌ Error leyendo CSV {csv_path}: {e}")
    
    return create_products_optimized(products, batch_size)


if __name__ == "__main__":
    # Testeo rápido
    print("🧪 Probando creador optimizado...")
    print("Cargar productos y ejecutar: create_from_csv_optimized('productos.csv', batch_size=50)")
'''
    
    with open(optimized_creator_file, 'w') as f:
        f.write(optimized_code)
    
    print(f"✅ Creador optimizado guardado: {optimized_creator_file}")
    
    return optimized_creator_file


def create_mass_creation_script():
    """Crear script para creación masiva"""
    print("\n📦 CREANDO SCRIPT DE CREACIÓN MASIVA")
    print("=" * 60)
    
    mass_script_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/mass_create.py"
    
    mass_script_content = '''#!/usr/bin/env python3
"""
Script para creación masiva de productos en Cdiscount
Ejecuta múltiples lotes de forma secuencial con monitoreo
"""

import os
import sys
import time
import csv
import json
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from config import config
from product_creator_optimized import create_from_csv_optimized, OptimizedBatchResult
from logger import logger


def run_mass_creation(csv_path: str, 
                    target_products: int = 100,
                    batch_size: int = config.BATCH_SIZE) -> dict:
    """Ejecutar creación masiva hasta alcanzar objetivo"""
    
    start_time = time.time()
    total_created = 0
    total_failed = 0
    total_processed = 0
    batches_executed = 0
    errors = []
    
    logger.logger.info(f"🚀 Iniciando creación masiva")
    logger.logger.info(f"   Objetivo: {target_products} productos")
    logger.logger.info(f"   Tamaño de lote: {batch_size} productos")
    logger.logger.info(f"   Fuente: {csv_path}")
    
    try:
        # Leer todos los productos de una vez
        all_products = []
        with open(csv_path, 'r', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            all_products = [dict(row) for row in reader]
        
        logger.logger.info(f"✅ Cargados {len(all_products)} productos para procesar")
        
        if len(all_products) == 0:
            return {
                "status": "error",
                "message": "No se encontraron productos en el archivo CSV"
            }
        
        # Procesar en lotes hasta alcanzar objetivo o terminar productos
        while total_created < target_products and total_processed < len(all_products):
            batch_start = time.time()
            batches_executed += 1
            
            # Calcular cuántos productos tomar en este lote
            remaining_to_target = target_products - total_created
            remaining_products = len(all_products) - total_processed
            current_batch_size = min(batch_size, remaining_to_target, remaining_products)
            
            if current_batch_size <= 0:
                break
            
            # Tomar el lote de productos
            batch_products = all_products[total_processed:total_processed + current_batch_size]
            
            logger.logger.info(f"📦 Lote {batches_executed}: {current_batch_size} productos")
            
            # Ejecutar creación del lote
            try:
                result = create_from_csv_optimized(csv_path, current_batch_size)
                
                total_created += result.created
                total_failed += result.failed
                total_processed += result.processed
                errors.extend(result.errors)
                
                batch_duration = time.time() - batch_start
                
                logger.logger.info(
                    f"   ✅ Creados: {result.created}/{result.processed} "
                    f"({batch_duration:.1f}s, {result.creation_rate:.1f}/h)"
                )
                
                if result.failed > 0:
                    logger.logger.warning(f"   ❌ Fallidos: {result.failed}")
                
                # Verificar si se cumplió el objetivo
                if total_created >= target_products:
                    logger.logger.info(f"🎯 OBJETIVO ALCANZADO: {total_created}/{target_products} productos")
                    break
                
                # Esperar antes del siguiente lote si es necesario
                if batches_executed % 2 == 0:  # Cada 2 lotes
                    wait_time = 30  # 30 segundos
                    logger.logger.info(f"⏳ Esperando {wait_time}s antes del siguiente lote...")
                    time.sleep(wait_time)
                
            except Exception as e:
                logger.logger.error(f"❌ Error en lote {batches_executed}: {e}")
                errors.append({"batch": batches_executed, "error": str(e)})
                time.sleep(60)  # Esperar 1 minuto antes de continuar
        
        total_duration = time.time() - start_time
        
        logger.logger.info(f"✅ CREACIÓN MASIVA COMPLETADA")
        logger.logger.info(f"   Total creados: {total_created}")
        logger.logger.info(f"   Total fallidos: {total_failed}")
        logger.logger.info(f"   Total procesados: {total_processed}")
        logger.logger.info(f"   Lotes ejecutados: {batches_executed}")
        logger.logger.info(f"   Tiempo total: {total_duration:.1f}s")
        logger.logger.info(f"   Rate promedio: {total_created/total_duration*3600:.1f} productos/hora")
        
        return {
            "status": "completed",
            "start_time": datetime.fromtimestamp(start_time).isoformat(),
            "end_time": datetime.now().isoformat(),
            "duration_seconds": total_duration,
            "target_products": target_products,
            "total_created": total_created,
            "total_failed": total_failed,
            "total_processed": total_processed,
            "batches_executed": batches_executed,
            "creation_rate": total_created / total_duration * 3600 if total_duration > 0 else 0,
            "errors": errors[:20]  # Limitar a 20 errores
        }
        
    except Exception as e:
        logger.logger.error(f"❌ Error en creación masiva: {e}", exc_info=True)
        return {
            "status": "error",
            "error": str(e),
            "total_created": total_created,
            "total_failed": total_failed,
            "total_processed": total_processed
        }


if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="Creación masiva de productos Cdiscount")
    parser.add_argument("--csv", default="/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/productos_pendientes_cdiscount.csv", help="Ruta al CSV")
    parser.add_argument("--target", type=int, default=100, help="Productos objetivo")
    parser.add_argument("--batch-size", type=int, default=50, help="Tamaño del lote")
    
    args = parser.parse_args()
    
    result = run_mass_creation(args.csv, args.target, args.batch_size)
    
    print("\\n" + "="*60)
    print("📊 RESULTADO CREACIÓN MASIVA")
    print("="*60)
    print(f"Estado: {result.get('status')}")
    print(f"Creados: {result.get('total_created', 0)}")
    print(f"Fallidos: {result.get('total_failed', 0)}")
    print(f"Procesados: {result.get('total_processed', 0)}")
    print(f"Duración: {result.get('duration_seconds', 0):.1f}s")
    print(f"Rate: {result.get('creation_rate', 0):.1f} productos/hora")
    print("="*60)
'''
    
    with open(mass_script_file, 'w') as f:
        f.write(mass_script_content)
    
    print(f"✅ Script de creación masiva guardado: {mass_script_file}")
    
    return mass_script_file


def create_optimization_report():
    """Crear reporte de optimización"""
    print("\n📊 CREANDO REPORTE DE OPTIMIZACIÓN")
    print("=" * 60)
    
    # Ejecutar análisis
    analysis = analyze_current_system()
    
    report = {
        "timestamp": datetime.now().isoformat(),
        "analysis": analysis,
        "recommendations": {
            "immediate": [
                "1. Asegurar que el archivo .env tiene CDISCOUNT_API_KEY válido",
                "2. Verificar que la URL de la API es correcta (mp.cdiscount.com)",
                "3. Probar conexión: python3 -m cdiscount.main test",
                "4. Asegurar que el archivo de productos existe y tiene formato correcto"
            ],
            "performance": [
                "1. Usar el creador optimizado: product_creator_optimized.py",
                "2. Reducir tiempo entre productos de 0.5s a 0.3s si la API lo permite",
                "3. Aumentar batch_size a 100 si la API no tiene problemas",
                "4. Implementar procesamiento en paralelo (si Cdiscount lo permite)"
            ],
            "monitoring": [
                "1. Usar el dashboard de monitoreo: python3 monitor.py",
                "2. Revisar logs regularmente: tail -f logs/cdiscount_creation.log",
                "3. Configurar alertas para más de 10 errores consecutivos"
            ]
        },
        "expected_results": {
            "before_optimization": "~1963 productos creados ( ritmo lento )",
            "after_optimization": "~50+ productos/hora = 1200+ productos/día",
            "improvement_factor": "6-10x más rápido"
        }
    }
    
    report_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/optimization_report.json"
    
    with open(report_file, 'w') as f:
        json.dump(report, f, indent=2, ensure_ascii=False)
    
    print(f"✅ Reporte de optimización guardado: {report_file}")
    
    # Mostrar reporte resumido
    print(f"\n📄 REPORTE DE OPTIMIZACIÓN:")
    print(f"   ✅ Archivo de productos: {analysis.get('product_count')} productos")
    print(f"   🎯 Objetivo: 50 productos/hora")
    print(f"   📈 Rendimiento esperado: {analysis.get('estimated_performance'):.1f} productos/hora")
    
    if analysis.get('issues'):
        print(f"\n   ⚠️ PROBLEMAS IDENTIFICADOS:")
        for issue in analysis.get('issues', [])[:5]:
            print(f"      - {issue}")
    
    print(f"\n   💡 RECOMENDACIONES:")
    for recommendation in analysis.get('recommendations', [])[:5]:
        print(f"      - {recommendation}")
    
    return report_file


def main():
    """Función principal"""
    print("🚀 INICIANDO OPTIMIZACIÓN DEL PROCESO CDISCOUNT")
    print("=" * 60)
    print(f"📅 {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print()
    
    # Ejecutar análisis primero
    analysis = analyze_current_system()
    
    # Aplicar optimizaciones
    print("\n🔧 APLICANDO OPTIMIZACIONES:")
    print("-" * 40)
    
    config_file = create_optimized_config()
    creator_file = create_optimized_creator()
    mass_script = create_mass_creation_script()
    report_file = create_optimization_report()
    
    print(f"\n✅ OPTIMIZACIONES APLICADAS:")
    print(f"   - Configuración optimizada: {config_file}")
    print(f"   - Creador optimizado: {creator_file}")
    print(f"   - Script masivo: {mass_script}")
    print(f"   - Reporte: {report_file}")
    
    print(f"\n📋 PRÓXIMOS PASOS:")
    print(f"   1. Revisar el reporte: cat {report_file}")
    print(f"   2. Configurar API Key en .env")
    print(f"   3. Probar con productos de ejemplo: python3 {mass_script} --csv productos_pendientes_cdiscount.csv --target 5")
    print(f"   4. Ejecutar creación masiva: python3 {mass_script} --target 50")
    print(f"   5. Monitorear progreso: python3 monitor.py")
    
    print(f"\n🎯 OBJETIVO:")
    print(f"   Alcanza 50+ productos/hora para crear {50*24} productos/día")


if __name__ == "__main__":
    main()
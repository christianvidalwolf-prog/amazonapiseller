#!/usr/bin/env python3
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

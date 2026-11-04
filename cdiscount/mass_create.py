#!/usr/bin/env python3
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
    
    print("\n" + "="*60)
    print("📊 RESULTADO CREACIÓN MASIVA")
    print("="*60)
    print(f"Estado: {result.get('status')}")
    print(f"Creados: {result.get('total_created', 0)}")
    print(f"Fallidos: {result.get('total_failed', 0)}")
    print(f"Procesados: {result.get('total_processed', 0)}")
    print(f"Duración: {result.get('duration_seconds', 0):.1f}s")
    print(f"Rate: {result.get('creation_rate', 0):.1f} productos/hora")
    print("="*60)

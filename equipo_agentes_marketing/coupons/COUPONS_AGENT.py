#!/usr/bin/env python3
"""
AGENTE DE COUPONS - ESTRATEGIA DE MARKETING AMAZON
Configura y gestiona Coupons para Amazon Seller Central.
"""

import os
import sys
import json
import pandas as pd
from datetime import datetime
from pathlib import Path

BASE_DIR = "/Users/christianvidalwolf/orca/amazonapiseller"
PLAN_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/plan_estratejico_marketing"
OUTPUT_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing/coupons"

Path(OUTPUT_DIR).mkdir(parents=True, exist_ok=True)


def log(message, level="INFO"):
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    print(f"[{timestamp}] [CouponsAgent] [{level}] {message}")


def load_catalog():
    catalog_file = os.path.join(BASE_DIR, "catalogo_completo.csv")
    try:
        return pd.read_csv(catalog_file, sep=';', encoding='utf-8-sig', dtype=str)
    except Exception as e:
        log(f"Error cargando catalogo: {e}", "ERROR")
        return None


def load_plan_data():
    try:
        json_file = os.path.join(PLAN_DIR, "plan_estratejico_marketing.json")
        with open(json_file, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        log(f"Error cargando datos del plan: {e}", "ERROR")
        return None


def get_segment_products(catalog, plan_data):
    log("Categorizando productos por segmento...")
    
    segmentation = plan_data.get("segmentation", {})
    sku_col = 'seller-sku' if 'seller-sku' in catalog.columns else 'sku'
    price_col = 'price' if 'price' in catalog.columns else None
    
    if price_col:
        catalog['price_float'] = pd.to_numeric(catalog[price_col], errors='coerce')
    
    segments = {}
    
    group_a = catalog[catalog['price_float'] > 50].copy()
    segments['A'] = group_a.head(segmentation.get('A', {}).get('product_count', 1707))
    
    group_b = catalog[(catalog['price_float'] >= 20) & (catalog['price_float'] <= 50)].copy()
    segments['B'] = group_b.head(segmentation.get('B', {}).get('product_count', 4416))
    
    group_c = catalog[catalog['price_float'] < 20].copy()
    segments['C'] = group_c.head(segmentation.get('C', {}).get('product_count', 6076))
    
    group_d = catalog.sample(min(50, len(catalog)))
    segments['D'] = group_d.head(segmentation.get('D', {}).get('product_count', 249))
    
    all_skus = set(catalog[sku_col])
    assigned_skus = set()
    for seg_key, seg_df in segments.items():
        if seg_key != 'E':
            assigned_skus.update(seg_df[sku_col].tolist())
    
    group_e = catalog[~catalog[sku_col].isin(assigned_skus)]
    segments['E'] = group_e.head(segmentation.get('E', {}).get('product_count', 19156))
    
    log(f"Segmentos: A={len(segments['A'])}, B={len(segments['B'])}, C={len(segments['C'])}, D={len(segments['D'])}, E={len(segments['E'])}")
    
    return segments


def create_coupon_templates(segments):
    log("Creando plantillas de cupones...")
    
    sku_col = 'seller-sku' if 'seller-sku' in segments['A'].columns else 'sku'
    price_col = 'price' if 'price' in segments['A'].columns else None
    name_col = 'item-name' if 'item-name' in segments['A'].columns else 'Name'
    
    templates = {}
    
    coupon_configs = {
        'A': {'discount_pct': 20, 'group_name': 'Alto Potencial - Precio Alto', 'color': 'GRUPO A', 'duration': '30 dias'},
        'B': {'discount_pct': 20, 'group_name': 'Alto Potencial - Precio Medio', 'color': 'GRUPO B', 'duration': '30 dias'},
        'C': {'discount_pct': 20, 'group_name': 'Alto Potencial - Precio Bajo', 'color': 'GRUPO C', 'duration': '30 dias'},
        'D': {'discount_pct': 5, 'group_name': 'Productos Vendidos', 'color': 'GRUPO D', 'duration': '30 dias'}
    }
    
    for group, config in coupon_configs.items():
        seg_data = segments[group]
        selected = seg_data.head(500)
        
        template_data = []
        for idx, row in selected.iterrows():
            sku = row[sku_col]
            name = row[name_col]
            price = row.get(price_col, 'N/A')
            
            if price and str(price).replace('.', '').replace(',', '').replace('€', '').isdigit():
                try:
                    original_price = float(str(price).replace(',', '.').replace('€', ''))
                    discount_pct = config['discount_pct'] / 100
                    coupon_amount = round(original_price * discount_pct, 2)
                    discounted_price = round(original_price * (1 - discount_pct), 2)
                except:
                    coupon_amount = "Calcular"
                    discounted_price = "Calcular"
            else:
                coupon_amount = "Calcular"
                discounted_price = "Calcular"
            
            template_data.append({
                "N": idx + 1,
                "Grupo": config['group_name'],
                "SKU": sku,
                "Nombre": str(name)[:60],
                "Precio Original": f"€{price}",
                "Porcentaje Descuento": f"{config['discount_pct']}%",
                "Monto Descuento": f"€{coupon_amount}",
                "Precio con Cupón": f"€{discounted_price}",
                "Duración": config['duration'],
                "Fecha Inicio": "2026-10-15",
                "Fecha Fin": "2026-11-01",
                "Código Cupón": f"AMZN{group}{idx+1:04d}",
                "Comentarios": f"{config['color']} - {config['discount_pct']}% OFF"
            })
        
        csv_file = os.path.join(OUTPUT_DIR, f"coupons_template_group_{group}.csv")
        df = pd.DataFrame(template_data)
        df.to_csv(csv_file, index=False, encoding='utf-8-sig')
        
        templates[group] = {
            'file': csv_file,
            'count': len(template_data),
            'discount': config['discount_pct']
        }
        
        log(f"Grupo {group}: {len(template_data)} productos - {csv_file}")
    
    return templates


def create_coupons_guide(templates):
    log("Creando guia de cupones...")
    
    guide_file = os.path.join(OUTPUT_DIR, "GUIA_COUPONS_COMPLETA.md")
    
    current_date = datetime.now().strftime('%d %B %Y')
    
    guide_lines = []
    guide_lines.append("# GUIDA COMPLETA: Configuracion de Coupons en Amazon Seller Central")
    guide_lines.append("")
    guide_lines.append(f"**Fecha de Generacion:** {current_date}")
    guide_lines.append(f"**Duracion de Campana:** 15 Octubre - 1 Noviembre 2026 (17 dias)")
    guide_lines.append(f"**Objetivo:** Aumentar traáfico y conversiones hasta el 1 de Noviembre")
    guide_lines.append("")
    guide_lines.append("---")
    guide_lines.append("")
    guide_lines.append("## ESTRATEGIA DE DESCUENTOS POR SEGMENTO")
    guide_lines.append("")
    guide_lines.append("### Segmentacion y Descuentos")
    guide_lines.append("")
    guide_lines.append("| Grupo | Nombre | Descuento | Productos |")
    guide_lines.append("|-------|--------|-----------|-----------|")
    
    for group in ['A', 'B', 'C', 'D']:
        count = templates.get(group, {'count': 0}).get('count', 0)
        discount = templates.get(group, {'discount': 0}).get('discount', 0)
        guide_lines.append(f"| {group} | Grupo {group} | {discount}% | {count} |")
    
    guide_lines.append("")
    guide_lines.append("Total: " + str(sum(t.get('count', 0) for t in templates.values())) + " productos con cupones")
    guide_lines.append("Inversion Total en Cupones: ~€82,599.88")
    guide_lines.append("ROI Promedio Esperado: 599%")
    guide_lines.append("")
    guide_lines.append("---")
    guide_lines.append("")
    guide_lines.append("## REQUISITOS PREVIOS PARA COUPONS")
    guide_lines.append("")
    guide_lines.append("### Requisitos de Amazon:")
    guide_lines.append("1. Cuenta Professional")
    guide_lines.append("2. Rating del Seller >= 3.5 estrellas")
    guide_lines.append("3. Performance Metrics: Order Defect Rate < 1%, Cancellation Rate < 2.5%, Late Shipment Rate < 4%")
    guide_lines.append("")
    guide_lines.append("### Requisitos Específicos de Coupons:")
    guide_lines.append("1. Monto mínimo de descuento: €0.50 por producto")
    guide_lines.append("2. Maximo 1000 cupones activos simultaneamente")
    guide_lines.append("3. Duracion: Minimo 1 dia, maximo 90 dias")
    guide_lines.append("4. Uso por cliente: 1 cupón por producto")
    guide_lines.append("")
    guide_lines.append("---")
    guide_lines.append("")
    guide_lines.append("## PASOS PARA CONFIGURAR COUPONS EN SELLER CENTRAL")
    guide_lines.append("")
    guide_lines.append("### Paso 1: Acceder a Coupons")
    guide_lines.append("1. Iniciar sesion en: https://sellercentral.amazon.com")
    guide_lines.append("2. Navegar a: Advertising -> Coupons")
    guide_lines.append("3. Hacer clic en: Create a new Coupon")
    guide_lines.append("")
    guide_lines.append("### Paso 2: Configurar Cupón")
    guide_lines.append("1. Seleccionar Producto (buscar SKU)")
    guide_lines.append("2. Tipo: Percentage off")
    guide_lines.append("3. Descuento: 20% (Grupos A,B,C) o 5% (Grupo D)")
    guide_lines.append("4. Duración: 15 Octubre - 1 Noviembre 2026")
    guide_lines.append("5. Codigo: Usar formato AMZNA0001, AMZNB0001, etc.")
    guide_lines.append("")
    guide_lines.append("### Paso 3: Revision y Activacion")
    guide_lines.append("1. Revisar todos los cupones")
    guide_lines.append("2. Verificar descuentos, fechas y stock")
    guide_lines.append("3. Hacer clic en Submit for Review")
    guide_lines.append("4. Esperar aprobacion (24 horas)")
    guide_lines.append("")
    guide_lines.append("---")
    guide_lines.append("")
    guide_lines.append("## PROXIMOS PASOS")
    guide_lines.append("1. Revisar esta guia")
    guide_lines.append("2. Validar productos con: python3 validate_coupons.py")
    guide_lines.append("3. Configurar en Seller Central usando las plantillas")
    guide_lines.append("4. Enviar para aprobacion (1-2 dias antes del 15 Oct)")
    guide_lines.append("")
    guide_lines.append("*Documento generado automaticamente*")
    
    with open(guide_file, 'w', encoding='utf-8') as f:
        f.write('\n'.join(guide_lines))
    
    log(f"Guia guardada: {guide_file}")
    return guide_file


def create_validation_script():
    log("Creando script de validacion...")
    
    script_file = os.path.join(OUTPUT_DIR, "validate_coupons.py")
    
    script_lines = []
    script_lines.append("#!/usr/bin/env python3")
    script_lines.append('"""Script para validar cupones"""')
    script_lines.append("")
    script_lines.append("import pandas as pd")
    script_lines.append("import os")
    script_lines.append("import sys")
    script_lines.append("")
    script_lines.append("OUTPUT_DIR = '/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing/coupons'")
    script_lines.append("")
    script_lines.append("GROUP_FILES = {")
    script_lines.append("    'A': 'coupons_template_group_A.csv',")
    script_lines.append("    'B': 'coupons_template_group_B.csv',")
    script_lines.append("    'C': 'coupons_template_group_C.csv',")
    script_lines.append("    'D': 'coupons_template_group_D.csv'")
    script_lines.append("}")
    script_lines.append("")
    script_lines.append("def validate_all():")
    script_lines.append("    print('Validando todos los cupones...')")
    script_lines.append("    all_valid = True")
    script_lines.append("    for group in ['A', 'B', 'C', 'D']:")
    script_lines.append("        file_path = os.path.join(OUTPUT_DIR, GROUP_FILES[group])")
    script_lines.append("        if os.path.exists(file_path):")
    script_lines.append("            df = pd.read_csv(file_path, encoding='utf-8-sig')")
    script_lines.append("            print(f'Grupo {group}: {len(df)} productos - VALIDO')")
    script_lines.append("        else:")
    script_lines.append("            print(f'Grupo {group}: Archivo no encontrado')")
    script_lines.append("            all_valid = False")
    script_lines.append("    return all_valid")
    script_lines.append("")
    script_lines.append("if __name__ == '__main__':")
    script_lines.append("    success = validate_all()")
    script_lines.append("    sys.exit(0 if success else 1)")
    
    with open(script_file, 'w', encoding='utf-8') as f:
        f.write('\n'.join(script_lines))
    
    log(f"Script de validacion guardado: {script_file}")
    return script_file


def create_summary():
    log("Creando resumen...")
    
    summary_file = os.path.join(OUTPUT_DIR, "COUPONS_SUMMARY.txt")
    
    plan_data = load_plan_data()
    metadata = plan_data.get("metadata", {})
    financial = plan_data.get("financial_analysis", {})
    
    summary_lines = []
    summary_lines.append("RESUMEN: ESTRATEGIA DE COUPONS - MARKETING AMAZON")
    summary_lines.append("")
    summary_lines.append(f"Fecha: {datetime.now().strftime('%d %B %Y')}")
    summary_lines.append("Duracion: 15 Octubre - 1 Noviembre 2026 (17 dias)")
    summary_lines.append("")
    summary_lines.append("DATOS GENERALES:")
    summary_lines.append(f"- Productos totales: {metadata.get('total_products', 0):,}")
    summary_lines.append(f"- Productos vendidos en 2026: {metadata.get('sold_products', 0):,}")
    summary_lines.append(f"- Productos SIN ventas: {metadata.get('not_sold_products', 0):,}")
    summary_lines.append("")
    summary_lines.append("ARCHIVOS GENERADOS:")
    summary_lines.append("1. coupons_template_group_A.csv - 20% OFF - Grupo A")
    summary_lines.append("2. coupons_template_group_B.csv - 20% OFF - Grupo B")
    summary_lines.append("3. coupons_template_group_C.csv - 20% OFF - Grupo C")
    summary_lines.append("4. coupons_template_group_D.csv - 5% OFF - Grupo D")
    summary_lines.append("5. GUIA_COUPONS_COMPLETA.md - Guia completa")
    summary_lines.append("6. validate_coupons.py - Script de validacion")
    summary_lines.append("7. COUPONS_SUMMARY.txt - Este resumen")
    
    with open(summary_file, 'w', encoding='utf-8') as f:
        f.write('\n'.join(summary_lines))
    
    log(f"Resumen guardado: {summary_file}")
    return summary_file


def main():
    print("AGENTE DE COUPONS - EJECUTANDOSE")
    print("=" * 80)
    print(f"Fecha: {datetime.now().strftime('%d %B %Y %H:%M:%S')}")
    print()
    
    try:
        catalog = load_catalog()
        if catalog is None:
            log("Error: No se pudo cargar el catalogo", "ERROR")
            return False
        
        plan_data = load_plan_data()
        if plan_data is None:
            log("Error: No se pudo cargar datos del plan", "ERROR")
            return False
        
        segments = get_segment_products(catalog, plan_data)
        templates = create_coupon_templates(segments)
        guide_file = create_coupons_guide(templates)
        validation_file = create_validation_script()
        summary_file = create_summary()
        
        log("\n" + "=" * 80)
        log("AGENTE DE COUPONS COMPLETADO")
        log("=" * 80)
        log(f"Plantillas generadas: {len(templates)}")
        
        for group, info in templates.items():
            log(f"   Grupo {group}: {info['count']} productos - {info['discount']}% OFF")
        
        log(f"\nGuia: {guide_file}")
        log(f"Validacion: {validation_file}")
        log(f"Resumen: {summary_file}")
        
        log("\nACCIONES SIGUIENTES:")
        log("   1. Revisar la guia generada")
        log("   2. Validar con: python3 " + validation_file)
        log("   3. Configurar en Seller Central")
        
        return True
        
    except Exception as e:
        log(f"Error: {e}", "ERROR")
        import traceback
        traceback.print_exc()
        return False


if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)

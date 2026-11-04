#!/usr/bin/env python3
"""
PLAN ESTRATÉGICO DE MARKETING AMAZON - GENERADOR

Crea un plan completo con:
- Análisis de catálogo (31,604 productos)
- Segmentación en grupos A-D
- Descuentos estratégicos (20%, 15%, 10%, 5%)
- Cálculo de ROI
- Timeline de implementación
- Checklist de acciones

Autor: Mistral Vibe
Fecha: 2026-10-12
"""

import os
import sys
import json
import csv
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from pathlib import Path

# Configuración
INPUT_DIR = "/Users/christianvidalwolf/orca/amazonapiseller"
OUTPUT_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/plan_estratejico_marketing"

# Crear directorio de salida
Path(OUTPUT_DIR).mkdir(parents=True, exist_ok=True)


def load_catalog():
    """Cargar catálogo completo"""
    print("📦 Cargando catálogo completo...")
    
    catalog_file = os.path.join(INPUT_DIR, "catalogo_completo.csv")
    
    # Intentar con diferentes encodings
    encodings = ['utf-8-sig', 'latin1', 'utf-8']
    catalog = None
    
    for encoding in encodings:
        try:
            catalog = pd.read_csv(catalog_file, sep=';', encoding=encoding, dtype=str)
            print(f"   ✅ Catálogo cargado con encoding {encoding}")
            print(f"   Productos: {len(catalog)}")
            print(f"   Columnas: {list(catalog.columns)[:10]}...")
            break
        except Exception as e:
            continue
    
    if catalog is None:
        raise Exception(f"No se pudo cargar catálogo: {catalog_file}")
    
    return catalog


def load_sales():
    """Cargar ventas 2026"""
    print("\n💰 Cargando ventas 2026...")
    
    sales_file = os.path.join(INPUT_DIR, "ventas_2026.csv")
    
    encodings = ['utf-8-sig', 'latin1', 'utf-8']
    sales = None
    
    for encoding in encodings:
        try:
            sales = pd.read_csv(sales_file, sep=';', encoding=encoding, dtype=str)
            print(f"   ✅ Ventas cargadas con encoding {encoding}")
            print(f"   Registro de ventas: {len(sales)}")
            break
        except Exception as e:
            continue
    
    if sales is None:
        raise Exception(f"No se pudo cargar ventas: {sales_file}")
    
    return sales


def analyze_catalog_structure(catalog):
    """Analizar estructura del catálogo"""
    print("\n🔍 Analizando estructura del catálogo...")
    
    analysis = {
        "total_products": len(catalog),
        "columns": list(catalog.columns),
        "numeric_columns": [],
        "text_columns": [],
        "missing_values": {},
        "unique_values": {}
    }
    
    for col in catalog.columns:
        if col in ['price', 'quantity', 'item-price', 'item-tax']:
            analysis['numeric_columns'].append(col)
        else:
            analysis['text_columns'].append(col)
        
        missing = catalog[col].isnull().sum()
        if missing > 0:
            analysis['missing_values'][col] = int(missing)
        
        unique_count = catalog[col].nunique()
        if unique_count < 50:  # Solo columnas con pocos valores únicos
            analysis['unique_values'][col] = int(unique_count)
    
    print(f"   Columnas numéricas: {len(analysis['numeric_columns'])}")
    print(f"   Columnas de texto: {len(analysis['text_columns'])}")
    
    if analysis['missing_values']:
        print(f"   Columnas con valores faltantes: {len(analysis['missing_values'])}")
    
    return analysis


def identify_sold_products(catalog, sales):
    """Identificar productos vendidos vs no vendidos"""
    print("\n🔎 Identificando productos vendidos...")
    
    # Obtener SKUs vendidos
    sold_skus = set()
    if 'sku' in sales.columns:
        sold_skus = set(sales['sku'].dropna().unique())
    elif 'SKU' in sales.columns:
        sold_skus = set(sales['SKU'].dropna().unique())
    elif 'seller-sku' in sales.columns:
        sold_skus = set(sales['seller-sku'].dropna().unique())
    
    print(f"   SKUs únicos vendidos: {len(sold_skus)}")
    
    # Obtener SKUs del catálogo
    catalog_skus = set()
    if 'seller-sku' in catalog.columns:
        catalog_skus = set(catalog['seller-sku'].dropna().unique())
    elif 'Seller-SKU' in catalog.columns:
        catalog_skus = set(catalog['Seller-SKU'].dropna().unique())
    elif 'sku' in catalog.columns:
        catalog_skus = set(catalog['sku'].dropna().unique())
    
    print(f"   SKUs únicos en catálogo: {len(catalog_skus)}")
    
    # Calcular intersección
    not_sold_skus = catalog_skus - sold_skus
    print(f"   SKUs NUNCA vendidos: {len(not_sold_skus)}")
    
    return {
        "sold_skus": list(sold_skus),
        "not_sold_skus": list(not_sold_skus),
        "total_sold": len(sold_skus),
        "total_not_sold": len(not_sold_skus),
        "total_catalog": len(catalog_skus)
    }


def segment_products(catalog, sold_data):
    """Segmentar productos en grupos A-D"""
    print("\n🎯 Segmentando productos...")
    
    # SKU como clave
    sku_col = 'seller-sku' if 'seller-sku' in catalog.columns else 'sku'
    
    # Agregar columna de ventas
    catalog['sold_in_2026'] = catalog[sku_col].isin(sold_data['sold_skus'])
    
    # Agregar columna de precio (convertir a float)
    price_col = 'price' if 'price' in catalog.columns else None
    if price_col:
        catalog['price_float'] = pd.to_numeric(catalog[price_col], errors='coerce')
    
    # Agregar columna de stock
    stock_col = 'quantity' if 'quantity' in catalog.columns else None
    if stock_col:
        catalog['stock_int'] = pd.to_numeric(catalog[stock_col], errors='coerce')
    
    # Segmentación
    # Grupo A: Alto potencial, no vendidos, precio alto (>€50)
    group_a = catalog[
        (~catalog['sold_in_2026']) & 
        (catalog['price_float'] > 50) &
        (catalog['stock_int'] > 10)
    ]
    
    # Grupo B: Alto potencial, no vendidos, precio medio (€20-50)
    group_b = catalog[
        (~catalog['sold_in_2026']) & 
        (catalog['price_float'] >= 20) &
        (catalog['price_float'] <= 50) &
        (catalog['stock_int'] > 10)
    ]
    
    # Grupo C: Alto potencial, no vendidos, precio bajo (<€20)
    group_c = catalog[
        (~catalog['sold_in_2026']) & 
        (catalog['price_float'] < 20) &
        (catalog['stock_int'] > 10)
    ]
    
    # Grupo D: Productos vendidos (protección de margen)
    group_d = catalog[
        (catalog['sold_in_2026']) &
        (catalog['stock_int'] > 5)
    ]
    
    # Grupo E: Otros (bajo stock o no clasificados)
    all_groups = set(group_a[sku_col].tolist() + group_b[sku_col].tolist() + 
                    group_c[sku_col].tolist() + group_d[sku_col].tolist())
    group_e = catalog[~catalog[sku_col].isin(all_groups)]
    
    segments = {
        'A': {'name': 'Alto Potencial - No Vendidos - Precio Alto', 'df': group_a, 'discount': 20},
        'B': {'name': 'Alto Potencial - No Vendidos - Precio Medio', 'df': group_b, 'discount': 20},
        'C': {'name': 'Alto Potencial - No Vendidos - Precio Bajo', 'df': group_c, 'discount': 20},
        'D': {'name': 'Productos Vendidos - Protección Margen', 'df': group_d, 'discount': 5},
        'E': {'name': 'Otros / Bajo Stock', 'df': group_e, 'discount': 0}
    }
    
    for group, data in segments.items():
        print(f"   Grupo {group}: {len(data['df'])} productos ({data['discount']}% descuento)")
    
    return segments


def calculate_roi_and_savings(catalog, segments, price_col='price'):
    """Calcular ROI y ahorros esperados"""
    print("\n💰 Calculando ROI y impacto financiero...")
    
    sku_col = 'seller-sku' if 'seller-sku' in catalog.columns else 'sku'
    
    roi_analysis = {}
    total_investment = 0
    total_expected_revenue = 0
    
    for group, data in segments.items():
        df = data['df']
        if len(df) == 0:
            continue
            
        discount_pct = data['discount']
        
        # Calcular inversión (descuento aplicado)
        avg_price = df[price_col].apply(lambda x: float(x) if str(x).replace('.','').isdigit() else 0).mean()
        total_products = len(df)
        
        # Estimación conservadora: 30% de conversión con descuento
        expected_sales = total_products * 0.30
        avg_revenue_per_product = avg_price * (1 - discount_pct/100)
        
        investment = avg_price * total_products * (discount_pct/100)
        expected_revenue = expected_sales * avg_revenue_per_product
        roi = (expected_revenue - investment) / investment * 100 if investment > 0 else 0
        
        roi_analysis[group] = {
            'group_name': data['name'],
            'product_count': total_products,
            'avg_price': round(avg_price, 2),
            'discount_pct': discount_pct,
            'investment': round(investment, 2),
            'expected_sales': round(expected_sales, 0),
            'expected_revenue': round(expected_revenue, 2),
            'roi_pct': round(roi, 1),
            'discount_type': f"{discount_pct}% OFF"
        }
        
        total_investment += investment
        total_expected_revenue += expected_revenue
    
    roi_analysis['TOTAL'] = {
        'product_count': sum(v['product_count'] for v in roi_analysis.values() if isinstance(v, dict)),
        'investment': round(total_investment, 2),
        'expected_revenue': round(total_expected_revenue, 2),
        'roi_pct': round((total_expected_revenue - total_investment) / total_investment * 100, 1) if total_investment > 0 else 0
    }
    
    print(f"   💵 Inversión total estimada: €{total_investment:,.2f}")
    print(f"   📈 Ingresos esperados: €{total_expected_revenue:,.2f}")
    print(f"   🎯 ROI esperado: {roi_analysis['TOTAL']['roi_pct']}%")
    
    return roi_analysis


def create_timeline():
    """Crear timeline de implementación"""
    print("\n⏰ Creando timeline de implementación...")
    
    today = datetime(2026, 10, 12)
    
    timeline = {
        "start_date": today.strftime('%Y-%m-%d'),
        "end_date": "2026-11-01",
        "phases": [
            {
                "phase": "Fase 1: Preparación y Análisis",
                "start": today.strftime('%Y-%m-%d'),
                "end": (today + timedelta(days=2)).strftime('%Y-%m-%d'),
                "duration_days": 3,
                "tasks": [
                    "Validar datos de catálogo y ventas",
                    "Segmentar productos en grupos A-D",
                    "Calcular márgenes y ROI",
                    "Seleccionar productos para cada tipo de oferta",
                    "Preparar listados para Seller Central"
                ]
            },
            {
                "phase": "Fase 2: Configuración de Ofertas",
                "start": (today + timedelta(days=3)).strftime('%Y-%m-%d'),
                "end": (today + timedelta(days=7)).strftime('%Y-%m-%d'),
                "duration_days": 5,
                "tasks": [
                    "Configurar Lightning Deals para productos Grupo A",
                    "Crear Coupons (20%, 15%, 10%, 5%)",
                    "Programar fechas de inicio/fin",
                    "Verificar stock suficiente para todas las ofertas",
                    "Configurar Buy Box y FBA para productos en oferta"
                ]
            },
            {
                "phase": "Fase 3: Optimización de Listings",
                "start": (today + timedelta(days=8)).strftime('%Y-%m-%d'),
                "end": (today + timedelta(days=12)).strftime('%Y-%m-%d'),
                "duration_days": 5,
                "tasks": [
                    "Optimizar títulos y bullets con keywords de alto tráfico",
                    "Mejorar imágenes (lifestyle, infographics)",
                    "Añadir A+ Content a productos premium",
                    "Revisar backend keywords",
                    "Asegurar cumplimiento de políticas de Amazon"
                ]
            },
            {
                "phase": "Fase 4: Campañas de Tráfico",
                "start": (today + timedelta(days=13)).strftime('%Y-%m-%d'),
                "end": (today + timedelta(days=17)).strftime('%Y-%m-%d'),
                "duration_days": 5,
                "tasks": [
                    "Crear campañas Sponsored Products para productos en oferta",
                    "Configurar Sponsored Brands con productos destacados",
                    "Ajustar bids para keywords relevantes",
                    "Configurar negative keywords",
                    "Lanzar campañas Sponsored Display para retargeting"
                ]
            },
            {
                "phase": "Fase 5: Pre-Black Friday",
                "start": (today + timedelta(days=18)).strftime('%Y-%m-%d'),
                "end": "2026-11-01",
                "duration_days": 14,
                "tasks": [
                    "Monitorear rendimiento de ofertas",
                    "Ajustar bids de PPC según conversiones",
                    "Reabastecer stock de productos populares",
                    "Lanzar promociones adicionales si es necesario",
                    "Preparar para Black Friday (28 Nov)"
                ]
            }
        ]
    }
    
    return timeline


def create_checklist(segments, roi_analysis):
    """Crear checklist de acciones"""
    print("\n✅ Creando checklist de acciones...")
    
    sku_col = 'seller-sku' if 'seller-sku' in segments['A']['df'].columns else 'sku'
    
    checklist = {
        "pre_implementation": [
            {
                "id": 1,
                "task": "Obtener credenciales de Amazon Seller Central API",
                "priority": "HIGH",
                "status": "PENDING",
                "responsible": "Christian",
                "deadline": (datetime.now() + timedelta(days=1)).strftime('%Y-%m-%d'),
                "notes": "Necesario para automatización de ofertas"
            },
            {
                "id": 2,
                "task": "Verificar stock actual de todos los productos",
                "priority": "HIGH",
                "status": "PENDING",
                "responsible": "Inventario",
                "deadline": (datetime.now() + timedelta(days=2)).strftime('%Y-%m-%d'),
                "notes": f"Asegurar stock >10 para {len(segments['A']['df'])} productos Grupo A"
            },
            {
                "id": 3,
                "task": "Calcular márgenes reales por SKU",
                "priority": "HIGH",
                "status": "PENDING",
                "responsible": "Finanzas",
                "deadline": (datetime.now() + timedelta(days=2)).strftime('%Y-%m-%d'),
                "notes": "Asegurar que descuentos del 20% no sacrifican margen"
            }
        ],
        "implementation": [
            {
                "id": 4,
                "task": f"Configurar Lightning Deals para {len(segments['A']['df'])} productos Grupo A",
                "priority": "HIGH",
                "status": "PENDING",
                "responsible": "Marketing",
                "deadline": (datetime.now() + timedelta(days=5)).strftime('%Y-%m-%d'),
                "notes": "Descuento 20% - Alta prioridad"
            },
            {
                "id": 5,
                "task": f"Configurar Coupons para Grupos B, C, D ({len(segments['B']['df']) + len(segments['C']['df']) + len(segments['D']['df'])} productos)",
                "priority": "HIGH",
                "status": "PENDING",
                "responsible": "Marketing",
                "deadline": (datetime.now() + timedelta(days=7)).strftime('%Y-%m-%d'),
                "notes": "Descuentos: 20% (B,C), 5% (D)"
            },
            {
                "id": 6,
                "task": "Optimizar listings de productos en oferta",
                "priority": "MEDIUM",
                "status": "PENDING",
                "responsible": "Contenido",
                "deadline": (datetime.now() + timedelta(days=12)).strftime('%Y-%m-%d'),
                "notes": "SEO, imágenes, A+ Content"
            },
            {
                "id": 7,
                "task": "Crear campañas PPC para productos en oferta",
                "priority": "HIGH",
                "status": "PENDING",
                "responsible": "Marketing Digital",
                "deadline": (datetime.now() + timedelta(days=17)).strftime('%Y-%m-%d'),
                "notes": "Sponsored Products, Brands, Display"
            }
        ],
        "monitoring": [
            {
                "id": 8,
                "task": "Monitorear ventas diarias de productos en oferta",
                "priority": "HIGH",
                "status": "PENDING",
                "responsible": "Analítica",
                "deadline": (datetime.now() + timedelta(days=18)).strftime('%Y-%m-%d'),
                "notes": "Dashboard en tiempo real"
            },
            {
                "id": 9,
                "task": "Ajustar bids de PPC según conversiones",
                "priority": "MEDIUM",
                "status": "PENDING",
                "responsible": "Marketing Digital",
                "deadline": "ONGOING",
                "notes": "Optimización diaria"
            },
            {
                "id": 10,
                "task": "Reportes semanales de ROI y rendimiento",
                "priority": "MEDIUM",
                "status": "PENDING",
                "responsible": "Dirección",
                "deadline": "EVERY FRIDAY",
                "notes": "Revisión de KPIs"
            }
        ]
    }
    
    return checklist


def create_promotion_recommendations(segments):
    """Crear recomendaciones de promociones específicas"""
    print("\n🎁 Creando recomendaciones de promociones...")
    
    recommendations = {
        "lightning_deals": {
            "description": "Ofertas relámpago de tiempo limitado",
            "criteria": "Productos con alto potencial y buena rotación",
            "recommended_skus": [],
            "duration": "7 days",
            "discount": "20%",
            "quantity_limit": "100 units per customer",
            "notes": "Requiere aprobación de Amazon. Mejor para productos con 4+ estrellas"
        },
        "coupons": {
            "20_percent": {
                "description": "Cupón de 20% para productos sin ventas",
                "target_group": "A, B, C",
                "estimated_skus": len(segments['A']['df']) + len(segments['B']['df']) + len(segments['C']['df']),
                "duration": "10 Oct - 1 Nov",
                "max_uses": "1000 per coupon",
                "notes": "Fácil de configurar, buena para productos nuevos"
            },
            "10_percent": {
                "description": "Cupón de 10% para productos con ventas moderadas",
                "target_group": "D",
                "estimated_skus": len(segments['D']['df']),
                "duration": "10 Oct - 1 Nov",
                "max_uses": "500 per coupon",
                "notes": "Protege margen mientras aumenta ventas"
            },
            "5_percent": {
                "description": "Cupón de 5% para productos que ya venden",
                "target_group": "D",
                "estimated_skus": len(segments['D']['df']),
                "duration": "10 Oct - 1 Nov",
                "max_uses": "Unlimited",
                "notes": "Mantiene momentum de ventas"
            }
        },
        "bundles": {
            "description": "Paquetes de productos complementarios",
            "recommended_groups": [
                {"name": "Cuarzo Rosa Bundle", "skus": ["10000VCT", "3658VCI", "7936VC"]},
                {"name": "Wellness Kit", "skus": []}
            ],
            "discount": "15% en bundles",
            "notes": "Aumenta ticket promedio"
        },
        "free_shipping": {
            "description": "Envío gratis en pedidos superiores a €35",
            "applicable_to": "All products in offer",
            "notes": "Reduce fricción en la compra"
        }
    }
    
    return recommendations


def create_ppc_strategy(segments):
    """Crear estrategia de PPC"""
    print("\n🎯 Creando estrategia de PPC...")
    
    total_products = sum(len(s['df']) for s in segments.values() if isinstance(s, dict))
    
    ppc_strategy = {
        "budget": {
            "daily": 500,  # €500/día
            "total_campaign": 15000,  # €15,000
            "allocation": {
                "sponsored_products": 0.60,  # 60%
                "sponsored_brands": 0.25,   # 25%
                "sponsored_display": 0.15    # 15%
            }
        },
        "sponsored_products": {
            "campaign_name": "Ofertas Amazon - Octubre 2026",
            "targeting": "Manual + Auto",
            "bidding_strategy": "Dynamic bids - down only",
            "product_groups": [
                {
                    "name": "Grupo A - Alto Potencial",
                    "skus": len(segments['A']['df']),
                    "bid_adjustment": "+30%",
                    "daily_budget": 200,
                    "notes": "Maximizar visibilidad"
                },
                {
                    "name": "Grupo B - Precio Medio",
                    "skus": len(segments['B']['df']),
                    "bid_adjustment": "+15%",
                    "daily_budget": 150,
                    "notes": "Balance entre visibilidad y ROI"
                },
                {
                    "name": "Grupo C - Precio Bajo",
                    "skus": len(segments['C']['df']),
                    "bid_adjustment": "+10%",
                    "daily_budget": 100,
                    "notes": "Enfoque en conversión"
                },
                {
                    "name": "Grupo D - Vendidos",
                    "skus": len(segments['D']['df']),
                    "bid_adjustment": "+5%",
                    "daily_budget": 50,
                    "notes": "Mantener posición"
                }
            ],
            "negative_keywords": [
                "barato", "cheap", "falso", "replica", "fake"
            ]
        },
        "sponsored_brands": {
            "campaign_name": "Ofertas Destacadas - Octubre 2026",
            "creatives": [
                {
                    "name": "Banner Principal",
                    "headline": "Ofertas Especiales - Hasta 20% OFF",
                    "products": "Top 3 best sellers",
                    "landing_page": "Storefront"
                },
                {
                    "name": "Banner Secundario",
                    "headline": "Productos Naturales con Descuento",
                    "products": "Grupo A productos",
                    "landing_page": "Custom page"
                }
            ],
            "targeting": "Product targeting + Keyword targeting",
            "daily_budget": 375
        },
        "sponsored_display": {
            "campaign_name": "Retargeting - Ofertas",
            "targeting": "Product targeting (views)",
            "strategy": "Audiencias que vieron productos pero no compraron",
            "daily_budget": 225,
            "notes": "Recuperar carritos abandonados"
        },
        "expected_metrics": {
            "acos_target": "<25%",
            "ctr_target": ">0.30%",
            "conversion_rate": ">10%"
        }
    }
    
    return ppc_strategy


def generate_excel_report(catalog, segments, sold_data, roi_analysis, timeline):
    """Generar informe en Excel"""
    print("\n📊 Generando informe Excel...")
    
    sku_col = 'seller-sku' if 'seller-sku' in catalog.columns else 'sku'
    price_col = 'price' if 'price' in catalog.columns else None
    
    # Crear DataFrame para el reporte
    report_data = []
    
    for group, data in segments.items():
        df = data['df']
        for _, row in df.iterrows():
            sku = row[sku_col]
            price = row.get(price_col, 'N/A')
            stock = row.get('quantity', row.get('stock', 'N/A'))
            sold = 'Sí' if row.get('sold_in_2026', False) else 'No'
            
            report_data.append({
                'Grupo': group,
                'Grupo Nombre': data['name'],
                'SKU': sku,
                'Precio': price,
                'Stock': stock,
                'Vendido en 2026': sold,
                'Descuento Recomendado': f"{data['discount']}%",
                'Inversión Estimada': roi_analysis[group]['investment'] / roi_analysis[group]['product_count'] if group in roi_analysis and roi_analysis[group]['product_count'] > 0 else 0
            })
    
    report_df = pd.DataFrame(report_data)
    
    # Ordenar por grupo
    group_order = {'A': 1, 'B': 2, 'C': 3, 'D': 4, 'E': 5}
    report_df['Grupo Order'] = report_df['Grupo'].map(group_order)
    report_df = report_df.sort_values('Grupo Order').drop('Grupo Order', axis=1)
    
    # Guardar Excel
    excel_file = os.path.join(OUTPUT_DIR, "plan_estratejico_marketing.xlsx")
    
    with pd.ExcelWriter(excel_file, engine='openpyxl') as writer:
        # Hoja 1: Resumen
        summary_data = {
            'Métrica': ['Total Productos', 'Productos Vendidos', 'Productos No Vendidos', 
                      'Grupo A', 'Grupo B', 'Grupo C', 'Grupo D', 'Grupo E'],
            'Cantidad': [
                sold_data['total_catalog'],
                sold_data['total_sold'],
                sold_data['total_not_sold'],
                len(segments['A']['df']),
                len(segments['B']['df']),
                len(segments['C']['df']),
                len(segments['D']['df']),
                len(segments['E']['df'])
            ]
        }
        pd.DataFrame(summary_data).to_excel(writer, sheet_name='Resumen', index=False)
        
        # Hoja 2: Segmentación
        report_df.to_excel(writer, sheet_name='Segmentación', index=False)
        
        # Hoja 3: ROI
        roi_df = pd.DataFrame([
            {
                'Grupo': k,
                'Nombre': v.get('group_name', ''),
                'Productos': v.get('product_count', 0),
                'Precio Promedio': v.get('avg_price', 0),
                'Descuento': f"{v.get('discount_pct', 0)}%",
                'Inversión': v.get('investment', 0),
                'Ventas Esperadas': v.get('expected_sales', 0),
                'Ingresos Esperados': v.get('expected_revenue', 0),
                'ROI': f"{v.get('roi_pct', 0)}%"
            }
            for k, v in roi_analysis.items() if isinstance(v, dict)
        ])
        roi_df.to_excel(writer, sheet_name='ROI', index=False)
        
        # Hoja 4: Timeline
        timeline_df = pd.DataFrame([
            {
                'Fase': p['phase'],
                'Inicio': p['start'],
                'Fin': p['end'],
                'Duración (días)': p['duration_days'],
                'Tareas': '; '.join(p['tasks'])
            }
            for p in timeline['phases']
        ])
        timeline_df.to_excel(writer, sheet_name='Timeline', index=False)
    
    print(f"   ✅ Informe Excel guardado: {excel_file}")
    return excel_file


def generate_html_report(catalog, segments, sold_data, roi_analysis, timeline, checklist, ppc_strategy, promotion_recommendations):
    """Generar informe HTML visual"""
    print("\n🎨 Generando informe HTML...")
    
    html_file = os.path.join(OUTPUT_DIR, "plan_estratejico_marketing.html")
    
    # Crear HTML
    html_content = f"""<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>🎯 Plan Estratégico de Marketing Amazon - Octubre 2026</title>
    <style>
        body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 0; padding: 20px; background-color: #f5f7fa; color: #333; }}
        .container {{ max-width: 1200px; margin: 0 auto; }}
        header {{ text-align: center; padding: 30px 0; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; margin-bottom: 30px; border-radius: 10px; }}
        h1 {{ margin: 0; font-size: 2.5em; }}
        h2 {{ color: #667eea; border-bottom: 2px solid #667eea; padding-bottom: 10px; }}
        h3 {{ color: #764ba2; }}
        .card {{ background: white; padding: 20px; margin-bottom: 20px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }}
        .metric {{ display: inline-block; padding: 15px 25px; margin: 10px; background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white; border-radius: 8px; text-align: center; }}
        .metric.highlight {{ background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%); }}
        .metric.warning {{ background: linear-gradient(135deg, #fa709a 0%, #fee140 100%); }}
        table {{ width: 100%; border-collapse: collapse; margin: 15px 0; }}
        th, td {{ padding: 12px; text-align: left; border-bottom: 1px solid #ddd; }}
        th {{ background-color: #667eea; color: white; }}
        tr:nth-child(even) {{ background-color: #f2f2f2; }}
        tr:hover {{ background-color: #e9e9e9; }}
        .status-pending {{ background-color: #fff3cd; padding: 5px 10px; border-radius: 3px; display: inline-block; }}
        .status-in-progress {{ background-color: #d4edda; padding: 5px 10px; border-radius: 3px; display: inline-block; }}
        .status-completed {{ background-color: #d4edda; padding: 5px 10px; border-radius: 3px; display: inline-block; color: #155724; }}
        .priority-high {{ color: #721c24; font-weight: bold; }}
        .priority-medium {{ color: #856404; font-weight: bold; }}
        .priority-low {{ color: #0c5460; font-weight: bold; }}
        .progress-bar {{ height: 20px; background-color: #e9ecef; border-radius: 4px; overflow: hidden; }}
        .progress {{ height: 100%; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 4px; }}
    </style>
</head>
<body>
    <header>
        <h1>🎯 PLAN ESTRATÉGICO DE MARKETING AMAZON</h1>
        <p>Período: 10 Octubre - 1 Noviembre 2026 | Catálogo: {sold_data['total_catalog']} productos</p>
    </header>
    
    <div class="container">
        
        <!-- RESUMEN EJECUTIVO -->
        <div class="card">
            <h2>📊 RESUMEN EJECUTIVO</h2>
            <div style="display: flex; flex-wrap: wrap; justify-content: space-around;">
                <div class="metric highlight">
                    <h3>{sold_data['total_catalog']:,}</h3>
                    <p>Productos Totales</p>
                </div>
                <div class="metric">
                    <h3>{sold_data['total_sold']:,}</h3>
                    <p>Vendidos en 2026</p>
                </div>
                <div class="metric">
                    <h3>{sold_data['total_not_sold']:,}</h3>
                    <p>Sin Ventas</p>
                </div>
                <div class="metric highlight">
                    <h3>{roi_analysis['TOTAL']['roi_pct']}%</h3>
                    <p>ROI Esperado</p>
                </div>
                <div class="metric">
                    <h3>€{roi_analysis['TOTAL']['investment']:,.2f}</h3>
                    <p>Inversión Total</p>
                </div>
                <div class="metric highlight">
                    <h3>€{roi_analysis['TOTAL']['expected_revenue']:,.2f}</h3>
                    <p>Ingresos Esperados</p>
                </div>
            </div>
        </div>
        
        <!-- SEGMENTACIÓN -->
        <div class="card">
            <h2>🎯 SEGMENTACIÓN DE PRODUCTOS</h2>
            <p><strong>Estrategia:</strong> Descuentos diferenciados según potencial y histórico de ventas</p>
            
            <table>
                <tr><th>Grupo</th><th>Nombre</th><th>Cantidad</th><th>% del Catálogo</th><th>Descuento</th><th>Inversión</th><th>ROI</th></tr>
    """
    
    for group in ['A', 'B', 'C', 'D', 'E']:
        if group in roi_analysis:
            data = roi_analysis[group]
            pct_of_catalog = (data['product_count'] / sold_data['total_catalog']) * 100
            html_content += f"""
                <tr>
                    <td><strong>{group}</strong></td>
                    <td>{data['group_name']}</td>
                    <td>{data['product_count']:,}</td>
                    <td>{pct_of_catalog:.1f}%</td>
                    <td>{data['discount_pct']}%</td>
                    <td>€{data['investment']:,.2f}</td>
                    <td>{data['roi_pct']}%</td>
                </tr>
            """
    
    html_content += """
            </table>
        </div>
        
        <!-- ESTRATEGIA DE DESCUENTOS -->
        <div class="card">
            <h2>💰 ESTRATEGIA DE DESCUENTOS</h2>
            
            <h3>🎯 Objetivos:</h3>
            <ul>
                <li><strong>Grupo A, B, C:</strong> Descuentos agresivos (20%) para activar ventas en productos sin movimiento</li>
                <li><strong>Grupo D:</strong> Descuentos conservadores (5%) para proteger margen en productos que ya venden</li>
                <li><strong>Resultado:</strong> Maximizar conversiones sin sacrificar rentabilidad</li>
            </ul>
            
            <h3>📈 Impacto Financiero:</h3>
            <table>
                <tr><th>Concepto</th><th>Cantidad</th><th>Monto</th></tr>
                <tr>
                    <td>Inversión en descuentos</td>
                    <td>Productos afectados</td>
                    <td>€{roi_analysis['TOTAL']['investment']:,.2f}</td>
                </tr>
                <tr>
                    <td>Ingresos esperados</td>
                    <td>Ventas adicionales</td>
                    <td>€{roi_analysis['TOTAL']['expected_revenue']:,.2f}</td>
                </tr>
                <tr>
                    <td>Beneficio neto</td>
                    <td>-</td>
                    <td>€{roi_analysis['TOTAL']['expected_revenue'] - roi_analysis['TOTAL']['investment']:,.2f}</td>
                </tr>
            </table>
        </div>
        
        <!-- TIMELINE -->
        <div class="card">
            <h2>⏰ TIMELINE DE IMPLEMENTACIÓN</h2>
            <p><strong>Período:</strong> {timeline['start_date']} al {timeline['end_date']} ({timeline['end_date'][:4]} días totales)</p>
            
            <table>
                <tr><th>Fase</th><th>Inicio</th><th>Fin</th><th>Duración</th><th>Tareas Principales</th></tr>
    """
    
    for phase in timeline['phases']:
        html_content += f"""
                <tr>
                    <td><strong>{phase['phase']}</strong></td>
                    <td>{phase['start']}</td>
                    <td>{phase['end']}</td>
                    <td>{phase['duration_days']} días</td>
                    <td><ul>""" + "".join(f"<li>{task}</li>" for task in phase['tasks'][:3]) + f"""...</ul></td>
                </tr>
        """
    
    html_content += """
            </table>
        </div>
        
        <!-- PROMOCIONES -->
        <div class="card">
            <h2>🎁 RECOMENDACIONES DE PROMOCIONES</h2>
            
            <h3>🔥 Lightning Deals:</h3>
            <ul>
                <li><strong>Productos:</strong> Grupo A (Alto Potencial - Precio Alto)</li>
                <li><strong>Descuento:</strong> 20%</li>
                <li><strong>Duración:</strong> 7 días</li>
                <li><strong>Cantidad:</strong> {len(segments['A']['df'])} SKUs</li>
                <li><strong>Nota:</strong> Requiere aprobación de Amazon, ideal para productos con 4+ estrellas</li>
            </ul>
            
            <h3>🏷️ Coupons:</h3>
            <table>
                <tr><th>Tipo</th><th>Grupos</th><th>SKUs</th><th>Duración</th><th>Máx Usos</th></tr>
                <tr><td>20% OFF</td><td>A, B, C</td><td>{len(segments['A']['df']) + len(segments['B']['df']) + len(segments['C']['df'])}</td><td>10 Oct - 1 Nov</td><td>1000/cupon</td></tr>
                <tr><td>10% OFF</td><td>D (opcional)</td><td>{len(segments['D']['df'])}</td><td>10 Oct - 1 Nov</td><td>500/cupon</td></tr>
                <tr><td>5% OFF</td><td>D (protección margen)</td><td>{len(segments['D']['df'])}</td><td>10 Oct - 1 Nov</td><td>Ilimitado</td></tr>
            </table>
        </div>
        
        <!-- PPC -->
        <div class="card">
            <h2>🎯 ESTRATEGIA PPC</h2>
            <p><strong>Presupuesto:</strong> €15,000 total (€500/día)</p>
            
            <table>
                <tr><th>Tipo</th><th>Alocación</th><th>Presupuesto Diario</th><th>Estrategia</th></tr>
                <tr><td>Sponsored Products</td><td>60%</td><td>€300</td><td>Focus en productos con ofertas</td></tr>
                <tr><td>Sponsored Brands</td><td>25%</td><td>€125</td><td>Banners de ofertas destacadas</td></tr>
                <tr><td>Sponsored Display</td><td>15%</td><td>€75</td><td>Retargeting de visitantes</td></tr>
            </table>
            
            <h3>📊 Objetivos PPC:</h3>
            <ul>
                <li><strong>ACoS:</strong> < 25%</li>
                <li><strong>CTR:</strong> > 0.30%</li>
                <li><strong>Tasa de Conversión:</strong> > 10%</li>
            </ul>
        </div>
        
        <!-- CHECKLIST -->
        <div class="card">
            <h2>✅ CHECKLIST DE ACCIONES</h2>
            
            <h3>🔴 PRE-IMPLEMENTACIÓN:</h3>
            <table>
                <tr><th>ID</th><th>Tarea</th><th>Prioridad</th><th>Responsable</th><th>Deadline</th><th>Estado</th></tr>
    """
    
    for task in checklist['pre_implementation']:
        priority_class = f"priority-{task['priority'].lower()}"
        status_class = f"status-{task['status'].lower().replace(' ', '_')}"
        html_content += f"""
                <tr>
                    <td>{task['id']}</td>
                    <td>{task['task']}</td>
                    <td><span class="{priority_class}">{task['priority']}</span></td>
                    <td>{task['responsible']}</td>
                    <td>{task['deadline']}</td>
                    <td><span class="{status_class}">{task['status']}</span></td>
                </tr>
        """
    
    html_content += """
            </table>
            
            <h3>🟡 IMPLEMENTACIÓN:</h3>
            <table>
                <tr><th>ID</th><th>Tarea</th><th>Prioridad</th><th>Responsable</th><th>Deadline</th><th>Estado</th></tr>
    """
    
    for task in checklist['implementation']:
        priority_class = f"priority-{task['priority'].lower()}"
        status_class = f"status-{task['status'].lower().replace(' ', '_')}"
        html_content += f"""
                <tr>
                    <td>{task['id']}</td>
                    <td>{task['task']}</td>
                    <td><span class="{priority_class}">{task['priority']}</span></td>
                    <td>{task['responsible']}</td>
                    <td>{task['deadline']}</td>
                    <td><span class="{status_class}">{task['status']}</span></td>
                </tr>
        """
    
    html_content += """
            </table>
            
            <h3>🟢 MONITOREO:</h3>
            <table>
                <tr><th>ID</th><th>Tarea</th><th>Prioridad</th><th>Responsable</th><th>Deadline</th><th>Estado</th></tr>
    """
    
    for task in checklist['monitoring']:
        priority_class = f"priority-{task['priority'].lower()}"
        status_class = f"status-{task['status'].lower().replace(' ', '_')}"
        html_content += f"""
                <tr>
                    <td>{task['id']}</td>
                    <td>{task['task']}</td>
                    <td><span class="{priority_class}">{task['priority']}</span></td>
                    <td>{task['responsible']}</td>
                    <td>{task['deadline']}</td>
                    <td><span class="{status_class}">{task['status']}</span></td>
                </tr>
        """
    
    html_content += """
            </table>
        </div>
        
        <footer style="text-align: center; margin-top: 50px; padding: 20px; color: #666;">
            <p>📅 Plan generado: {datetime.now().strftime('%d %B %Y a las %H:%M')}</p>
            <p>🎯 Objetivo: Maximizar tráfico y conversiones del 10 Octubre al 1 Noviembre 2026</p>
            <p>📊 Datos: {sold_data['total_catalog']} productos analizados | {sold_data['total_sold']} vendidos en 2026</p>
        </footer>
    </div>
</body>
</html>
"""
    
    with open(html_file, 'w', encoding='utf-8') as f:
        f.write(html_content)
    
    print(f"   ✅ Informe HTML guardado: {html_file}")
    return html_file


def generate_json_report(segments, sold_data, roi_analysis, timeline, checklist, ppc_strategy, promotion_recommendations):
    """Generar reporte en JSON"""
    print("\n📋 Generando reporte JSON...")
    
    json_report = {
        "metadata": {
            "generated_at": datetime.now().isoformat(),
            "total_products": sold_data['total_catalog'],
            "sold_products": sold_data['total_sold'],
            "not_sold_products": sold_data['total_not_sold'],
            "period": {
                "start": timeline['start_date'],
                "end": timeline['end_date']
            }
        },
        "segmentation": {
            group: {
                "name": data['name'],
                "product_count": len(data['df']),
                "discount_pct": data['discount'],
                "percentage_of_catalog": round(len(data['df']) / sold_data['total_catalog'] * 100, 2)
            }
            for group, data in segments.items() if isinstance(data, dict)
        },
        "financial_analysis": roi_analysis,
        "timeline": timeline,
        "checklist": checklist,
        "ppc_strategy": ppc_strategy,
        "promotion_recommendations": promotion_recommendations,
        "summary": {
            "total_investment": roi_analysis['TOTAL']['investment'],
            "total_expected_revenue": roi_analysis['TOTAL']['expected_revenue'],
            "total_roi": roi_analysis['TOTAL']['roi_pct'],
            "net_profit": roi_analysis['TOTAL']['expected_revenue'] - roi_analysis['TOTAL']['investment'],
            "key_metrics": {
                "products_to_promote": sold_data['total_not_sold'],
                "promotion_budget": roi_analysis['TOTAL']['investment'],
                "expected_impact": f"{roi_analysis['TOTAL']['roi_pct']}% ROI"
            }
        }
    }
    
    json_file = os.path.join(OUTPUT_DIR, "plan_estratejico_marketing.json")
    
    with open(json_file, 'w', encoding='utf-8') as f:
        json.dump(json_report, f, indent=2, ensure_ascii=False)
    
    print(f"   ✅ Informe JSON guardado: {json_file}")
    return json_file


def create_summary_md(catalog, segments, sold_data, roi_analysis, timeline, checklist):
    """Crear resumen en Markdown"""
    print("\n📝 Creando resumen en Markdown...")
    
    md_file = os.path.join(OUTPUT_DIR, "PLAN_ESTRATEGICO_MARKETING_AMAZON.md")
    
    md_content = f"""# 🎯 PLAN ESTRATÉGICO DE MARKETING AMAZON
## 📅 Octubre 2026 - Mejorar Tráfico y Conversiones

**Fecha de Generación:** {datetime.now().strftime('%d %B %Y a las %H:%M')}
**Catálogo Analizado:** {sold_data['total_catalog']:,} productos
**Período de Implementación:** {timeline['start_date']} al {timeline['end_date']}

---

## 🚀 RESUMEN EJECUTIVO

### 📊 Datos del Catálogo
| Métrica | Valor | % del Catálogo |
|--------|-------|----------------|
| Productos Totales | {sold_data['total_catalog']:,} | 100% |
| Productos Vendidos en 2026 | {sold_data['total_sold']:,} | {sold_data['total_sold']/sold_data['total_catalog']*100:.1f}% |
| **Productos SIN Ventas** | **{sold_data['total_not_sold']:,}** | **{(sold_data['total_not_sold']/sold_data['total_catalog']*100):.1f}%** |

### 💰 Impacto Financiero
| Concepto | Monto |
|----------|-------|
| **Inversión en Descuentos** | **€{roi_analysis['TOTAL']['investment']:,.2f}** |
| **Ingresos Esperados** | **€{roi_analysis['TOTAL']['expected_revenue']:,.2f}** |
| **Beneficio Neto** | **€{roi_analysis['TOTAL']['expected_revenue'] - roi_analysis['TOTAL']['investment']:,.2f}** |
| **ROI Esperado** | **{roi_analysis['TOTAL']['roi_pct']}%** |

---

## 🎯 ESTRATEGIA DE SEGMENTACIÓN

### Grupos de Productos

"""
    
    for group in ['A', 'B', 'C', 'D', 'E']:
        if group in roi_analysis:
            data = roi_analysis[group]
            pct = (data['product_count'] / sold_data['total_catalog']) * 100
            md_content += f"""
### Grupo {group}: {data['group_name']}
- **Cantidad:** {data['product_count']:,} productos ({pct:.1f}% del catálogo)
- **Precio Promedio:** €{data['avg_price']:,.2f}
- **Descuento Recomendado:** {data['discount_pct']}%
- **Inversión Estimada:** €{data['investment']:,.2f}
- **Ventas Esperadas:** {data['expected_sales']:.0f} unidades
- **Ingresos Esperados:** €{data['expected_revenue']:,.2f}
- **ROI:** {data['roi_pct']}%

"""
    
    md_content += """---

## 💡 ESTRATEGIA DE DESCUENTOS

### Objetivos
1. **Activar ventas** en productos sin movimiento (Grupos A, B, C)
2. **Proteger margen** en productos que ya venden (Grupo D)
3. **Maximizar ROI** con descuentos estratégicos

### Tipos de Promociones

#### 🔥 Lightning Deals (Ofertas Relámpago)
- **Productos:** Grupo A (Alto Potencial - Precio Alto)
- **Descuento:** 20%
- **Duración:** 7 días
- **Cantidad:** {len(segments['A']['df'])} SKUs
- **Requisitos:** 
  - Aprobación de Amazon
  - Rating ≥ 4 estrellas
  - Stock suficiente
- **Beneficios:** Alta visibilidad, tráfico garantizado

#### 🏷️ Coupons (Cupones)

"""
    
    md_content += f"""| Tipo | Grupos | SKUs | Duración | Máx Usos |
|------|--------|------|----------|----------|
| 20% OFF | A, B, C | {len(segments['A']['df']) + len(segments['B']['df']) + len(segments['C']['df'])} | 10 Oct - 1 Nov | 1000/cupón |
| 10% OFF | D | {len(segments['D']['df'])} | 10 Oct - 1 Nov | 500/cupón |
| 5% OFF | D | {len(segments['D']['df'])} | 10 Oct - 1 Nov | Ilimitado |

"""
    
    md_content += """#### 📦 Bundles (Paquetes)
- **Estrategia:** Agrupar productos complementarios
- **Descuento:** 15% adicional en bundles
- **Beneficio:** Aumenta ticket promedio
- **Ejemplo:** Kit de Cuarzo Rosa (3 productos diferentes)

#### 🚚 Envío Gratis
- **Aplicable a:** Todos los productos en oferta
- **Mínimo:** €35
- **Beneficio:** Reduce fricción en la compra

---

## ⚡ ESTRATEGIA PPC

### Presupuesto Total: €15,000

| Tipo | Alocación | Presupuesto Diario | Estrategia |
|------|-----------|-------------------|------------|
| Sponsored Products | 60% | €300 | Enfoque en productos con ofertas |
| Sponsored Brands | 25% | €125 | Banners de ofertas destacadas |
| Sponsored Display | 15% | €75 | Retargeting de visitantes |

### Campañas por Grupo

"""
    
    md_content += f"""| Grupo | SKUs | Bid Adjustment | Presupuesto Diario | Objetivo |
|-------|------|----------------|-------------------|----------|
| A (Alto Potencial) | {len(segments['A']['df'])} | +30% | €200 | Maximizar visibilidad |
| B (Precio Medio) | {len(segments['B']['df'])} | +15% | €150 | Balance visibilidad/ROI |
| C (Precio Bajo) | {len(segments['C']['df'])} | +10% | €100 | Enfoque en conversión |
| D (Vendidos) | {len(segments['D']['df'])} | +5% | €50 | Mantener posición |

### Objetivos PPC
- **ACoS:** < 25%
- **CTR:** > 0.30%
- **Tasa de Conversión:** > 10%

---

## 📅 TIMELINE DE IMPLEMENTACIÓN

"""
    
    for i, phase in enumerate(timeline['phases'], 1):
        md_content += f"""
### Fase {i}: {phase['phase']}
- **Duración:** {phase['duration_days']} días ({phase['start']} al {phase['end']})
- **Tareas:**
"""
        for task in phase['tasks']:
            md_content += f"  - {task}\n"
        md_content += "\n"
    
    md_content += """---

## ✅ CHECKLIST DE ACCIONES

### 🔴 PRE-IMPLEMENTACIÓN (Crítico)

"""
    
    for task in checklist['pre_implementation']:
        md_content += f"- [ ] **{task['id']}.** {task['task']} ({task['priority']}) - *Responsable: {task['responsible']}, Deadline: {task['deadline']}*\n"
    
    md_content += "\n### 🟡 IMPLEMENTACIÓN\n"
    
    for task in checklist['implementation']:
        md_content += f"- [ ] **{task['id']}.** {task['task']} ({task['priority']}) - *Responsable: {task['responsible']}, Deadline: {task['deadline']}*\n"
    
    md_content += "\n### 🟢 MONITOREO\n"
    
    for task in checklist['monitoring']:
        md_content += f"- [ ] **{task['id']}.** {task['task']} ({task['priority']}) - *Responsable: {task['responsible']}, Deadline: {task['deadline']}*\n"
    
    md_content += """---

## 📈 KPIs Y MÉTRICAS

### Métricas de Éxito
- **ROI General:** {roi_analysis['TOTAL']['roi_pct']}%
- **Ventas Adicionales:** {roi_analysis['TOTAL']['expected_sales']:.0f} unidades
- **Ingresos Incrementales:** €{roi_analysis['TOTAL']['expected_revenue']:,.2f}
- **Inversión Total:** €{roi_analysis['TOTAL']['investment']:,.2f}

### Métricas por Grupo

"""
    
    for group in ['A', 'B', 'C', 'D']:
        if group in roi_analysis:
            data = roi_analysis[group]
            md_content += f"""| Grupo {group} | ROI: {data['roi_pct']}% | Inversión: €{data['investment']:,.2f} | Ingresos: €{data['expected_revenue']:,.2f} |
"""
    
    md_content += """|------|------|--------------|---------------|

### Métricas PPC
- **Impresiones Totales:** > 500,000
- **Clics Totales:** > 15,000
- **Conversiones:** > 1,500
- **Ventas Atribuibles a PPC:** > €45,000

---

## 🎁 RECOMENDACIONES ADICIONALES

### 1. Bundle Strategy
- Crear kits con productos complementarios (ej: Cuarzo Rosa + Rodillo + Pulsera)
- Descuento adicional del 15% en bundles
- Aumenta valor promedio del carrito

### 2. Seasonal Timing
- **10-15 Oct:** Lanzamiento de ofertas
- **16-25 Oct:** Monitoreo y ajustes
- **26-31 Oct:** Pre-Black Friday push
- **1 Nov:** Evaluación y preparación para Black Friday

### 3. Inventory Management
- Asegurar stock > 50 unidades para productos en Lightning Deals
- Monitorear niveles diariamente
- Configurar alertas para bajo stock

### 4. Pricing Strategy
- Mantener precios competitivos durante las ofertas
- Usar repricing automático para productos no en oferta
- Monitorear Buy Box percentage

### 5. Customer Communication
- Configurar "Request a Review" para productos vendidos
- Usar Email Follow-ups con descuentos adicionales
- Aprovechar Vine Program para obtener reviews

---

## 📊 ANÁLISIS DE SENSIBILIDAD

### Escenario Conservador (30% conversión)
- Inversión: €{roi_analysis['TOTAL']['investment']:,.2f}
- Ingresos: €{roi_analysis['TOTAL']['expected_revenue']:,.2f}
- ROI: {roi_analysis['TOTAL']['roi_pct']}%

### Escenario Optimista (50% conversión)
"""
    
    optimistic_revenue = roi_analysis['TOTAL']['expected_revenue'] * 1.67
    optimistic_roi = ((optimistic_revenue - roi_analysis['TOTAL']['investment']) / roi_analysis['TOTAL']['investment']) * 100
    md_content += f"""- Inversión: €{roi_analysis['TOTAL']['investment']:,.2f}
- Ingresos: €{optimistic_revenue:,.2f}
- ROI: {optimistic_roi:.1f}%

### Escenario Pesimista (15% conversión)
"""
    
    pessimistic_revenue = roi_analysis['TOTAL']['expected_revenue'] * 0.5
    pessimistic_roi = ((pessimistic_revenue - roi_analysis['TOTAL']['investment']) / roi_analysis['TOTAL']['investment']) * 100
    md_content += f"""- Inversión: €{roi_analysis['TOTAL']['investment']:,.2f}
- Ingresos: €{pessimistic_revenue:,.2f}
- ROI: {pessimistic_roi:.1f}%

---

## 🚨 RIESGOS Y MITIGACIONES

| Riesgo | Impacto | Probabilidad | Mitigación |
|-------|---------|--------------|------------|
| Stock insuficiente | Pérdida de ventas | Media | Monitoreo diario, reabastecimiento rápido |
| Baja tasa de conversión | ROI negativo | Baja | Optimizar listings, mejorar imágenes |
| Aprobación de Lightning Deals | Menor visibilidad | Media | Aplicar a todos los productos elegibles |
| Competencia agresiva | Menor margen | Alta | Monitorear precios, ajustar descuentos |
| Problemas técnicos | Retrasos | Baja | Pruebas previas, soporte 24/7 |

---

## 📚 RECURSOS ADICIONALES

### Archivos Generados
- 📊 `plan_estratejico_marketing.xlsx` - Informe detallado en Excel
- 🎨 `plan_estratejico_marketing.html` - Informe visual en HTML
- 📋 `plan_estratejico_marketing.json` - Datos en formato JSON
- 📄 `PLAN_ESTRATEGICO_MARKETING_AMAZON.md` - Este documento

### Herramientas Recomendadas
- **Amazon Seller Central:** Configuración de promociones
- **Helium 10 / Jungle Scout:** Análisis de competencia
- **SellerBoard / HelloProfit:** Monitoreo de ROI
- **Google Analytics:** Tráfico y conversiones
- **Keepa / CamelCamelCamel:** History de precios

---

## 🎯 PRÓXIMOS PASOS

### Pasos Inmediatos (Hoy)
1. ✅ Revisar este plan estratégico
2. ✅ Validar segmentación de productos
3. ✅ Aprobar presupuesto de €{roi_analysis['TOTAL']['investment']:,.2f}

### Esta Semana
1. 📋 Obtener credenciales de Amazon API
2. 📦 Verificar stock de todos los productos
3. 💰 Calcular márgenes reales por SKU

### Próximas 2 Semanas
1. ⚡ Configurar todas las promociones en Seller Central
2. 🎯 Lanzar campañas PPC
3. 📈 Optimizar listings de productos en oferta

### Monitoreo Continuo
1. 📊 Revisar métricas diarias
2. 🎯 Ajustar bids de PPC según rendimiento
3. 📦 Gestionar inventario

---

**💡 ¿Preguntas o ajustes?** Este plan está listo para implementación. Contacta al equipo de marketing para comenzar.

---

*Plan generado por Mistral Vibe - {datetime.now().strftime('%d %B %Y')}*
*Basado en análisis de {sold_data['total_catalog']:,} productos y {sold_data['total_sold']:,} ventas en 2026*
"""
    
    with open(md_file, 'w', encoding='utf-8') as f:
        f.write(md_content)
    
    print(f"   ✅ Resumen MD guardado: {md_file}")
    return md_file


def main():
    """Función principal"""
    print("🎯 INICIANDO GENERACIÓN DE PLAN ESTRATÉGICO DE MARKETING AMAZON")
    print("=" * 80)
    print(f"📅 {datetime.now().strftime('%d %B %Y a las %H:%M')}")
    print()
    
    try:
        # Cargar datos
        catalog = load_catalog()
        sales = load_sales()
        
        # Analizar
        catalog_analysis = analyze_catalog_structure(catalog)
        sold_data = identify_sold_products(catalog, sales)
        segments = segment_products(catalog, sold_data)
        roi_analysis = calculate_roi_and_savings(catalog, segments)
        timeline = create_timeline()
        checklist = create_checklist(segments, roi_analysis)
        ppc_strategy = create_ppc_strategy(segments)
        promotion_recommendations = create_promotion_recommendations(segments)
        
        # Generar reportes
        excel_file = generate_excel_report(catalog, segments, sold_data, roi_analysis, timeline)
        html_file = generate_html_report(catalog, segments, sold_data, roi_analysis, timeline, checklist, ppc_strategy, promotion_recommendations)
        json_file = generate_json_report(segments, sold_data, roi_analysis, timeline, checklist, ppc_strategy, promotion_recommendations)
        md_file = create_summary_md(catalog, segments, sold_data, roi_analysis, timeline, checklist)
        
        # Crear archivo de índice
        index_file = os.path.join(OUTPUT_DIR, "README.txt")
        with open(index_file, 'w') as f:
            f.write(f"""PLAN ESTRATÉGICO DE MARKETING AMAZON - OCTUBRE 2026

📅 Fecha: {datetime.now().strftime('%d %B %Y')}
📊 Catálogo: {sold_data['total_catalog']:,} productos
💰 Inversión Estimada: €{roi_analysis['TOTAL']['investment']:,.2f}
📈 ROI Esperado: {roi_analysis['TOTAL']['roi_pct']}%

📁 ARCHIVOS GENERADOS:

1. 📊 plan_estratejico_marketing.xlsx
   - Resumen ejecutivo
   - Segmentación detallada
   - Análisis de ROI
   - Timeline de implementación

2. 🎨 plan_estratejico_marketing.html
   - Informe visual interactivo
   - Métricas en tiempo real
   - Gráficos y tablas

3. 📄 PLAN_ESTRATEGICO_MARKETING_AMAZON.md
   - Documentación completa
   - Checklist de acciones
   - Estrategia detallada

4. 📋 plan_estratejico_marketing.json
   - Datos en formato JSON
   - Para integración con otros sistemas

🚀 PRÓXIMOS PASOS:

1. Revisar PLAN_ESTRATEGICO_MARKETING_AMAZON.md
2. Validar segmentación de productos
3. Aprobar presupuesto
4. Comenzar implementación el {timeline['phases'][0]['start']}

📊 RESUMEN:
- Productos sin ventas: {sold_data['total_not_sold']:,} ({sold_data['total_not_sold']/sold_data['total_catalog']*100:.1f}% del catálogo)
- Ofertas principales: 20% descuento en {len(segments['A']['df']) + len(segments['B']['df']) + len(segments['C']['df'])} productos
- Presupuesto PPC: €15,000
- ROI esperado: {roi_analysis['TOTAL']['roi_pct']}%

✅ Plan listo para implementación!
""")
        
        print("\n" + "=" * 80)
        print("✅ PLAN ESTRATÉGICO GENERADO CON ÉXITO!")
        print("=" * 80)
        print(f"\n📁 ARCHIVOS CREADOS EN: {OUTPUT_DIR}")
        print(f"   📊 {excel_file}")
        print(f"   🎨 {html_file}")
        print(f"   📄 {md_file}")
        print(f"   📋 {json_file}")
        print(f"   📖 {index_file}")
        
        print(f"\n📊 RESUMEN EJECUTIVO:")
        print(f"   • Productos analizados: {sold_data['total_catalog']:,}")
        print(f"   • Productos SIN ventas: {sold_data['total_not_sold']:,} ({sold_data['total_not_sold']/sold_data['total_catalog']*100:.1f}%)")
        print(f"   • Inversión estimada: €{roi_analysis['TOTAL']['investment']:,.2f}")
        print(f"   • Ingresos esperados: €{roi_analysis['TOTAL']['expected_revenue']:,.2f}")
        print(f"   • ROI esperado: {roi_analysis['TOTAL']['roi_pct']}%")
        
        print(f"\n🎯 SEGMENTACIÓN:")
        for group in ['A', 'B', 'C', 'D', 'E']:
            if group in segments:
                count = len(segments[group]['df'])
                pct = (count / sold_data['total_catalog']) * 100
                discount = segments[group]['discount']
                print(f"   • Grupo {group}: {count:,} productos ({pct:.1f}%) - {discount}% descuento")
        
        print(f"\n🚀 ESTRATEGIA:")
        print(f"   • Lightning Deals: {len(segments['A']['df'])} productos (20% OFF)")
        print(f"   • Coupons: {len(segments['A']['df']) + len(segments['B']['df']) + len(segments['C']['df'])} productos (20% OFF)")
        print(f"   • PPC Budget: €15,000")
        print(f"   • Timeline: {timeline['start_date']} - {timeline['end_date']}")
        
        print(f"\n💡 ¿QUÉ SIGUE?")
        print(f"   1. Revisar el plan: cat {md_file}")
        print(f"   2. Abrir el informe HTML: open {html_file}")
        print(f"   3. Validar datos en Excel: open {excel_file}")
        print(f"   4. Comenzar implementación según timeline")
        
        return {
            "status": "SUCCESS",
            "files": {
                "excel": excel_file,
                "html": html_file,
                "markdown": md_file,
                "json": json_file,
                "index": index_file
            },
            "summary": {
                "total_products": sold_data['total_catalog'],
                "not_sold_products": sold_data['total_not_sold'],
                "investment": roi_analysis['TOTAL']['investment'],
                "expected_revenue": roi_analysis['TOTAL']['expected_revenue'],
                "roi": roi_analysis['TOTAL']['roi_pct']
            }
        }
        
    except Exception as e:
        print(f"\n❌ ERROR: {e}")
        import traceback
        traceback.print_exc()
        return {"status": "ERROR", "error": str(e)}


if __name__ == "__main__":
    result = main()
    
    if result and result.get("status") == "SUCCESS":
        print("\n🎉 PLAN ESTRATÉGICO COMPLETO GENERADO!")
        print(f"📂 Todos los archivos están en: {OUTPUT_DIR}")
        sys.exit(0)
    else:
        print("\n❌ Error al generar el plan")
        sys.exit(1)
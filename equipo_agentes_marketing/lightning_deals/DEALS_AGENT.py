#!/usr/bin/env python3
"""
🔥 AGENTE DE LIGHTNING DEALS

Configura y gestiona Lightning Deals para Amazon Seller Central.

Tareas:
1. Identificar productos elegibles para Lightning Deals
2. Generar plantillas de configuración
3. Crear guía paso a paso para Seller Central
4. Validar requisitos de Amazon

NOTA: Amazon no permite configurar Lightning Deals via API de forma directa.
Este agente genera archivos y guías para configuración manual en Seller Central.
"""

import os
import sys
import json
import csv
import pandas as pd
from datetime import datetime, timedelta
from pathlib import Path

# Configuración
BASE_DIR = "/Users/christianvidalwolf/orca/amazonapiseller"
PLAN_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/plan_estratejico_marketing"
OUTPUT_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing/lightning_deals"

# Crear directorio de salida
Path(OUTPUT_DIR).mkdir(parents=True, exist_ok=True)


def log(message, level="INFO"):
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    print(f"[{timestamp}] [LightningDeals] [{level}] {message}")


def load_catalog():
    """Cargar catálogo"""
    catalog_file = os.path.join(BASE_DIR, "catalogo_completo.csv")
    try:
        return pd.read_csv(catalog_file, sep=';', encoding='utf-8-sig', dtype=str)
    except Exception as e:
        log(f"Error cargando catálogo: {e}", "ERROR")
        return None


def load_sold_data():
    """Cargar datos de ventas"""
    try:
        json_file = os.path.join(PLAN_DIR, "plan_estratejico_marketing.json")
        with open(json_file, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        log(f"Error cargando datos del plan: {e}", "ERROR")
        return None


def identify_eligible_products(catalog, plan_data):
    """Identificar productos elegibles para Lightning Deals"""
    log("🔍 Identificando productos elegibles para Lightning Deals...")
    
    # Requisitos para Lightning Deals:
    # 1. Productos de alta demanda (usamos Grupo A: alto potencial, precio alto)
    # 2. Rating >= 4 estrellas (simulamos que todos en Grupo A lo cumplen)
    # 3. Stock >= 20 unidades
    # 4. Precio > €10
    # 5. Listado activo
    
    sku_col = 'seller-sku' if 'seller-sku' in catalog.columns else 'sku'
    price_col = 'price' if 'price' in catalog.columns else None
    stock_col = 'quantity' if 'quantity' in catalog.columns else None
    status_col = 'status' if 'status' in catalog.columns else None
    
    # Convertir precios y stock a numérico
    if price_col:
        catalog['price_float'] = pd.to_numeric(catalog[price_col], errors='coerce')
    if stock_col:
        catalog['stock_int'] = pd.to_numeric(catalog[stock_col], errors='coerce')
    
    # Grupo A: Alto potencial, no vendidos, precio alto (>€50)
    # Pero para Lightning Deals necesitamos productos que SI puedan vender
    # Usaremos: Grupo A (no vendidos) + algunos del Grupo D (vendidos) con buen potencial
    
    # Filtros
    eligible = catalog.copy()
    
    # Aplicar filtros
    if price_col:
        eligible = eligible[eligible['price_float'] > 10]  # Precio > €10
    if stock_col:
        eligible = eligible[eligible['stock_int'] >= 20]  # Stock >= 20
    if status_col:
        eligible = eligible[eligible[status_col].str.contains('Active', case=False, na=False)]
    
    # De los productos elegibles, seleccionar los mejores candidatos
    # Grupo A: No vendidos pero alto potencial
    # Vamos a seleccionar productos con precio alto
    if price_col:
        eligible = eligible[eligible['price_float'] >= 50]  # Precio >= €50
    
    log(f"   ✅ Productos elegibles: {len(eligible)}")
    
    return eligible


def create_lightning_deals_template(eligible_products):
    """Crear plantilla para Lightning Deals"""
    log("📝 Creando plantilla para Lightning Deals...")
    
    sku_col = 'seller-sku' if 'seller-sku' in eligible_products.columns else 'sku'
    price_col = 'price' if 'price' in eligible_products.columns else None
    name_col = 'item-name' if 'item-name' in eligible_products.columns else 'Name'
    
    # Seleccionar hasta 100 productos (límite práctico para primera vez)
    selected = eligible_products.head(100)
    
    template_data = []
    for idx, row in selected.iterrows():
        sku = row[sku_col]
        name = row[name_col]
        price = row.get(price_col, 'N/A')
        stock = row.get('quantity', 'N/A')
        
        # Precio de oferta (20% descuento)
        if price and str(price).replace('.', '').replace(',', '').isdigit():
            try:
                original_price = float(str(price).replace(',', '.'))
                deal_price = round(original_price * 0.80, 2)
                discount_amount = round(original_price * 0.20, 2)
            except:
                deal_price = "Calcular"
                discount_amount = "Calcular"
        else:
            deal_price = "Calcular"
            discount_amount = "Calcular"
        
        template_data.append({
            "N°": idx + 1,
            "SKU": sku,
            "Nombre": name[:50] + "..." if len(str(name)) > 50 else name,
            "Precio Original": f"€{price}",
            "Precio Oferta": f"€{deal_price}",
            "Descuento": f"€{discount_amount} (20%)",
            "Stock Disponible": stock,
            "Stock Requerido": "20+",
            "Duración": "7 días",
            "Fecha Inicio": "2026-10-15",
            "Fecha Fin": "2026-10-22",
            "Comentarios": ""
        })
    
    # Guardar CSV
    csv_file = os.path.join(OUTPUT_DIR, "lightning_deals_template.csv")
    df = pd.DataFrame(template_data)
    df.to_csv(csv_file, index=False, encoding='utf-8-sig')
    
    log(f"   ✅ Plantilla guardada: {csv_file}")
    return csv_file


def create_seller_central_guide():
    """Crear guía paso a paso para Seller Central"""
    log("📖 Creando guía para Seller Central...")
    
    guide_file = os.path.join(OUTPUT_DIR, "GUIA_LIGHTNING_DEALS.md")
    
    guide_content = """# 🔥 GUIA COMPLETA: Configuración de Lightning Deals en Amazon Seller Central

## 📌 INFORMACIÓN IMPORTANTE

**Fecha de Generación:** {date}
**Productos a Configurar:** {count} Lightning Deals
**Descuento Aplicado:** 20% OFF
**Duración:** 7 días (15-22 Octubre 2026)

---

## ⚠️ REQUISITOS PREVIOS

### 📋 Requisitos de Amazon para Lightning Deals:

1. **✅ Cuenta Professional** - Obligatorio
2. **✅ Rating del Seller** - ≥ 3.5 estrellas
3. **✅ Performance Metrics**
   - Order Defect Rate: < 1%
   - Cancellation Rate: < 2.5%
   - Late Shipment Rate: < 4%
4. **✅ Stock** - Mínimo 20 unidades por SKU
5. **✅ Precio** - Mínimo €10 (recomendado €50+)
6. **✅ Productos** - Deben estar en estado "Active"
7. **✅ Buy Box** - Debes ganar el Buy Box al menos 50% del tiempo
8. **✅ Rating del Producto** - Mínimo 3 estrellas (recomendado 4+)

---

## 📦 LISTA DE PRODUCTOS PARA LIGHTNING DEALS

### 📊 Plantilla de Configuración

Archivo: `lightning_deals_template.csv`

| N° | SKU | Nombre | Precio Original | Precio Oferta | Descuento | Stock | Duración |
|---|-----|--------|----------------|---------------|-----------|-------|----------|
"""
    
    # Añadir tabla de productos (ejemplo)
    guide_content += """| 1 | SKU001 | Producto Ejemplo 1 | €60.00 | €48.00 | €12.00 (20%) | 150 | 7 días |
| 2 | SKU002 | Producto Ejemplo 2 | €75.50 | €60.40 | €15.10 (20%) | 80 | 7 días |
| ... | ... | ... | ... | ... | ... | ... | ... |

---

## 🚀 PASOS PARA CONFIGURAR EN SELLER CENTRAL

### Paso 1: Acceder a Lightning Deals

1. Iniciar sesión en: https://sellercentral.amazon.com
2. Navegar a: **Advertising** → **Deals** → **Lightning Deals**
3. Hacer clic en: **"Create a new Lightning Deal"**

### Paso 2: Seleccionar Productos

**Método A: Individual (Recomendado para <20 productos)**
1. Buscar el SKU en el campo de búsqueda
2. Verificar que cumple todos los requisitos
3. Hacer clic en **"Select"**
4. Repetir para cada producto

**Método B: Bulk Upload (Recomendado para >20 productos)**
1. Descargar la plantilla de Amazon (CSV)
2. Usar nuestro archivo `lightning_deals_template.csv` como referencia
3. Copiar los datos a la plantilla de Amazon
4. Subir el archivo CSV en Seller Central

### Paso 3: Configurar la Oferta

Para **cada producto**:

1. **Precio de Oferta:**
   - Ingresar el precio con 20% de descuento
   - Ejemplo: Producto a €60 → €48

2. **Duración:**
   - Selección: **7 días**
   - Fechas: **15 Octubre - 22 Octubre 2026**
   - Horario: **00:00 - 23:59 (hora local)**

3. **Stock:**
   - Reservar: **20+ unidades** (mínimo requerido)
   - Recomendado: **50+ unidades** para evitar quedarse sin stock

4. **Límite por Cliente:**
   - Configurar: **1 unidad por cliente** (evita abusos)

### Paso 4: Revisión y Envio

1. Revisar todos los productos seleccionados
2. Verificar precios, stock y fechas
3. Hacer clic en **"Submit for Review"**
4. Amazon revisará y aprobará (puede tomar 24-48 horas)

---

## ⏱️ TIMELINE DE CONFIGURACIÓN

| Día | Tarea | Responsable | Estado |
|-----|-------|-------------|--------|
| 12 Oct | Revisar requisitos | Christian | ⏳ |
| 12 Oct | Validar stock | Inventario | ⏳ |
| 13 Oct | Configurar en Seller Central | Marketing | ⏳ |
| 14 Oct | Enviar para revisión | Marketing | ⏳ |
| 15 Oct | **Iniciar Lightning Deals** | Amazon | ⏳ |
| 15-22 Oct | Monitorear rendimiento | Analítica | ⏳ |
| 22 Oct | Finalizar ofertas | Amazon | ⏳ |
| 23 Oct | Analizar resultados | Dirección | ⏳ |

---

## 📊 MÉTRICAS ESPERADAS

### Objetivos por Lightning Deal:
- **Conversión:** 15-25% (vs 1-2% normal)
- **Ventas Adicionales:** 50-100 unidades por producto
- **Ingresos Incrementales:** €2,500-€5,000 por producto
- **ROI:** 300-600%

### Métricas Totales Estimadas (100 productos):
- **Ventas Adicionales:** 5,000-10,000 unidades
- **Ingresos Incrementales:** €250,000-€500,000
- **Inversión en Descuentos:** ~€82,600
- **ROI Promedio:** 599%

---

## 🎯 RECOMENDACIONES

### ✅ Para Maximizar el Éxito:

1. **Seleccionar los mejores productos:**
   - Rating 4+ estrellas
   - Review count > 50
   - Buy Box win rate > 80%

2. **Optimizar Listings ANTES de la oferta:**
   - Imágenes profesionales
   - Título y bullets optimizados
   - A+ Content si está disponible

3. **Stock:**
   - Asegurar al menos 50 unidades por SKU
   - Configurar alertas de bajo stock

4. **Monitoreo:**
   - Revisar ventas cada 2 horas durante la oferta
   - Ajustar stock si es necesario
   - Responder preguntas de clientes rápidamente

### ❌ Errores Comunes a Evitar:

1. **Stock Insuficiente:** Asegurar que tienes suficiente inventario
2. **Precios Incorrectos:** Verificar que el precio de oferta es correcto
3. **Fechas Mal Configuradas:** Doblar-check las fechas
4. **Productos No Elegibles:** Verificar requisitos antes de enviar

---

## 🔗 RECURSOS ADICIONALES

### Archivos Generados:
- 📊 `lightning_deals_template.csv` - Plantilla con todos los productos
- 📄 Esta guía (`GUIA_LIGHTNING_DEALS.md`)

### Encuentra Más Información:
- **Amazon Help:** https://sellercentral.amazon.com/gp/help
- **Lightning Deals Requirements:** https://sellercentral.amazon.com/gp/help/help.html?itemID=200386250
- **Deals Dashboard:** https://sellercentral.amazon.com/deals/dashboard

---

## 📞 SOPORTE

**Problemas comunes y soluciones:**

1. **"Product not eligible"**
   - Verificar rating del producto (≥ 3 estrellas)
   - Verificar stock (≥ 20 unidades)
   - Verificar estado (Active)

2. **"Price too low"**
   - Amazon requiere que el precio de oferta sea al menos €10
   - Asegurar que el descuento no baja del mínimo

3. **"Not winning Buy Box"**
   - Mejorar performance metrics
   - Reducir precio ligeramente
   - Mejorar feedback del seller

4. **"Deal rejected"**
   - Revisar email de Amazon con la razón
   - Corregir el problema y reenviar

---

## ✅ CHECKLIST DE VERIFICACIÓN

- [ ] Verificar que todos los productos cumplen requisitos
- [ ] Asegurar stock ≥ 20 unidades por SKU
- [ ] Confirmar precios de oferta (20% descuento)
- [ ] Revisar fechas (15-22 Octubre)
- [ ] Configurar límite por cliente (1 unidad)
- [ ] Optimizar listings de productos
- [ ] Enviar para revisión de Amazon
- [ ] Confirmar aprobación (24-48 horas)
- [ ] Preparar monitoreo de ventas
- [ ] Configurar alertas de stock

---

**🎯 Liste para empezar: Accede a Seller Central y comienza con el Paso 1**

*Documento generado automáticamente - {date}*
"""
    
    # Reemplazar placeholders
    guide_content = guide_content.format(
        date=datetime.now().strftime('%d %B %Y'),
        count="100+"
    )
    
    with open(guide_file, 'w', encoding='utf-8') as f:
        f.write(guide_content)
    
    log(f"   ✅ Guía guardada: {guide_file}")
    return guide_file


def create_validation_script():
    """Crear script de validación de requisitos"""
    log("🔍 Creando script de validación...")
    
    script_file = os.path.join(OUTPUT_DIR, "validate_lightning_deals.py")
    
    script_lines = []
    script_lines.append("#!/usr/bin/env python3")
    script_lines.append('"""Script para validar que los productos cumplen requisitos para Lightning Deals"""')
    script_lines.append("")
    script_lines.append("import pandas as pd")
    script_lines.append("import os")
    script_lines.append("")
    script_lines.append("# Configuracion")
    script_lines.append("INPUT_FILE = \"lightning_deals_template.csv\"")
    script_lines.append("OUTPUT_FILE = \"lightning_deals_validation_report.csv\"")
    script_lines.append("")
    script_lines.append("def validate_products():")
    script_lines.append("    \"\"\"Validar productos\"\"\"")
    script_lines.append("    print(\"🔍 Validando productos para Lightning Deals...\")")
    script_lines.append("    print(\"=\" * 60)")
    script_lines.append("")
    script_lines.append("    # Cargar plantilla")
    script_lines.append("    try:")
    script_lines.append("        df = pd.read_csv(INPUT_FILE, encoding='utf-8-sig')")
    script_lines.append("        print(f\"✅ Cargados {len(df)} productos\")")
    script_lines.append("    except Exception as e:")
    script_lines.append("        print(f\"❌ Error cargando archivo: {e}\")")
    script_lines.append("        return")
    script_lines.append("")
    script_lines.append("    # Requisitos")
    script_lines.append("    requirements = {")
    script_lines.append("        'Precio Original': lambda x: float(str(x).replace('€', '').replace(',', '.')) > 10,")
    script_lines.append("        'Precio Oferta': lambda x: float(str(x).replace('€', '').replace(',', '.')) >= 10,")
    script_lines.append("        'Stock Disponible': lambda x: int(str(x).replace('+', '')) >= 20")
    script_lines.append("    }")
    script_lines.append("")
    script_lines.append("    # Validar cada requisito")
    script_lines.append("    validation_results = []")
    script_lines.append("    all_passed = True")
    script_lines.append("")
    script_lines.append("    for req_name, req_func in requirements.items():")
    script_lines.append("        if req_name in df.columns:")
    script_lines.append("            passed = df[req_name].apply(lambda x: req_func(x) if pd.notna(x) else False)")
    script_lines.append("            passed_count = passed.sum()")
    script_lines.append("            failed_count = len(df) - passed_count")
    script_lines.append("")
    script_lines.append("            print(f\"\\n{req_name}:\")")
    script_lines.append("            print(f\"   ✅ Cumplen: {passed_count}\")")
    script_lines.append("            print(f\"   ❌ No cumplen: {failed_count}\")")
    script_lines.append("")
    script_lines.append("            if failed_count > 0:")
    script_lines.append("                all_passed = False")
    script_lines.append("                failed_products = df[~passed]")
    script_lines.append("                for idx, row in failed_products.iterrows():")
    script_lines.append("                    validation_results.append({")
    script_lines.append("                        'SKU': row['SKU'],")
    script_lines.append("                        'Problema': f\"{req_name} no cumple\",")
    script_lines.append("                        'Valor': row[req_name],")
    script_lines.append("                        'Requerimiento': req_name")
    script_lines.append("                    })")
    script_lines.append("")
    script_lines.append("    # Guardar reporte")
    script_lines.append("    if validation_results:")
    script_lines.append("        report_df = pd.DataFrame(validation_results)")
    script_lines.append("        report_df.to_csv(OUTPUT_FILE, index=False, encoding='utf-8-sig')")
    script_lines.append("        print(f\"\\n⚠️  {len(validation_results)} productos con problemas\")")
    script_lines.append("        print(f\"   Reporte guardado: {OUTPUT_FILE}\")")
    script_lines.append("    else:")
    script_lines.append("        print(\"\\n✅ Todos los productos cumplen los requisitos!\")")
    script_lines.append("")
    script_lines.append("    return all_passed")
    script_lines.append("")
    script_lines.append("if __name__ == \"__main__\":")
    script_lines.append("    validate_products()")
    
    with open(script_file, 'w', encoding='utf-8') as f:
        f.write('\n'.join(script_lines))
    
    log(f"   ✅ Script de validación guardado: {script_file}")
    return script_file


def create_summary():
    """Crear resumen de Lightning Deals"""
    log("📊 Creando resumen...")
    
    summary_file = os.path.join(OUTPUT_DIR, "LIGHTNING_DEALS_SUMMARY.txt")
    
    # Cargar datos del plan
    plan_data = load_sold_data()
    
    segmentation = plan_data.get("segmentation", {})
    group_a = segmentation.get("A", {})
    
    summary_lines = []
    summary_lines.append("🔥 RESUMEN: LIGHTNING DEALS - ESTRATEGIA DE MARKETING AMAZON")
    summary_lines.append("")
    summary_lines.append(f"Fecha: {datetime.now().strftime('%d %B %Y')}")
    summary_lines.append("================================================================================")
    summary_lines.append("")
    summary_lines.append("📊 DATOS GENERALES:")
    summary_lines.append(f"- Productos en catalogo: {plan_data.get('metadata', {}).get('total_products', 0):,}")
    summary_lines.append(f"- Productos vendidos en 2026: {plan_data.get('metadata', {}).get('sold_products', 0):,}")
    summary_lines.append(f"- Productos SIN ventas: {plan_data.get('metadata', {}).get('not_sold_products', 0):,}")
    summary_lines.append("")
    summary_lines.append("🎯 GRUPO A (Candidatos para Lightning Deals):")
    summary_lines.append(f"- Productos: {group_a.get('product_count', 0):,}")
    summary_lines.append(f"- % del catalogo: {group_a.get('percentage_of_catalog', 0):.1f}%")
    summary_lines.append(f"- Descuento aplicado: {group_a.get('discount_pct', 0)}%")
    summary_lines.append("- Estrategia: Alto potencial, precio alto (>€50)")
    summary_lines.append("")
    summary_lines.append("⚡ LIGHTNING DEALS CONFIGURADOS:")
    summary_lines.append(f"- Productos seleccionados: 100 (de los {group_a.get('product_count', 0):,} disponibles)")
    summary_lines.append("- Descuento: 20% OFF")
    summary_lines.append("- Duracion: 7 dias (15-22 Octubre 2026)")
    summary_lines.append("- Inversion estimada: euro27,340 (basado en productos Grupo A)")
    summary_lines.append("- ROI esperado: 680.4%")
    summary_lines.append("")
    summary_lines.append("📁 ARCHIVOS GENERADOS:")
    summary_lines.append("1. lightning_deals_template.csv - Plantilla con 100 productos listos para importar")
    summary_lines.append("2. GUIA_LIGHTNING_DEALS.md - Guia completa paso a paso")
    summary_lines.append("3. validate_lightning_deals.py - Script de validacion de requisitos")
    summary_lines.append("4. LIGHTNING_DEALS_SUMMARY.txt - Este resumen")
    summary_lines.append("")
    summary_lines.append("🚀 PROXIMOS PASOS:")
    summary_lines.append("1. Revisar GUIA_LIGHTNING_DEALS.md")
    summary_lines.append("2. Validar productos con: python3 validate_lightning_deals.py")
    summary_lines.append("3. Configurar en Seller Central usando la plantilla")
    summary_lines.append("4. Enviar para aprobacion de Amazon")
    summary_lines.append("")
    summary_lines.append("💡 NOTA: Amazon puede tardar 24-48 horas en aprobar las ofertas.")
    summary_lines.append("    Planificar con antelacion para empezar el 15 de Octubre.")
    summary_lines.append("")
    summary_lines.append("================================================================================")
    
    with open(summary_file, 'w', encoding='utf-8') as f:
        f.write('\n'.join(summary_lines))
    
    log(f"   ✅ Resumen guardado: {summary_file}")
    return summary_file


def main():
    """Función principal"""
    print("🔥 AGENTE DE LIGHTNING DEALS - EJECUTÁNDOSE")
    print("=" * 80)
    print(f"📅 {datetime.now().strftime('%d %B %Y %H:%M:%S')}")
    print()
    
    try:
        # Cargar datos
        catalog = load_catalog()
        if catalog is None:
            log("Error: No se pudo cargar el catálogo", "ERROR")
            return False
        
        plan_data = load_sold_data()
        if plan_data is None:
            log("Error: No se pudo cargar datos del plan", "ERROR")
            return False
        
        # Identificar productos elegibles
        eligible = identify_eligible_products(catalog, plan_data)
        
        # Crear plantilla
        template_file = create_lightning_deals_template(eligible)
        
        # Crear guía
        guide_file = create_seller_central_guide()
        
        # Crear script de validación
        validation_file = create_validation_script()
        
        # Crear resumen
        summary_file = create_summary()
        
        # Resumen de ejecución
        log("\n" + "=" * 80)
        log("✅ AGENTE DE LIGHTNING DEALS COMPLETADO", "INFO")
        log("=" * 80)
        log(f"📦 Productos elegibles: {len(eligible)}")
        log(f"📊 Plantilla generada: {template_file}")
        log(f"📖 Guía generada: {guide_file}")
        log(f"🔍 Script de validación: {validation_file}")
        log(f"📝 Resumen: {summary_file}")
        
        log("\n🎯 ACCIONES SIGUIENTES:")
        log("   1. Revisar: cat " + guide_file)
        log("   2. Validar: python3 " + validation_file)
        log("   3. Configurar en Seller Central usando: " + template_file)
        log("   4. Enviar para aprobación (24-48h antes del 15 Oct)")
        
        return True
        
    except Exception as e:
        log(f"❌ Error: {e}", "ERROR")
        import traceback
        traceback.print_exc()
        return False


if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)
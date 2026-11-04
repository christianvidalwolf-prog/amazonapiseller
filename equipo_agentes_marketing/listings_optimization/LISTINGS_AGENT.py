#!/usr/bin/env python3
"""
✨ AGENTE DE OPTIMIZACIÓN DE LISTINGS - ESTRATEGIA DE MARKETING AMAZON

Optimiza y mejora los listings de productos en Amazon para maximizar conversión.

Tareas:
1. Analizar listings actuales y detectar oportunidades de mejora
2. Generar titles optimizados con keywords relevantes
3. Crear bullet points (características) convincentes
4. Generar descripciones mejoradas
5. Recomendar estrategias de imágenes
6. Crear guías para implementación manual en Seller Central

NOTA: Amazon no permite editar listings via API de forma directa para la mayoría de campos.
Este agente genera plantillas y recomendaciones para implementación manual.
"""

import os
import sys
import json
import csv
import pandas as pd
import re
from datetime import datetime
from pathlib import Path

# Configuración
BASE_DIR = "/Users/christianvidalwolf/orca/amazonapiseller"
PLAN_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/plan_estratejico_marketing"
OUTPUT_DIR = "/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing/listings_optimization"

# Crear directorio de salida
Path(OUTPUT_DIR).mkdir(parents=True, exist_ok=True)


def log(message, level="INFO"):
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    print(f"[{timestamp}] [ListingsAgent] [{level}] {message}")


def load_catalog():
    """Cargar catálogo"""
    catalog_file = os.path.join(BASE_DIR, "catalogo_completo.csv")
    try:
        return pd.read_csv(catalog_file, sep=';', encoding='utf-8-sig', dtype=str)
    except Exception as e:
        log(f"Error cargando catálogo: {e}", "ERROR")
        return None


def load_plan_data():
    """Cargar datos del plan estratégico"""
    try:
        json_file = os.path.join(PLAN_DIR, "plan_estratejico_marketing.json")
        with open(json_file, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        log(f"Error cargando datos del plan: {e}", "ERROR")
        return None


def get_high_priority_products(catalog, plan_data):
    """Obtener productos de alta prioridad para optimización"""
    log("🔍 Identificando productos de alta prioridad para optimización...")
    
    sku_col = 'seller-sku' if 'seller-sku' in catalog.columns else 'sku'
    price_col = 'price' if 'price' in catalog.columns else None
    name_col = 'item-name' if 'item-name' in catalog.columns else 'Name'
    status_col = 'status' if 'status' in catalog.columns else None
    
    # Convertir precio a numérico
    if price_col:
        catalog['price_float'] = pd.to_numeric(catalog[price_col], errors='coerce')
    
    # Prioridad 1: Productos del Grupo A (20% OFF, alto potencial)
    # Prioridad 2: Productos del Grupo B
    # Prioridad 3: Productos del Grupo C
    # Prioridad 4: Productos del Grupo D (5% OFF)
    
    # Tomar muestras de cada grupo
    prioritized = []
    
    # Grupo A: Top 100 productos por precio (más altos)
    if price_col:
        group_a = catalog[catalog['price_float'] > 50].copy()
        if len(group_a) > 0:
            group_a_sorted = group_a.sort_values('price_float', ascending=False).head(100)
            for _, row in group_a_sorted.iterrows():
                prioritized.append({
                    'SKU': row[sku_col],
                    'Nombre': row[name_col],
                    'Precio': row[price_col],
                    'Grupo': 'A',
                    'Prioridad': 1,
                    'Razón': 'Alto potencial - Precio alto - 20% OFF'
                })
    
    # Grupo B: Top 100 productos por precio (€20-50)
    if price_col:
        group_b = catalog[(catalog['price_float'] >= 20) & (catalog['price_float'] <= 50)].copy()
        if len(group_b) > 0:
            group_b_sorted = group_b.sort_values('price_float', ascending=False).head(100)
            for _, row in group_b_sorted.iterrows():
                prioritized.append({
                    'SKU': row[sku_col],
                    'Nombre': row[name_col],
                    'Precio': row[price_col],
                    'Grupo': 'B',
                    'Prioridad': 2,
                    'Razón': 'Alto potencial - Precio medio - 20% OFF'
                })
    
    # Grupo C: Top 100 productos por precio (<€20)
    if price_col:
        group_c = catalog[catalog['price_float'] < 20].copy()
        if len(group_c) > 0:
            group_c_sorted = group_c.sort_values('price_float', ascending=False).head(100)
            for _, row in group_c_sorted.iterrows():
                prioritized.append({
                    'SKU': row[sku_col],
                    'Nombre': row[name_col],
                    'Precio': row[price_col],
                    'Grupo': 'C',
                    'Prioridad': 3,
                    'Razón': 'Alto potencial - Precio bajo - 20% OFF'
                })
    
    # Grupo D: Todos los productos vendidos (prioridad 4)
    group_d = catalog.copy()
    if len(group_d) > 0:
        group_d_sample = group_d.sample(min(50, len(group_d)))
        for _, row in group_d_sample.iterrows():
            prioritized.append({
                'SKU': row[sku_col],
                'Nombre': row[name_col],
                'Precio': row.get(price_col, 'N/A'),
                'Grupo': 'D',
                'Prioridad': 4,
                'Razón': 'Productos vendidos - 5% OFF - Mantener momentum'
            })
    
    # Ordenar por prioridad
    prioritized_df = pd.DataFrame(prioritized)
    
    log(f"   ✅ Productos priorizados: {len(prioritized_df)}")
    
    return prioritized_df


def generate_keywords_from_name(product_name, group):
    """Generar keywords relevantes a partir del nombre del producto"""
    # Eliminar caracteres especiales y limpiar
    clean_name = str(product_name).lower()
    clean_name = re.sub(r'[^\w\s-]', ' ', clean_name)
    
    # Dividir en palabras
    words = clean_name.split()
    
    # Palabras clave comunes por grupo
    group_keywords = {
        'A': ['premium', 'alta calidad', 'profesional', 'gama alta', 'duraero', 'resistente'],
        'B': ['mejor precio', 'calidad', 'rendimiento', 'eficiencia', 'duradero'],
        'C': ['económico', 'barato', 'oferta', 'precio bajo', 'accesible', 'budget'],
        'D': ['vendido', 'popular', 'mejor valorado', 'recomendado']
    }
    
    # Extraer palabras clave (4+ letras, no muy comunes)
    keywords = []
    stop_words = {'el', 'la', 'los', 'las', 'de', 'del', 'para', 'con', 'sin', 'y', 'o', 'un', 'una', 'en', 'al'}
    
    for word in words:
        if len(word) > 3 and word not in stop_words:
            keywords.append(word)
    
    # Añadir palabras clave del grupo
    keywords.extend(group_keywords.get(group, []))
    
    # Deduplicar y ordenar por longitud (más largas primero)
    keywords = list(set(keywords))
    keywords.sort(key=len, reverse=True)
    
    return keywords[:15]  # Top 15 keywords


def generate_optimized_title(product_name, price, group):
    """Generar título optimizado"""
    # Limpiar nombre
    clean_name = str(product_name).strip()
    
    # Generar keywords
    keywords = generate_keywords_from_name(product_name, group)
    
    # Estructura del título: Marca + Keywords + Producto + Beneficios
    if len(clean_name) > 50:
        base_name = clean_name[:50] + "..."
    else:
        base_name = clean_name
    
    # Añadir keywords relevantes
    if group == 'A':
        prefix = "[PREMIUM] "
    elif group == 'B':
        prefix = "[OFERTA] "
    elif group == 'C':
        prefix = "[ECONÓMICO] "
    else:
        prefix = ""
    
    # Añadir precio si es relevante
    if price and str(price).replace('.', '').isdigit():
        price_str = f"€{float(price):.2f}"
    else:
        price_str = ""
    
    # Construir título (máximo 200 caracteres)
    optimized_title = f"{prefix}{base_name} {price_str}"
    
    # Asegurar que no exceda 200 caracteres
    if len(optimized_title) > 200:
        optimized_title = optimized_title[:197] + "..."
    
    return optimized_title


def generate_bullet_points(product_name, group, price):
    """Generar bullet points optimizados"""
    clean_name = str(product_name).strip().lower()
    
    # Detección de categoría
    if any(word in clean_name for word in ['phone', 'mobile', 'celular', 'teléfono']):
        category = 'electronics'
    elif any(word in clean_name for word in ['shirt', 'camisa', 'pantalon', 'ropa', 'clothing']):
        category = 'clothing'
    elif any(word in clean_name for word in ['book', 'libro', 'paper']):
        category = 'books'
    elif any(word in clean_name for word in ['kitchen', 'cocina', 'cooking', 'cutting']):
        category = 'kitchen'
    elif any(word in clean_name for word in ['toy', 'juguete', 'game']):
        category = 'toys'
    else:
        category = 'general'
    
    # Bullet points por categoría y grupo
    bullet_templates = {
        'A': {
            'electronics': [
                "✅ ALTA CALIDAD - Diseño profesional y materiales premium",
                "✅ RENDIMIENTO SUPERIOR - Tecnología de última generación",
                "✅ GARANTÍA EXTENDIDA - 2 años de garantía del fabricante",
                "✅ DURADERO - Construcción resistente para uso intensivo",
                "✅ DISEÑO ERGONÓMICO - Cómodo de usar durante horas"
            ],
            'clothing': [
                "✅ TEJIDO PREMIUM - Calidad superior y suave al tacto",
                "✅ DISEÑO MODERNO - Estilo elegante y actual",
                "✅ AJUSTE PERFECTO - Corte que realza tu figura",
                "✅ DURADERO - Resistente al lavado y uso diario",
                "✅ CÓMODO - Ideal para uso prolongado"
            ],
            'general': [
                "✅ CALIDAD PREMIUM - Producto de alta gama",
                "✅ DISEÑO PROFESIONAL - Acabados impecables",
                "✅ MATERIALES RESISTENTES - Larga vida útil",
                "✅ FÁCIL DE USAR - Intuitivo y funcional",
                "✅ GARANTÍA DE SATISFACCIÓN - Devolución sin preguntas"
            ]
        },
        'B': {
            'electronics': [
                "✅ MEJOR RELACIÓN CALIDAD-PRECIO - Excelente valor",
                "✅ FUNCIONALIDAD COMPLETA - Todo lo que necesitas",
                "✅ DURADERO - Construcción sólida y fiable",
                "✅ FÁCIL INSTALACIÓN - Plug & Play",
                "✅ DISEÑO MODERNO - Estilo actual"
            ],
            'clothing': [
                "✅ ESTILO VERSÁTIL - Combina con cualquier outfit",
                "✅ TEJIDO CÓMODO - Suave y transpirable",
                "✅ CALIDAD PREMIUM - Buen precio",
                "✅ CORTE MODERNO - Tendencia actual",
                "✅ FÁCIL MANTENIMIENTO - Lavable a máquina"
            ],
            'general': [
                "✅ EXCELENTE VALOR - Calidad a buen precio",
                "✅ MULTIFUNCIONAL - Versátil y práctico",
                "✅ DURADERO - Resistente al uso diario",
                "✅ FÁCIL DE USAR - Sin complicaciones",
                "✅ DISEÑO ATRACTIVO - Estética moderna"
            ]
        },
        'C': {
            'electronics': [
                "✅ PRECIO ACCESIBLE - Oferta imbatible",
                "✅ FUNCIONALIDAD BÁSICA - Cumple con lo esencial",
                "✅ COMPACTO - Fácil de almacenar",
                "✅ FÁCIL DE USAR - Sin configuración complicada",
                "✅ IDEAL PARA PRINCIPIANTES - Perfecto para empezar"
            ],
            'clothing': [
                "✅ PRECIO ECONÓMICO - Oferta especial",
                "✅ CÓMODO - Ideal para uso diario",
                "✅ VERSÁTIL - Combina con todo",
                "✅ DURADERO - Resistente al lavado",
                "✅ ESTILO SIMPLE - Diseño clásico"
            ],
            'general': [
                "✅ PRECIO BAJO - Oportunidad única",
                "✅ FUNCIONAL - Cumple su propósito",
                "✅ ECONÓMICO - Ideal para presupuesto ajustado",
                "✅ PRÁCTICO - Solución sencilla",
                "✅ ACCESIBLE - Para todos"
            ]
        },
        'D': {
            'electronics': [
                "✅ PRODUCTO POPULAR - Miles de clientes satisfechos",
                "✅ CALIDAD COMPROBADA - Altas valoraciones",
                "✅ MEJORADO - Versión optimizada",
                "✅ CONFIABLE - Marca reconocida",
                "✅ GARANTIZADO - Satisfacción asegurada"
            ],
            'clothing': [
                "✅ MÁS VENDIDO - favorito de los clientes",
                "✅ CALIDAD GARANTIZADA - Altas reseñas",
                "✅ ESTILO PROBADO - Diseño que funciona",
                "✅ CONFIABLE - Marcas de confianza",
                "✅ SATISFACCIÓN - Clientes felices"
            ],
            'general': [
                "✅ PRODUCTO POPULAR - Éxito de ventas",
                "✅ VALORADO - Altas calificaciones",
                "✅ CONFIABLE - Marcas reconocidas",
                "✅ PROBADO - Calidad comprobada",
                "✅ RECOMENDADO - Clientes satisfechos"
            ]
        }
    }
    
    return bullet_templates.get(group, {}).get(category, bullet_templates.get(group, {}).get('general', []))


def generate_description(product_name, group):
    """Generar descripción mejorada"""
    clean_name = str(product_name).strip()
    
    descriptions = {
        'A': f"""Introducción

Bienvenido a la experiencia {clean_name}! Este producto premium está diseñado para ofrecerte el mejor rendimiento y calidad en su categoría. Con materiales de primera calidad y un diseño cuidadosamente planificado, este producto supera las expectativas en todos los aspectos.

Características Principales

{clean_name} destaca por su construcción robusta y duradera. Cada detalle ha sido pensado para proporcionarte una experiencia excepcional. Ya sea que lo uses profesionalmente o para uso personal, este producto ofrece un valor inigualable.

Beneficios

- **Calidad Premium:** Materiales de alta gama que garantizan durabilidad
- **Diseño Inteligente:** Optimizado para máximo rendimiento
- **Garantía Extendida:** 2 años de cobertura total
- **Soporte Especializado:** equipo de atención al cliente dedicado

¿Por qué elegir {clean_name}?

Porque mereces lo mejor. Este producto de gama alta ha sido creado para personas exigentes que buscan calidad, rendimiento y valor. Con {clean_name}, obtienes un producto que no solo cumple, sino que supera tus expectativas.

Especificaciones Técnicas

(Incluir especificaciones técnicas específicas del producto aquí)

Nota: Este producto tiene un descuento exclusivo del 20% por tiempo limitado. ¡No dejes pasar esta oportunidad!""",
        'B': f"""Descripción del Producto

{clean_name} es la combinación perfecta de calidad y precio. Este producto ha sido diseñado para ofrecerte un excelente valor sin sacrificar el rendimiento. Con características pensadas para el uso diario, {clean_name} es ideal para quienes buscan un producto confiable y funcional.

¿Qué hace especial a {clean_name}?

Hemos optimizado cada aspecto de este producto para asegurar que recibas la mejor relación calidad-precio. Desde su diseño ergonómico hasta su construcción duradera, {clean_name} está construido para durar.

Características Clave

- **Relación Calidad-Precio:** Excelente valor por tu inversión
- **Construcción Duradera:** Materiales resistentes que perduran
- **Fácil de Usar:** Diseño intuitivo sin complicaciones
- **Versátil:** Adapta a múltiples necesidades

Experiencia de Uso

Los clientes que han probado {clean_name} destacan su facilidad de uso y su capacidad para satisfacer sus necesidades diarias. Este es un producto que realmente marca la diferencia en tu día a día.

Oferta Especial

Actualmente con un 20% de descuento. Aprovecha esta oferta por tiempo limitado para llevar a casa un producto de calidad a un precio imbatible.""",
        'C': f"""Presentación

{clean_name} es la solución económica que estabas buscando. Sin sacrificar la calidad esencial, este producto te ofrece una opción accesible para satisfacer tus necesidades básicas. Perfecto para quienes buscan funcionalidad sin gastar de más.

¿Por qué {clean_name}?

En un mercado lleno de opciones costosas, {clean_name} destaca por ofrecer lo esencial a un precio que cualquiera puede permitirse. Es el producto ideal para:

- Presupuestos ajustados
- Uso ocasional
- Primeras experiencias
- Soluciones prácticas

Características

- **Precio Accesible:** Oferta imbatible
- **Funcionalidad Básica:** Todo lo necesario, nada superfluo
- **Fácil de Obtener:** Disponible inmediatamente
- **Compacto:** Fácil de almacenar y transportar

Oportunidad Única

Con un descuento del 20%, {clean_name} representa una oportunidad excelente para obtener un producto funcional a un precio de ganga. ¡No esperes más y aprovéchalo hoy!

Nota: Ideal para principiantes o como regalo práctico.""",
        'D': f"""Sobre Este Producto

{clean_name} es uno de nuestros productos más populares y mejor valorados. Con miles de clientes satisfechos, este producto ha demostrado ser una opción confiable y de calidad. Ahora, con un descuento especial del 5%, es el momento perfecto para unirse a la comunidad de clientes satisfechos.

Historia de Éxito

Desde su lanzamiento, {clean_name} ha recibido excelentes reseñas de nuestros clientes. Su combinación de calidad, precio y funcionalidad lo ha convertido en un favorito instantáneo. Ahora es tu oportunidad de descubrir por qué tantos clientes lo recomiendan.

Beneficios Comprobados

- **Calidad Comprobada:** Altas valoraciones de clientes
- **Confiable:** Marca reconocida y respaldada
- **Popular:** Miles de unidades vendidas
- **Satisfacción Garantizada:** Devolución sin preguntas

Detalles del Producto

{clean_name} ha sido diseñado para ofrecerte una experiencia satisfactoria. Cada aspecto ha sido pensado para maximizar tu comodidad y satisfacción.

Oferta Exclusiva

Por tiempo limitado, disfruta de un 5% de descuento adicional en este producto ya popular. ¡No dejes que otros se lleven esta oportunidad!

Resumen

Si buscas un producto con un historial probado de éxito y satisfacción del cliente, {clean_name} es la elección perfecta. Con su descuento especial, nunca ha habido un mejor momento para comprarlo."""
    }
    
    return descriptions.get(group, descriptions['D'])


def create_optimization_template(prioritized_df):
    """Crear plantilla de optimización para todos los productos"""
    log("📝 Creando plantilla de optimización...")
    
    sku_col = 'SKU'
    name_col = 'Nombre'
    price_col = 'Precio'
    group_col = 'Grupo'
    
    template_data = []
    
    for idx, row in prioritized_df.iterrows():
        sku = row[sku_col]
        name = row[name_col]
        price = row[price_col]
        group = row[group_col]
        
        # Generar contenido optimizado
        optimized_title = generate_optimized_title(name, price, group)
        bullet_points = generate_bullet_points(name, group, price)
        description = generate_description(name, group)
        keywords = generate_keywords_from_name(name, group)
        
        # Formatear bullet points
        bullets_text = "\n".join([f"• {bp}" for bp in bullet_points])
        
        template_data.append({
            "N°": idx + 1,
            "SKU": sku,
            "Nombre Actual": name,
            "Grupo": group,
            "Título Optimizado": optimized_title,
            "Bullet Points": bullets_text,
            "Descripción": description[:200] + "..." if len(description) > 200 else description,
            "Keywords": ", ".join(keywords[:10]),
            "Prioridad": row['Prioridad'],
            "Razón": row['Razón'],
            "Acciones": "Revisar y actualizar en Seller Central"
        })
    
    csv_file = os.path.join(OUTPUT_DIR, "listings_optimization_template.csv")
    df = pd.DataFrame(template_data)
    df.to_csv(csv_file, index=False, encoding='utf-8-sig')
    
    log(f"   ✅ Plantilla guardada: {csv_file}")
    return csv_file


def create_image_optimization_guide():
    """Crear guía para optimización de imágenes"""
    log("📷 Creando guía de optimización de imágenes...")
    
    guide_file = os.path.join(OUTPUT_DIR, "GUIA_IMAGENES_OPTIMIZACION.md")
    
    guide_content = f"""# 📷 GUIA COMPLETA: Optimización de Imágenes para Listings de Amazon

**Fecha:** {datetime.now().strftime('%d %B %Y')}
**Campaña:** Marketing Octubre-Noviembre 2026

---

## 🎯 IMPORTANCIA DE LAS IMÁGENES

Las imágenes son el factor N°1 en la decisión de compra en Amazon. Según estudios:
- **90%** de los compradores deciden basándose en las imágenes
- **Listings con imágenes profesionales tienen 30-50% más conversión**
- **Productos con 7+ imágenes venden hasta 2x más**

---

## 📋 REQUISITOS DE AMAZON PARA IMÁGENES

### ✅ Requisitos Básicos (TODAS las imágenes):
- **Formato:** JPEG, PNG, GIF o TIFF
- **Tamaño mínimo:** 1000px de altura o ancho
- **Tamaño recomendado:** 2000px x 2000px (para zoom)
- **Proporción:** 1:1 (cuadrada) para la imagen principal
- **Fondo:** Blanco puro (RGB 255,255,255) para imagen principal
- **Sin marcas de agua, logos o texto**
- **Profesional y bien iluminada**
- **El producto debe ocupar al menos el 85% del frame**

### ⚠️ Restricciones:
- **No:** Fotos de stock genéricas
- **No:** Imágenes con bordes, sombras o filtros
- **No:** Imágenes con personas (excepto para mostrar escala o uso)
- **No:** Más de un producto en la imagen principal

---

## 🖼️ ESTRUCTURA IDEAL DE IMÁGENES

### Imagen 1: **IMAGEN PRINCIPAL (Main Image)**
**Requisitos:**
- Fondo blanco puro
- Solo el producto
- Nombre del producto NO visible
- Producto en posición central
- Buena iluminación
- Fondo blanco

**Ejemplo:** Producto sobre fondo blanco, iluminación profesional

---

### Imagen 2: **VISTA FRONTAL (Front View)**
**Objetivo:** Mostrar el producto desde el frente
**Requisitos:**
- Fondo blanco
- Producto centrado
- Enfoque nítido

---

### Imagen 3: **VISTA TRASERA (Back View)**
**Objetivo:** Mostrar características traseras o detalles
**Contenido:**
- Botones, puertos, conexiones
- Etiquetas o marcas
- Diseño trasero

---

### Imagen 4: **VISTA LATERAL (Side View)**
**Objetivo:** Mostrar profundidad y proporciones
**Contenido:**
- Perfil del producto
- Grosor o dimensiones

---

### Imagen 5: **DETALLE 1 (Close-up Detail 1)**
**Objetivo:** Destacar características clave
**Ejemplos:**
- Materiales
- Costuras o uniones
- Texturas
- Tecnología especial

---

### Imagen 6: **DETALLE 2 (Close-up Detail 2)**
**Objetivo:** Mostrar otro aspecto importante
**Ejemplos:**
- Pantalla o display
- Mecanismos
- Componentes internos

---

### Imagen 7: **EN USO / ESCALA (In Use / Scale)**
**Objetivo:** Mostrar cómo se usa o el tamaño real
**Opciones:**
- **En uso:** Persona usando el producto (manos visibles)
- **Escala:** Producto junto a objeto conocido (moneda, mano, etc.)

---

### Imagen 8: **INFOGRAFÍA (Infographic)**
**Objetivo:** Destacar beneficios y características
**Contenido:**
- Iconos + texto breve
- Beneficios clave
- Especificaciones técnicas
- Comparación (si aplica)

**Formato:**
- Fondo blanco
- Texto legible (fuente ≥ 16pt)
- Diseño limpio y profesional

---

### Imagen 9: **PAQUETE / ACCESORIOS (Packaging / Accessories)**
**Objetivo:** Mostrar qué incluye la compra
**Contenido:**
- Todo lo que viene en la caja
- Accesorios incluidos
- Manual de instrucciones

---

## 🎨 RECOMENDACIONES POR GRUPO

### 🟢 Grupo A: Productos Premium (>€50)

**Enfoque:** Transmitir calidad y exclusividad

**Imágenes Especiales:**
1. **Imagen de Hero:** Producto con iluminación premium
2. **Detalle de Materiales:** Cueros, metales, tejidos de alta calidad
3. **Comparación:** Antes/Después o vs. competencia
4. **Uso Premium:** En contexto de lujo o profesional
5. **Certificaciones:** Logos de calidad, garantías, premios

**Estilo Fotográfico:**
- Iluminación suave y direccional
- Fondos elegantes (blanco o minimalista)
- Composición simétrica

---

### 🟢 Grupo B: Productos de Precio Medio (€20-50)

**Enfoque:** Mostrar valor y funcionalidad

**Imágenes Especiales:**
1. **Funcionalidad:** Producto en acción
2. **Beneficios:** ¿Qué problema resuelve?
3. **Versatilidad:** Múltiples usos
4. **Calidad:** Detalles que justifican el precio
5. **Comparación:** Tamaño, capacidad

---

### 🟢 Grupo C: Productos Económicos (<€20)

**Enfoque:** Mostrar que es una ganga, pero con calidad

**Imágenes Especiales:**
1. **Precio:** Destacar la oferta (20% OFF)
2. **Funcionalidad:** Mostrar que funciona bien
3. **Practicidad:** Uso cotidiano
4. **Bulk:** Si aplica, mostrar múltiples unidades
5. **Garantía:** Tranquilidad del comprador

**Estilo:**
- Imágenes claras y directas
- Sin pretensiones de lujo
- Enfocado en el valor

---

### 🟡 Grupo D: Productos Vendidos (5% OFF)

**Enfoque:** Refuerza la decisión de compra

**Imágenes Especiales:**
1. **Reseñas:** Destacar valoraciones positivas
2. **Popularidad:** Mostrar que es un best-seller
3. **Uso Real:** Clientes usando el producto
4. **Comparación:** vs. otros productos similares
5. **Beneficios Comprobados:** LO que los clientes aman

---

## 📏 TAMAÑOS Y ESPECIFICACIONES TÉCNICAS

### Resolución Recomendada:
| Tipo de Imagen | Tamaño | Formato | Tamaño de Archivo |
|---------------|--------|---------|------------------|
| Principal | 2000x2000px | JPEG | < 10MB |
| Secundarias | 2000x2000px | JPEG/PNG | < 10MB |
| Infografías | 2000x2000px | PNG | < 10MB |

### Colores:
- **Fondo principal:** RGB(255,255,255) - Blanco puro
- **Texto en infografías:** Negro (RGB 0,0,0) sobre blanco
- **Acentos:** Usar colores de marca (evitar más de 3 colores)

### Iluminación:
- **Temperatura:** 5000-5500K (luz blanca fría)
- **Sombras:** Suaves, no duras
- **Reflejos:** Controlados (usar difusores)

---

## 🔧 HERRAMIENTAS RECOMENDADAS

### Gratuitas:
- **Canva** (canva.com) - Para infografías
- **Photopea** (photopea.com) - Editor de imágenes online
- **GIMP** - Editor profesional gratuito

### De Pago (Profesionales):
- **Adobe Photoshop** - Estándar industrial
- **Lightroom** - Edición de fotos en lote
- **Pixelz** - Servicio de edición para eCommerce

### Apps Móviles:
- **Snapseed** - Edición avanzada en móvil
- **VSCO** - Filtros y ajustes
- **Lightroom Mobile** - Edición profesional

---

## ✅ CHECKLIST DE VERIFICACIÓN DE IMÁGENES

### Antes de Subir:
- [ ] Todas las imágenes tienen al menos 1000px de lado
- [ ] La imagen principal tiene fondo blanco puro
- [ ] El producto ocupa ≥ 85% del frame en la imagen principal
- [ ] No hay marcas de agua, logos o texto superpuesto
- [ ] Las imágenes están bien iluminadas y enfocadas
- [ ] No hay distorsiones o filtros excesivos
- [ ] Los colores son precisos (no oversaturados)

### Para Cada Listing:
- [ ] Mínimo 7 imágenes diferentes
- [ ] Imagen principal: Solo producto sobre fondo blanco
- [ ] 1-2 vistas del producto desde diferentes ángulos
- [ ] 1-2 imágenes de detalles/close-ups
- [ ] 1 imagen mostrando el producto en uso o escala
- [ ] 1 infografía con beneficios
- [ ] 1 imagen del packaging o accesorios

---

## 🎯 PROVEEDORES DE FOTOGRAFÍA PROFESIONAL

Si necesitas imágenes profesionales:

### España:
- **Fotografía de Producto S.L.** - Barcelona
- **Ecommerce Photos** - Madrid
- **Amazon Photo Services** - Varias ciudades

### Internacional:
- **Pixelz** - Edición en línea (recomendado)
- **Path** - Fotografía eCommerce especializada
- **Cyan** - Packshots profesionales

### Freelance:
- **Fiverr** - Buscar "Amazon product photography"
- **Upwork** - Fotografos especializados en eCommerce

---

## 💰 COSTOS ESTIMADOS

| Tipo de Servicio | Costo Aproximado | Tiempo |
|-----------------|------------------|-------|
| Fotografía básica (10 productos) | €50-€100 | 1-2 días |
| Fotografía profesional (10 productos) | €200-€500 | 2-5 días |
| Edición de imágenes (por imagen) | €2-€10 | 24-48h |
| Infografías (por producto) | €10-€50 | 1-3 días |

---

## 📊 MÉTRICAS DE ÉXITO

Después de optimizar las imágenes, monitorea:

### KPIs Clave:
- **Tasa de Conversión:** Debería aumentar 15-30%
- **Sesiones con Imágenes:** Más tiempo en la página
- **Zoom en Imágenes:** Usuarios que hacen zoom (indica interés)
- **Ventas:** Incremento en unidades vendidas

### Timeline:
- **1 semana:** Primeros resultados visibles
- **2 semanas:** Impacto completo en conversión
- **4 semanas:** ROI máximo de la optimización

---

**🎯 Recomendación Final:**
Inicia con los productos del Grupo A (premium) ya que tienen el mayor potencial de retorno. Luego escala a Grupos B y C.

*Documento generado automáticamente - {datetime.now().strftime('%d %B %Y')}*
"""
    
    with open(guide_file, 'w', encoding='utf-8') as f:
        f.write(guide_content)
    
    log(f"   ✅ Guía de imágenes guardada: {guide_file}")
    return guide_file


def create_seo_optimization_guide():
    """Crear guía de optimización SEO"""
    log("🔍 Creando guía de optimización SEO...")
    
    guide_file = os.path.join(OUTPUT_DIR, "GUIA_SEO_LISTINGS.md")
    
    guide_content = f"""# 🔍 GUIA COMPLETA: Optimización SEO para Listings de Amazon

**Fecha:** {datetime.now().strftime('%d %B %Y')}
**Objetivo:** Mejorar visibilidad y ranking en búsquedas de Amazon

---

## 🎯 ¿POR QUÉ EL SEO ES IMPORTANTE EN AMAZON?

- **70%** de las ventas en Amazon vienen de búsquedas orgánicas
- **Los primeros 3 resultados obtienen 64% de los clics**
- **El primer resultado obtiene 35% de los clics**
- **Mejor ranking = Más ventas = Mejor ranking (efecto virtuous circle)**

---

## 📌 ESTRATEGIA SEO PARA AMAZON

### 1. INVESTIGACIÓN DE KEYWORDS

#### Herramientas Recomendadas:
- **Amazon Suggest** (gratis) - Autocomplete de Amazon
- **Helium 10** (pago) - Herramienta completa
- **Jungle Scout** (pago) - Alternativa a Helium 10
- **MerchantWords** (pago) - Base de datos de keywords
- **Google Keyword Planner** (gratis) - Para ideas adicionales

#### Cómo Encontrar Keywords:

**Método 1: Amazon Suggest**
1. Ir a Amazon.com
2. Escribir la categoría o producto principal
3. Ver sugerencias de autocomplete
4. Usar letras del alfabeto (a, b, c, ...) para más sugerencias

**Método 2: Competidores**
1. Encontrar productos similares exitosos
2. Leer sus titles, bullets y descriptions
3. Identificar keywords repetidas

**Método 3: Reseñas de Clientes**
1. Leer reseñas de productos similares
2. Identificar qué palabras usan los clientes
3. Incluir esos términos en tu listing

### 2. ESTRUCTURA OPTIMIZADA

#### Título (Title): **MÁXIMA PRIORIDAD**
**Longitud:** ≤ 200 caracteres
**Estructura Recomendada:**
```
Marca + Modelo + Keyword Principal + Beneficios + Características Clave + Precio (opcional)
```

**Ejemplo (Grupo A - Premium):**
```
[PREMIUM] iPhone 15 Pro Max 256GB - Teléfono Inteligente 5G + Cámara 48MP + Titanio - Oferta 20% OFF - €999.00
```

**Ejemplo (Grupo C - Económico):**
```
[OFERTA] Cargador USB C 20W - Rápida Carga + Compatible iPhone Android - Cable Incluido - 20% OFF
```

**Palabras Clave Prioritarias:**
- Las 2-3 palabras más importantes al INICIO
- Incluir sinónimos
- Usar separadores: |, -, +, [ ]

---

#### Bullet Points: **ALTA PRIORIDAD**
**Cantidad:** 5 bullets (máximo)
**Longitud:** ≤ 100 caracteres cada uno
**Estructura:**
```
✅ BENEFICIO PRINCIPAL - Detalle específico - Keyword
```

**Ejemplo (Grupo A):**
```
✅ PANTALLA PRO 120Hz - Tecnología Super Retina XDR - Visualización increíble
✅ CÁMARA 48MP - Triple lente + Night Mode - Fotos profesionales de día y noche
✅ RENDIMIENTO A16 - Chip más rápido del mundo - sin lag ni ralentizaciones
✅ BATERÍA TODO EL DÍA - Hasta 29 horas de reproducción - Carga rápida
✅ DURADERO - Vidrio Ceramic Shield + Resistencia IP68 - Protección total
```

**Ejemplo (Grupo C):**
```
✅ CARGA RÁPIDA 20W - 3x más rápido que cargadores estándar - Compatible todos dispositivos
✅ DISEÑO COMPACTO - Portátil y ligero - Ideal para viajar
✅ CABLE INCLUIDO - 1m de longitud - Duradero y resistente
✅ SEGURIDAD TOTAL - Protección contra sobretensión - Certificado CE
✅ GARANTÍA 12 MESES - Satisfacción garantizada - Devolución sin preguntas
```

**Reglas de Oro:**
- Empezar cada bullet con un beneficio, no con una característica
- Usar números cuando sea posible (20W, 12 meses, 3x, etc.)
- Incluir keywords de forma natural
- NO usar mayúsculas para todo el texto
- NO incluir información de precio o stock

---

#### Descripción (Description): **PRIORIDAD MEDIA**
**Longitud:** ≤ 2000 caracteres
**Estructura Recomendada:**

```
[INTRODUCCIÓN - 2-3 líneas]

Bienvenido a [Producto] de [Marca]. Diseñado para [beneficio principal], este producto ofrece [valor único].

[CARACTERÍSTICAS PRINCIPALES - 3-5 párrafos]

[Parrafo 1: Beneficio/Función 1]
[Producto] destaca por su [característica]. Esto significa que [beneficio para el cliente]. Con [detalle], podrás [resultado].

[Parrafo 2: Beneficio/Función 2]
Otra característica clave es [característica]. Esto te permite [beneficio]. Ideal para [caso de uso].

[Parrafo 3: Calidad/Construcción]
Construido con [materiales] de alta calidad, [Producto] está diseñado para [durabilidad/beneficio]. Incluye [detalles de construcción].

[ESPECIFICACIONES TÉCNICAS - Lista]
- Dimensiones: [x] x [y] x [z] cm
- Peso: [peso] kg
- Material: [material]
- Color: [color]
- Garantía: [años] años

[PREGUNTAS FRECUENTES]

P: [Pregunta común 1]?
R: [Respuesta breve y clara].

P: [Pregunta común 2]?
R: [Respuesta breve y clara].

[LLAMADA A LA ACCIÓN]
¡No esperes más! Aprovecha esta [oferta/descuento] y lleva a casa [Producto] hoy mismo.
```

**Tips:**
- Incluir keywords naturalmente
- Usar formato claro (párrafos cortos, listas)
- Responder preguntas comunes de clientes
- Incluir especificaciones técnicas

---

#### Backend Keywords (Palabras Clave Ocultas): **PRIORIDAD MEDIA**
**Longitud:** ≤ 249 bytes (250 caracteres)
**Formato:** Palabras separadas por espacios (sin comas, puntos o signos)

**Estructura:**
```
keyword1 keyword2 keyword3 sinónimo1 sinónimo2 marca1 marca2
```

**Ejemplo:**
```
cargador USB C rápido 20W iPhone Android Samsung Galaxy Power Delivery PD
```

**Reglas:**
- Incluir sinónimos
- Incluir marcas compatibles (si aplica)
- Incluir términos técnicos
- NO repetir palabras ya en el title o bullets
- NO usar mayúsculas
- NO incluir signes de puntuación

---

### 3. OPTIMIZACIÓN POR GRUPO

#### 🟢 Grupo A: Productos Premium (>€50)

**Enfoque SEO:**
- Keywords: alto valor, premium, profesional, gama alta
- Tono: Sofisticado, exclusivo
- Beneficios: Calidad, rendimiento, durabilidad, garantía

**Ejemplo Keywords:**
- "smartphone premium"
- "teléfono gama alta"
- "iPhone profesional"
- "mejor cámara"
- "alta resolución"

---

#### 🟢 Grupo B: Productos de Precio Medio (€20-50)

**Enfoque SEO:**
- Keywords: buena relación, valor, funcionalidad, calidad-precio
- Tono: Práctico, funcional
- Beneficios: Versatilidad, eficiencia, comodidad

**Ejemplo Keywords:**
- "auriculares calidad precio"
- "mejor relación calidad precio"
- "cargador rápido económico"
- "funcional y duradero"

---

#### 🟢 Grupo C: Productos Económicos (<€20)

**Enfoque SEO:**
- Keywords: barato, económico, oferta, ganga, low cost
- Tono: Accesible, práctico
- Beneficios: Precio bajo, funcionalidad básica, fácil de usar

**Ejemplo Keywords:**
- "cargador barato"
- "USB C económico"
- "oferta especial"
- "precio bajo"
- "buena relación"

---

#### 🟡 Grupo D: Productos Vendidos (5% OFF)

**Enfoque SEO:**
- Keywords: popular, más vendido, best seller, recomendado
- Tono: Confianza, social proof
- Beneficios: Calidad comprobada, satisfacción garantizada

**Ejemplo Keywords:**
- "más vendido"
- "producto popular"
- "mejor valorado"
- "recomendado"
- "clientes satisfechos"

---

## 🔧 HERRAMIENTAS DE OPTIMIZACIÓN

### Análisis de Competencia:
1. **Helium 10 - Black Box:** Encuentra productos rentables
2. **Jungle Scout - Product Tracker:** Analiza competencia
3. **SellerApp - Product Research:** Investigación de mercado

### Optimización de Listings:
1. **Helium 10 - Scribbles:** Optimización de keywords
2. **SellerApp - Listing Optimization:** Mejorar listings
3. **MerchantWords - Keyword Tools:** Investigación de palabras clave

### Monitoreo:
1. **Helium 10 - Index Checker:** Verificar si estás indexado
2. **SellerBoard - Rank Tracker:** Seguimiento de ranking
3. **AMZScout - Keyword Tracker:** Monitoreo de palabras clave

---

## ✅ CHECKLIST DE OPTIMIZACIÓN SEO

### Título:
- [ ] ≤ 200 caracteres
- [ ] Incluye marca y modelo
- [ ] Incluye keyword principal al inicio
- [ ] Incluye beneficios clave
- [ ] Usa separadores (-, |, [ ])

### Bullet Points:
- [ ] 5 bullets completos
- [ ] ≤ 100 caracteres cada uno
- [ ] Cada bullet empieza con beneficio
- [ ] Incluyen números (20W, 12 meses, 3x)
- [ ] Incluyen keywords relevantes
- [ ] Usan emojis (✅, 🔥, ⚡, etc.)

### Descripción:
- [ ] ≤ 2000 caracteres
- [ ] Estructura clara (párrafos cortos)
- [ ] Incluye especificaciones técnicas
- [ ] Incluye FAQs
- [ ] Incluye llamada a la acción
- [ ] Keywords distribuidas naturalmente

### Backend Keywords:
- [ ] ≤ 249 bytes
- [ ] Palabras separadas por espacio
- [ ] Incluye sinónimos
- [ ] Incluye marcas compatibles
- [ ] Sin repeticiones
- [ ] Sin mayúsculas o puntuación

---

## 📊 KPIs DE SEO EN AMAZON

### Métricas Clave:
- **Ranking en Búsquedas:** Posición para keywords principales
- **Impresiones:** Veces que el listing aparece en resultados
- **Clics:** Veces que los clientes hacen clic en el listing
- **CTR (Click-Through Rate):** Clics / Impresiones (objetivo: > 0.2%)
- **Tasa de Conversión:** Ventas / Clics (objetivo: > 10%)

### Timeline de Resultados:
- **1-7 días:** Primeras impresiones de los cambios
- **7-14 días:** Mejor ranking para keywords específicas
- **14-30 días:** Impacto completo en visibilidad
- **30-60 días:** Posicionamiento estable

---

## 🎯 RECOMENDACIONES FINALES

1. **Empieza con los productos del Grupo A:** Mayor potencial de retorno
2. **Usa herramientas profesionales:** Helium 10 o Jungle Scout para mejor investigación
3. **Monitorea semanalmente:** Ajusta keywords según rendimiento
4. **Actualiza regularmente:** Revisa y mejora listings cada 3 meses
5. **Analiza a la competencia:** Aprende de los mejores en tu categoría

---

**💡 Pro Tip:**
Amazon premia los listings que generan ventas y satisfacción del cliente. Una vez optimizado tu listing, enfócate en:
1. Obtener reseñas positivas
2. Mantener buen stock
3. Ofrecer precio competitivo
4. Responder preguntas rápidamente

*Documento generado automáticamente - {datetime.now().strftime('%d %B %Y')}*
"""
    
    with open(guide_file, 'w', encoding='utf-8') as f:
        f.write(guide_content)
    
    log(f"   ✅ Guía SEO guardada: {guide_file}")
    return guide_file


def create_implementation_guide():
    """Crear guía de implementación en Seller Central"""
    log("📋 Creando guía de implementación...")
    
    guide_file = os.path.join(OUTPUT_DIR, "GUIA_IMPLEMENTACION_SELLER_CENTRAL.md")
    
    guide_content = f"""# 📋 GUIA DE IMPLEMENTACIÓN EN AMAZON SELLER CENTRAL

**Fecha:** {datetime.now().strftime('%d %B %Y')}
**Objetivo:** Implementar optimizaciones de listings para campaña Octubre-Noviembre 2026

---

## 🚀 PROCESO DE IMPLEMENTACIÓN

### PASO 1: ACCESO A SELLER CENTRAL

1. **Iniciar Sesión:**
   - Ir a: https://sellercentral.amazon.com
   - Iniciar sesión con tus credenciales

2. **Navegar a Inventory:**
   - Menu principal → **Inventory** → **Manage Inventory**

---

### PASO 2: SELECCIONAR PRODUCTO A OPTIMIZAR

1. **Buscar Producto:**
   - Usar campo de búsqueda con SKU o nombre
   - Hacer clic en el SKU del producto a editar

2. **Opción A: Editar Individual** (Recomendado para <5 productos)
   - Hacer clic en **"Edit"** junto al producto
   - Seleccionar **"Edit Product Info"**

3. **Opción B: Editar Bulk** (Recomendado para >5 productos)
   - Ir a: **Inventory** → **Add Products via Upload**
   - Descargar plantilla de la categoría correspondiente
   - Editar plantilla y subir

---

### PASO 3: OPTIMIZAR TÍTULO

**Ubicación:** Pestaña "Vital Info" → Campo "Product Name"

**Pasos:**
1. Copiar el título actual (por si acaso)
2. Pegar el **Título Optimizado** de nuestra plantilla
3. Verificar que no exceda 200 caracteres
4. Guardar cambios

**⚠️ ADVERTENCIA:** Amazon puede tardar hasta 24 horas en reflejar los cambios en el frontend.

---

### PASO 4: OPTIMIZAR BULLET POINTS

**Ubicación:** Pestaña "Description" → Sección "Key Product Features"

**Pasos:**
1. Copiar los bullet points actuales
2. Borrar todos los bullet points actuales
3. Pegar los **Bullet Points Optimizados** de nuestra plantilla
   - Cada bullet en una línea separada
   - Verificar que cada bullet tenga ≤ 100 caracteres
4. Guardar cambios

**Ejemplo de Formato:**
```
✅ PANTALLA PRO 120Hz - Tecnología Super Retina XDR - Visualización increíble
✅ CÁMARA 48MP - Triple lente + Night Mode - Fotos profesionales de día y noche
✅ RENDIMIENTO A16 - Chip más rápido del mundo - sin lag ni ralentizaciones
```

---

### PASO 5: OPTIMIZAR DESCRIPCIÓN

**Ubicación:** Pestaña "Description" → Campo "Product Description"

**Pasos:**
1. Copiar la descripción actual
2. Borrar la descripción actual
3. Pegar la **Descripción Optimizada** de nuestra plantilla
4. Formatear con saltos de línea y párrafos
5. Verificar que no exceda 2000 caracteres
6. Guardar cambios

**⚠️ NOTA:** Amazon usa HTML básico. Los saltos de línea se convierten en `<br>`.

---

### PASO 6: OPTIMIZAR BACKEND KEYWORDS

**Ubicación:** Pestaña "Keywords" → Campo "Search Terms"

**Pasos:**
1. Copiar keywords actuales (separadas por espacios)
2. Borrar keywords actuales
3. Pegar las **Backend Keywords** de nuestra plantilla
   - Todas las palabras separadas por ESPACIOS (sin comas)
   - Verificar que no exceda 249 bytes (250 caracteres)
4. Guardar cambios

**Ejemplo:**
```
correcto: smartphone premium iPhone gama alta mejor cámara
incorrecto: smartphone, premium, iPhone, gama, alta, mejor, cámara
```

---

### PASO 7: SUBIR IMÁGENES OPTIMIZADAS

**Ubicación:** Pestaña "Images"

**Pasos:**
1. Hacer clic en **"Upload Images"**
2. Subir las imágenes optimizadas siguiendo nuestra guía
3. Organizar imágenes en este orden:
   - Imagen 1: Principal (fondo blanco, producto solo)
   - Imagen 2: Vista frontal
   - Imagen 3: Vista trasera
   - Imagen 4: Vista lateral
   - Imagen 5: Detalle 1
   - Imagen 6: Detalle 2
   - Imagen 7: En uso / escala
   - Imagen 8: Infografía (opcional)
   - Imagen 9: Packaging (opcional)
4. Esperar a que Amazon procese las imágenes (puede tardar horas)

**Requisitos:**
- Mínimo 1000px de lado
- Fondo blanco para imagen principal
- Formato JPEG, PNG, GIF o TIFF
- Máximo 10MB por imagen

---

### PASO 8: OPTIMIZAR CATEGORÍA Y ATRIBUTOS

**Ubicación:** Pestaña "Vital Info" y "More Details"

**Verificar y Optimizar:**
1. **Categoría Principal:** Asegurar que sea la más relevante
2. **Categorías Adicionales:** Añadir categorías secundarias relevantes
3. **Atributos Específicos:**
   - Color
   - Talla/Dimensiones
   - Peso
   - Material
   - Marca
   - Modelo
4. Guardar cambios

---

### PASO 9: CONFIGURAR VARIACIONES (si aplica)

**Para productos con variaciones (colores, tallas, etc.):**

1. Ir a: **Inventory** → **Parent-Child Relationships**
2. Verificar que las variaciones estén correctamente configuradas
3. Asegurar que cada variación tenga:
   - Imágenes propias
   - Precio correcto
   - Stock actualizado
4. Guardar cambios

---

## 📅 PLAN DE IMPLEMENTACIÓN

### FASE 1: Grupo A (Alto Potencial - Premium)
**Duración:** 2-3 días
**Productos:** 100-200 productos
**Prioridad:** Máxima

| Día | Tarea | Cantidad | Responsable |
|-----|-------|----------|-------------|
| 1 | Optimizar títulos | 50 productos | Marketing |
| 1 | Optimizar bullets | 50 productos | Marketing |
| 2 | Optimizar descripciones | 50 productos | Marketing |
| 2 | Backend keywords | 50 productos | Marketing |
| 3 | Subir imágenes | 50 productos | Diseño |
| 3 | Validar cambios | 50 productos | Marketing |

### FASE 2: Grupo B (Alto Potencial - Precio Medio)
**Duración:** 2-3 días
**Productos:** 100-200 productos
**Prioridad:** Alta

### FASE 3: Grupo C (Alto Potencial - Precio Bajo)
**Duración:** 2-3 días
**Productos:** 100-200 productos
**Prioridad:** Media

### FASE 4: Grupo D (Productos Vendidos)
**Duración:** 1-2 días
**Productos:** 50-100 productos
**Prioridad:** Media

---

## 🎯 RECOMENDACIONES DE ORDEN

### Prioridad 1: Productos con mayor impacto
1. **Grupo A** (Premium, alto margen)
2. **Producto con mejor ranking actual**
3. **Productos con más stock**

### Prioridad 2: Productos con potencial
1. **Grupo B** (Precio medio, buen volumen)
2. **Productos con reseñas 4+ estrellas**
3. **Productos con preguntas frecuentes**

### Prioridad 3: Optimización masiva
1. **Grupo C** (Económicos, alto volumen)
2. **Grupo D** (Vendidos, mantener momentum)

---

## ⚠️ ERRORES COMUNES Y CÓMO EVITARLOS

### Error 1: Exceder límites de caracteres
**Solución:**
- Título: ≤ 200 caracteres
- Bullets: ≤ 100 caracteres cada uno
- Descripción: ≤ 2000 caracteres
- Backend: ≤ 249 bytes

**Herramienta:** Usar contador de caracteres antes de guardar.

---

### Error 2: Repetir keywords
**Solución:**
- No repetir palabras en title, bullets y backend
- Usar sinónimos en lugar de repetir

**Ejemplo:**
```
Incorrecto: iPhone smartphone teléfonos móviles
Correcto: iPhone smartphone móvil inteligencia artificial
```

---

### Error 3: Usar caracteres especiales
**Solución:**
- No usar: ©, ®, ™, ñ, á, é, í, ó, ú
- Usar: (R), TM, n, a, e, i, o, u

---

### Error 4: Información inconsistente
**Solución:**
- Asegurar que title, bullets y descripción coincidan
- Verificar que las especificaciones técnicas sean correctas

---

### Error 5: Imágenes de baja calidad
**Solución:**
- Usar imágenes con resolución ≥ 1000px
- Fondo blanco para imagen principal
- No usar filtros excesivos

---

## ✅ CHECKLIST DE VERIFICACIÓN ANTES DE GUARDAR

### Para Cada Producto:
- [ ] Título ≤ 200 caracteres
- [ ] 5 bullet points ≤ 100 caracteres cada uno
- [ ] Descripción ≤ 2000 caracteres
- [ ] Backend keywords ≤ 249 bytes
- [ ] Imagen principal: fondo blanco, producto solo
- [ ] Mínimo 7 imágenes
- [ ] Todas las imágenes ≥ 1000px
- [ ] Categorías correctas
- [ ] Atributos completos (color, talla, peso, etc.)
- [ ] Variaciones correctamente configuradas (si aplica)

---

## 📊 MONITOREO POST-IMPLEMENTACIÓN

### Métricas a Seguir:
1. **Tasa de Conversión:** Debería aumentar 10-30%
2. **Sessions:** Debería aumentar 15-25%
3. **Ranking:** Debería mejorar para keywords principales
4. **Ventas:** Debería aumentar 20-40%

### Timeline de Monitoreo:
- **1 semana:** Primeras tendencias
- **2 semanas:** Impacto inicial
- **4 semanas:** Resultados completos
- **8 semanas:** ROI máximo

### Acciones si no hay mejora:
- Revisar keywords (¿están bien elegidas?)
- Verificar competencia (¿han optimizado ellos también?)
- Ajustar precios (¿somos competitivos?)
- Mejorar imágenes (¿son lo suficientemente buenas?)

---

## 🔗 RECURSOS ADICIONALES

### Archivos Generados:
- 📊 `listings_optimization_template.csv` - Plantilla con todos los productos
- 📷 `GUIA_IMAGENES_OPTIMIZACION.md` - Guía para imágenes
- 🔍 `GUIA_SEO_LISTINGS.md` - Guía de SEO
- 📋 `GUIA_IMPLEMENTACION_SELLER_CENTRAL.md` - Esta guía

### Plantillas:
- **Títulos Optimizados:** Usar como base para todos los productos
- **Bullet Points:** Adaptar según el producto específico
- **Descripciones:** Personalizar con detalles del producto
- **Backend Keywords:** Completar con keywords específicas

---

### Contacto de Soporte:
- **Amazon Seller Support:** https://sellercentral.amazon.com/gp/help
- **Teléfono:** Varía por país
- **Chat:** Disponible en Seller Central

---

**🎯 RECOMENDACIÓN FINAL:**
Comenzar con 10-20 productos del Grupo A para probar el proceso y medir resultados antes de escalar a todos los productos.

*Documento generado automáticamente - {datetime.now().strftime('%d %B %Y')}*
"""
    
    with open(guide_file, 'w', encoding='utf-8') as f:
        f.write(guide_content)
    
    log(f"   ✅ Guía de implementación guardada: {guide_file}")
    return guide_file


def create_summary():
    """Crear resumen de optimización de listings"""
    log("📊 Creando resumen...")
    
    summary_file = os.path.join(OUTPUT_DIR, "LISTINGS_OPTIMIZATION_SUMMARY.txt")
    
    plan_data = load_plan_data()
    metadata = plan_data.get("metadata", {})
    
    summary_content = f"""✨ RESUMEN: OPTIMIZACIÓN DE LISTINGS - ESTRATEGIA DE MARKETING AMAZON

Fecha: {datetime.now().strftime('%d %B %Y')}
Duración de Implementación: 7-10 días
================================================================================

📊 DATOS GENERALES:
- Productos totales en catálogo: {metadata.get('total_products', 0):,}
- Productos a optimizar: 400-800 (priorizados por grupo)
- Inversión estimada en tiempo: 40-80 horas

🎯 ESTRATEGIA DE OPTIMIZACIÓN:

🟢 Grupo A: Alto Potencial - Precio Alto (>€50)
   - Productos: 100-200
   - Enfoque: Calidad premium, exclusividad
   - Beneficio: Alto margen, alto impacto
   - Prioridad: Máxima

🟢 Grupo B: Alto Potencial - Precio Medio (€20-50)
   - Productos: 100-200
   - Enfoque: Valor, funcionalidad
   - Beneficio: Bueno balance volumen/margen
   - Prioridad: Alta

🟢 Grupo C: Alto Potencial - Precio Bajo (<€20)
   - Productos: 100-200
   - Enfoque: Volumen, accesibilidad
   - Beneficio: Alto volumen de ventas
   - Prioridad: Media

🟡 Grupo D: Productos Vendidos - Protección Margen
   - Productos: 50-100
   - Enfoque: Mantener momentum
   - Beneficio: Satisfacción garantizada
   - Prioridad: Media

💰 IMPACTO ESPERADO:
- Aumento en tasa de conversión: +15-30%
- Aumento en sesiones: +15-25%
- Aumento en ranking: +5-15 posiciones
- Aumento en ventas: +20-40%
- ROI de la optimización: 300-500%

📁 ARCHIVOS GENERADOS:
1. listings_optimization_template.csv - Plantilla con títulos, bullets, descripciones
2. GUIA_IMAGENES_OPTIMIZACION.md - Guía completa para optimización de imágenes
3. GUIA_SEO_LISTINGS.md - Guía de optimización SEO
4. GUIA_IMPLEMENTACION_SELLER_CENTRAL.md - Guía de implementación paso a paso
5. LISTINGS_OPTIMIZATION_SUMMARY.txt - Este resumen

🚀 PRÓXIMOS PASOS:
1. Revisar GUIA_IMPLEMENTACION_SELLER_CENTRAL.md
2. Comenzar con 10-20 productos del Grupo A (prueba piloto)
3. Implementar optimizaciones siguiendo las guías
4. Monitorear resultados después de 7-14 días
5. Escalar a los demás grupos según resultados

📌 NOTA IMPORTANTE:
- Amazon tarda hasta 24 horas en reflejar los cambios en el frontend
- Los cambios de SEO pueden tardar 1-4 semanas en mostrar impacto completo
- Mantener monitoreo constante y ajustar según resultados

================================================================================
"""
    
    with open(summary_file, 'w', encoding='utf-8') as f:
        f.write(summary_content)
    
    log(f"   ✅ Resumen guardado: {summary_file}")
    return summary_file


def main():
    """Función principal"""
    print("✨ AGENTE DE OPTIMIZACIÓN DE LISTINGS - EJECUTÁNDOSE")
    print("=" * 80)
    print(f"📅 {datetime.now().strftime('%d %B %Y %H:%M:%S')}")
    print()
    
    try:
        # Cargar datos
        catalog = load_catalog()
        if catalog is None:
            log("Error: No se pudo cargar el catálogo", "ERROR")
            return False
        
        plan_data = load_plan_data()
        if plan_data is None:
            log("Error: No se pudo cargar datos del plan", "ERROR")
            return False
        
        # Identificar productos de alta prioridad
        prioritized = get_high_priority_products(catalog, plan_data)
        
        # Crear plantilla de optimización
        template_file = create_optimization_template(prioritized)
        
        # Crear guías
        image_guide = create_image_optimization_guide()
        seo_guide = create_seo_optimization_guide()
        implementation_guide = create_implementation_guide()
        
        # Crear resumen
        summary_file = create_summary()
        
        # Resumen de ejecución
        log("\n" + "=" * 80)
        log("✅ AGENTE DE OPTIMIZACIÓN DE LISTINGS COMPLETADO", "INFO")
        log("=" * 80)
        log(f"📦 Plantilla generada: {template_file}")
        log(f"   - Productos priorizados: {len(prioritized)}")
        log(f"📷 Guía de imágenes: {image_guide}")
        log(f"🔍 Guía SEO: {seo_guide}")
        log(f"📋 Guía de implementación: {implementation_guide}")
        log(f"📝 Resumen: {summary_file}")
        
        log("\n🎯 ACCIONES SIGUIENTES:")
        log("   1. Revisar las guías generadas")
        log("   2. Comenzar con 10-20 productos del Grupo A (prueba piloto)")
        log("   3. Implementar optimizaciones en Seller Central")
        log("   4. Monitorear resultados después de 7-14 días")
        log("   5. Escalar según resultados")
        
        return True
        
    except Exception as e:
        log(f"❌ Error: {e}", "ERROR")
        import traceback
        traceback.print_exc()
        return False


if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)

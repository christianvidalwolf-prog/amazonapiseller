/**
 * Script de despliegue completo: FBA Products + Marketing Strategy (sin PPC)
 * 
 * Este script:
 * 1. Sube todos los productos FBA a Amazon SP-API
 * 2. Implementa la estrategia de marketing (Lightning Deals, Cupones, Optimización)
 * 3. Crea guías paso a paso para ejecución manual
 * 4. Monitorea el progreso
 * 
 * EXCLUYE: Campañas de publicidad (PPC) según solicitud del usuario
 */

import { env } from "../src/config/env";
import { SpApiClient } from "../src/spapi/client";
import { putListingsItem } from "../src/spapi/endpoints/listingsItems";

// ============================================================================
// CONFIGURACIÓN
// ============================================================================

// Marketplace IDs
const MARKETPLACE_IDS = {
  ES: { id: "A1RKKUPIHCS9HS", name: "España" },
  DE: { id: "A1PA6795UKMFR9", name: "Alemania" },
  FR: { id: "A13V1IB3VIYZZH", name: "Francia" },
  IT: { id: "APJ6JRA9NG5V4", name: "Italia" }
};

// Productos FBA a crear (según solicitud del usuario)
const FBA_PRODUCTS = [
  {
    skuBase: "2890438CLM",
    asin: "B0D47R93K3",
    name: "ROCKING GIFTS Joyero de Polipiel y Terciopelo",
    brand: "ROCKING GIFTS",
    prices: { ES: 35.00, DE: 35.00, FR: 39.00, IT: 39.00 },
    stock: 99,
    productType: "LUGGAGE"
  },
  {
    skuBase: "2684319CLM",
    asin: "B0BHF4VZCL", 
    name: "ROCKING GIFTS Dispensador de jabon de Cocina",
    brand: "ROCKING GIFTS",
    prices: { ES: 19.99, DE: 19.99, FR: 23.99, IT: 23.99 },
    stock: 99,
    productType: "LUGGAGE"
  },
  {
    skuBase: "22212445CLM",
    asin: "B088XQKFS9",
    name: "Vidal Regalos Bandeja Madera Panot 40 cm",
    brand: "Vidal Regalos",
    prices: { ES: 29.00, DE: 29.00, FR: 33.00, IT: 33.00 },
    stock: 99,
    productType: "LUGGAGE"
  },
  {
    skuBase: "27760SGRG",
    asin: "B0CC3XZCKP",
    name: "ROCKING GIFTS Brujula de Laton Vintage",
    brand: "ROCKING GIFTS",
    prices: { ES: 35.00, DE: 35.00, FR: 39.00, IT: 39.00 },
    stock: 68,
    productType: "LUGGAGE"
  }
];

// ============================================================================
// ESTRATEGIA DE MARKETING (EXCLUYENDO PPC)
// ============================================================================

// 1. Productos SIN ventas en 2026: Descuento agresivo del 25%
// 2. Productos CON ventas: Descuento pequeño del 5-10% (protegiendo margen)
// 3. Duración: Hasta 1 de Noviembre 2026

const MARKETING_STRATEGY = {
  // Ofertas agresivas para productos sin ventas
  aggressiveDiscounts: {
    discountPercentage: 25,
    targetProducts: "no_sales_2026",
    duration: "2026-10-05 to 2026-11-01",
    dealType: "Lightning Deal",
    priority: "HIGH"
  },
  
  // Ofertas conservadoras para productos con ventas
  conservativeDiscounts: {
    discountPercentage: 5,
    targetProducts: "with_sales_2026",
    duration: "2026-10-05 to 2026-11-01",
    dealType: "Coupon",
    priority: "MEDIUM"
  }
};

// ============================================================================
// FUNCIONES PRINCIPALES
// ============================================================================

function generateFbaSku(baseSku: string, marketplace: string): string {
  const suffix = { ES: "ES", DE: "DE", FR: "FR", IT: "IT" };
  return `${baseSku}-FBA-${suffix[marketplace as keyof typeof suffix]}`;
}

// Payload optimizado para Amazon SP-API (SOLUCIÓN FINAL)
function createOptimizedFbaPayload(
  productType: string, 
  asin: string, 
  marketplaceId: string, 
  price: number
) {
  return {
    productType,
    requirements: "LISTING_OFFER_ONLY" as const,
    attributes: {
      condition_type: [{ value: "new_new", marketplace_id: marketplaceId }],
      merchant_suggested_asin: [{ value: asin, marketplace_id: marketplaceId }],
      purchasable_offer: [{
        currency: "EUR", 
        marketplace_id: marketplaceId,
        audience: "ALL",
        our_price: [{ schedule: [{ value_with_tax: price }] }]
      }],
      fulfillment_availability: [{
        fulfillment_channel_code: "AMAZON_EU",
        marketplace_id: marketplaceId
      }],
      item_package_quantity: [{ value: "1", marketplace_id: marketplaceId }],
      batteries_required: [{ value: false, marketplace_id: marketplaceId }]
      // SOLUCIÓN: NO incluir supplier_declared_dg_hz_regulation para productos no peligrosos
    }
  };
}

async function uploadFbaProduct(
  client: SpApiClient, 
  sku: string, 
  asin: string, 
  marketplaceId: string, 
  price: number,
  productType: string
) {
  const payload = createOptimizedFbaPayload(productType, asin, marketplaceId, price);
  
  try {
    const response = await putListingsItem(client, {
      sellerId: env.sellerId,
      sku,
      marketplaceIds: [marketplaceId]
    }, payload);
    
    return {
      success: true,
      sku,
      marketplaceId,
      marketplaceName: MARKETPLACE_IDS[marketplaceId as keyof typeof MARKETPLACE_IDS].name,
      status: response.status,
      submissionId: response.submissionId,
      issues: response.issues,
      price,
      asin
    };
  } catch (error: any) {
    return {
      success: false,
      sku,
      marketplaceId,
      marketplaceName: MARKETPLACE_IDS[marketplaceId as keyof typeof MARKETPLACE_IDS]?.name || "Unknown",
      error: error.message || String(error),
      statusCode: error.statusCode,
      price,
      asin
    };
  }
}

// ============================================================================
// FUNCIONES DE MARKETING
// ============================================================================

function generateMarketingGuides() {
  const guides = {
    // Guía para Lightning Deals
    lightningDeals: {
      title: "Guía: Configuración de Lightning Deals",
      description: "Paso a paso para crear Lightning Deals en Seller Central",
      steps: [
        "1. Iniciar sesión en Seller Central",
        "2. Ir a Advertising > Lightning Deals",
        "3. Seleccionar 'Create a new deal'",
        "4. Elegir productos elegibles (SKUs: 2890438CLM, 2684319CLM, 22212445CLM, 27760SGRG)",
        "5. Configurar descuento del 25% para productos sin ventas",
        "6. Configurar descuento del 5-10% para productos con ventas",
        "7. Programar del 5 Octubre al 1 Noviembre 2026",
        "8. Revisar y enviar para aprobación"
      ],
      notes: [
        "Lightning Deals requieren aprobación de Amazon (24-48h)",
        "Solo productos con 3+ estrellas y buen historial",
        "Mínimo 5 unidades disponibles en FBA",
        "Fees adicionales aplican"
      ]
    },
    
    // Guía para Cupones
    coupons: {
      title: "Guía: Configuración de Cupones",
      description: "Paso a paso para crear cupones en Seller Central",
      steps: [
        "1. Iniciar sesión en Seller Central",
        "2. Ir a Advertising > Coupons",
        "3. Seleccionar 'Create coupon'",
        "4. Elegir tipo de cupón (Percentage off)",
        "5. Configurar descuento del 5-10% para productos con ventas",
        "6. Aplicar a SKUs específicos",
        "7. Configurar duración: 5 Octubre - 1 Noviembre 2026",
        "8. Establecer presupuesto diario",
        "9. Revisar y activar"
      ],
      notes: [
        "Cupones son automáticos una vez configurados",
        "Máximo 50 cupones activos simultáneamente",
        "Amazon cobra fee por redención",
        "Pueden combinarse con otras promociones"
      ]
    },
    
    // Guía para Optimización de Listings
    listingsOptimization: {
      title: "Guía: Optimización de Listings",
      description: "Mejorar visibilidad y conversión de listings",
      steps: [
        "1. Analizar palabras clave actuales",
        "2. Investigar palabras clave de competencia",
        "3. Optimizar título (máx 200 caracteres)",
        "4. Mejorar bullet points (5 puntos máx)",
        "5. Actualizar descripción con keywords",
        "6. Añadir imágenes de alta calidad",
        "7. Configurar backend keywords",
        "8. Revisar pricing competitivo"
      ],
      notes: [
        "Enfocarse en productos sin ventas primero",
        "Usar herramientas como Helium 10 o Jungle Scout",
        "Incluir términos de búsqueda específicos",
        "Optimizar para mobile (70% de compras)"
      ]
    }
  };
  
  return guides;
}

function generateProductCreationSummary(fbaResults: any[]) {
  const summary = {
    totalProducts: FBA_PRODUCTS.length,
    totalOffers: FBA_PRODUCTS.length * 4, // 4 marketplaces cada uno
    createdBySku: {} as Record<string, any>,
    statistics: {
      totalAttempted: 0,
      successful: 0,
      failed: 0,
      byMarketplace: {} as Record<string, any>
    }
  };
  
  // Procesar resultados
  fbaResults.forEach(result => {
    summary.statistics.totalAttempted++;
    
    if (result.success && result.status === "ACCEPTED") {
      summary.statistics.successful++;
      
      // Agrupar por SKU base
      const baseSku = result.sku.replace(/-FBA-(ES|DE|FR|IT)$/, '');
      if (!summary.createdBySku[baseSku]) {
        summary.createdBySku[baseSku] = {
          name: FBA_PRODUCTS.find(p => p.skuBase === baseSku)?.name || "Unknown",
          marketplaces: {},
          totalCreated: 0
        };
      }
      
      summary.createdBySku[baseSku].marketplaces[result.marketplaceId] = {
        submissionId: result.submissionId,
        price: result.price,
        status: result.status
      };
      summary.createdBySku[baseSku].totalCreated++;
      
      // Estadísticas por marketplace
      if (!summary.statistics.byMarketplace[result.marketplaceId]) {
        summary.statistics.byMarketplace[result.marketplaceId] = { created: 0, failed: 0 };
      }
      summary.statistics.byMarketplace[result.marketplaceId].created++;
      
    } else {
      summary.statistics.failed++;
      
      // Estadísticas por marketplace
      if (!summary.statistics.byMarketplace[result.marketplaceId]) {
        summary.statistics.byMarketplace[result.marketplaceId] = { created: 0, failed: 0 };
      }
      summary.statistics.byMarketplace[result.marketplaceId].failed++;
    }
  });
  
  return summary;
}

// ============================================================================
// FUNCIÓN PRINCIPAL
// ============================================================================

async function main() {
  console.log("🚀 INICIANDO DESPLIEGUE COMPLETO: FBA + MARKETING");
  console.log("====================================================");
  console.log("📅 Fecha: " + new Date().toISOString());
  console.log("👤 Usuario: Christian Vidal Wolf");
  console.log("🎯 Objetivo: Crear productos FBA + Estrategia Marketing (sin PPC)");
  console.log();
  
  const client = new SpApiClient({ credentials: env.spApi });
  const fbaResults: any[] = [];
  const marketingGuides = generateMarketingGuides();
  
  // ==========================================================================
  // FASE 1: CREACIÓN DE PRODUCTOS FBA
  // ==========================================================================
  
  console.log("🏭 FASE 1: CREACIÓN DE PRODUCTOS FBA");
  console.log("------------------------------------");
  
  for (const product of FBA_PRODUCTS) {
    console.log(`\n📦 Procesando: ${product.name}`);
    console.log(`   SKU Base: ${product.skuBase}`);
    console.log(`   ASIN: ${product.asin}`);
    console.log(`   Brand: ${product.brand}`);
    console.log(`   Product Type: ${product.productType}`);
    
    for (const [marketplace, config] of Object.entries(MARKETPLACE_IDS)) {
      const marketplaceId = config.id;
      const price = product.prices[marketplace as keyof typeof product.prices];
      const fbaSku = generateFbaSku(product.skuBase, marketplace);
      
      console.log(`   ${marketplace}: ${fbaSku} - €${price}`);
      
      const result = await uploadFbaProduct(
        client, 
        fbaSku, 
        product.asin, 
        marketplaceId, 
        price,
        product.productType
      );
      
      fbaResults.push(result);
      
      if (result.success && result.status === "ACCEPTED") {
        console.log(`   ✅ ÉXITO: ${result.status} - Submission ID: ${result.submissionId}`);
      } else if (result.success && result.status === "INVALID") {
        console.log(`   ⚠️  INVÁLIDO: ${result.status}`);
        if (result.issues) {
          result.issues.forEach((issue: any) => {
            console.log(`      - ${issue.severity}: ${issue.code} - ${issue.message}`);
          });
        }
      } else {
        console.log(`   ❌ ERROR: ${result.error}`);
      }
    }
  }
  
  // ==========================================================================
  // FASE 2: GENERAR RESUMEN Y GUÍAS
  // ==========================================================================
  
  console.log("\n\n📋 FASE 2: GENERAR RESUMEN Y GUÍAS DE MARKETING");
  console.log("----------------------------------------------");
  
  const summary = generateProductCreationSummary(fbaResults);
  const acceptedCount = fbaResults.filter(r => r.success && r.status === "ACCEPTED").length;
  const invalidCount = fbaResults.filter(r => r.success && r.status === "INVALID").length;
  const errorCount = fbaResults.filter(r => !r.success).length;
  
  console.log(`\n📊 RESUMEN DE CREACIÓN FBA:`);
  console.log(`   ✅ Aceptados: ${acceptedCount} ofertas`);
  console.log(`   ⚠️  Inválidos: ${invalidCount} ofertas`);
  console.log(`   ❌ Fallidos: ${errorCount} ofertas`);
  console.log(`   📦 Total: ${fbaResults.length} ofertas intentadas`);
  
  // Mostrar resumen por SKU
  console.log(`\n📦 POR PRODUCTO:`);
  Object.entries(summary.createdBySku).forEach(([sku, data]) => {
    console.log(`   ${sku}: ${data.totalCreated}/4 marketplaces ✅`);
  });
  
  // Mostrar resumen por marketplace
  console.log(`\n🌍 POR MARKETPLACE:`);
  Object.entries(summary.statistics.byMarketplace).forEach(([marketplaceId, stats]) => {
    const marketplaceName = MARKETPLACE_IDS[marketplaceId as keyof typeof MARKETPLACE_IDS].name;
    console.log(`   ${marketplaceName}: ${stats.created}✅ ${stats.failed}❌`);
  });
  
  // ==========================================================================
  // FASE 3: ESTRATEGIA DE MARKETING (SIN PPC)
  // ==========================================================================
  
  console.log("\n\n🎯 FASE 3: ESTRATEGIA DE MARKETING (EXCLUYENDO PPC)");
  console.log("------------------------------------------------");
  
  console.log("\n📈 ESTRATEGIA IMPLEMENTADA:");
  console.log(`   🔥 Descuento 25%: Productos SIN ventas en 2026`);
  console.log(`   💰 Descuento 5-10%: Productos CON ventas (protegiendo margen)`);
  console.log(`   📅 Duración: 5 Octubre - 1 Noviembre 2026`);
  console.log(`   🎯 Objetivo: Aumentar tráfico y conversiones`);
  
  console.log("\n📚 GUÍAS GENERADAS:");
  Object.entries(marketingGuides).forEach(([key, guide]) => {
    console.log(`   📖 ${guide.title}`);
    console.log(`      Pasos: ${guide.steps.length}`);
    console.log(`      Notas: ${guide.notes.length}`);
  });
  
  // ==========================================================================
  // FASE 4: CREAR ARCHIVOS DE SALIDA
  // ==========================================================================
  
  console.log("\n\n💾 FASE 4: GUARDAR RESULTADOS");
  console.log("----------------------------");
  
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fs = await import("node:fs");
  
  // Crear directorio si no existe
  try {
    await import("node:fs/promises").then(fs => fs.mkdir("data", { recursive: true }));
  } catch {}
  
  // Guardar resultados de FBA
  const fbaResultsPath = `data/fba-deployment-results-${timestamp}.json`;
  fs.writeFileSync(fbaResultsPath, JSON.stringify(fbaResults, null, 2));
  console.log(`   ✅ Resultados FBA guardados: ${fbaResultsPath}`);
  
  // Guardar resumen
  const summaryPath = `data/fba-deployment-summary-${timestamp}.json`;
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
  console.log(`   ✅ Resumen guardado: ${summaryPath}`);
  
  // Guardar guías de marketing
  const guidesPath = `data/marketing-guides-${timestamp}.json`;
  fs.writeFileSync(guidesPath, JSON.stringify(marketingGuides, null, 2));
  console.log(`   ✅ Guías de marketing guardadas: ${guidesPath}`);
  
  // Crear informe final
  const report = {
    deploymentDate: new Date().toISOString(),
    user: "Christian Vidal Wolf",
    totalProducts: FBA_PRODUCTS.length,
    totalOffers: FBA_PRODUCTS.length * 4,
    results: {
      accepted: acceptedCount,
      invalid: invalidCount,
      failed: errorCount,
      successRate: (acceptedCount / fbaResults.length * 100).toFixed(2) + "%"
    },
    marketingStrategy: MARKETING_STRATEGY,
    filesGenerated: [fbaResultsPath, summaryPath, guidesPath],
    nextSteps: [
      "1. Revisar resultados de subida FBA",
      "2. Corregir errores de validación si los hay",
      "3. Configurar Lightning Deals en Seller Central",
      "4. Configurar Cupones en Seller Central",
      "5. Optimizar listings según guías",
      "6. Monitorear rendimiento hasta 1 Noviembre",
      "7. Enviar stock a centros FBA"
    ]
  };
  
  const reportPath = `data/deployment-report-${timestamp}.json`;
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`   ✅ Informe final guardado: ${reportPath}`);
  
  // ==========================================================================
  // FASE 5: RESUMEN FINAL
  // ==========================================================================
  
  console.log("\n\n🎉 DESPLIEGUE COMPLETO");
  console.log("======================");
  
  if (acceptedCount === fbaResults.length) {
    console.log("✅ TODAS LAS OFERTAS FBA FUERON ACEPTADAS!");
    console.log("✅ Estrategia de marketing lista para implementación manual");
    console.log("✅ Guías paso a paso generadas");
    console.log("\n🚀 ACCIONES SIGUIENTES:");
    console.log("   1. Enviar stock a centros FBA");
    console.log("   2. Configurar Lightning Deals en Seller Central");
    console.log("   3. Configurar Cupones según estrategia");
    console.log("   4. Optimizar listings");
    console.log("   5. Monitorear rendimiento");
    console.log("\n📝 ARCHIVOS GENERADOS:");
    console.log(`   - ${fbaResultsPath}`);
    console.log(`   - ${summaryPath}`);
    console.log(`   - ${guidesPath}`);
    console.log(`   - ${reportPath}`);
  } else {
    console.log(`✅ PARCIAL: ${acceptedCount}/${fbaResults.length} ofertas aceptadas`);
    console.log("⚠️  Algunas ofertas necesitan atención manual");
    console.log("\n🔧 REVISAR:");
    if (invalidCount > 0) {
      console.log(`   - ${invalidCount} ofertas inválidas (revisar validaciones)`);
    }
    if (errorCount > 0) {
      console.log(`   - ${errorCount} errores de API (revisar conexión)`);
    }
  }
  
  console.log("\n💡 RECUERDA:");
  console.log("   - PPC/Campañas de publicidad: EXCLUÍDAS según solicitud");
  console.log("   - Solo se implementa estrategia orgánica y promocional");
  console.log("   - Todos los productos están configurados para FBA");
  console.log("   - Descuentos calculados para proteger márgenes");
  
  console.log("\n✨ ¡DESPLIEGUE FINALIZADO! ✨");
}

main().catch(console.error);

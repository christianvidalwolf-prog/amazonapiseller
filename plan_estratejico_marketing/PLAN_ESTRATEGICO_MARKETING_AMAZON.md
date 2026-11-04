# Propuesta de campaña Amazon sin Ads

**Estado:** propuesta para revisión; no aprobada ni aplicada en Seller Central  
**Fecha de revisión:** 12 de octubre de 2026  
**Ámbito:** promociones, selección de catálogo, contenido y medición orgánica. No incluye Amazon Ads porque esta cuenta no tiene conexión a Ads.

## Decisión ejecutiva

No recomiendo desplegar ahora descuentos del 20% sobre miles de SKU. Los archivos disponibles no alcanzan para estimar margen, elegibilidad de promociones, stock vendible actualizado ni ventas hasta la fecha de revisión. El plan anterior anunciaba un ROI de 599%, pero ese valor no es una previsión económica válida y debe descartarse.

Recomiendo una preparación corta y un piloto controlado de hasta 20 SKU en Amazon.es, seleccionado después de actualizar datos y comprobar margen. Usar cupones solo donde Seller Central confirme elegibilidad y el coste total sea rentable. Considerar Lightning Deals únicamente para SKU elegibles con suficiente stock, margen y descuento competitivo. No acumular ambas promociones en el mismo SKU durante el piloto. No cambiar listings con textos generados sin evidencia de producto.

No se ha creado ni enviado ninguna promoción. Los CSV existentes son material de trabajo, no archivos oficiales de carga de Amazon.

## Calidad y límites de los datos

Los insumos localizados son `catalogo_completo.csv` (fecha de modificación 28-09-2026) y `ventas_2026.csv` (03-10-2026). El catálogo contiene SKU, título, precio y cantidad publicada, pero no constituye inventario FBA actualizado ni informa de coste de compra, tarifa de referencia, tarifa FBA, devoluciones, margen, Buy Box, elegibilidad de cupón/deal, marketplace por fila o precio histórico. Las ventas no incluyen pedidos posteriores al 3 de octubre y no son un informe de sesiones o conversión.

Por tanto, las cifras 31.604 productos, 377 SKU vendidos y los segmentos previos son descriptivos de esos archivos y su lógica de cruce, no una selección aprobada ni cifras actuales. No deben reutilizarse como pronóstico.

## Auditoría del cálculo anterior

Se descartan los €82.599,88 de “inversión”, €577.404,38 de ingresos y ROI de 599% porque:

- Se supuso una conversión del 30% por SKU sin evidencia histórica ni método de estimación.
- El grupo E recibió ventas proyectadas aunque tiene 0% de descuento; esas ventas se sumaron al resultado de la campaña.
- Se trató el descuento sobre todas las unidades/SKU como “inversión”, sin modelar unidades incrementales.
- No se restaron coste de producto, comisiones, logística, coste del cupón/deal, devoluciones ni canibalización de ventas que se habrían producido sin promoción.
- El cálculo de ventas cruza SKU con posibles diferencias de formato y no comprueba calidad, duplicados o periodo completo.

Una evaluación posterior debe usar contribución incremental:

`beneficio incremental = (unidades con promo × contribución por unidad con promo) − (unidades base esperadas × contribución por unidad sin promo) − coste fijo de la promoción`

El piloto se amplía solo si la contribución incremental observada es positiva y no deteriora stock, Buy Box ni salud de cuenta.

## Diseño propuesto

### Fase 0: preparar una lista fiable

Actualizar, para Amazon.es y cada SKU candidato, los datos de los últimos 30–60 días y el estado actual: pedidos/unidades por fecha, sesiones y tasa de conversión cuando estén disponibles, precio y promociones recientes, Buy Box, stock FBA vendible y FBM disponible, estado del listing, devoluciones, rating/reseñas, coste de producto, tarifas Amazon y coste logístico. Identificar ASIN y relación de variación para no duplicar padres/hijos.

Excluir SKU con stock bajo o incierto, listing suprimido/inactivo, problemas de cuenta, Buy Box inestable, restricciones de categoría, margen no calculable, precio de referencia dudoso, devolución elevada o cualquier regla interna de precio suelo. No rebajar precios de forma automática. Verificar reglas aplicables de precio mínimo y precios históricos en Seller Central antes de programar una promoción.

### Fase 1: piloto de hasta 20 SKU

Seleccionar los candidatos en tres grupos operativos, sin fijar descuentos por banda de precio:

| Grupo | Señal necesaria | Acción a evaluar |
|---|---|---|
| Tráfico con conversión débil | Sesiones suficientes, conversión inferior a su referencia y listing correcto | Revisar primero contenido/Buy Box; probar cupón pequeño si el margen lo soporta |
| Conversión sana, ventas bajas | Conversión razonable, exposición limitada, stock suficiente | Mejorar contenido y visibilidad orgánica; promoción solo si aporta margen incremental |
| Producto ya vendedor | Historial de ventas y contribución positiva | No descontar por defecto; proteger contribución y stock |

Asignar SKU por ASIN/variación sin solapar cupones y deals. Reservar un grupo comparable sin promoción como control cuando haya volumen suficiente. Mantener precio de referencia y unidades base documentados. Definir por SKU el precio promocional máximo permitido a partir de coste y tarifas confirmados; si no se puede calcular, el SKU no entra.

Duración orientativa: 14 días de medición con 7–10 días de piloto promocional, ajustado al periodo que Seller Central permita y a la disponibilidad de stock. La fecha de inicio se fija después de aprobar la lista, no se hereda la fecha vencida del material anterior.

### Fase 2: evaluación y decisión

Comparar periodo piloto contra periodo base equivalente y, si existe, grupo control. Revisar unidades, ingresos netos, contribución después de descuentos y tarifas, tasa de conversión, sesiones, Buy Box, stock, devoluciones y coste total de la promoción. Separar resultado promocional de ventas orgánicas y evitar atribuir al cupón todo el cambio observado.

Reglas de decisión:

- **Ampliar:** contribución incremental positiva, stock suficiente y sin deterioro relevante de Buy Box, devoluciones o salud de cuenta.
- **Ajustar:** aumenta conversión/unidades pero la contribución es marginal o el descuento supera lo necesario.
- **Parar:** contribución negativa, stock insuficiente, caída de Buy Box, mayor devolución o riesgo de precio/política.

## Promociones y contenido

Los cupones y Lightning Deals se configuran en Seller Central y están sujetos a elegibilidad, cargos y aprobación que deben confirmarse allí. No se da por válida ninguna regla genérica de rating, stock, descuento o duración de las guías antiguas. El CSV de Mistral no es plantilla oficial de Amazon.

Para listings, hacer primero una auditoría de 10 SKU y preparar cambios basados solo en atributos comprobados, contenido existente, consultas relevantes y políticas de categoría. No publicar claims de garantía, materiales, resistencia, popularidad, reseñas, devoluciones o descuentos salvo que estén documentados y permitidos. Retirar etiquetas como `[PREMIUM]`, `[OFERTA]` y precios del título salvo que una revisión de política y categoría los autorice. No usar descripciones con marcadores de posición.

Bundles y envío gratis quedan fuera del piloto inicial: requieren comprobar compatibilidad de catálogo, logística, tarifas y configuración por marketplace.

## Medición sin conexión a Ads

No se usarán gasto, ACoS, TACoS, clics de anuncios, Sponsored Products/Brands/Display, pujas ni retargeting como entregables. La medición se limitará a pedidos/ventas, sesiones y conversión disponibles en Seller Central, precio/promoción, margen, Buy Box, inventario y devoluciones. Si faltan sesiones o costes, el informe debe marcarlos como no disponibles, no estimarlos.

El dashboard HTML existente es una maqueta con datos del plan; no es tiempo real. El CSV de seguimiento está vacío y el script de alertas solo inspecciona ese CSV local. No debe describirse como sistema de monitoreo operativo hasta conectar una fuente de datos y comprobarla.

## Criterios de entrada por SKU

Completar y aprobar antes de crear promoción:

| Campo | Requisito |
|---|---|
| Marketplace, SKU, ASIN y variación | Verificados en Seller Central |
| Precio actual e histórico promocional | Confirmados; elegibilidad revisada |
| Coste de producto y tarifas | Disponibles para calcular contribución |
| Precio promocional mínimo | Calculado por SKU y superior al suelo interno |
| Stock vendible y cobertura | Actualizados para FBA/FBM y suficientes para el piloto |
| Venta base, sesiones y conversión | Periodo y fuente documentados |
| Estado, Buy Box, rating y devoluciones | Revisados; restricciones excluidas |
| Tipo de promoción, cargos y fechas | Confirmados dentro de Seller Central |
| Responsable y aprobación | Registrados antes de enviar |

## Próximas tareas

1. Obtener snapshots actuales de inventario, precios/Buy Box y ventas/sesiones para Amazon.es.
2. Incorporar coste y tarifas por SKU para calcular precio suelo y contribución.
3. Rehacer la segmentación desde SKU normalizado, ventas por periodo y estado vendible; deduplicar y documentar exclusiones.
4. Crear una lista piloto de hasta 20 SKU con control comparable y cálculo económico revisable.
5. Verificar elegibilidad, cargos, fechas y requisitos en Seller Central.
6. Revisar manualmente cualquier cambio de contenido y eliminar claims no demostrados.
7. Ejecutar la promoción solo con aprobación explícita de la lista final; medir diariamente y cerrar con decisión de ampliar, ajustar o parar.

## Estado de implementación

| Elemento | Estado |
|---|---|
| Amazon Ads | Excluido; cuenta sin conexión a Ads |
| Plan nuevo | Propuesta de piloto, pendiente de datos y aprobación |
| Promociones en Amazon | No implementadas |
| Cambios de listings en Amazon | No implementados |
| Monitor operativo | No implementado; solo hay maqueta/plantillas locales |
| ROI | No estimable hasta incorporar costes y línea base |

## Intento de acceso API (12 octubre 2026)

Se comprobó que el proyecto tiene credenciales SP-API configuradas y que una consulta de solo lectura a FBA Inventory respondió HTTP 200 para Amazon.es con 50 filas en la primera página; las tres primeras tenían cero unidades vendibles. Esto confirma conectividad puntual, pero no la cobertura completa ni una lista de candidatos. Las lecturas posteriores necesarias para paginar inventario, obtener ventas recientes, precios/fees y costes fallaron por red en este entorno. El `.env` raíz contiene una URL Supabase de ejemplo (`xxxx.supabase.co`), no el endpoint operativo.

No se realizó ninguna escritura. El código del proyecto no incluye operaciones para crear cupones o Lightning Deals; el soporte de Ads que existe solo lista campañas, y Ads está excluido. Para implementar la promoción se necesita una integración/aplicación de promociones habilitada en Seller Central o la carga manual de la plantilla oficial aceptada por Seller Central. Hasta entonces, no es posible subir esta campaña mediante las APIs del proyecto. Tampoco se deben publicar rebajas de precio vía Listings Items como sustituto de una promoción aprobada.

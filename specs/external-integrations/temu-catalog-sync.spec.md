# Especificación SDD: alta de catálogo en Temu

## Objetivo

Preparar y publicar los 50 SKU únicos vendidos más recientemente en Amazon España,
usando el precio y el stock actuales de PrestaShop.

## Reglas de selección y fuente

- Seleccionar por `purchase-date` descendente en `ventas_2026.csv`, filtrando
  `sales-channel=Amazon.es` y deduplicando por SKU.
- Precio y stock operativos: PrestaShop, nunca Amazon.
- Nombre, ASIN, marca, categoría, dimensiones e imágenes complementarias: Amazon
  Catalog Items API cuando existan.
- Una referencia ambigua o sin coincidencia en PrestaShop queda bloqueada; no se
  permite inferir precio o stock.

## Guardrails de Temu

- Resolver la categoría y los atributos desde las plantillas de Temu; no inventar
  `catId`, `templatePid`, `refPid` ni `specId`.
- Enviar al menos tres imágenes distintas y accesibles.
- Enviar `outSkuSn` y `outGoodsSn` con un máximo de 100 caracteres.
- Enviar peso, longitud, anchura y altura como cadenas con la precisión exigida.
- Cada SKU debe referenciar entre uno y dos `specId`, todos presentes en
  `goodsProperties`.
- Usar un `costTemplateId` perteneciente a la tienda autorizada.
- La marca exige la información de trademark correspondiente cuando la plantilla
  la solicite.
- La primera ejecución solo valida; la publicación requiere un lote validado y
  un registro por producto de la respuesta de Temu.

## Estado y reanudación

Cada lote debe guardar selección, payload saneado, respuesta, `requestId` y estado
por SKU. Un reintento nunca debe volver a crear un producto que ya tenga un
`goodsId` confirmado.

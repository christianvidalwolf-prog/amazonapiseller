# Diagnóstico de los 106 SKU que siguen sin ser comprables

Fecha: 2026-11-27 · Solo lectura (`backend/scripts/ops/diagnose-nonbuyable.ts` → `diagnostico_pendientes.csv`).
Contexto: son los SKU del alta de hoy en el feed (`~/Stock`) que ya tienen precio y cantidad publicados
(cantidad 0 < qty ≤ 999, atributos presentes, sin `end_at` vencido) y aun así Amazon no los muestra.

**No hay supresión oculta.** De los 106: **104 tienen un código de error declarado** y solo 2 no lo tienen.
El problema es contenido y cumplimiento, no precio ni stock.

| Grupo | Código | SKU | Qué es | Quién lo arregla |
|---|---|---:|---|---|
| GTIN no coincide con la marca | `19098` | 53 | El EAN del producto no corresponde a la marca del ASIN | **Seller Central**: exención de GTIN o caso a soporte. No hay API |
| Documentación de joyería | `100390` | 29 | Falta documentación de categoría `ps_jewelry_es` | **Seller Central** → Cumplimiento. Plazo de Amazon |
| Producto no está en el catálogo ES | `13013` | 21 | Oferta sobre un ASIN sin página de producto en ES | **API**: ficha completa (`scripts/ops/fix-full-listing.ts`) con contenido traducido |
| URL de imagen no descargable | `300060` | 5 | El enlace de imagen no responde | **API**: subir la imagen y `set-images.ts` |
| Seguridad del producto | `18967` | 5 | Cumplimiento de seguridad | **Seller Central** |
| Sin error declarado | — | 2 | `1706VC`, `1881VC`: oferta con precio y cantidad, sin issue | Revisar a mano en Seller Central |

## Lectura

- **87 de los 106 (82 %) no los puede arreglar un script**: son expedientes que se resuelven en Seller Central
  (GTIN 53 + documentación 29 + seguridad 5). Es trabajo administrativo con plazo, y la documentación `100390`
  es la que más urge porque sin ella Amazon acaba borrando el ASIN.
- **26 sí son automatizables**: 21 fichas `13013` (requieren contenido traducido por SKU) + 5 imágenes.
- Los ficheros `grupo_*.txt` de esta carpeta tienen la lista exacta de cada bloque.

## Reparto por letra

Los códigos se solapan (un SKU puede tener `100390` y `300060`), por eso la suma (115) supera 106.

## Siguiente paso recomendado

1. Abrir un caso en Seller Central con la lista `grupo_19098.txt` (53 GTIN) — es el bloque más grande y el más rápido de resolver en bloque.
2. Subir la documentación `ps_jewelry_es` (29 SKU) antes de que venza el plazo.
3. Preparar las 21 fichas `13013` con el generador de contenido del repo y validarlas en lote.
4. Los 2 sin error, mirarlos a mano: puede ser una restricción de categoría no expuesta por la API.

# Especificación SDD: variaciones (parent/child)
**Módulo:** `listings` (variaciones)
**Versión:** 1.0.0
**Estado:** Activo

---

## 1. Propósito y alcance
Agrupar listings existentes en una familia de variantes de Amazon (`parent` + `child`) sin
crear listings nuevos: el hijo conserva su ASIN, su precio y su stock; solo se le añade la
relación con el padre y el valor de la variante. Amazon une las fichas y comparte reseñas
bajo el padre.

Herramientas (`backend/scripts/`, solo lectura por defecto):

- `npm run listing:variations -- --skus=A,B` ó `--match="regex del título"` → estado real de
  cada SKU en ES/DE/FR/IT: ASIN, productType, marca, `parentage_level`, padre, theme, color,
  tamaño y estado.
- `npm run listing:attach -- --spec=<json>` → valida (`VALIDATION_PREVIEW`) o aplica
  (`--apply`) el alta de hijos en un padre existente.

## 2. Reglas contractuales
1. **Nunca se crea un padre duplicado.** Antes de crear una familia se comprueba si ya existe
   un padre para ese producto (`listing:variations`, `parentage_level=parent`). Si existe, se
   amplía; dos padres del mismo producto parten reseñas y ranking.
2. **El PATCH es parcial.** Solo se tocan `parentage_level`, `child_parent_sku_relationship`,
   `variation_theme` y el atributo de la variante (`color`/`size`), más los `extra` del spec.
   Nunca se reenvía `purchasable_offer`, `fulfillment_availability` ni contenido: un PATCH no
   borra lo que no se envía.
3. **Valores únicos.** El valor de la variante no puede repetirse dentro de la familia; el
   script aborta si el spec tiene duplicados.
4. **Preview antes de aplicar.** `--apply` solo después de que todos los hijos devuelvan
   `VALID`. Los informes quedan en `backend/data/variaciones_<padre>_<preview|apply>_<fecha>.json`
   con el estado previo de cada hijo (permite revertir).
5. **Sin cambios de marca implícitos.** El script no toca `brand`: una marca mal declarada se
   corrige aparte, porque Amazon restringe los cambios de marca.

## 3. Errores de Amazon ya vistos (y su arreglo)
| Código | Mensaje | Causa | Arreglo |
|---|---|---|---|
| `90220` | "'Enchufe' es obligatorio y no está" | `SCULPTURE`/`HOME` exigen `power_plug_type` aunque el artículo no tenga enchufe | `extra: {"power_plug_type": "no_plug"}` en el hijo |
| `100720` | "Datos lingüísticos no válidos" | `language_tag` que no es el del marketplace (enviar `es_ES` a DE) | idioma por país: `es_ES`/`de_DE`/`fr_FR`/`it_IT` |
| `100476` | "nombre de artículo de 75 caracteres como máximo…" | título del hijo por encima de 75 caracteres con bullet points; el listing ya viene roto y bloquea cualquier PATCH | acortar `item_name` en ese país dentro del mismo PATCH |
| `4000003` | "tipo de producto no válido o no soportado" | el `productType` del hijo no existe en ese marketplace (p. ej. `FURNITURE` en IT) | excluir el país en el spec (`countries`) o cambiar productType (PUT completo, aparte) |
| `8541` / `8572` / `8566` | "los datos del listing no coinciden con el catálogo" / "el ID de producto no coincide" | intento de cambiar `brand` de un ASIN cuyo catálogo declara otra marca | imposible por API: requiere caso en Seller Central (marca) o recrear el listing con GTIN propio (ASIN nuevo). El script no lo intenta |

**Cambio de marca:** verificado el 2026-11-09 con 5 SKU de paragüeros; Amazon rechaza el PATCH en los cuatro países. No insistir: dejar la marca como está o abrir caso.

## 4. Familias
### Paragüeros (2026-11-09)
- Padre `paragueros` (existe desde antes): ES `B0DV3WSL21`, DE `B0DXQD8BCN`, FR `B0DXVQCJXG`,
  IT `B0DY884Z6T`, theme `COLOR`.
- 8 hijos originales (`299543CLM`…`299552CLM`) renombrados el 2026-11-09 de "Modelo 1-8" a
  etiquetas descriptivas localizadas (Bienvenidos Blanco/Natural, Letras Blanco/Negro,
  Mariposas Natural, Huellas Blanco, Lluvia Blanco, Panot Barcelona Gris) + 17 añadidos el
  2026-11-09 (`299542DCI` = `B0HKKL1C5N` entre ellos).
- Total: 25 hijos en ES/DE/FR y 24 en IT (`299516CLM` excluido: `FURNITURE` no soportado).
- Marca: 5 hijos (`282885CLMFBA`, `299502CLM`, `299506CLM`, `299508CLM`, `299516CLM`) siguen
  con marca ajena o vacía porque Amazon bloquea el cambio (8541/8572/8566).
- Spec versionado en `backend/scripts/variantes/specs/paragueros.json`.

## 5. Revertir un alta
`PATCH` del hijo con `parentage_level` vacío y `child_parent_sku_relationship` sin `parent_sku`
(el informe `apply` guarda el estado previo de cada SKU). Verificar después con
`listing:variations`.

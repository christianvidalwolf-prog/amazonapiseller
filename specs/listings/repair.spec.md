# Especificación SDD: reparación de bloqueos de listing
**Módulo:** `listings` (reparación)
**Versión:** 1.0.0
**Estado:** Activo

---

## 1. Alcance
Tres utilidades de reparación, todas **preview por defecto** y `--apply` para escribir. Solo
tocan el atributo necesario; nunca reenvían precio, stock ni contenido.

| Comando | Qué hace |
|---|---|
| `npm run listing:gpsr -- --code=100632 [--apply]` | Rellena `gpsr_safety_attestation` y `gpsr_manufacturer_reference` (GPSR, error `100632`) |
| `npm run listing:images -- --from-audit --repair [--apply]` | Comprueba la imagen principal (HEAD a la URL) y rellena las que faltan con la imagen MAIN del catálogo o la del mismo SKU en otro país |
| `npm run listing:audit -- --country=ES` | Auditoría en vivo de comprabilidad (ver `audit.spec.md`) |

## 2. Reglas
1. **No se inventan datos.** Si no hay imagen disponible (ni en el catálogo ni en otro país),
   el SKU se queda sin imagen y se reporta: hace falta foto real.
2. **Los issues de imagen suelen ser obsoletos.** `18320`, `20000` y `300404` pueden aparecer
   aunque el listing ya tenga una imagen `m.media-amazon.com` que responde 200. Antes de tocar
   nada, `listing:images` comprueba la URL real.
3. **GPSR necesita dos atributos** en muchos tipos de producto: la atestación
   (`gpsr_safety_attestation: true`) y la referencia del fabricante
   (`gpsr_manufacturer_reference: { gpsr_manufacturer_email_address }`). Con solo la atestación
   Amazon mantiene el `100632`.
4. Un SKU puede estar bloqueado por varios códigos a la vez: arreglar uno no lo desbloquea
   mientras quede otro (p. ej. `100390` documentación de joyería).

## 3. Bloqueos que NO se pueden resolver por API (requieren acción humana)
| Código | Significado | Acción |
|---|---|---|
| `100390` | Falta documentación `ps_jewelry_es` (joyería/minerales) | Subir los documentos en Seller Central; es por cuenta/categoría |
| `19098` | GTIN no coincide con la marca del ASIN | Caso en Brand Registry |
| `18782` | Producto excluido por política | Apelación |
| `18555` / `18701` | Precio anómalamente alto | Decidir precio correcto |
| `990003` | La imagen principal muestra otro producto | Foto correcta |
| `8541` | Datos del listing distintos a los del catálogo | Brand Registry / caso |
| `100473` / `100470` | Frases prohibidas o palabra repetida en el título | Se puede automatizar (pendiente) |
| `100476` | Título de más de 75 caracteres con viñetas | Acortar el título. Aplica en **ES y DE** (no solo DE) |

## 4. Contenido (título, viñetas, descripción)
`npm run listing:content -- --spec=<json> [--countries=ES,DE] [--apply]` reescribe
`item_name`, `bullet_point` y `product_description` de un SKU en varios países desde un spec
localizado (`backend/scripts/contenido/<SKU>.json`). Valida longitudes por país antes de enviar y
no toca precio, stock, imágenes ni variantes. En FR/IT el listing puede no tener contenido
propio (heredaba el del catálogo): tras el PATCH pasa a tener el suyo, localizado.

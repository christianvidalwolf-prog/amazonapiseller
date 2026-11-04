# Cdiscount (Octopia Seller API v2): productos padre + variantes, aplicado a marcos de fotos

Fecha: 2026-10-22 · Tarea `task_29c267dd0d6b` · Investigación de solo lectura.

Durante la investigación no se hizo ningún POST/PUT/PATCH a Octopia. Solo hubo llamadas de lectura: el token OAuth, `GET /seller/v2/categories` paginado (8 255 categorías) y `GET /seller/v2/categories/{ref}/properties` de las categorías de marcos. Las respuestas en bruto están en el scratchpad de la sesión (`.../scratchpad/octo/categories.json`, `props_0C0H01.json`, `props_0C0H02.json`, `props_0C0H03.json`), fuera del repo.

## Fuentes

| Id | Fuente |
| --- | --- |
| [SPEC] | OpenAPI oficial "API REST Seller V2", descargada el 2026-10-22 de `https://developer.octopia-io.net/wp-json/octopia/v1/download/sellers` (YAML, 659 KB). Las líneas citadas `SPEC:n` son de esa descarga. |
| [LIVE] | `GET https://api.octopia-io.net/seller/v2/categories…` y `…/categories/{ref}/properties` con las credenciales de `cdiscount/.env`, ejecutado el 2026-10-22. |
| [SKILL] | `~/.claude/skills/cdiscount-product-creation/SKILL.md` y `references/octopia-api-notes.md` (quirks verificados en producción). |
| [ERR] | Tabla de errores de producto: https://developer.octopia-io.net/api-reference/product-management/product-error-report/ |
| [LGW] | Lengow (integrador de Octopia), "Cdiscount – Attributes / Variations": https://help.lengow.com/hc/en-us/articles/8991859058076-Cdiscount-Attributes-Variations y "Error EAN : Vous avez choisi un EAN déjà utilisé sur un produit d'une autre couleur": https://help.lengow.com/hc/en-us/articles/8989538945308 . Es una fuente secundaria: WebFetch devolvió 403 y el contenido se tomó del resumen del buscador. |
| [PLT] | PlentyONE, "Octopia: Cdiscount Integration": https://knowledge.plentyone.com/en-gb/manual/main/markets/cdiscount-layer-integration.html |
| Repo | Archivos citados como `ruta:línea`. |

---

## 1. Modelo de datos padre/hijos

- **No existe un producto padre propio.** Octopia no tiene una ficha "parent" como Amazon (`parentage_level=parent`). Una familia de variantes es el conjunto de fichas que comparten el mismo string `variantGroupReference`.
  - Regla en la spec: *"If you are creating a variant product: Use GTIN field to determine the public identifier of the product. Use variantGroupReference field to determine the parent product linking a variant family"* (SPEC:1186-1189).
  - Producto estándar: *"Use gtin attribute only"* (SPEC:1183-1184).
  - El campo es un `string` libre en el payload de envío (SPEC:13953-13955). También aparece en el informe de integración (SPEC:1422), en el producto del referencial (SPEC:13858-13860) y por vendedor en `ReferentialSeller` (SPEC:13879-13881).
- **Cada hijo es un producto completo**, con su `gtin`, `title`, `description`, imágenes, `categoryCode` y `attributes`. El "padre" es solo el valor compartido; no se envía ninguna ficha para él y no lleva EAN.
- **Valor del agrupador.** Lo elige el vendedor. [SKILL] usa el ASIN padre de Amazon como identificador de familia (SKILL.md:48-50). Para marcos se recomienda un valor estable y propio, p. ej. el SKU modelo sin talla (`MARCO-MADERA-NEGRO`) o el ASIN padre de Amazon si ya existe.
- **Atributos de variación.** No hay una lista fija: depende de la categoría.
  - `GET /categories/{ref}` → `isVariant: true|false`, "whether the category is variant" (SPEC:14268-14270).
  - `GET /categories/{ref}/properties` → por propiedad `isVariation` ("should lead to a variant product") e `isSize` (SPEC:14327-14333), además de `necessity` (Mandatory, Recommended u Optional), `isRanged` y `choices`.
  - Las variaciones se envían como `attributes: [{propertyReference, values[]}]` normales (SPEC:13433-13452). No hay un campo "variationTheme".
  - En categorías variantes, `variantGroupReference` es obligatorio (`ER400-7480`) y hay que seguir enviándolo en cada reenvío, o Cdiscount deja caer el producto (SKILL.md:48-50).
  - Las propiedades de variación que falten dan `ER400-6067`, cuyo `field` es el `propertyReference` (SKILL.md:52-54).
  - Ejemplo real de categoría variante: `0Z0102 BAGUE - ANNEAU`, con `3263` Couleur(s) y `46830` Taille bijou (octopia-api-notes.md:35-43).
- **Taille/couleur.** Según [LGW], Octopia/Cdiscount solo muestra como selector las variaciones de **talla**, y solo en algunas familias (moda, deporte, anillos, calzado). Color y talla son obligatorios en esas fichas. El título no debe repetir la talla y la descripción debe ser común a toda la familia y no mencionar talla ni color.

## 2. Endpoints y flujo exacto

Base: `https://api.octopia-io.net/seller/v2`. Token: `POST https://auth.octopia.com/auth/realms/maas/protocol/openid-connect/token` (`client_credentials`). Cabeceras: `Authorization: Bearer`, `SellerId`, `SalesChannelId: CDISFR` (`cdiscount_client.py:16-17`, `cdiscount_client.py:45-55`).

| Paso | Llamada | Notas |
| --- | --- | --- |
| 0 | `GET /categories/{ref}` y `GET /categories/{ref}/properties` (`Accept-Language: fr-FR`) | Saber si es `isVariant` y qué propiedades son `Mandatory` o `isVariation`. En la lista hace falta `fields=label,categoryReference,level,isVariant` (octopia-api-notes.md:28-33). |
| 1 | `POST /products-integration` con `Accept-Language: fr-FR` (obligatorio) | Hay que enviar **todos los hijos** de la familia, cada uno con el mismo `variantGroupReference`. Responde `202` con `{packageId}` (SPEC:1161-1240). *"Only products with fr-FR language will be available for Cdiscount"* (SPEC:1179). Máximo 10 000 items por llamada (SPEC:1208), aunque en la práctica conviene ≤25 (ver §5). |
| 2 | `GET /products-integration-reports?packageId=…` | Cada item termina en `Refused`, `Validated` o `Integrated` y trae `operationType` `Creation`, `Modification` o `Identical` (SPEC:1269-1300). Solo cuenta `Integrated` **por item** (SKILL.md:12, 72-74). |
| 3 | `POST /offer-packages` `{"packageType":"Upsert"}` | El id del paquete viene en la cabecera `content-location` (`cdiscount_client.py:117-131`). |
| 4 | `POST /offer-packages/{id}/offer-requests` | Va **una oferta por hijo**, con `product.gtin` = EAN del hijo y `sellerExternalReference` = SKU del hijo (SPEC:10629-10670, `Offers.Product` SPEC:10727-10740). El "padre" no tiene oferta. |
| 5 | `PATCH /offer-packages/{id}` `{"state":"Ready"}` | `cdiscount_client.py:177-182` |
| 6 | `GET /offer-packages/{id}/offer-requests-results` | Hay que exigir `integrationStatus: Integrated` (`cdiscount_client.py:184-208`, SKILL.md:72-80). |
| 7 | `GET /offers?salesChannelId=CDISFR&sellerExternalReferences={sku}` | Verificación final. |

Formato JSON. La API v2 no usa XML; el XML/zip de la antigua API SOAP `mp.cdiscount.com` está retirado según [PLT].

### Ejemplo: 1 familia ("padre" = `variantGroupReference`) + 3 hijos

El ejemplo usa marcos de madera negros en 3 tamaños de foto. Los EAN son ficticios de ejemplo; hay que sustituirlos por los EAN reales de cada SKU. Los `propertyReference` son los reales de la categoría `0C0H01 CADRE PHOTO` [LIVE].

**Paso 1: `POST /seller/v2/products-integration`** (cabeceras `Accept-Language: fr-FR`, `SellerId`, `SalesChannelId`)

```json
{
  "products": [
    {
      "gtin": "8400000000011",
      "sellerProductReference": "MARCO-MAD-NEG-13X18",
      "variantGroupReference": "MARCO-MAD-NEG",
      "title": "Cadre photo en bois noir pour photo 13 x 18 cm, à poser ou à suspendre",
      "description": "Cadre photo en bois massif finition noire mate, vitre de protection, pied chevalet amovible et attache murale. Se pose sur un meuble ou se suspend au mur, format portrait ou paysage.",
      "brand": "MARCA",
      "categoryCode": "0C0H01",
      "sellerPictureUrls": [
        {"index": 1, "url": "https://cdn.example.com/marcos/mad-neg-13x18-1.jpg"},
        {"index": 2, "url": "https://cdn.example.com/marcos/mad-neg-13x18-2.jpg"}
      ],
      "attributes": [
        {"propertyReference": "36613", "values": ["13 x 18 cm"]},
        {"propertyReference": "3264",  "values": ["Noir"]},
        {"propertyReference": "3263",  "values": ["Noir"]},
        {"propertyReference": "36612", "values": ["1 photo"]},
        {"propertyReference": "24062", "values": ["Bois massif"]},
        {"propertyReference": "40267", "values": ["A poser"]},
        {"propertyReference": "24063", "values": ["Rectangulaire"]},
        {"propertyReference": "9465",  "values": ["17 x 22 cm"]}
      ]
    },
    {
      "gtin": "8400000000028",
      "sellerProductReference": "MARCO-MAD-NEG-20X25",
      "variantGroupReference": "MARCO-MAD-NEG",
      "title": "Cadre photo en bois noir pour photo 20 x 25 cm, à poser ou à suspendre",
      "description": "Cadre photo en bois massif finition noire mate, vitre de protection, pied chevalet amovible et attache murale. Se pose sur un meuble ou se suspend au mur, format portrait ou paysage.",
      "brand": "MARCA",
      "categoryCode": "0C0H01",
      "sellerPictureUrls": [
        {"index": 1, "url": "https://cdn.example.com/marcos/mad-neg-20x25-1.jpg"}
      ],
      "attributes": [
        {"propertyReference": "36613", "values": ["20 x 25 cm"]},
        {"propertyReference": "3264",  "values": ["Noir"]},
        {"propertyReference": "3263",  "values": ["Noir"]},
        {"propertyReference": "36612", "values": ["1 photo"]},
        {"propertyReference": "24062", "values": ["Bois massif"]},
        {"propertyReference": "40267", "values": ["A poser"]},
        {"propertyReference": "24063", "values": ["Rectangulaire"]},
        {"propertyReference": "9465",  "values": ["24 x 29 cm"]}
      ]
    },
    {
      "gtin": "8400000000035",
      "sellerProductReference": "MARCO-MAD-NEG-30X40",
      "variantGroupReference": "MARCO-MAD-NEG",
      "title": "Cadre photo en bois noir pour photo 30 x 40 cm, à suspendre",
      "description": "Cadre photo en bois massif finition noire mate, vitre de protection, pied chevalet amovible et attache murale. Se pose sur un meuble ou se suspend au mur, format portrait ou paysage.",
      "brand": "MARCA",
      "categoryCode": "0C0H01",
      "sellerPictureUrls": [
        {"index": 1, "url": "https://cdn.example.com/marcos/mad-neg-30x40-1.jpg"}
      ],
      "attributes": [
        {"propertyReference": "36613", "values": ["30 x 40 cm"]},
        {"propertyReference": "3264",  "values": ["Noir"]},
        {"propertyReference": "3263",  "values": ["Noir"]},
        {"propertyReference": "36612", "values": ["1 photo"]},
        {"propertyReference": "24062", "values": ["Bois massif"]},
        {"propertyReference": "40267", "values": ["A suspendre"]},
        {"propertyReference": "24063", "values": ["Rectangulaire"]},
        {"propertyReference": "9465",  "values": ["34 x 44 cm"]}
      ]
    }
  ]
}
```

Los títulos incluyen el tamaño a propósito. `0C0H01` no es categoría variante (§3), así que cada ficha se muestra por separado y sin el tamaño no habría forma de distinguirlas. En una categoría con `isVariant: true` habría que quitar la talla del título [LGW].

**Pasos 3 a 5: ofertas, una por hijo** (`POST /seller/v2/offer-packages/{id}/offer-requests`). Usa el mismo formato que ya produce `cdiscount_client.py:139-171`:

```json
[
  {"sellerExternalReference": "MARCO-MAD-NEG-13X18", "product": {"gtin": "8400000000011"}, "condition": "New",
   "price": {"price": 12.95, "currencyCode": "EUR", "taxes": [{"code": "vat", "type": "Rate", "value": 0.2}, {"code": "ecoTax", "type": "Amount", "value": 0.0}, {"code": "deaTax", "type": "Amount", "value": 0.0}]},
   "quantity": 10, "preparationTime": 2, "deliveryModes": [{"code": "THD", "cost": 4.99, "additionalCost": 0.0}]},
  {"sellerExternalReference": "MARCO-MAD-NEG-20X25", "product": {"gtin": "8400000000028"}, "condition": "New",
   "price": {"price": 16.95, "currencyCode": "EUR", "taxes": [{"code": "vat", "type": "Rate", "value": 0.2}, {"code": "ecoTax", "type": "Amount", "value": 0.0}, {"code": "deaTax", "type": "Amount", "value": 0.0}]},
   "quantity": 10, "preparationTime": 2, "deliveryModes": [{"code": "THD", "cost": 4.99, "additionalCost": 0.0}]},
  {"sellerExternalReference": "MARCO-MAD-NEG-30X40", "product": {"gtin": "8400000000035"}, "condition": "New",
   "price": {"price": 24.95, "currencyCode": "EUR", "taxes": [{"code": "vat", "type": "Rate", "value": 0.2}, {"code": "ecoTax", "type": "Amount", "value": 0.0}, {"code": "deaTax", "type": "Amount", "value": 0.0}]},
   "quantity": 10, "preparationTime": 2, "deliveryModes": [{"code": "THD", "cost": 4.99, "additionalCost": 0.0}]}
]
```

Después: `PATCH /offer-packages/{id}` `{"state":"Ready"}` y polling de `offer-requests-results`.

## 3. Categoría Cdiscount y atributos para marcos de fotos [LIVE]

| Ref | Label | Nivel | isVariant | Marca obligatoria |
| --- | --- | --- | --- | --- |
| **`0C0H01`** | **CADRE PHOTO** (padre `0C0H` DECORATION MURALE - TABLEAU - CADRE PHOTO - STICKER) | 3 | **false** | false |
| `0C0H02` | PORTE PHOTO | 3 | false | false |
| `0C0H03` | PELE-MELE PHOTO (multivista / collage) | 3 | false | false |
| `120C01` | CADRE PHOTO NUMERIQUE (electrónico, no aplica) | 3 | false | **true** |
| `1A0902` | BAGUETTE D'ENCADREMENT - MARQUISE - CAISSE AMERICAINE | 3 | false | false |
| `1A0905` | KIT ENCADREMENT | 3 | false | false |

**Hallazgo principal:** ninguna categoría de marcos es variante. `0C0H01` tiene `isVariant: false`, **0 propiedades `Mandatory`** y **0 propiedades `isVariation: true`**. Lo mismo ocurre en `0C0H02` y `0C0H03`. Consecuencias:

- No hay propiedad de talla ni color que Cdiscount use como selector en marcos. `variantGroupReference` es un campo válido del payload, pero en una categoría no variante es probable que no agrupe nada en la página de producto: cada hijo saldría como ficha independiente. **No está verificado en vivo**, porque eso requiere un POST y estaba prohibido. Antes de construir nada hay que probar con 1 familia de 2 o 3 EAN y revisar el informe y la página en cdiscount.fr.
- Por esta categoría no se rechaza ninguna ficha por atributos. Los rechazos esperables son `CategorizationError` (título o descripción que no justifican "cadre photo"), imágenes, EAN y cuota (SKILL.md:39-46).

Atributos de `0C0H01` que conviene enviar (todos `Recommended`, ninguno obligatorio):

| propertyReference | Label | Tipo / valores |
| --- | --- | --- |
| `36613` | Dimensions de la photo | lista múltiple: `6 x 9 cm`, `9 x 13 cm`, `10 x 15 cm`, `13 x 18 cm`, `15 x 20 cm`, `18 x 24 cm`, `20 x 25 cm`, `20 x 30 cm`, `21 x 29,7 cm`, `24 x 30 cm`, `29,7 x 42 cm`, `30 x 40 cm`, `40 x 50 cm`, `50 x 70 cm`, `70 x 100 cm`… (34 valores, ver `props_0C0H01.json`) |
| `3264` | Couleur principale | lista: Noir, Orange, Beige, Blanc, Bleu, Gris, Jaune, Marron, Rose, Rouge, Vert, Violet, Multicolore |
| `36612` | Capacité - Nombre de vues | `1 photo`, `2 à 4 photos`, `5 à 10 photos`, `Plus de 10 photos` |
| `24063` | Forme - Général | Carré, Rectangulaire, Rond, Ovale… |
| `9465` / `24069` | Dimensions | texto libre |
| `36904` | Finition & Décor | texto libre |
| `19390` | Plus produit | texto libre |
| `26158` | Avertissements de sécurité | texto libre |
| `47456` / `47457` / `47458` | Fabricant: nom, adresse postale, e-mail | texto libre (GPSR) |
| `999999` / `999998` / `999997` / `999996` | Dimension max / medium / min (cm), Poids emballé (kg) | numérico |

Opcionales útiles: `3263` Couleur(s) (texto), `24062` Matière de la structure (lista: Bois massif, Métal, Plastique - Résine, Aluminium…), `40267` Type d'installation (A poser / A suspendre), `35522` Style, `9438` Type de pièce, `11429` Pays d'origine.

## 4. Qué soporta ya el código y qué falta

| Pieza | Estado |
| --- | --- |
| `cdiscount_client.py` (raíz, **API v2 real**) | Token OAuth y cabeceras correctas (`:16-55`). `create_products(products)` envía `{"products": [...]}` con `Accept-Language: fr-FR` (`:210-222`); como acepta dicts tal cual, **ya puede llevar `variantGroupReference` y `attributes`**. Las ofertas (`:117-208`) son Upsert por EAN, lo que vale para hijos. **Falta:** lectura de `products-integration-reports`, `GET /categories/{ref}` y `/properties`, y el control de cuota. `create_products` solo acepta `200/202`. |
| `cdiscount/api_client.py` | **Apunta a una API inexistente o legacy**: `mp.cdiscount.com` con `/OpenApi/products`, `Api-Token` y basic auth (`config.py:27-30`, `api_client.py:56-91`, `:297-343`). `/products`, `/offers` y `/categories/{id}/attributes` no son endpoints de Octopia v2. No sirve para variantes ni para crear productos tal como está. |
| `cdiscount/product_creator.py` / `product_creator_optimized.py` | Construyen un payload propio en PascalCase (`Sku`, `Ean`, `Name`, `CategoryId`, `Images`, `AdditionalAttributes`) (`product_creator.py:355-393`, `product_creator_optimized.py:275-311`) que **no coincide con `SubmitProductsCommand`** (SPEC:13907-13960). No hay `variantGroupReference`, `attributes[{propertyReference, values}]`, `sellerPictureUrls[{index,url}]` ni `categoryCode`. Llaman a `api_client.create_product` (`product_creator.py:148`, `product_creator_optimized.py:159`) y mezclan precio y stock en la ficha, cuando en Octopia van en la oferta. |
| `cdiscount/config.py` | `CATEGORY_MAPPING` y `REQUIRED_ATTRIBUTES` son placeholders (`"Hogar": "20"`…) (`config.py:68-81`), no códigos reales de Octopia. |
| `cdiscount/validation.py` | El EAN de 8, 13 o 14 dígitos con checksum es reutilizable (`validation.py:158-222`). El checksum inválido solo genera un *warning* (`:179-180`) y debería ser error. No valida imágenes, `categoryCode` ni propiedades de categoría. |
| Skill `cdiscount-product-creation` | Documenta el flujo v2 completo, los errores `ER400-7480` / `ER400-6067` y los quirks (reports ≤25 por paquete, cuota ≈25 fichas/h, `?gtin=`). Es la referencia correcta. |

**Falta para marcos con variantes:**

1. Un builder `SubmitProductsCommand` por hijo, con `variantGroupReference` común, `attributes` mapeados (talla de foto → `36613`, color → `3264`/`3263`, material → `24062`) y validación contra `choices`.
2. Lectura de `GET /categories/{ref}` y `/properties`, con caché, para decidir si añadir `variantGroupReference` y qué propiedades son obligatorias.
3. Polling de `products-integration-reports` que marque solo los items `Integrated` y deje el resto como reintentable.
4. Agrupar el envío por familia: todos los hijos de una familia en el mismo paquete de ≤25 items.
5. Ofertas por hijo solo después de que su ficha esté `Integrated`.
6. La fuente de datos de las familias (SKU padre e hijos con EAN, tamaño, color e imágenes). Probablemente viene de la relación padre/hijo de Amazon, pero no está en el alcance de esta tarea.

## 5. Riesgos y validaciones

- **El agrupamiento puede no tener efecto.** `0C0H01` no es variante, así que puede que no aparezca un selector de tamaño en cdiscount.fr. Hay que probarlo con una familia antes de invertir en desarrollo (§3). Si no agrupa, la alternativa es publicar cada tamaño como ficha independiente con el tamaño en el título.
- **EAN obligatorio y único por hijo.** El `gtin` identifica cada variante (SPEC:1186-1189). Si un EAN ya existe en Cdiscount con otro color o atributo, se rechaza: "Vous avez choisi un EAN déjà utilisé sur un produit d'une autre couleur" [LGW]. Si ya existe la ficha y no somos los creadores, solo podemos poner oferta y no modificar contenido (`GET /products?gtin=`; `sellerProductReference` se ignora como filtro, SKILL.md:68). No hay soporte sin EAN.
- **Tipo de `gtin`.** En `SubmitProductsCommand` aparece como `integer` (SPEC:13912-13915), pero en los ejemplos e informes es string. Enviarlo como integer haría perder los ceros iniciales de EAN-13 que empiezan por 0. Hay que enviarlo como string de 13 dígitos, que es lo que ya hace el flujo verificado (SKILL.md:27).
- **Imágenes.** `sellerPictureUrls[{index,url}]` debe ser una URL pública sin login ni redirect, de 500×500 a 3000×3000 px, ≤5 MB, en jpg, png, gif, bmp o webp (SKILL.md:82-88). Si falta, el error es `MissingField SellerPicture_1`. Cada hijo necesita sus propias imágenes, porque cada uno es una ficha completa.
- **Categorización.** El título debe nombrar el tipo de producto de la categoría ("Cadre photo…"). La descripción no debe contradecir la categoría. El título tiene un máximo de 132 caracteres y debe cortarse en límite de palabra (SKILL.md:39-46, 58).
- **Cuota y verificación.** Hay unas 25 fichas por hora; por encima, `Refused / QuotaExceeded`. Los reports devuelven como máximo 25 items por paquete y no paginan, así que hay que enviar lotes de ≤25 (SKILL.md:62-70). Una familia grande (>25 tamaños o colores) necesita varios paquetes con el mismo `variantGroupReference`.
- **Asincronía.** Un `202 packageId` no significa que la ficha esté creada. Hay que exigir `Integrated` por item, y una oferta antes de integrar la ficha da `Product - non-existent` (SKILL.md:12, 101-102).
- **Idioma.** Solo las fichas en `fr-FR` llegan a Cdiscount (SPEC:1179).
- **Reenvíos.** En categorías variantes hay que seguir enviando `variantGroupReference` en cada actualización (SKILL.md:48-50).
- **Producción compartida.** No hay sandbox v2 en uso: cualquier POST en `api.octopia-io.net` es producción. La prueba de la familia piloto requiere autorización explícita.

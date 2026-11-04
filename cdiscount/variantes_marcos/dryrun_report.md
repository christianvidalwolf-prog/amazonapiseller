# Dry-run: familia de marcos ROCKING GIFTS para Cdiscount

Generado: 2026-10-22T22:49:13 con `build_family.py --dry-run`. Solo lecturas (GET a Octopia y a las URLs de imagen); no se ha escrito nada en Cdiscount.

- `variantGroupReference`: `RG-MARCO-CLASICO-FILETE` (modelo de la línea "Vintage Bicolor" de dcasa: marco clásico con filete). Es un valor propio y estable; no se usa el ASIN porque en Amazon estos 8 hijos no tienen ASIN padre.
- Categoría: `0C0H01` CADRE PHOTO. `isVariant=false` y sin propiedades `isVariation`, así que el agrupador puede no mostrar selector en cdiscount.fr; por eso cada título lleva tamaño y color.
- Stock: `DataWeb20261021.csv` (dcasa), regla de `update_cdisc_stock.py` (≤3 → 0) y tope 99.
- Precio: no hay regla Cdiscount en el código. Si el SKU ya tiene oferta en Cdiscount se mantiene su precio (columna Precio = `vivo`); si no, se usa el precio Amazon ES marcado `PENDIENTE`.
- GPSR: `47456` = ROCKING GIFTS. Dirección (`47457`) y e-mail (`47458`) del fabricante: PENDIENTE (no están en el repo; definir CDISCOUNT_GPSR_ADDRESS, CDISCOUNT_GPSR_EMAIL).
- Propiedades de la categoría leídas en vivo: 59.

## Validaciones por hijo

| SKU | EAN | Checksum | Título (long.) | Imagen HEAD/px | Choices | Ficha en Cdiscount (`GET /products?gtin=`) | Oferta existente (precio / stock / prep.) | Precio payload (ES) | Stock dcasa → payload |
|---|---|---|---|---|---|---|---|---|---|
| 309413CLM | 8435767720991 | OK | OK (111) | OK 200/800x800 | OK | SÍ `AADVY60455` cat `0C0H01` grupo `None` | SÍ Active 18.85 € / 99 / 3 d | 18.85 vivo (12.85) | 876 → 99 |
| 309414CLM | 8435767721189 | OK | OK (111) | OK 200/800x800 | OK | SÍ `AADVY82688` cat `0C0H02` grupo `None` | SÍ Active 19.65 € / 99 / 3 d | 19.65 vivo (13.65) | 474 → 99 |
| 309415CLM | 8435767721400 | OK | OK (111) | OK 200/800x800 | OK | SÍ `AADVY60463` cat `0C0H01` grupo `None` | SÍ Active 21.45 € / 99 / 3 d | 21.45 vivo (15.45) | 426 → 99 |
| 309416CLM | 8435767721592 | OK | OK (111) | OK 200/800x800 | OK | SÍ `AADVY60452` cat `0C0H01` grupo `None` | SÍ Active 23.25 € / 99 / 3 d | 23.25 vivo (17.25) | 246 → 99 |
| 309417CLM | 8435767721004 | OK | OK (110) | OK 200/800x800 | OK | SÍ `AADVY60474` cat `0C0H01` grupo `None` | SÍ Active 18.85 € / 99 / 3 d | 18.85 vivo (12.85) | 561 → 99 |
| 309418CLM | 8435767721196 | OK | OK (110) | OK 200/800x800 | OK | SÍ `AADVY60470` cat `0C0H01` grupo `None` | SÍ Active 19.65 € / 99 / 3 d | 19.65 vivo (13.65) | 617 → 99 |
| 309419CLM | 8435767721417 | OK | OK (110) | OK 200/800x800 | OK | SÍ `AADVY60479` cat `0C0H02` grupo `None` | SÍ Active 21.45 € / 99 / 3 d | 21.45 vivo (15.45) | 556 → 99 |
| 309420CLM | 8435767721608 | OK | OK (110) | OK 200/800x800 | OK | SÍ `AADVY60457` cat `0C0H01` grupo `None` | SÍ Active 23.25 € / 99 / 3 d | 23.25 vivo (17.25) | 336 → 99 |

## Títulos

- `309413CLM`: Cadre photo 10 x 15 cm classique en plastique effet bois marron et doré, à poser ou à suspendre - ROCKING GIFTS
- `309414CLM`: Cadre photo 13 x 18 cm classique en plastique effet bois marron et doré, à poser ou à suspendre - ROCKING GIFTS
- `309415CLM`: Cadre photo 15 x 20 cm classique en plastique effet bois marron et doré, à poser ou à suspendre - ROCKING GIFTS
- `309416CLM`: Cadre photo 20 x 25 cm classique en plastique effet bois marron et doré, à poser ou à suspendre - ROCKING GIFTS
- `309417CLM`: Cadre photo 10 x 15 cm classique en plastique effet bois vert et beige, à poser ou à suspendre - ROCKING GIFTS
- `309418CLM`: Cadre photo 13 x 18 cm classique en plastique effet bois vert et beige, à poser ou à suspendre - ROCKING GIFTS
- `309419CLM`: Cadre photo 15 x 20 cm classique en plastique effet bois vert et beige, à poser ou à suspendre - ROCKING GIFTS
- `309420CLM`: Cadre photo 20 x 25 cm classique en plastique effet bois vert et beige, à poser ou à suspendre - ROCKING GIFTS

## Lectura del resultado

- 8 de 8 hijos pasan EAN, título, imagen y choices.
- 8 de 8 EAN ya tienen ficha en Cdiscount. Con `--apply` el envío de esos será una `Modification` de la ficha existente (añade `variantGroupReference` y atributos) si somos sus creadores; si no lo somos, Octopia ignorará el contenido y solo valdrá la oferta.
- 8 de 8 SKU ya tienen oferta en Cdiscount (contradice `familia_propuesta.md`, que los daba por ausentes porque miró `cdisc precio.xlsx`). El payload mantiene su precio vivo para no rebajarlos al precio ES.
- Fichas en otra categoría que `0C0H01`: 309414CLM (0C0H02), 309419CLM (0C0H02). El envío pide `0C0H01`; Octopia decide si recategoriza.
- `--apply` solo crea la oferta de un hijo cuando su ficha sale `Integrated` en `/products-integration-reports`; los demás quedan en `apply_log.json` para reintentar.

## Comando para el piloto (2 hijos, uno de cada color)

```bash
cd /Users/christianvidalwolf/orca/amazonapiseller
python3 cdiscount/variantes_marcos/build_family.py --apply --only 309413CLM,309417CLM
```

Escribe en producción (Octopia no tiene sandbox v2) y requiere autorización explícita. Con fichas y ofertas ya existentes, el piloto mide sobre todo si `variantGroupReference` agrupa en una categoría no variante; el upsert de ofertas mantiene el precio vivo y solo cambiaría el plazo de preparación (vivo vs. payload) si difieren.

# Especificación SDD: auditoría de listings publicados
**Módulo:** `listings` (estado real)
**Versión:** 1.0.0
**Estado:** Activo

---

## 1. Propósito
Saber **cuántos listings se pueden comprar de verdad** (`BUYABLE`) y por qué no los demás.
El informe de catálogo (`catalogo_completo.csv`) da el estado `Active/Inactive/Incomplete`
del último informe programado, pero no distingue un listing publicado de uno suprimido ni
un `Active` sin stock. Esta auditoría lo consulta en vivo.

`npm run listing:audit -- --country=ES [--status=all] [--match="regex"] [--out=fichero.csv]`

Solo lectura: `searchListingsItems` con `identifiers` (20 SKU por llamada, lotes con reintento
en 429) e `includedData=summaries,issues`.

## 2. Definiciones
- **Activo**: fila con `status=Active` en el informe de catálogo del marketplace.
- **Comprable**: el listing incluye `BUYABLE` en `summaries[].status`.
- **Sin stock**: `DISCOVERABLE` sin `BUYABLE` y sin ningún issue `ERROR` → la oferta está
  publicada con `fulfillment_availability.quantity = 0` (FBM) o el SKU FBA no tiene unidades.
- **Con error**: tiene al menos un issue `severity=ERROR`; puede seguir siendo comprable.

## 3. Resultado de referencia (ES, 2026-11-09)
- 12.508 SKU `Active` consultados (5 no existen ya en Amazon → filas obsoletas del informe).
- **11.512 comprables (92 %)**; 996 no comprables.
- 811 sin stock · 185 con error.
- Errores más frecuentes: `100581` imagen con texto/logo (577), `18027` imagen principal con
  texto (301), `18320` sin imagen principal válida (270), `90220` atributo obligatorio (109),
  `100588` fondo blanco en imagen de variante (86), `8541` datos distintos al catálogo (85),
  `100473` frases prohibidas en el título (83), `20000`/`300404` imagen inaccesible (65/55),
  `18155` precio bajo el mínimo (62), `100893` variante sin atributos (46).
- Familia de minerales (Vives Cortada, sufijos VC/VCI/VCT/VCFBA/VCIFBA/RGVC/RGVCFBA):
  1.900 activos, 1.804 comprables (94 %); 65 sin stock y 31 con error.
- 244 SKU de minerales **no activos con cantidad > 0** en el informe: candidatos a reactivar.

## 4. Reglas
1. La fuente de verdad del estado es Amazon en vivo, no el CSV; el CSV sirve para el universo.
2. Un `DISCOVERABLE` sin error no es un problema de contenido: es stock. No se arregla
   reescribiendo el listing, se arregla publicando cantidad (feed de las 9:00) o reponiendo FBA.
3. Los SKU que la API no devuelve (`NOT_FOUND`) son filas obsoletas: se reportan aparte y no
   se cuentan como activos.

# Contexto común · Tendencias Amazon Alemania 2027

**Proyecto:** detector de tendencias para Amazon.de · **Fecha de corte:** 18-dic-2026
**Categorías:** (A) **juguetes para niños de menos de 8 años** y (B) **cosmética infantil**.
**Coordinador:** sesión principal de OpenCode en `amazonapiseller`. **20 workers** (ver reparto abajo).

## 1. Quién somos

- Vendedor en Amazon **ES/DE/FR/IT** (marcas propias tipo ROCKING GIFTS, Vidal Regalos,
  CIAL LAMA, Signes Grimalt). Operamos con **FBA** y envío propio.
- Catálogo actual: **decoración, regalo, minerales, textil hogar, relojes, menaje**. No
  somos fabricante: compramos a mayoristas (p. ej. Item International) y vendemos marca propia.
- Por eso el interés no es "qué vende Amazon" en abstracto, sino **qué producto podemos
  comprar, importar o fabricar en serie corta y vender en Alemania con margen**: ligero,
  pequeño, sin instalación, fácil de enviar y sin regulación prohibitiva.
- Referencia de nuestro propio catálogo DE: `de_all_listing_report.tsv` (32.338 filas) en la raíz del repo.

## 2. Qué se te pide (a cada agente)

Un **informe de nicho** sobre tu ámbito asignado, con esta estructura fija:

1. **Resumen ejecutivo** — 5 bullets, cada uno con una cifra o un hecho verificable.
2. **Mapa de subcategorías** — tabla: subcategoría · evidencia de demanda (dato) · precio
   típico en Amazon.de (€) · competencia (marcas dominantes / nº reseñas típico si aparece) ·
   encaje con nosotros (1-5).
3. **Señales de tendencia 2027** — qué está creciendo y por qué (dato + fecha). Incluye
   **términos de búsqueda en alemán** que usaría un comprador.
4. **Riesgos, regulación y estacionalidad** — específico de Alemania/UE.
5. **5 ideas de producto accionables** — nombre orientativo (en alemán si aplica), tipo,
   PVP objetivo en €, por qué, y con qué tipo de proveedor se consigue.
6. **Fuentes** — URL + fecha de consulta + qué dato aporta.

**Extensión máxima: 1.400 palabras.** Español; los términos de búsqueda y nombres de
producto en alemán.

## 3. Reglas de evidencia (obligatorias)

- **Prohibido inventar cifras.** Cada número se marca:
  `[PUB]` = visto en fuente con URL · `[EST]` = estimación razonada (explica de qué) ·
  `[HIP]` = hipótesis a validar. Si no hay dato, escribe **"no verificable con las
  fuentes disponibles"**; no rellenes con un número plausible.
- **Cada dato lleva su fuente y fecha** (diciembre 2026 o anterior, indicando el año si la
  fuente es 2025/2024).
- Habla de **Alemania** y de **Amazon.de** (no de EE. UU. ni de Amazon.com). Si un dato es
  global, dilo y marca la diferencia.
- Precios en **EUR** y, si es PVP, con IVA alemán (19 %) salvo que indiques "neto".
- Fuentes prioritarias: estadísticas de industria (Spielwarenmesse/ToyTrends, BVS,
  Circana/GfK, Statista), asociaciones (IKW, CosmeticBusiness, BVL/BfR), prensa
  especializada alemana (Handelsblatt, W&V, t3n, Spielwaren-Rundschau, Kosmetik-Nachrichten),
  tests de consumo (Stiftung Warentest, Ökotest, TESTBild), Google Trends DE, Amazon.de
  (bestseller/resultados públicos), OTTO, Idealo, y comparativas de e-commerce.
- **Amazon.de puede bloquear el scraping**: si una página no responde, dilo y usa otra
  fuente. Nunca rellenes un BSR o un número de reseñas "a ojo".
- Si la fuente es un blog comercial o una agencia, indícalo (sesgo de interés) y valora su fiabilidad.

## 4. Reparto de agentes

| # | Archivo de salida | Ámbito |
|---|---|---|
| 01 | `01-toys-macro-trends-de.md` | ToyTrends 2027, mercado alemán, demografía y radar de tendencias |
| 02 | `02-toys-0-2-baby-sensory.md` | Juguete 0–2 años: Montessori, sensorial, madera, baño |
| 03 | `03-toys-3-4-role-play.md` | Juguete 3–4: juego simbólico, cocinitas, muñecas, vehículos |
| 04 | `04-toys-5-7-stem-construction.md` | Juguete 5–7: STEM, construcción, bloques magnéticos, experimentos |
| 05 | `05-juegos-mesa-puzzles.md` | Juegos de mesa, puzzles, familiares, fiesta |
| 06 | `06-plush-collectibles-blindbox.md` | Peluches, coleccionables, blind boxes, cromos |
| 07 | `07-outdoor-rideon-seasonal.md` | Aire libre, bicis sin pedales, patinetes, agua, estacional |
| 08 | `08-madera-sostenible-regulacion-toys.md` | Madera/sostenible + nueva regulación de juguetes UE |
| 09 | `09-digital-audio-screenfree-toys.md` | Audio/cajas de cuentos, cámaras kids, robótica, "screen-free" |
| 10 | `10-amazon-de-dinamica-comercial-juguetes.md` | Dinámica comercial Amazon.de juguetes: keywords, precios, estacionalidad, marcas |
| 11 | `11-cosmetica-bebe-cremas-bano.md` | Cuidado piel bebé/niño: cremas, lociones, baño, aceites |
| 12 | `12-cosmetica-solar-infantil.md` | Protección solar infantil y filtros UV |
| 13 | `13-cosmetica-cabello-infantil.md` | Cuidado del cabello infantil: champú, desenredantes, piojos |
| 14 | `14-cosmetica-dental-infantil.md` | Higiene dental infantil: pasta, cepillos, flúor/hidroxiapatita |
| 15 | `15-cosmetica-decorativa-juego.md` | Cosmética de juego: maquillaje infantil, pintauñas, pintacaras |
| 16 | `16-natural-vegano-certificados.md` | Natural/vegano/certificados, alérgenos, test de consumo alemán |
| 17 | `17-regulacion-cosmetica-infantil-eu-de.md` | Regulación cosmética infantil UE/Alemania y cumplimiento |
| 18 | `18-amazon-de-dinamica-comercial-cosmetica.md` | Dinámica comercial Amazon.de cosmética infantil |
| 19 | `19-encaje-catalogo-sourcing.md` | Encaje real con nuestro catálogo y proveedores; coste/margen y ruta de compra |
| 20 | `20-sintesis-scoring-go-no-go.md` | Síntesis, scoring y go/no-go (se lanza cuando terminan 01–19) |

## 5. Reglas de trabajo

- **Solo escribe tu archivo de salida** en `docs/planes/tendencias-amazon-de-2027/`.
- No modifiques código, precios, ni nada de Amazon. **Todo es solo lectura.**
- Entrega el archivo y, al terminar, responde con un resumen de 5 líneas: hallazgo
  principal, mejor idea de producto, y si algún dato clave no era verificable.

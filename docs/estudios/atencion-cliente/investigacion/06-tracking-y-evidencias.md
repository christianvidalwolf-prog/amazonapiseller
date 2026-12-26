# 06 — Tracking, prueba de entrega y recogida de evidencias

**Estudio:** capa logística de un sistema de atención al cliente automatizado multi-marketplace
**Ámbito:** vendedor europeo (exporta desde España/UE) que opera en Amazon, Temu, Kaufland, TikTok Shop, Allegro, Bol y Walmart, con envíos intra-UE y a EE. UU.
**Fecha de consulta de fuentes:** 28 de noviembre de 2026
**Convención:** todo dato con URL. Lo marcado como **(estimación)** es cálculo propio a partir de precios publicados o de horquillas de mercado, no una tarifa confirmada por el proveedor. Los precios cambian con frecuencia y muchos proveedores ya no publican tarifa por envío (van a "contact sales"): **revalidar antes de firmar**.

---

## 0. Resumen ejecutivo

1. **Ningún agregador devuelve POD universal.** Solo algunos (Ship24 como add-on de pago, 17TRACK "para los transportistas que lo soportan", AfterShip vía campo de firma en el checkpoint) entregan firma o documento. La foto de entrega y el nombre del receptor son, en la práctica, **exclusivos de las APIs directas** del transportista y de los marketplaces que ya la capturan (Amazon).
2. **La cobertura española/portuguesa/polaca es el punto débil de los agregadores.** Correos, Correos Express, SEUR, MRW, GLS España, CTT e InPost existen en las listas de 1.500–3.600 transportistas, pero con calidad desigual: los eventos llegan, la prueba firmada casi nunca.
3. **Los agregadores son baratos** (~0,02–0,05 €/envío) comparados con el coste de integración directa (contrato de transporte + homologación + mantenimiento). La integración directa solo se justifica para los 3–5 transportistas que concentran el 80 % del volumen y donde se necesita POD.
4. **El coste real está en el modelado de estados, no en la API.** El 100 % de los incidentes de atención al cliente nace de una mala traducción de un evento crudo del transportista a un estado canónico. Ese código es tuyo, no lo compra nadie.
5. **Recomendación:** *buy + thin build*. Un agregador primario (Ship24 o 17TRACK) + un agregador secundario en modo *failover* + APIs directas solo para los transportistas núcleo con POD. Capa propia de normalización, deduplicación e idempotencia. Coste estimado a 20.000 envíos/mes: **350–900 €/mes** de tracking puro, más almacenamiento de evidencias.
6. **Riesgo regulatorio:** las evidencias del comprador (fotos del daño, vídeo de apertura) son datos personales. Retención recomendada 12–24 meses con base legal clara, cifrado en reposo y borrado programado. No se puede pedir "una foto del daño" sin informar de para qué se guarda.

---

## 1. Agregadores de tracking: comparativa

### 1.1 Tabla comparativa

| Proveedor | Transportistas | ¿Correos / SEUR / MRW / GLS ES / InPost / DPD / Allegro? | Calidad de eventos | Webhooks | POD descargable | Precio publicado | Veredicto |
|---|---|---|---|---|---|---|---|
| **17TRACK API** ([api](https://www.17track.net/en/api), [precios](https://www.17track.net/en/pricing), [doc](https://api.17track.net/doc)) | 3.500+ (web dice 3.600+) | Sí a los siete en su directorio; calidad desigual, Correos y GLS ES suelen dar eventos sin firma | 9 estados + 30 subestados estandarizados; *AI carrier identification* para el 80 %+ de números | Sí, webhook con selección de estados | **Sí, "POD retrieval" para los transportistas que lo soportan** ([blog POD](https://www.17track.net/en/blog/what-is-proof-of-delivery-pod)) | Cuota prepaga 12 meses. 100 *quotas*/mes gratis ([help](https://help.17track.net/hc/en-us/articles/37575217580825-Plan-Details)); ~**119 USD por 5.000** cuotas ≈ 0,024 USD/envío **(estimación vía [whereparcel](https://whereparcel.com/blog/17track-api-alternative))** | Mejor relación cobertura/precio. Ideal como primario global |
| **TrackingMore** ([precios](https://www.trackingmore.com/pricing), [facturación](https://support.trackingmore.com/en/article/trackingmore-billing-explained-credits-and-sms-fees-hychoa/)) | 1.723 | Sí, con páginas dedicadas por carrier (Correos, Correos Express, SEUR, MRW, DPD…) | Estandarizados + corrección automática de carrier (Pro); traducción de eventos (coste extra) | Sí | No documentado como POD; solo eventos | Free 50 créditos; **Basic 9 USD/150** (0,06 USD); **Pro 59 USD/1.200** (0,049 USD). **1 crédito = 1 combinación única número+carrier** | Precio medio-alto. Buen *dashboard*, peor coste a volumen |
| **AfterShip Tracking** ([precios](https://www.aftership.com/pricing/tracking), [checkpoint](https://www.aftership.com/docs/tracking/model/checkpoint)) | 1.100+ | Sí (slug `correos-spain`, `seur`, `mrw-spain`, `gls-spain`, `inpost`, `dpd-*`) | Excelente normalización: `tag` + `subtag` + `subtag_message` + `raw_tag` + **`events[].code` con `delivered_to_neighbor`**, y `hash` para deduplicar | Sí, con firma y OAuth2 | Parcial: firma/receptor en campos del checkpoint cuando el carrier lo expone; **no hay endpoint de imagen POD** | **Essentials 49 USD/1.000** (sin API), **Premium 99 USD/1.000** (con API y webhooks) = 0,099 USD/envío. >5.000 a medida | El mejor **modelo de datos** del mercado; el más caro. Bueno si valoras no escribir normalización |
| **Ship24** ([API](https://www.ship24.com/tracking-api), [precios](https://www.ship24.com/pricing)) | 2.500+ | Sí, incluidos GLS y DPD con página propia | Buenos códigos de estado detallados; retención 6 meses | Sí, con historial de webhooks | **Sí: add-on "Proof of Delivery" +9 USD/mes** ("delivery confirmation and signature proof documents") | API Pro **39 USD/1.000** (0,039 USD), exceso 0,045 USD. 5.000 ≈ 219 USD **(estimación)**; 20.000 ≈ 800 USD **(estimación)** | **La opción más directa si el POD es requisito**. Precio competitivo y POD explícito en catálogo |
| **EasyPost** ([precios](https://www.easypost.com/pricing), [tracking](https://www.easypost.com/tracking-api)) | 100+ (fuerte en USPS/UPS/FedEx/DHL) | Débil en Correos/SEUR/MRW; GLS e InPost dependen de región | Buenos en EE. UU.; Europa depende del carrier | Sí | Sí vía `signed_by` y, en EE. UU., *Proof of Delivery* de USPS/UPS/FedEx (imagen) | **Track 0,01–0,03 USD/envío**; Advanced Tracking 0,03 USD | Mejor para **EE. UU.**; flojo para el núcleo español. Útil como secundario US |
| **Shippo** ([precios](https://goshippo.com/pricing/)) | 40+ (foco US) | Muy débil en ES/PT/PL | Adecuados en US; Europa vía aggregator de terceros | Sí (API) | No como producto separado | Tracking se factura a tarifas API, no publicado; ~0,02–0,05 USD/envío **(estimación)** | No recomendado como primario europeo; sí si algún día vendes fuerte en US con etiquetas propias |
| **ParcelsApp / Parcels API** ([precios](https://parcelsapp.com/developers/pricing)) | 1.540+ (incl. 174 aerolíneas, 30 navieras) | Sí, listas amplias; calidad variable al ser en parte *scraping* | Normalizados pero menos ricos en subestados | Sí | No | **Pro 300 = 19 USD** (0,063); **Premium 500 = 29 USD**; **Elite 1.000 = 49 USD**; 10.000 = **450 USD** (0,045) | Barato y flexible; el más útil si necesitas AWB/contenedor. Cobertura de *prueba* floja |

### 1.2 Fichas rápidas

**17TRACK** — El referente en cobertura. Su API v2 registra números (`/track/v2/register`) y devuelve eventos por webhook con 9 estados maestros y 30 subestados, más `AI EDD`. Documenta explícitamente la retirada de POD "de los transportistas y servicios que lo soportan", lo que en la práctica significa: UPS, FedEx, DHL y USPS sí; Correos/SEUR/MRW casi nunca. Modelo de facturación por cuota anual prepaga: si te pasas, compras bloque adicional; si te sobra, caduca a los 12 meses. Fuente: <https://www.17track.net/en/api> y <https://api.17track.net/doc>.

**TrackingMore** — Interesante por su transparencia de facturación: **un crédito por combinación única (número + carrier) creada**, y todas las consultas posteriores, webhooks y páginas de tracking son gratis. Eso abarata mucho el polling (puedes consultar 50 veces el mismo envío sin coste extra) y encarece la corrección de carrier (si te equivocas de transportista, pagas dos créditos). Fuente: <https://support.trackingmore.com/en/article/trackingmore-billing-explained-credits-and-sms-fees-hychoa/>.

**AfterShip** — Su modelo `Checkpoint` es el mejor documentado del sector y el que deberías copiar aunque no lo contrates: incluye `tag` (estado), `subtag` (subestado con código tipo `Delivered_002`), `subtag_message` legible, `raw_tag` (código crudo del carrier), `events[]` con códigos semánticos como `delivered_to_neighbor`, `source` (carrier vs usuario) y un **`hash` único por evento pensado para deduplicar**. Fuente: <https://www.aftership.com/docs/tracking/model/checkpoint>.

**Ship24** — El único que **vende POD como producto** con precio publicado: add-on de 9 USD/mes que entrega "delivery confirmation and signature proof documents". Se puede probar gratis el primer mes. Fuente: <https://www.ship24.com/tracking-api>.

---

## 2. APIs directas de transportista

Integrar directo significa: contrato de transporte (o al menos cuenta business), homologación, credenciales por marketplace y mantenimiento de un parser por carrier. Solo tiene sentido donde el volumen lo justifica o donde el POD es imprescindible.

| Transportista | Mercados clave | API de tracking | POD (firma/foto) | Requisito de acceso | Notas |
|---|---|---|---|---|---|
| **Correos** | ES | Sí, portal de desarrolladores con catálogo de APIs y "Matriz de eventos" | Firma en productos con acuse; no foto | **Contrato de transporte firmado**; el portal no da APIs sin ser cliente ([correos.es](https://www.correos.es/es/es/empresas/ecommerce/refuerza-la-logistica-de-tu-ecommerce/integracion-api), [developers.correos.es](https://developers.correos.es/s/first-steps?language=es)) | Existe además `merchant-api.market.correos.es` con catálogo de carriers ([api-docs](https://merchant-api.market.correos.es/v3/api-docs)) |
| **Correos Express** | ES | Sí, vía portal Correos / API de paquetería urgente | Acuse con firma en servicios premium | Contrato | Útil para 24/48 h peninsulares |
| **SEUR** | ES | API REST para clientes integrados ([seur.com/integracion](https://www.seur.com/es/empresas/integracion-con-seur/)) | Firma en servicios con acuse; POD documental bajo petición | Cuenta business | DPD Group; cobertura europea a través de la red DPD |
| **MRW** | ES | API REST / web services para integración ([mrw.es/integracion](https://www.mrw.es/integracion/)) | Firma; POD bajo petición | Cuenta business | Fuerte en franquicias locales y Baleares/Canarias |
| **GLS** (España y grupo) | ES, DE, NL, BE, PL… | Portal de desarrolladores por país + `api.gls-group.eu` ([dev portal](https://dev-portal.gls-group.net/apis), [GLS NL](https://api-portal.gls.nl/apis)) | Firma en servicios con *signature*; **foto de entrega en algunos países** | Credenciales **MyGLS** de un expedidor con contrato | Ojo: el track&trace público no es la API business |
| **DHL** (Express / Parcel DE) | DE, EU, US | `developer.dhl.com` — Shipment Tracking API unificada | Firma en Express con *signature*; *proof of delivery* PDF en la cuenta business | API key gratuita + cuenta para POD | La mejor doc del sector junto a UPS |
| **UPS** | EU, US | OAuth 2.0, Track API + **Signature Tracking / POD** | Sí: firma y, en muchos servicios, imagen de POD | Cuenta UPS + credenciales OAuth | POD es un endpoint aparte y con coste por transacción en algunos contratos |
| **FedEx** | EU, US | REST (antiguo SOAP en retirada), Track + Proof of Delivery | Sí: firma e imagen | Cuenta + API key | Muy usado en US; en ES casi siempre como socio de última milla |
| **CTT** | PT | API para clientes contratados; tracking público web | Acuse con firma en registrados | Contrato | Imprescindible si vendes a Portugal con volumen |
| **InPost** | PL, ES (lockers), IT, UK | **Excelente**: `developers.inpost-group.com`, REST con OAuth 2.1, Tracking API + webhooks con reintentos y verificación de firma ([webhooks](https://developers.inpost-group.com/webhooks)) | Recogida en locker con código; firma en courier | Organización InPost + token | La doc de webhooks es un modelo a copiar: reintentos 15 s/30 s/1 min/5 min/30 min, dedupe por `x-inpost-event-id`, versionado de payload |
| **DPD** (Group y filiales) | DE, PL, NL, BE, PT, ES (SEUR) | `developer.dpdgroup.com`, y portales por país ([DPD NL](https://integrations.dpd.nl/dpd-shipper/dpd-shipper-webservices/api-developer-guidelines/)) | Firma/POD en servicios con *signature* | Contrato por filial | **Restricción crítica**: la guía de DPD NL dice que cada consulta de tracking debe hacerla "un usuario real" — incompatible con polling masivo. Motivo nº 1 para usar agregador |
| **Allegro Delivery / One Box** | PL | No es un carrier con API de tracking propia: se gestiona por **Allegro Delivery API** y por los carriers que Allegro enruta (InPost, DPD, DHL, ORLEN) | La comisión de reclamación la gestiona Allegro ([help](https://help.allegro.com/pl/sell/a/reklamacja-w-przypadku-przesylek-rozliczanych-z-allegro-3AdEKVgDkuG)) | Cuenta Allegro + "Wysyłam z Allegro" | Con "Wysyłam z Allegro" la reclamación la abre Allegro por ti; con envío propio, la abres tú al carrier |

**Conclusión de esta sección:** el acceso directo está cerrado por contrato en Correos, GLS y DPD. Eso hace que **la integración directa no sea una alternativa al agregador, sino un complemento** para los 2–4 carriers donde de verdad necesitas POD.

---

## 3. "Entregado" vs "no entregado": cómo modelarlo

### 3.1 Por qué no puedes fiarte de un solo string

Un mismo hecho físico ("el paquete se entregó a la vecina del 3ºB") aparece como:

- `Delivered` + `delivered_to_neighbor` (AfterShip, `events[].code`)
- `Entregado a persona distinta del destinatario` (SEUR, texto libre)
- `DE` / `Delivered` (código crudo DHL)
- `RO` → `raw_tag` que AfterShip traduce a `Delivered_002` "Picked up by customer"
- Un evento con `AvailableForPickup` que en Correos significa "en oficina esperando 15 días", no "entregado"

Por eso el sistema debe guardar **tres capas**: `raw_status` (código del carrier), `raw_message` (texto original, sin traducir), y `canonical_status` (tu modelo). Nunca sobrescribas el crudo: es tu evidencia en una reclamación.

### 3.2 Taxonomía de eventos que sí son fiables

| Señal | Fiabilidad | Cómo detectarla | Riesgo si la tratas mal |
|---|---|---|---|
| Primer *scan* del carrier (aceptado en red) | **Alta** | Evento con timestamp de carrier + código de origen | Si lo confundes con "en tránsito", pierdes la protección Amazon Buy Shipping ("shipped on time confirmed by carrier's first scan", [foro Amazon](https://sellercentral.amazon.com/seller-forums/discussions/t/2a03b4a5-5879-4afc-8ce4-a2f4dcebee51)) |
| `Delivered` con firma o nombre | **Muy alta** | `signed_by` no vacío, o POD descargado | Es tu mejor defensa en una disputa |
| `Delivered` sin firma ni nombre | **Media** | Solo el estado | "Delivered but not received" es la reclamación más común; sin POD pierdes |
| `Delivered` + `delivered_to_neighbor` / "a persona distinta" | **Alta pero insuficiente** | Código de subestado o texto | No acredita entrega al comprador: activa flujo de "¿lo has recogido del vecino?" antes de abrir incidencia |
| `AvailableForPickup` / "en oficina" | **Alta** | Estado + ubicación | Si lo tratas como entregado, pierdes el paquete por caducidad de depósito (Correos ~15 días) |
| `OutForDelivery` | **Alta** | Estado | Dispara el aviso "llega hoy" (reduce WISMO) |
| `DeliveryException` / `AttemptFail` | **Alta** | Estado + `reason` | Requiere acción: reintento, cambio de dirección o locker |
| Retenido en aduana | **Media** | `customs` en mensaje/estado, país de destino ≠ origen | **No es incidencia del carrier**: es del comprador (aranceles/IOSS). Modelarlo aparte |
| `ReturnedToSender` / RTS | **Alta** | Estado + evento `returned_to_sender` | Cierra el envío, abre reembolso y reclamación al carrier en paralelo |
| "Sin movimiento > X días" | **Calculada** | Regla propia sobre `last_event_at` | Es tu detector de pérdida real; ningún carrier te lo dice |

### 3.3 Reglas de decisión (pseudológica)

```
si canonical == delivered y (signed_by || pod_url):
    estado_entrega = "delivered_verified"     → defensa fuerte en disputa
si canonical == delivered y !pod:
    estado_entrega = "delivered_unverified"   → pedir confirmación al comprador en 24 h
si events contiene delivered_to_neighbor:
    estado_entrega = "delivered_to_third_party" → preguntar antes de reclamar
si canonical == returned_to_sender:
    estado_entrega = "returned"               → reembolso + claim al carrier
si canonical in (in_transit, out_for_delivery) y días_desde_ultimo_evento > umbral(carrier):
    estado_entrega = "presumed_lost"          → abrir incidencia y claim
si mensaje contiene (customs, aduana, retenido, IOSS, arancel):
    estado_entrega = "customs_hold"           → NO es claim al carrier; es comunicación al comprador
```

Los umbrales de "presunto perdido" deben ser **por carrier y por ruta**: 7 días para peninsulares 24/48 h, 15 para Baleares/Canarias, 21 para intra-UE, 30 para EE. UU. Son valores de partida, calibrables con tus propios datos.

### 3.4 Modelo canónico de estados (JSON)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://internal/schemas/shipment-status-v1.json",
  "title": "CanonicalShipmentStatus",
  "description": "Modelo canónico de estado de envío, independiente del transportista y del marketplace.",
  "type": "object",
  "required": ["shipment_id", "status", "updated_at", "source"],
  "properties": {
    "shipment_id": { "type": "string", "description": "ID interno, estable, idempotente" },
    "order_ref": {
      "type": "object",
      "properties": {
        "marketplace": { "enum": ["amazon", "temu", "kaufland", "tiktok", "allegro", "bol", "walmart", "direct"] },
        "marketplace_order_id": { "type": "string" },
        "seller_sku": { "type": "string" }
      }
    },
    "carrier": {
      "type": "object",
      "properties": {
        "code": { "type": "string", "description": "Código normalizado: correos, correos_express, seur, mrw, gls_es, inpost, dpd, dhl, ups, fedex, ctt" },
        "raw_code": { "type": "string", "description": "Slug tal cual lo devuelve el proveedor" },
        "tracking_number": { "type": "string" },
        "service_level": { "type": "string", "description": "24h, 48h, express, locker, pickup_point, standard" }
      }
    },
    "status": {
      "enum": [
        "created",
        "info_received",
        "in_transit",
        "out_for_delivery",
        "available_for_pickup",
        "delivered",
        "delivery_exception",
        "customs_hold",
        "returned_to_sender",
        "lost",
        "cancelled"
      ]
    },
    "delivery_confidence": {
      "enum": ["verified", "unverified", "third_party", "unknown"],
      "description": "verified = hay POD/firma; third_party = entregado a vecino/portero; unverified = delivered sin prueba"
    },
    "events": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["event_id", "occurred_at", "canonical_status"],
        "properties": {
          "event_id": { "type": "string", "description": "Hash determinista carrier+tracking+timestamp+raw_status+message → dedupe" },
          "occurred_at": { "type": "string", "format": "date-time" },
          "received_at": { "type": "string", "format": "date-time" },
          "canonical_status": { "type": "string" },
          "raw_status": { "type": "string" },
          "raw_message": { "type": "string", "description": "Nunca traducir ni sobrescribir: es evidencia" },
          "location": { "type": "string" },
          "country": { "type": "string" },
          "is_carrier_event": { "type": "boolean", "description": "false si lo generó nuestro sistema (p.ej. 'presunto perdido')" }
        }
      }
    },
    "proof_of_delivery": {
      "type": ["object", "null"],
      "properties": {
        "available": { "type": "boolean" },
        "signed_by": { "type": ["string", "null"] },
        "signature_url": { "type": ["string", "null"], "format": "uri" },
        "photo_url": { "type": ["string", "null"], "format": "uri" },
        "document_url": { "type": ["string", "null"], "format": "uri" },
        "delivered_at": { "type": ["string", "null"], "format": "date-time" },
        "geo": {
          "type": ["object", "null"],
          "properties": { "lat": { "type": "number" }, "lon": { "type": "number" } }
        },
        "source": { "enum": ["carrier_api", "aggregator", "marketplace", "manual"] }
      }
    },
    "sla": {
      "type": "object",
      "properties": {
        "promised_delivery_date": { "type": ["string", "null"], "format": "date" },
        "first_scan_at": { "type": ["string", "null"], "format": "date-time" },
        "days_since_last_event": { "type": "integer" },
        "lost_threshold_days": { "type": "integer" }
      }
    },
    "flags": {
      "type": "array",
      "items": { "enum": ["sla_at_risk", "no_first_scan", "stale", "pod_missing", "neighbor_delivery", "customs", "address_issue", "claim_opened"] }
    },
    "source": {
      "type": "object",
      "properties": {
        "provider": { "enum": ["17track", "ship24", "aftership", "trackingmore", "easypost", "carrier_direct", "marketplace", "manual"] },
        "provider_event_id": { "type": "string" },
        "is_fallback": { "type": "boolean" }
      }
    },
    "updated_at": { "type": "string", "format": "date-time" },
    "schema_version": { "const": "1.0.0" }
  }
}
```

---

## 4. Reclamaciones al transportista

### 4.1 Plazos: la parte que se pierde por despiste

| Ámbito | Plazo de "reserva" (aviso) | Plazo de prescripción | Fuente |
|---|---|---|---|
| **CMR — daño aparente** (internacional por carretera) | En el acto de entrega, por escrito en el CMR | 1 año (3 si dolo) | [glauc.cat — plazos CMR](https://glauc.cat/es/notes/plazos-de-reclamacion-cmr-guia-practica) |
| **CMR — daño no aparente** | **7 días** desde la entrega, sin contar domingos ni festivos | 1 año | ídem |
| **CMR — retraso** | **21 días** desde la puesta a disposición | 1 año | ídem |
| **Nacional España (LOTT)** | 7 días para daños; reclamación por escrito | 1 año | [transportesluisan](https://transportesluisan.es/blog/como-reclamar-por-danos-en-del-transporte/), [verdasco](https://verdascoasesores.com/plazos-para-reclamar-danos-en-transporte-guia-practica-por-carretera-ferrocarril-maritimo-y-aereo/) |
| **Amazon SAFE-T** | Actuar sobre la devolución en **4 días naturales**; reclamar en **30 días** desde el cargo del reembolso; responder al investigador en ≤7 días; apelación única en 7 días | — | [amzbase — guía SAFE-T 2026](https://amzbase.com/guides/amazon-safe-t-claims-guide/), [aviso de cambio de ventana](https://sellercentral.amazon.com/seller-forums/discussions/t/7dc3a61b-a21f-48a6-8242-dbafb286f5f53) |
| **Allegro (envíos "Wysyłam z Allegro")** | La reclamación la tramita Allegro; necesitas pleno poder si facturas tú | — | [help.allegro](https://help.allegro.com/pl/sell/a/reklamacja-w-przypadku-przesylek-rozliczanych-z-allegro-3AdEKVgDkuG) |
| **Allegro (envío propio)** | Reclamación directa al carrier; el comprador no está obligado a firmar *protokół szkody*, pero ayuda | — | [help.allegro — problema con el envío](https://help.allegro.com/pl/sell/a/co-zrobic-kiedy-masz-problem-z-przesylka-ZMX6Xm7vaFW) |

> **Nota crítica:** el plazo CMR de 7 días para daño oculto es **más corto que el plazo que tarda un comprador en abrir la caja y escribirte**. Si tu flujo de recogida de evidencias no cierra en 48–72 h, llegas tarde a la reserva. Esa es la razón de negocio por la que la Parte 5 (arquitectura) insiste en disparar la petición de fotos en el mismo evento `delivered`.

### 4.2 Documentación que pide un carrier (varía, pero el patrón es común)

1. Número de envío y fecha de entrega/recogida.
2. **POD** o justificante de entrega (firma, nombre, foto).
3. Prueba de valor: factura de venta o valor declarado.
4. Fotos del embalaje **y** del contenido dañado, con el precinto/etiqueta visible.
5. Descripción del daño y su importe (reparación, reemplazo o pérdida total).
6. En internacional: CMR firmado con reservas, o la reserva escrita dentro de plazo.

### 4.3 Automatización del expediente

El expediente es un **artefacto generado**, no un email redactado a mano. Patrón recomendado:

```
ClaimCase {
  claim_id, carrier, tracking_number, marketplace, order_id,
  reason: loss | damage | delay | rts_missing | wrong_delivery,
  deadline_reserve, deadline_prescription,     // calculadas al abrir el caso
  evidence: [pod, invoice, photos[], video, chat_log, marketplace_messages[]],
  packet_pdf_url,                              // generado, versionado
  status: draft | filed | accepted | rejected | appealed,
  filed_at, response_at, amount_claimed, amount_recovered
}
```

- El **reloj** se arranca en el evento, no a mano: `delivered` → `deadline_reserve = delivered_at + 7d` (CMR oculto) y `deadline_prescription = delivered_at + 1y`.
- El **paquete PDF** se compone con una plantilla por carrier (Correos, SEUR, MRW, GLS, DHL, UPS, FedEx, InPost, DPD, CTT) y se versiona; incluye el POD y las evidencias del comprador selladas con hash y fecha.
- **SLA interno** de 24 h para revisar el borrador y 72 h para presentarlo. Después de eso, el riesgo de perder el plazo CMR es real.
- Métrica clave por carrier: **tasa de recuperación** (importe recuperado / importe reclamado) y **días medios de resolución**. Con eso decides a qué carrier compensa reclamar y a cuál simplemente asumir el coste.

---

## 5. Recogida de evidencias del comprador

### 5.1 Requisitos por marketplace (resumen operativo)

| Marketplace | Qué acepta como prueba | Particularidades | Fuente |
|---|---|---|---|
| **Amazon** | Fotos del artículo dañado, etiqueta de envío, etiqueta de devolución, tracking ID, **prueba de entrega**. Formatos **jpg/png/jpeg/bmp**, **máx. 10 MB** por imagen | Para "artículo materialmente distinto" exige además documento oficial con número de serie/IMEI. Una sola reclamación por Order ID. Apelación única en 7 días | [guía SAFE-T](https://amzbase.com/guides/amazon-safe-t-claims-guide/) |
| **Amazon (no entrega)** | Etiqueta **"Claims Protected"** de Buy Shipping **o** confirmación de firma, más envío a tiempo con primer *scan* del carrier | Etiqueta "Late Delivery Risk" **no** es elegible | [Buy Shipping protections](https://sellercentral.amazon.com/help/hub/reference/external/GB2FHL2QMQ5NT397?locale=en-US) |
| **Kaufland** | Fotos del daño; el sistema de devoluciones propio o el programa de etiquetas de Kaufland según la opción configurada | 4 modalidades de retorno; las condiciones están en sus GTC (punto 13) | [Returns Settings](https://www.kauflandglobalmarketplace.com/en/seller-university/selling/settings/returns-settings/), [FAQ retouren](https://static.cdn.kaufland.de/seller-delivery/dist/pdf/return_system_faq.pdf) |
| **Allegro** | Fotos + protocolo de daño si lo hay; el comprador **no está obligado** a firmar *protokół szkody* | Con "Wysyłam z Allegro" la reclamación va por Allegro | [blog Allegro](https://spolecznosc.allegro.pl/t5/blog/jak-postępować-w-przypadku-uszkodzenia-paczki-w-transporcie/ba-p/221300) |
| **Temu / TikTok Shop / Bol / Walmart** | Patrón común: fotos del producto y del embalaje, número de pedido, y prueba de entrega del carrier. Verificar en el seller center de cada uno antes de automatizar el formulario | No publiqué validación directa de sus páginas de política en este estudio **(pendiente de verificar)** | — |

> **Regla de oro:** diseña **una sola** petición de evidencias válida para los siete marketplaces (fotos del embalaje, del producto, de la etiqueta y vídeo de apertura) y luego adapta el empaquetado al formulario de cada uno. Siete flujos distintos es inviable; uno con siete exportadores sí.

### 5.2 Flujo sin fricción (el que funciona)

1. **Disparo automático en `delivered`**, no cuando el cliente se queja. Un mensaje: "Si algo llegó mal, cuéntanoslo aquí en 30 segundos" con un enlace firmado de un solo uso.
2. **Enlace de subida directa** (no formulario multipágina): token con caducidad (7–14 días), sin login, sin app.
3. **Límites explícitos**: máx. 10 MB por archivo (el límite de Amazon es 10 MB, así que es el techo útil), 6–10 archivos, JPEG/PNG/HEIC convertido en servidor, vídeo MP4 ≤ 50 MB o ≤ 60 s.
4. **Reducción en cliente** antes de subir (canvas → JPEG calidad 0,85, lado mayor 2.048 px): menos fricción en 4G y menos coste de almacenamiento.
5. **Confirmación inmediata** con el hash del archivo y la fecha, que es lo que luego se adjunta al expediente.
6. **Cierre del bucle**: "hemos recibido 4 fotos, tu caso está abierto, respuesta en 24 h". Sin esto, el comprador vuelve a escribir y pierdes el ahorro.

### 5.3 Verificación de que la foto es del pedido

| Control | Qué aporta | Coste |
|---|---|---|
| **EXIF** (`DateTimeOriginal`, `Make`, `Model`, `GPSInfo`) | Correlación temporal con la entrega y geográfica con la dirección | Bajo. Ojo: muchos clientes de mensajería **borran** el EXIF; su ausencia no prueba fraude |
| **Hash SHA-256 + timestamp de servidor** | Integridad: prueba de que la imagen no se modificó después de subirla | Trivial |
| **Correlación con SKU/pedido** | El enlace de subida ya está ligado a `order_id`; el archivo hereda ese vínculo | Trivial si el token es por pedido |
| **Etiqueta visible en la foto** | El número de envío en la etiqueta es la correlación más fuerte y la que aceptan los carriers | Requiere pedirlo explícitamente en el mensaje ("una foto donde se lea la etiqueta") |
| **Detección de reutilización** (perceptual hash, p. ej. pHash) | Detecta la misma foto usada en dos reclamaciones | Medio |
| **Modelo de imagen** (clasificador de daño) | Prioriza casos y detecta fotos que no muestran daño | Alto; posponer |

**Conclusión honesta:** el EXIF es una señal, no una prueba. Lo que de verdad sostiene una reclamación es (a) el POD del carrier, (b) la etiqueta visible con el número de envío y (c) la coherencia temporal entre entrega y subida. Diseña para eso, no para "demostrar que la foto no es de internet".

### 5.4 GDPR, retención y almacenamiento

- **Base legal:** ejecución de contrato (gestión de la reclamación) e interés legítimo (defensa ante el carrier y el marketplace). Documentarlo en la política de privacidad y en el aviso del enlace de subida.
- **Minimización:** no pidas más de lo que el carrier acepta. No pidas DNI, no pidas la cara del comprador, no pidas el interior de su casa.
- **Retención:** 12 meses por defecto (cubre CMR 1 año y SAFE-T 30 días con holgura); 24 meses si hay litigio abierto. Borrado automático programado, con registro de la ejecución. El principio de limitación del plazo está en el art. 5.1.e del RGPD: <https://gdpr-info.eu/art-5-gdpr/>.
- **Almacenamiento:** object storage (S3/R2) con cifrado en reposo, URLs firmadas de corta duración, **nunca** buckets públicos, y separación por tenant/marketplace.
- **Subencargados:** si las fotos pasan por un agregador o un proveedor de IA, es una cesión a un tercero: necesita contrato de encargado del tratamiento. 17TRACK declara ISO 27001, ISO 27701, SOC 2 y conformidad RGPD (<https://www.17track.net/en/api>); Ship24 declara conformidad RGPD (<https://www.ship24.com/pricing>).
- **Derecho de supresión:** el borrado del comprador debe poder ejecutarse sin romper el expediente ya presentado. Solución: conservar el paquete PDF sellado como registro de la reclamación y borrar los originales.

---

## 6. Arquitectura recomendada

### 6.1 Patrón: webhook-first con polling de respaldo

```
                    ┌──────────────────────────────────────────┐
Marketplaces ──────▶│  Order Service (order_id, SKU, carrier,  │
(Amazon/Temu/…)     │  tracking_number, promised_date)         │
                    └───────────────┬──────────────────────────┘
                                    │ alta de envío
                                    ▼
                    ┌──────────────────────────────────────────┐
                    │  Tracking Gateway                        │
                    │  · registra en proveedor primario        │
                    │  · programa polling de respaldo          │
                    └───────┬──────────────────────┬───────────┘
             webhook        │                      │  poll (cron)
                            ▼                      ▼
                    ┌──────────────────────────────────────────┐
                    │  Normalizer  (raw → canónico)            │
                    │  · dedupe por event_id determinista      │
                    │  · idempotencia por (shipment, event)    │
                    │  · reglas de estado y confianza          │
                    └───────────────┬──────────────────────────┘
                                    ▼
                    ┌──────────────────────────────────────────┐
                    │  Shipment Store (Postgres)               │
                    │  + event log inmutable (append-only)     │
                    └───────┬───────────────┬──────────────────┘
                            │               │
                            ▼               ▼
                    ┌──────────────┐ ┌──────────────────────┐
                    │ Rules Engine │ │ Evidence Service     │
                    │ (SLA, lost,  │ │ (links de subida,    │
                    │  claims)     │ │  POD, hashes, RGPD)  │
                    └──────────────┘ └──────────────────────┘
```

**Reglas de implementación:**

| Requisito | Cómo |
|---|---|
| **Idempotencia** | `event_id = sha256(carrier + tracking_number + occurred_at + raw_status + raw_message)`. Inserts con `ON CONFLICT DO NOTHING`. Es exactamente lo que hace AfterShip con su campo `hash` ([doc](https://www.aftership.com/docs/tracking/model/checkpoint)) |
| **Deduplicación entre proveedores** | Si primario y secundario dan el mismo evento, gana el que tenga más campos (POD > sin POD) y se marca `source.is_fallback` |
| **Webhooks** | Verificar firma siempre. InPost firma y reintenta 5 veces en ~35 min; si tu endpoint está caído más de eso, **pierdes el evento para siempre** ([doc](https://developers.inpost-group.com/webhooks)). Diseña el endpoint para responder 200 en <2 s y procesar en cola |
| **Polling** | Solo para envíos sin evento en N horas y para los que el proveedor no empuja. Frecuencia adaptativa: 12 h en tránsito, 3 h en `out_for_delivery`, 1 h si `sla_at_risk` |
| **Orden de eventos** | Los carriers entregan desordenado. Nunca apliques un evento con `occurred_at` anterior al último aplicado, salvo que aporte POD |
| **Reintentos y *backoff*** | Cola con DLQ; alerta si un envío lleva >48 h sin evento y no está en estado terminal |
| **Multi-proveedor** | Router por carrier: si el carrier es del núcleo ES y hay contrato directo, prioriza directo; si no, agregador primario; si el primario falla 3 veces, conmuta a secundario durante 1 h (circuit breaker) |
| **Auditoría** | Guardar `raw_status`, `raw_message` y el payload completo del proveedor durante 13 meses. Es lo que te salva en una disputa |

### 6.2 Coste estimado a volumen

Supuestos: 1 envío = 1 tracking; se paga **una vez por envío** (no por consulta) en los modelos por envío; 100 % de los envíos generan al menos un evento. Cifras en USD/mes, **todas estimaciones** salvo donde la tarifa es publicada.

| Proveedor | Modelo | 500 envíos | 5.000 envíos | 20.000 envíos |
|---|---|---|---|---|
| **17TRACK** | Cuota prepaga 12 m | ~15 (0,030/envío) **(est.)** | ~120 (0,024/envío) **(est.)** | ~400 (0,020/envío) **(est.)** |
| **Ship24** | Por envío + POD add-on | ~39 + 9 POD | ~219 + 9 POD **(est.)** | ~800 + 9 POD **(est.)** |
| **TrackingMore** | Créditos | ~30 (Pro parcial) **(est.)** | ~245 **(est.)** | ~980 **(est.)** |
| **AfterShip** | Plan por volumen | 99 (Premium, mínimo) | ~300–400 (a medida) **(est.)** | ~1.000+ (a medida) **(est.)** |
| **EasyPost Track** | Por envío | ~10–15 | ~100–150 | ~400–600 |
| **ParcelsApp** | Por envío | 29 | ~225 | ~900 |
| **Shippo** | Tarifa API | ~10–25 **(est.)** | ~100–250 **(est.)** | ~400–1.000 **(est.)** |

**Coste total de la capa (recomendación):** primario + secundario en *failover* al 15–20 % del volumen + POD del primario.

| Volumen | Primario | Secundario (20 %) | POD add-on | **Total tracking/mes** |
|---|---|---|---|---|
| 500 | ~39 | ~8 | 9 | **~56 USD (~52 €) (est.)** |
| 5.000 | ~219 | ~44 | 9 | **~272 USD (~250 €) (est.)** |
| 20.000 | ~800 | ~160 | 9 | **~970 USD (~890 €) (est.)** |

A eso hay que sumar **almacenamiento de evidencias**: 20.000 envíos × ~15 % con incidencia × ~8 MB = ~24 GB/mes; a ~0,015 USD/GB-mes en object storage son **<5 USD/mes**, pero con retención de 12–24 meses el acumulado importa (año 2: ~600 GB ≈ 9 USD/mes). Es despreciable frente al tracking.

**Coste de no tenerlo:** cada incidencia de "no me ha llegado" que acaba en reembolso sin reclamación al carrier cuesta el valor del pedido. Con un ticket medio de 30 € y 3 % de incidencias, a 20.000 envíos son 600 incidencias/mes = **18.000 €/mes** de exposición. Ahí está el retorno, no en ahorrar 300 USD de API.

---

## 7. Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| **Dependencia de un único proveedor** | Si el agregador cae o cambia precios, te quedas ciego y sin POD | Dos proveedores desde el día 1, con router y *circuit breaker*. Contrato con preaviso de subida |
| **Cobertura desigual UE vs EE. UU.** | En EE. UU. los agregadores europeos flojean y en la UE los americanos también | Router geográfico: 17TRACK/Ship24 para UE; EasyPost para US (USPS/UPS/FedEx con POD nativo) |
| **Acceso directo cerrado por contrato** (Correos, GLS, DPD) | No puedes saltarte al agregador aunque quieras | Negociar contrato de transporte si el volumen lo justifica; mientras, agregador |
| **Restricciones de uso de las APIs de carrier** (DPD NL: "cada consulta la hace un usuario real") | Polling masivo puede incumplir términos y provocar bloqueo | No hacer polling contra APIs de carrier; usar agregador para eso |
| **Eventos contradictorios entre fuentes** | Estado incorrecto → decisión incorrecta → reembolso o claim perdido | Jerarquía de confianza explícita (POD > carrier directo > agregador > estimación) y registro de la fuente |
| **POD que no existe aunque se pida** | Crees que tienes prueba y no la tienes | Test de POD por carrier **antes** de prometerlo en el flujo de atención; `flags: ["pod_missing"]` |
| **Datos personales en evidencias** (fotos, direcciones, caras) | Sanción RGPD, y el POD contiene nombre y firma | Minimización, retención 12–24 m, cifrado, borrado programado, contrato de encargado con cada proveedor |
| **Caducidad de cuotas prepagas** (17TRACK 12 meses) | Pagas volumen que no usas | Modelar el consumo mensual y ajustar la cuota; no comprar el año entero de golpe si el volumen es incierto |
| **Cambios de política de marketplace** (SAFE-T de 60→30 días en feb-2026) | Pierdes reclamaciones por reloj, no por fondo | Motor de plazos parametrizado por marketplace y país, revisado trimestralmente |
| **`scraping` en la cadena** (parte de la cobertura de ParcelsApp y de los agregadores en carriers pequeños) | Eventos con retraso o frágiles ante cambios de la web del carrier | No usar fuentes de solo scraping para decisiones de dinero; sí para visibilidad |

---

## 8. Build vs buy: recomendación razonada

### 8.1 La comparación honesta

| Enfoque | Coste inicial | Coste recurrente | Cobertura | POD | Time-to-market | Riesgo |
|---|---|---|---|---|---|---|
| **Solo agregador** | Bajo (1 integración) | 250–900 USD/mes a 5–20k | 1.500–3.600 carriers | Parcial (add-on) | 2–3 semanas | Dependencia única |
| **Solo APIs directas** | **Alto**: 8–10 integraciones × 3–6 semanas + contratos | Bajo por transacción, alto en mantenimiento | Solo los carriers contratados | **Completo** | 4–6 meses | Alto: cada carrier cambia su API |
| **Híbrido (recomendado)** | Medio: 1 agregador + 2–3 directos núcleo | 250–500 USD/mes + mantenimiento acotado | Agregador + profundidad en núcleo | Sí donde importa | 6–8 semanas | Medio, controlado |

### 8.2 Recomendación

**Compra el transporte de datos, construye la inteligencia.**

1. **Agregador primario: Ship24** si el POD es requisito de producto (es el único con POD como add-on publicado a 9 USD/mes y precio por envío competitivo a 0,039 USD), o **17TRACK** si priorizas cobertura y coste a volumen alto (cuota prepaga ~0,020–0,024 USD/envío estimado). Ambos cubren los siete transportistas del ámbito y ambos tienen webhooks.
2. **Agregador secundario en *failover***: el otro de los dos. Nunca el mismo proveedor para el 100 % del volumen. Conmutación automática por *circuit breaker*.
3. **APIs directas solo para el núcleo con POD**: los 2–3 carriers que concentren más volumen y donde la firma/foto sea determinante (típicamente SEUR/GLS en ES y DHL/UPS en internacional). Contrato de transporte + integración de tracking + descarga de POD.
4. **Construye tú**: el **modelo canónico** (§3.4), el **normalizador con dedupe**, el **motor de plazos** (CMR 7/21 días, SAFE-T 30 días, prescripción 1 año) y el **servicio de evidencias** con hash, retención y borrado RGPD. Eso no lo vende nadie y es donde está tu ventaja.
5. **No construyas**: rastreadores por carrier, *scrapers*, ni un agregador propio. Es un negocio de economías de escala con 3.500 carriers; no vas a ganar ahí.

### 8.3 Roadmap sugerido

| Fase | Semanas | Entregable |
|---|---|---|
| 1 | 1–2 | Alta de envíos, integración con agregador primario, webhook verificado, modelo canónico v1 |
| 2 | 3–4 | Normalizador con dedupe, motor de estados y confianza, primeros tests con los 7 carriers reales |
| 3 | 5–6 | Servicio de evidencias (enlaces firmados, límites, hash, retención), mensaje automático en `delivered` |
| 4 | 7–8 | Motor de plazos y expediente de reclamación en PDF; secundario en *failover*; panel de tasa de recuperación |
| 5 | 9–12 | Integración directa de los 2–3 carriers núcleo con POD; router geográfico UE/US |

### 8.4 Qué medir desde el día 1

- % de envíos con POD disponible, **por carrier** (descubrirás la verdad de la cobertura).
- % de `delivered` sin firma ni nombre.
- Días entre `delivered` y subida de evidencias (objetivo: <72 h, por CMR).
- Tasa de recuperación por carrier y por marketplace.
- WISMO por 1.000 envíos (antes/después del aviso proactivo).

---

## 9. Anexo — Fuentes consultadas (2026-11-28)

**Agregadores**
- 17TRACK API: <https://www.17track.net/en/api> · precios: <https://www.17track.net/en/pricing> · docs: <https://api.17track.net/doc> · planes: <https://help.17track.net/hc/en-us/articles/37575217580825-Plan-Details> · POD: <https://www.17track.net/en/blog/what-is-proof-of-delivery-pod>
- TrackingMore: <https://www.trackingmore.com/pricing> · facturación por créditos: <https://support.trackingmore.com/en/article/trackingmore-billing-explained-credits-and-sms-fees-hychoa/> · desglose 2026: <https://www.thegeeksclub.com/platforms/trackingmore/pricing/>
- AfterShip: <https://www.aftership.com/pricing/tracking> · modelo Checkpoint: <https://www.aftership.com/docs/tracking/model/checkpoint>
- Ship24: <https://www.ship24.com/pricing> · API y add-ons: <https://www.ship24.com/tracking-api>
- EasyPost: <https://www.easypost.com/pricing>
- Shippo: <https://goshippo.com/pricing/>
- ParcelsApp: <https://parcelsapp.com/developers/pricing>

**Transportistas**
- Correos: <https://www.correos.es/es/es/empresas/ecommerce/refuerza-la-logistica-de-tu-ecommerce/integracion-api> · portal: <https://developers.correos.es/s/first-steps?language=es>
- SEUR: <https://www.seur.com/es/empresas/integracion-con-seur/>
- MRW: <https://www.mrw.es/integracion/>
- GLS: <https://dev-portal.gls-group.net/apis> · <https://api-portal.gls.nl/apis>
- DPD: <https://developer.dpdgroup.com/> · restricción de uso: <https://integrations.dpd.nl/dpd-shipper/dpd-shipper-webservices/api-developer-guidelines/>
- InPost: <https://developers.inpost-group.com/> · webhooks: <https://developers.inpost-group.com/webhooks>
- DHL: <https://developer.dhl.com/> · UPS: <https://developer.ups.com/> · FedEx: <https://developer.fedex.com/>

**Reclamaciones y plazos**
- CMR 7/21 días y prescripción: <https://glauc.cat/es/notes/plazos-de-reclamacion-cmr-guia-practica>
- LOTT / daños nacional: <https://transportesluisan.es/blog/como-reclamar-por-danos-en-el-transporte/> · <https://verdascoasesores.com/plazos-para-reclamar-danos-en-transporte-guia-practica-por-carretera-ferrocarril-maritimo-y-aereo/>
- Amazon SAFE-T 2026 (4 días / 30 días / 10 MB / formatos): <https://amzbase.com/guides/amazon-safe-t-claims-guide/>
- Amazon cambio de ventana SAFE-T: <https://sellercentral.amazon.com/seller-forums/discussions/t/7dc3a61b-a21f-48a6-8242-dbafb286f5f53>
- Amazon Buy Shipping "Claims Protected": <https://sellercentral.amazon.com/help/hub/reference/external/GB2FHL2QMQ5NT397?locale=en-US>
- Allegro, reclamación con envío Allegro: <https://help.allegro.com/pl/sell/a/reklamacja-w-przypadku-przesylek-rozliczanych-z-allegro-3AdEKVgDkuG> · envío propio: <https://help.allegro.com/pl/sell/a/co-zrobic-kiedy-masz-problem-z-przesylka-ZMX6Xm7vaFW> · protocolo de daño: <https://spolecznosc.allegro.pl/t5/blog/jak-postępować-w-przypadku-uszkodzenia-paczki-w-transporcie/ba-p/221300>
- Kaufland devoluciones: <https://www.kauflandglobalmarketplace.com/en/seller-university/selling/settings/returns-settings/> · <https://static.cdn.kaufland.de/seller-delivery/dist/pdf/return_system_faq.pdf>

**Privacidad**
- RGPD art. 5 (limitación del plazo): <https://gdpr-info.eu/art-5-gdpr/>

**Pendiente de verificar en una segunda pasada**
- Políticas de prueba de Temu, TikTok Shop, Bol y Walmart (no validadas contra su documentación oficial en este estudio).
- Tarifa real de 17TRACK a 20.000 envíos/mes (la página ya no publica; requiere contacto comercial).
- Disponibilidad real de POD en Correos, SEUR, MRW y GLS España vía agregador (requiere prueba con 20 envíos reales por carrier antes de prometerlo en producto).

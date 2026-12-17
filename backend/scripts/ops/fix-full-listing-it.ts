// AGENTE IT 2026-12-12 — ficha completa en IT para ASIN que no tienen página en amazon.it (13013 + 90220 item_name).
// Parte de los atributos de ES (imágenes, medidas, EAN, nodo, cumplimiento) y sustituye solo los textos
// por su traducción al italiano. Sin promesas de salud y sin restos del generador ("Gemini ha dicho").
// Uso: SKU=30626TDFBA npx tsx scripts/ops/fix-full-listing-it.ts           (VALIDA)
//      SKU=30626TDFBA APPLY=1 npx tsx scripts/ops/fix-full-listing-it.ts   (envía)
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";
import { readOfferPrices } from "../../src/lib/priceBounds";
import { targetPriceForSku } from "../lib/fba-replication";

const APPLY = process.env.APPLY === "1";
const client = new SpApiClient({ credentials: env.spApi });
const MID = EU_MARKETPLACES.IT.id;
const ES = EU_MARKETPLACES.ES.id;

const CONTENT: Record<string, { title: string; color?: string; bullets: string[]; description: string }> = {
  "30626TDFBA": {
    title: "Salvadanaio in resina a forma di boccale di birra London 16x14x10 cm per monete e banconote, alcancia decorativa souvenir di Londra, idea regalo per adulti, boccale da collezione",
    color: "Giallo",
    bullets: [
      "🍺 Risparmio a tema britannico: questo salvadanaio in resina a forma di boccale di birra London da 16x14x10 cm è il pezzo ideale per i collezionisti. Il design dettagliato rende omaggio a Londra e trasforma il risparmio per il prossimo viaggio in un'esperienza visivamente attraente e motivante.",
      "🏠 Elemento decorativo versatile: più di un semplice salvadanaio, è un oggetto decorativo che dà carattere a qualsiasi ambiente. La finitura realistica e curata lo integra perfettamente in uffici e soggiorni, come spunto di conversazione per ospiti e appassionati della cultura dei pub.",
      "🎁 Souvenir e regalo originale: se cerchi un dettaglio unico per gli amanti dei viaggi o della birra, questo salvadanaio è una scelta sicura. È il regalo originale perfetto per gli adulti, unendo l'utilità pratica di un salvadanaio al valore estetico di un ricordo di Londra.",
    ],
    description:
      "Questo salvadanaio in resina a forma di boccale di birra London da 16x14x10 cm è l'accessorio perfetto per chi desidera unire la funzionalità del risparmio a un design a tema e originale. Con un'estetica che rende omaggio alla cultura britannica, questo pezzo non serve solo a custodire denaro, ma è anche un elemento decorativo di grande impatto visivo su qualsiasi scaffale, bancone o scrivania.\n\nRealizzato in resina di alta qualità, si distingue per robustezza e durata. Il materiale consente un livello di dettaglio eccezionale, riproducendo la texture di un classico boccale di birra con motivi simbolici di Londra, ideale come souvenir per viaggiatori e appassionati della capitale britannica. A differenza dei salvadanai in vetro, la sua resistenza protegge i risparmi dagli urti accidentali e mantiene la finitura intatta nel tempo.\n\nCon dimensioni di 16x14x10 cm offre uno spazio interno generoso per monete e banconote. La fessura superiore è posizionata per inserire facilmente il denaro, mentre la base dispone di un sistema di apertura che consente di estrarre il contenuto in modo semplice, senza danneggiare il pezzo.\n\nIl design versatile lo rende un regalo originale per adulti che apprezzano oggetti da collezione e funzionali. La manutenzione è molto semplice: la resina si pulisce rapidamente con un panno asciutto, conservando i colori vivaci e l'aspetto curato. Che sia il ricordo di un viaggio indimenticabile o un metodo divertente per raggiungere i propri obiettivi di risparmio, questo boccale decorativo aggiunge carattere a ogni stanza.",
  },
  "32060BLTDFBA": {
    title: "ROCKING GIFTS Orologio da parete in resina chitarra elettrica 35x11x3 cm per arredamento musicale casa salotto studio di musica, regalo per musicisti rock",
    color: "Nero e bianco",
    bullets: [
      "🎸 Design iconico per gli amanti della musica: questo orologio da parete a forma di chitarra elettrica da 35x11x3 cm è l'accessorio definitivo per chi vive per la musica. La silhouette dettagliata trasforma qualsiasi parete in un omaggio al rock ed è il pezzo centrale perfetto per lo studio di musica o il soggiorno.",
      "📏 Formato verticale ottimizzato: con dimensioni di 35x11x3 cm è ideale per sfruttare spazi stretti o colonne. Il design slanciato permette una lettura chiara dell'ora e aggiunge un tocco di personalità musicale senza appesantire visivamente la stanza.",
      "🎁 Il regalo ideale per i musicisti: sorprendi chitarristi, rocker e appassionati con un dettaglio funzionale che riflette la loro passione. È il regalo perfetto per l'inaugurazione di uno studio, per un compleanno o per chiunque ami la musica e cerchi un arredamento dal carattere professionale.",
    ],
    description:
      "Questo orologio da parete in resina con design a chitarra elettrica da 35x11x3 cm è il pezzo ideale per chi desidera unire la passione per la musica alla funzionalità del tempo. Con una forma iconica che riproduce la silhouette di una chitarra elettrica professionale, questo orologio analogico diventa il centro dell'attenzione di qualsiasi ambiente, aggiungendo un tocco dinamico e creativo all'arredamento.\n\nIl formato verticale compatto lo rende perfetto per pareti strette, colonne o angoli dove un orologio tradizionale non troverebbe spazio. Il quadrante è studiato per una lettura chiara dell'ora, mentre la finitura curata nei dettagli richiama le corde e il corpo dello strumento.\n\nÈ un regalo originale per chitarristi, musicisti e appassionati di rock, adatto a compleanni, inaugurazioni di studi di registrazione o semplicemente per chi ama circondarsi di oggetti legati alla musica. La resina è resistente e si pulisce facilmente con un panno asciutto.",
  },
  "32060WHTDFBA": {
    title: "ROCKING GIFTS Orologio da parete in resina chitarra elettrica 35x11x3 cm per arredamento musicale casa salotto studio di musica, regalo per musicisti",
    color: "Bianco",
    bullets: [
      "🎸 Design iconico per gli amanti della musica: questo orologio da parete a forma di chitarra elettrica da 35x11x3 cm è l'accessorio definitivo per chi vive per la musica. La silhouette dettagliata trasforma qualsiasi parete in un omaggio al rock ed è il pezzo centrale perfetto per lo studio di musica o il soggiorno.",
      "📏 Formato verticale ottimizzato: con dimensioni di 35x11x3 cm è ideale per sfruttare spazi stretti o colonne. Il design slanciato permette una lettura chiara dell'ora e aggiunge un tocco di personalità musicale senza appesantire visivamente la stanza.",
      "🎁 Il regalo ideale per i musicisti: sorprendi chitarristi, rocker e appassionati con un dettaglio funzionale che riflette la loro passione. È il regalo perfetto per l'inaugurazione di uno studio, per un compleanno o per chiunque ami la musica e cerchi un arredamento dal carattere professionale.",
    ],
    description:
      "Questo orologio da parete in resina con design a chitarra elettrica da 35x11x3 cm è il pezzo ideale per chi desidera unire la passione per la musica alla funzionalità del tempo. Con una forma iconica che riproduce la silhouette di una chitarra elettrica professionale, questo orologio analogico diventa il centro dell'attenzione di qualsiasi ambiente, aggiungendo un tocco dinamico e creativo all'arredamento.\n\nIl formato verticale compatto lo rende perfetto per pareti strette, colonne o angoli dove un orologio tradizionale non troverebbe spazio. Il quadrante è studiato per una lettura chiara dell'ora, mentre la finitura curata nei dettagli richiama le corde e il corpo dello strumento.\n\nÈ un regalo originale per chitarristi, musicisti e appassionati di rock, adatto a compleanni, inaugurazioni di studi di registrazione o semplicemente per chi ama circondarsi di oggetti legati alla musica. La resina è resistente e si pulisce facilmente con un panno asciutto.",
  },
};

const SKU = process.env.SKU ?? "30626TDFBA";
const content = CONTENT[SKU];
if (!content) throw new Error(`Sin contenido IT para ${SKU}`);

const es: any = await getListingsItem(client, { sellerId: env.sellerId, sku: SKU, marketplaceIds: [ES], includedData: ["attributes", "summaries"] });
const productType = es.summaries[0].productType;
const asin = es.summaries[0].asin;
const esPrice = readOfferPrices((es.attributes.purchasable_offer ?? []).find((o: any) => (o.audience ?? "ALL") === "ALL" && o.marketplace_id === ES)).price;
if (esPrice == null) throw new Error("ES sin precio normal");
const price = targetPriceForSku(esPrice, SKU, "IT");

// Copia los atributos de ES al marketplace IT, descartando los que no aplican fuera de ES.
const SKIP = new Set(["purchasable_offer", "list_price", "item_name", "bullet_point", "product_description", "color", "fulfillment_availability", "merchant_shipping_group", "skip_offer"]);
const copied: Record<string, unknown[]> = {};
for (const [name, values] of Object.entries(es.attributes as Record<string, any[]>)) {
  if (SKIP.has(name) || !Array.isArray(values)) continue;
  copied[name] = values.map((v) => ({ ...v, marketplace_id: MID, ...(v.language_tag === "es_ES" ? { language_tag: "it_IT" } : {}) }));
}

const t = (value: string) => [{ value, language_tag: "it_IT", marketplace_id: MID }];
const v = (value: unknown) => [{ value, marketplace_id: MID }];

const body = {
  productType,
  requirements: "LISTING",
  attributes: {
    ...copied,
    item_name: t(content.title),
    brand: t("ROCKING GIFTS"),
    manufacturer: t("ROCKING GIFTS"),
    bullet_point: content.bullets.map((b) => ({ value: b, language_tag: "it_IT", marketplace_id: MID })),
    product_description: t(content.description),
    ...(content.color ? { color: t(content.color) } : {}),
    list_price: [{ currency: "EUR", value_with_tax: price, marketplace_id: MID }],
    purchasable_offer: [{
      currency: "EUR", marketplace_id: MID, audience: "ALL",
      our_price: [{ schedule: [{ value_with_tax: price }] }],
      minimum_seller_allowed_price: [{ schedule: [{ value_with_tax: Math.round(price * 50) / 100 }] }],
    }],
    fulfillment_availability: [{ fulfillment_channel_code: "AMAZON_EU", marketplace_id: MID }],
    skip_offer: v(false),
  },
};

const put = (preview: boolean) => client.request<any>({
  method: "PUT",
  path: `/listings/2021-08-01/items/${env.sellerId}/${encodeURIComponent(SKU)}`,
  query: { marketplaceIds: MID, issueLocale: "es_ES", ...(preview ? { mode: "VALIDATION_PREVIEW" } : {}) },
  body,
  rateLimitKey: "listingsItems.putListingsItem",
});

const errs = (r: any) => (r.issues ?? []).filter((i: any) => i.severity === "ERROR").map((i: any) => `${i.code}:${(i.attributeNames ?? []).join("+")} ${String(i.message).slice(0, 160)}`);
const check = await put(true);
console.log(SKU, asin, `ES ${esPrice} → IT ${price}`, check.status, check.status === "VALID" ? "" : JSON.stringify(errs(check)));
if (APPLY && check.status === "VALID") {
  const r = await put(false);
  console.log("APLICADO", r.status, r.status === "ACCEPTED" ? "" : JSON.stringify(errs(r)));
}
process.exit(0);

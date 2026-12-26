// Caso 2026-12-26: 314902DCI (B0HRSLL57K) tenía título, bullets, descripción y keywords en español en DE/FR/IT.
// Sustituye esos atributos por su traducción (medidas reales 11 x 9,5 x 14,1 cm). ES no se toca.
// Uso (desde backend/): npx tsx scripts/ops/translate-314902.ts (valida) · APPLY=1 … (envía)
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const SKU = "314902DCI";
const client = new SpApiClient({ credentials: env.spApi });

type Content = { title: string; bullets: string[]; description: string; keywords: string };
const CONTENT: Record<string, Content> = {
  DE: {
    title: "Spardose Schweinchen aus Keramik, 11 x 9,5 x 14,1 cm",
    bullets: [
      "Spardose in Form eines rosa Schweinchens – ein niedliches, originelles Design, das jeden Raum schmückt und zugleich das Sparen fördert.",
      "Aus Keramik mit glänzender Oberfläche: glatt und robust, zum Aufbewahren von Münzen und gefalteten Geldscheinen.",
      "Mit 11 x 9,5 x 14,1 cm ist sie kompakt und findet leicht Platz auf Regalen, Nachttischen oder Schreibtischen.",
      "Mit Einwurfschlitz oben für Münzen – ideal zum täglichen Sparen für Erwachsene und Kinder unter Aufsicht.",
      "In einer Schachtel geliefert: ein praktisches und dekoratives Geschenk zum Geburtstag, zur Taufe, zur Kommunion oder für Tierliebhaber.",
    ],
    description: "Diese Spardose in Schweinchenform ist ein dekoratives und praktisches Stück für Zuhause. Sie besteht aus Keramik mit glänzender rosa Oberfläche, hat eine runde Silhouette und freundliche Gesichtszüge, die in jedem Raum auffallen. Mit ihren Maßen von 11 x 9,5 x 14,1 cm passt sie auf Möbel, Regale oder Schreibtische und setzt einen originellen Akzent. Der Einwurfschlitz oben erleichtert das tägliche Sparen. Sie wird in einer Schachtel geliefert und eignet sich daher als Geschenk zum Geburtstag, zur Taufe oder zur Kommunion sowie als Deko für alle, die Tierfiguren mögen.",
    keywords: "sparschwein keramik spardose schwein rosa muenzen sparen kinder geschenk deko kinderzimmer schreibtisch regal geburtstag taufe kommunion weihnachten tier bauernhof klein glaenzend geldgeschenk",
  },
  FR: {
    title: "Tirelire Cochon en Céramique, 11 x 9,5 x 14,1 cm",
    bullets: [
      "Tirelire en forme de petit cochon rose, un design mignon et original qui décore toute la maison tout en donnant l'habitude d'épargner.",
      "Fabriquée en céramique au fini brillant, sa surface lisse et résistante permet de ranger pièces et billets pliés.",
      "Avec ses dimensions de 11 x 9,5 x 14,1 cm, elle est compacte et trouve facilement sa place sur une étagère, une table de chevet ou un bureau.",
      "Fente sur le dessus pour glisser les pièces facilement, idéale pour l'épargne quotidienne des adultes et des enfants sous surveillance.",
      "Livrée dans une boîte, c'est un cadeau pratique et décoratif pour un anniversaire, un baptême, une communion ou pour les amoureux des animaux.",
    ],
    description: "Cette tirelire en forme de petit cochon est un objet à la fois décoratif et pratique pour la maison. En céramique au fini brillant de couleur rose, elle présente une silhouette arrondie et une expression sympathique qui attirent le regard dans n'importe quelle pièce. Ses dimensions de 11 x 9,5 x 14,1 cm permettent de la poser sur un meuble, une étagère ou un bureau pour une touche originale. La fente sur le dessus facilite l'épargne au quotidien. Livrée dans une boîte, elle convient comme cadeau d'anniversaire, de baptême ou de communion, et comme objet de décoration pour ceux qui aiment les figurines d'animaux.",
    keywords: "tirelire cochon ceramique rose epargne pieces enfant cadeau decoration chambre bureau etagere anniversaire bapteme communion noel animal ferme petite brillante argent",
  },
  IT: {
    title: "Salvadanaio Maialino in Ceramica, 11 x 9,5 x 14,1 cm",
    bullets: [
      "Salvadanaio a forma di maialino rosa, un design tenero e originale che decora qualsiasi ambiente e incoraggia l'abitudine al risparmio.",
      "Realizzato in ceramica con finitura lucida, ha una superficie liscia e resistente per conservare monete e banconote piegate.",
      "Con le sue misure di 11 x 9,5 x 14,1 cm è compatto e si colloca facilmente su mensole, comodini o scrivanie.",
      "Dotato di fessura superiore per inserire le monete con facilità, pensato per il risparmio quotidiano di adulti e bambini sotto supervisione.",
      "Presentato in scatola, è un regalo pratico e decorativo per compleanni, battesimi, comunioni o per chi ama gli animali.",
    ],
    description: "Questo salvadanaio a forma di maialino è un oggetto decorativo e funzionale per la casa. Realizzato in ceramica con finitura lucida di colore rosa, ha una silhouette arrotondata e un'espressione simpatica che lo fanno risaltare in ogni ambiente. Le sue dimensioni di 11 x 9,5 x 14,1 cm permettono di collocarlo su mobili, mensole o scrivanie, aggiungendo un tocco originale. La fessura superiore facilita l'inserimento delle monete per il risparmio quotidiano. Viene fornito in una scatola, perciò è ideale come regalo per compleanni, battesimi o comunioni, oltre che come oggetto decorativo per chi ama le figure di animali.",
    keywords: "salvadanaio maialino ceramica rosa risparmio monete bambini regalo decorazione cameretta scrivania mensola compleanno battesimo comunione natale animale fattoria piccolo lucido soldi",
  },
};

for (const [cc, c] of Object.entries(CONTENT)) {
  if (Buffer.byteLength(c.keywords) > 250) throw new Error(`${cc}: keywords > 250 bytes`);
  const mid = EU_MARKETPLACES[cc].id;
  const r: any = await getListingsItem(client, { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mid], includedData: ["attributes", "summaries"] });
  const language_tag = r.attributes?.item_name?.[0]?.language_tag ?? `${cc.toLowerCase()}_${cc}`;
  const text = (value: string) => ({ value, language_tag, marketplace_id: mid });
  const patches = [
    { op: "replace", path: "/attributes/item_name", value: [text(c.title)] },
    { op: "replace", path: "/attributes/bullet_point", value: c.bullets.map(text) },
    { op: "replace", path: "/attributes/product_description", value: [text(c.description)] },
    { op: "replace", path: "/attributes/generic_keyword", value: [text(c.keywords)] },
  ];
  const call = (preview: boolean) => client.request<any>({
    method: "PATCH",
    path: `/listings/2021-08-01/items/${env.sellerId}/${encodeURIComponent(SKU)}`,
    query: { marketplaceIds: mid, issueLocale: "es_ES", ...(preview ? { mode: "VALIDATION_PREVIEW" } : {}) },
    body: { productType: r.summaries?.[0]?.productType ?? "PRODUCT", patches },
    rateLimitKey: "listingsItems.patchListingsItem",
  });
  const check = await call(true);
  const errs = (check.issues ?? []).filter((i: any) => i.severity === "ERROR");
  console.log(cc, language_tag, "validación:", check.status, errs.length ? JSON.stringify(errs).slice(0, 400) : "");
  if (!APPLY || check.status !== "VALID") continue;
  const res = await call(false);
  console.log(cc, "envío:", res.status, res.issues?.length ? JSON.stringify(res.issues).slice(0, 300) : "");
}
process.exit(0);

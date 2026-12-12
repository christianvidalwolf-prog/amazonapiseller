// Caso 2026-12-12 · agente DE: ficha completa en Amazon.de para ASIN sin página en DE (90220 item_name).
// Copia de la plantilla scripts/ops/fix-full-listing.ts adaptada a un mapa de contenido alemán.
// Reutiliza los atributos del listing ES (dimensiones, imágenes, peso, origen) remapeados a DE.
// Uso (desde backend/): npx tsx scripts/ops/full-listing-de.ts [SKU…]   (solo VALIDATION_PREVIEW)
//                       APPLY=1 npx tsx scripts/ops/full-listing-de.ts [SKU…]
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const client = new SpApiClient({ credentials: env.spApi });
const GPSR_EMAIL = process.env.GPSR_MANUFACTURER_EMAIL?.trim() || "vidalregals@gmail.com";

interface Content { title: string; bullets: string[]; description: string; color: string }

// Traducciones al alemán del contenido ES (mismo producto; sin textos nuevos ni promesas de salud).
const CONTENT: Record<string, Content> = {
  "30626TDFBA": {
    title: "ROCKING GIFTS Sparschwein aus Harz, Bierkrug London 16x14x10 cm, Spardose für Münzen und Scheine, dekoratives Reisesouvenir, originelles Geschenk für Erwachsene",
    bullets: [
      "🍺 Thematisches Sparen im britischen Design: Dieses Sparschwein aus Harz in Form eines Bierkrugs London mit 16x14x10 cm ist das perfekte Stück für Sammler. Das detaillierte Design würdigt London und macht das Sparen für die nächste Reise oder den nächsten Freizeitausflug zu einem optisch attraktiven und motivierenden Erlebnis.",
      "🏠 Vielseitiges Dekorationselement: Mehr als nur ein Sparschwein – es ist ein Dekorationsobjekt, das jedem Raum Charakter verleiht. Die realistische, detaillierte Verarbeitung passt perfekt in Büros oder Wohnzimmer und ist ein Gesprächsthema für Gäste und Liebhaber der Pub-Kultur.",
      "🎁 Souvenir und originelles Geschenk: Wer ein besonderes Detail für Reise- oder Bierliebhaber sucht, liegt mit diesem Sparschwein richtig. Es ist das perfekte originelle Geschenk für Erwachsene und verbindet den praktischen Nutzen einer Spardose mit dem ästhetischen Wert eines hochwertigen Andenkens aus London.",
    ],
    description:
      "Dieses Sparschwein aus Harz in Form eines Bierkrugs London mit 16x14x10 cm ist das perfekte Accessoire für alle, die die Funktionalität des Sparens mit einem thematischen und originellen Design verbinden möchten. Die Ästhetik würdigt die britische Kultur – dieses Stück dient nicht nur zum Aufbewahren von Geld, sondern ist auch ein dekoratives Element mit großer visueller Wirkung in jedem Regal, an jeder Hausbar oder auf jedem Büroschreibtisch.\n\nHergestellt aus hochwertigem Harz überzeugt dieses Sparschwein durch Robustheit und Langlebigkeit. Das Harz ermöglicht ein außergewöhnliches Detailniveau und bildet die Textur eines klassischen Bierkrugs mit markanten London-Motiven nach, was es zu einem idealen Souvenir für Reisende und Liebhaber der britischen Hauptstadt macht. Anders als Sparschweine aus Glas schützt seine Widerstandsfähigkeit Ihre Ersparnisse vor versehentlichen Stößen und erhält die Optik über die Zeit.\n\nMit den Maßen 16x14x10 cm bietet es großzügigen Innenraum für eine große Menge Münzen und Scheine. Es ist das ideale Sparwerkzeug, um die nächste Reise zu planen, Freizeitausflüge zu finanzieren oder einfach das Kleingeld an einem Ort zu organisieren. Der obere Schlitz ist strategisch platziert, um das Einwerfen des Geldes zu erleichtern, während die Unterseite über ein Öffnungssystem verfügt, mit dem sich der Inhalt einfach entnehmen lässt, ohne das Stück zu beschädigen.\n\nDas vielseitige Design macht es zu einem originellen Geschenk für Erwachsene, die sammelbare und funktionale Objekte schätzen. Die Pflege ist extrem einfach, da sich das Harz schnell mit einem trockenen Tuch reinigen lässt, um die leuchtenden Farben und die detaillierte Optik zu erhalten. Ob als Erinnerung an eine unvergessliche Reise oder als spielerische Methode, finanzielle Ziele zu erreichen – dieser dekorative Bierkrug verleiht Ihrem Zuhause eine persönliche Note und Ordnung.",
    color: "Gelb",
  },
  "32060BLTDFBA": {
    title: "ROCKING GIFTS Wanduhr aus Harz in Form einer E-Gitarre, 35x11x3 cm, Musikdekoration für Zuhause, Wohnzimmer und Musikstudio, Geschenk für Musiker und Rockfans",
    bullets: [
      "🎸 Iconic design für Musikliebhaber: Diese Wanduhr in Form einer E-Gitarre mit 35x11x3 cm ist das perfekte Accessoire für alle, die für Musik leben. Die detaillierte Silhouette verwandelt jede langweilige Wand in eine Hommage an den Rock und ist das ideale Herzstück für dein Musikstudio oder Wohnzimmer.",
      "📏 Optimierte vertikale Größe: Mit den Maßen 35x11x3 cm eignet sich diese Uhr ideal für schmale Flächen oder Säulen. Das schlanke Design ermöglicht eine klare Zeitanzeige und verleiht dem Raum eine musikalische Note, ohne ihn visuell zu überladen.",
      "🎁 Das ideale Geschenk für Musiker: Überraschen Sie Gitarristen, Rockfans und Musikbegeisterte mit einem funktionalen Detail, das ihre Leidenschaft widerspiegelt. Es ist das perfekte Geschenk für Musiker zur Studieneröffnung, zum Geburtstag oder für jeden Musikliebhaber, der eine Dekoration mit professionellem Charakter sucht.",
    ],
    description:
      "Diese Wanduhr aus Harz im Design einer E-Gitarre mit 35x11x3 cm ist das perfekte Stück für alle, die die Leidenschaft für Musik mit der Funktionalität der Zeit verbinden möchten. Mit ihrer ikonischen Form, die die Silhouette einer professionellen E-Gitarre nachbildet, wird diese analoge Uhr zum Blickfang in jedem Raum und verleiht der Dekoration Ihres Zuhauses oder Studios eine dynamische und kreative Note.\n\nVollständig aus hochdichtem Harz gefertigt, bietet diese Uhr außergewöhnliche Langlebigkeit und ein überraschend detailliertes Finish. Das Harzmaterial ermöglicht es, die Bestandteile des Instruments – von den Saiten bis zum Stimmkopf – präzise nachzubilden, ohne Edelmetalle oder schwere Bauteile zu benötigen. Die Struktur mit 35x11 cm eignet sich ideal für vertikale Flächen und ist perfekt für die Dekoration von Säulen, Tonstudios, Musikräumen oder Schlafzimmern im Rock-Stil.\n\nDas Gerät verfügt über ein hochpräzises Quarzwerk, das jederzeit eine exakte Pünktlichkeit gewährleistet. Es arbeitet geräuschlos und eignet sich damit für Umgebungen, in denen Konzentration oder Ruhe erforderlich sind, etwa einen Übungsraum oder ein Büro. Das Zifferblatt ist harmonisch in den Korpus der Gitarre integriert und ermöglicht dank der kontrastreichen Zeiger eine klare Ablesung der Uhrzeit, ohne den künstlerischen Stil des Stücks zu beeinträchtigen.\n\nDie Montage ist dank des leichten Designs und der rückseitigen Halterung sehr einfach und ermöglicht eine sichere Aufhängung an jeder Wand. Da das Produkt keine äußeren Metallteile besitzt, beschränkt sich die Pflege auf eine schnelle Reinigung mit einem trockenen Tuch, um den Glanz des Harzes zu erhalten. Es ist das perfekte Geschenk für Musiker, Gitarristen und Musikliebhaber, die praktische Accessoires suchen, die ihre Identität und ihren persönlichen Geschmack widerspiegeln.",
    color: "Schwarz und weiß",
  },
  "32060WHTDFBA": {
    title: "ROCKING GIFTS Wanduhr aus Harz in Form einer E-Gitarre, 35x11x3 cm, Musikdekoration für Zuhause, Wohnzimmer und Musikstudio, Geschenk für Musiker und Rockfans, weiß",
    bullets: [
      "🎸 Iconic design für Musikliebhaber: Diese Wanduhr in Form einer E-Gitarre mit 35x11x3 cm ist das perfekte Accessoire für alle, die für Musik leben. Die detaillierte Silhouette verwandelt jede langweilige Wand in eine Hommage an den Rock und ist das ideale Herzstück für dein Musikstudio oder Wohnzimmer.",
      "📏 Optimierte vertikale Größe: Mit den Maßen 35x11x3 cm eignet sich diese Uhr ideal für schmale Flächen oder Säulen. Das schlanke Design ermöglicht eine klare Zeitanzeige und verleiht dem Raum eine musikalische Note, ohne ihn visuell zu überladen.",
      "🎁 Das ideale Geschenk für Musiker: Überraschen Sie Gitarristen, Rockfans und Musikbegeisterte mit einem funktionalen Detail, das ihre Leidenschaft widerspiegelt. Es ist das perfekte Geschenk für Musiker zur Studieneröffnung, zum Geburtstag oder für jeden Musikliebhaber, der eine Dekoration mit professionellem Charakter sucht.",
    ],
    description:
      "Diese Wanduhr aus Harz im Design einer E-Gitarre mit 35x11x3 cm ist das perfekte Stück für alle, die die Leidenschaft für Musik mit der Funktionalität der Zeit verbinden möchten. Mit ihrer ikonischen Form, die die Silhouette einer professionellen E-Gitarre nachbildet, wird diese analoge Uhr zum Blickfang in jedem Raum und verleiht der Dekoration Ihres Zuhauses oder Studios eine dynamische und kreative Note.\n\nVollständig aus hochdichtem Harz gefertigt, bietet diese Uhr außergewöhnliche Langlebigkeit und ein überraschend detailliertes Finish. Das Harzmaterial ermöglicht es, die Bestandteile des Instruments – von den Saiten bis zum Stimmkopf – präzise nachzubilden, ohne Edelmetalle oder schwere Bauteile zu benötigen. Die Struktur mit 35x11 cm eignet sich ideal für vertikale Flächen und ist perfekt für die Dekoration von Säulen, Tonstudios, Musikräumen oder Schlafzimmern im Rock-Stil.\n\nDas Gerät verfügt über ein hochpräzises Quarzwerk, das jederzeit eine exakte Pünktlichkeit gewährleistet. Es arbeitet geräuschlos und eignet sich damit für Umgebungen, in denen Konzentration oder Ruhe erforderlich sind, etwa einen Übungsraum oder ein Büro. Das Zifferblatt ist harmonisch in den Korpus der Gitarre integriert und ermöglicht dank der kontrastreichen Zeiger eine klare Ablesung der Uhrzeit, ohne den künstlerischen Stil des Stücks zu beeinträchtigen.\n\nDie Montage ist dank des leichten Designs und der rückseitigen Halterung sehr einfach und ermöglicht eine sichere Aufhängung an jeder Wand. Da das Produkt keine äußeren Metallteile besitzt, beschränkt sich die Pflege auf eine schnelle Reinigung mit einem trockenen Tuch, um den Glanz des Harzes zu erhalten. Es ist das perfekte Geschenk für Musiker, Gitarristen und Musikliebhaber, die praktische Accessoires suchen, die ihre Identität und ihren persönlichen Geschmack widerspiegeln.",
    color: "Weiß",
  },
};

const SKUS = process.argv.slice(2).filter((a) => !a.startsWith("-"));
if (!SKUS.length) console.error("Uso: full-listing-de.ts <SKU> [SKU…]");

/** Atributos ES copiados a la ficha DE (los idiomas pasan a de_DE). */
const DROP = new Set(["externally_assigned_product_identifier", "recommended_browse_nodes", "item_name", "bullet_point", "product_description", "color", "purchasable_offer", "list_price", "condition_type", "merchant_suggested_asin"]);

async function esListing(sku: string): Promise<any | null> {
  try {
    return await getListingsItem(client, { sellerId: env.sellerId, sku, marketplaceIds: [EU_MARKETPLACES.ES.id], includedData: ["attributes", "summaries"] });
  } catch { return null; }
}

function remap(values: any[], mid: string): any[] {
  return values.map((v) => {
    const o: any = { ...v, marketplace_id: mid };
    if (o.language_tag) o.language_tag = "de_DE";
    return o;
  });
}

async function run(sku: string) {
  const mid = EU_MARKETPLACES.DE.id;
  const content = CONTENT[sku];
  const es = await esListing(sku);
  if (!content || !es) { console.log(sku, "sin contenido o sin listing ES: se omite"); return; }
  const s = es.summaries?.[0] ?? {};
  const esOffer = (es.attributes?.purchasable_offer ?? []).find((o: any) => (o.audience ?? "ALL") === "ALL");
  const price = esOffer?.our_price?.[0]?.schedule?.[0]?.value_with_tax;
  if (price == null || !s.asin) { console.log(sku, "sin precio/ASIN en ES: se omite"); return; }
  const attrs: Record<string, any[]> = {};
  for (const [k, v] of Object.entries(es.attributes ?? {})) {
    if (DROP.has(k) || !Array.isArray(v)) continue;
    // fulfillment_availability del ES no aplica: la oferta DE se crea con AMAZON_EU.
    if (k === "fulfillment_availability") continue;
    attrs[k] = remap(v as any[], mid);
  }
  const de = (v: unknown) => [{ value: v, marketplace_id: mid }];
  const deT = (v: string) => [{ value: v, language_tag: "de_DE", marketplace_id: mid }];
  const body = {
    productType: s.productType,
    requirements: "LISTING",
    attributes: {
      ...attrs,
      item_name: deT(content.title),
      bullet_point: content.bullets.map((b) => ({ value: b, language_tag: "de_DE", marketplace_id: mid })),
      product_description: deT(content.description),
      color: deT(content.color),
      brand: deT("ROCKING GIFTS"),
      manufacturer: deT("ROCKING GIFTS"),
      condition_type: de("new_new"),
      merchant_suggested_asin: de(s.asin),
      is_expiration_dated_product: de(false),
      list_price: [{ currency: "EUR", value_with_tax: price, marketplace_id: mid }],
      gpsr_manufacturer_reference: [{ gpsr_manufacturer_email_address: GPSR_EMAIL, marketplace_id: mid }],
      gpsr_safety_attestation: de(true),
      fulfillment_availability: [{ fulfillment_channel_code: "AMAZON_EU", marketplace_id: mid }],
      purchasable_offer: [{
        currency: "EUR", market_place_id: undefined, marketplace_id: mid, audience: "ALL",
        our_price: [{ schedule: [{ value_with_tax: price }] }],
        minimum_seller_allowed_price: [{ schedule: [{ value_with_tax: Number((price / 2).toFixed(2)) }] }],
      }],
    },
  };
  delete (body.attributes.purchasable_offer[0] as any).market_place_id;
  const r: any = await client.request({
    method: "PUT",
    path: `/listings/2021-08-01/items/${env.sellerId}/${encodeURIComponent(sku)}`,
    query: { marketplaceIds: mid, issueLocale: "es_ES", ...(APPLY ? {} : { mode: "VALIDATION_PREVIEW" }) },
    body,
    rateLimitKey: "listingsItems.putListingsItem",
  });
  const errors = (r.issues ?? []).filter((i: any) => i.severity === "ERROR");
  console.log(sku, `DE ${price} €`, r.status, errors.length ? JSON.stringify(errors.map((e: any) => `${e.code}: ${e.message}`.slice(0, 160))).slice(0, 700) : "");
}

for (const sku of SKUS) await run(sku);
process.exit(0);

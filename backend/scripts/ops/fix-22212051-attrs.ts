/**
 * Reclasifica el sujeta-puertas 22212051CLMFBA (ASIN B0CSKJLXF4) como artículo
 * textil de uso doméstico: quita «arena» del texto y las referencias a niños/juguete,
 * y añade material/theme/item_weight. Valida antes de escribir.
 *
 * Uso (desde backend/): npx tsx scripts/ops/fix-22212051-attrs.ts
 *                       APPLY=1 npx tsx scripts/ops/fix-22212051-attrs.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const SKU = "22212051CLMFBA";
const client = new SpApiClient({ credentials: env.spApi });

const CONTENT: Record<string, any> = {
  ES: {
    tag: "es_ES",
    title: "Sujeta Puertas, Tope para Suelo, Gato de Peluche, 20 cm, 1,2 kg de Peso, Sujeta Puertas de Tela con Relleno de Lastre, Decorativo",
    bullets: [
      "☆ Bonito Diseño - Medidas: 20 x 20 x 7 cm. El tope de puerta destaca por la sofisticación de su diseño y combina motivos naturales y animales con un toque decorativo.",
      "☆ Excelentes Acabados - La calidad del material es muy alta; las costuras y las aplicaciones están elaboradas a mano con un acabado cuidado.",
      "☆ Práctico - El tope de puerta es versátil y aporta más espacio y accesibilidad en casa, tanto en ventanas como en puertas abiertas o mantenidas (casi) cerradas al ventilar.",
      "☆ Uso Firme - Incluso las puertas pesadas de madera o cristal se sujetan de forma fiable. Gracias al gran peso del relleno de lastre de 1200 g, retiene con seguridad las puertas pesadas.",
      "☆ Perfecto para evitar que las puertas se cierren con el viento. Evita portazos. Artículo de uso doméstico; no es un juguete.",
    ],
    description:
      "Sujeta puertas decorativo con forma de gato de peluche de 20 cm, pensado para el hogar. Añade un toque de ternura y originalidad a la decoración de cualquier habitación, desde el dormitorio hasta el salón.<br/><br/>" +
      "Combina diseño, funcionalidad y calidad. Su forma de gato de peluche lo hace original, y su suavidad lo convierte en un elemento decorativo para cualquier estancia.<br/><br/>" +
      "Su relleno de lastre de alta densidad y su base antideslizante mantienen el sujeta puertas en su sitio sin importar la corriente de aire o el peso de la puerta. Evita las molestias y los golpes de las puertas que se cierran de golpe.<br/><br/>" +
      "También ayuda a proteger paredes y marcos frente a golpes, y aporta más comodidad al ventilar o al pasar de una habitación a otra.<br/><br/>" +
      "Es un regalo original para amantes de los gatos y de la decoración. Artículo de uso doméstico: no es un juguete ni está destinado al juego infantil.",
    keywords: "sujetapuertas gato decorativo sujeta puerta autocaravana exterior cuerda madera suelo stoppy tope de puerta ventana retenedor blanco negro animales caravana peluche tela home quita y pon diseño corredera animal alto",
    material: "Poliéster",
    theme: "Gatos",
  },
  DE: {
    tag: "de_DE",
    title: "Türstopper, Bodenstopper, Plüschkatze, 20 cm, 1,2 kg Gewicht, Türstopper aus Stoff mit Innenlast, Dekorativ",
    bullets: [
      "☆ Schönes Design – Maße: 20 x 20 x 7 cm. Der Türstopper überzeugt durch sein raffiniertes Design und verbindet natürliche und tierische Motive mit dekorativem Charakter.",
      "☆ Hochwertige Verarbeitung – Das Material ist von hoher Qualität; Nähte und Applikationen sind handgefertigt und sorgfältig verarbeitet.",
      "☆ Praktisch – Der Türstopper ist vielseitig einsetzbar und schafft mehr Platz und Zugänglichkeit im Haus, an Fenstern sowie an geöffneten oder beim Lüften (fast) geschlossenen Türen.",
      "☆ Fester Halt – Auch schwere Holz- oder Glastüren werden zuverlässig gehalten. Dank des hohen Gewichts der Innenlast von 1200 g hält er auch schwere Türen sicher.",
      "☆ Perfekt, um zu verhindern, dass Türen durch Wind zufallen. Verhindert Zuschlagen. Haushaltsartikel; kein Spielzeug.",
    ],
    description:
      "Dekorativer Türstopper in Form einer Plüschkatze, 20 cm, für den Haushalt. Er bringt einen Hauch von Gemütlichkeit und Originalität in die Einrichtung jedes Raums, vom Schlafzimmer bis zum Wohnzimmer.<br/><br/>" +
      "Design, Funktionalität und Qualität in einem Produkt. Die Form der Plüschkatze macht ihn originell, und die weiche Oberfläche macht ihn zu einem dekorativen Element für jeden Raum.<br/><br/>" +
      "Die hochdichte Innenlast und die rutschfeste Unterseite halten den Türstopper an seinem Platz, unabhängig von Luftzug oder Türgewicht. Unangenehmes Zuschlagen von Türen wird vermieden.<br/><br/>" +
      "Er hilft außerdem, Wände und Türrahmen vor Stößen zu schützen, und sorgt für mehr Komfort beim Lüften oder beim Wechsel zwischen Räumen.<br/><br/>" +
      "Ein originelles Geschenk für Katzenliebhaber und Fans außergewöhnlicher Dekoration. Haushaltsartikel: kein Spielzeug und nicht für das Spielen durch Kinder bestimmt.",
    keywords: "türstopper katze dekorativ türhalter bodenstopper stoff plüsch tier haushalt wohnung tür feststeller wind zugluft gewicht last innenlast dekorativ",
    material: "Polyester",
    theme: "Katzen",
  },
  FR: {
    tag: "fr_FR",
    title: "Butoir de Porte, Cale-Porte, Chat en Peluche, 20 cm, 1,2 kg, Butoir en Tissu avec Lest Intérieur, Décoratif",
    bullets: [
      "☆ Joli design – Dimensions : 20 x 20 x 7 cm. Le butoir de porte séduit par la sophistication de son design et associe des motifs naturels et animaliers à un caractère décoratif.",
      "☆ Finitions soignées – La qualité du matériau est très élevée ; les coutures et les applications sont réalisées à la main avec un soin remarquable.",
      "☆ Pratique – Le butoir de porte est polyvalent et offre plus d'espace et d'accessibilité dans la maison, pour les fenêtres comme pour les portes ouvertes ou maintenues (presque) fermées lors de l'aération.",
      "☆ Maintien ferme – Même les portes lourdes en bois ou en verre sont retenues de manière fiable. Grâce au poids important du lest intérieur de 1200 g, il retient aussi les portes lourdes en toute sécurité.",
      "☆ Parfait pour empêcher les portes de claquer sous l'effet du vent. Évite les portes qui claquent. Article domestique ; ce n'est pas un jouet.",
    ],
    description:
      "Butoir de porte décoratif en forme de chat en peluche de 20 cm, conçu pour la maison. Il apporte une touche de douceur et d'originalité à la décoration de toute pièce, de la chambre au salon.<br/><br/>" +
      "Il associe design, fonctionnalité et qualité. Sa forme de chat en peluche le rend original, et sa douceur en fait un élément décoratif pour toutes les pièces.<br/><br/>" +
      "Son lest intérieur haute densité et sa base antidérapante maintiennent le butoir en place, quelle que soit la force du courant d'air ou le poids de la porte. Fini les désagréments et les claquements de portes.<br/><br/>" +
      "Il aide aussi à protéger les murs et les encadrements des chocs, et apporte plus de confort lors de l'aération ou du passage d'une pièce à l'autre.<br/><br/>" +
      "C'est un cadeau original pour les amoureux des chats et de la décoration. Article domestique : ce n'est pas un jouet et il n'est pas destiné au jeu des enfants.",
    keywords: "butoir porte cale porte chat peluche décoratif tissu lest intérieur maison appartement porte fenêtre anti claquement vent poids décoratif",
    material: "Polyester",
    theme: "Chats",
  },
  IT: {
    tag: "it_IT",
    title: "Fermaporta, Ferma Porta a Terra, Gatto in Peluche, 20 cm, 1,2 kg di Peso, Fermaporta in Tessuto con Zavorra Interna, Decorativo",
    bullets: [
      "☆ Design accattivante – Dimensioni: 20 x 20 x 7 cm. Il fermaporta conquista per la raffinatezza del design e unisce motivi naturali e animali a un carattere decorativo.",
      "☆ Finiture eccellenti – La qualità del materiale è molto alta; cuciture e applicazioni sono realizzate a mano con cura.",
      "☆ Pratico – Il fermaporta è versatile e offre più spazio e accessibilità in casa, sia per le finestre sia per le porte aperte o mantenute (quasi) chiuse durante il ricambio d'aria.",
      "☆ Tenuta salda – Anche le porte pesanti in legno o vetro vengono trattenute in modo affidabile. Grazie all'elevato peso della zavorra interna di 1200 g, tiene saldamente anche le porte pesanti.",
      "☆ Perfetto per evitare che le porte si chiudano con il vento. Evita le porte sbattute. Articolo per la casa; non è un giocattolo.",
    ],
    description:
      "Fermaporta decorativo a forma di gatto in peluche da 20 cm, pensato per la casa. Aggiunge un tocco di dolcezza e originalità all'arredamento di ogni stanza, dalla camera da letto al soggiorno.<br/><br/>" +
      "Unisce design, funzionalità e qualità. La forma di gatto in peluche lo rende originale e la morbidezza lo rende un elemento decorativo per ogni ambiente.<br/><br/>" +
      "La zavorra interna ad alta densità e la base antiscivolo mantengono il fermaporta al suo posto, indipendentemente dalla corrente d'aria o dal peso della porta. Evita i fastidi e gli sbattimenti delle porte.<br/><br/>" +
      "Aiuta inoltre a proteggere pareti e stipiti dagli urti e offre maggiore comfort durante il ricambio d'aria o il passaggio da una stanza all'altra.<br/><br/>" +
      "È un regalo originale per gli amanti dei gatti e della decorazione. Articolo per la casa: non è un giocattolo e non è destinato al gioco dei bambini.",
    keywords: "fermaporta gatto decorativo ferma porta tessuto peluche zavorra interna casa appartamento porta finestra antiventaglio peso decorativo",
    material: "Poliestere",
    theme: "Gatti",
  },
};

async function main() {
  for (const [code, c] of Object.entries(CONTENT)) {
    const mid = EU_MARKETPLACES[code].id;
    const attributes: Record<string, unknown[]> = {
      item_name: [{ language_tag: c.tag, value: c.title, marketplace_id: mid }],
      bullet_point: c.bullets.map((value: string) => ({ language_tag: c.tag, value, marketplace_id: mid })),
      product_description: [{ language_tag: c.tag, value: c.description, marketplace_id: mid }],
      generic_keyword: [{ language_tag: c.tag, value: c.keywords, marketplace_id: mid }],
      material: [{ language_tag: c.tag, value: c.material, marketplace_id: mid }],
      theme: [{ language_tag: c.tag, value: c.theme, marketplace_id: mid }],
      item_weight: [{ unit: "grams", value: 1200, marketplace_id: mid }],
    };
    const patches = Object.entries(attributes).map(([name, value]) => ({ op: "replace" as const, path: `/attributes/${name}`, value }));
    try {
      const r = await patchListingsItem(client, { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mid], mode: APPLY ? undefined : "VALIDATION_PREVIEW" }, { productType: "DOORSTOP", patches });
      const errs = (r.issues ?? []).filter((i: any) => i.severity === "ERROR").map((i: any) => `${i.code} ${i.attributeNames?.join(",") ?? ""}: ${i.message}`);
      console.log(code, r.status, errs.length ? `· ${errs.join(" | ").slice(0, 400)}` : "");
    } catch (e) {
      console.log(code, "ERROR", String(e).slice(0, 300));
    }
  }
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });

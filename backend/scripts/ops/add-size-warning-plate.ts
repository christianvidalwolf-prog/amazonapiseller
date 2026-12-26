/**
 * Añade el aviso de comprobar medidas en bullets y descripción del plato 247191DCI
 * (B0HRSHWGDN) en ES/DE/FR/IT. En DE/FR/IT además crea el contenido, que hoy está vacío.
 *
 *   npx tsx scripts/ops/add-size-warning-plate.ts           (simulación)
 *   APPLY=1 npx tsx scripts/ops/add-size-warning-plate.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
const SKU = "247191DCI";
type Lang = "ES" | "DE" | "FR" | "IT";

const CONTENT: Record<Lang, { bullets: string[]; desc: string }> = {
  ES: {
    bullets: [
      "Plato redondo de cristal transparente con diámetro de 14,5 cm, tamaño compacto para pan, aperitivos y porciones individuales.",
      "Diseño con relieve floral grabado en el borde y centro facetado que aporta un toque elegante a la mesa.",
      "Superficie lisa y brillante que realza la presentación de pan, bollería, tapas o pequeños entrantes.",
      "Formato individual que facilita el servicio en desayunos, meriendas, cenas y reuniones con invitados.",
      "Comprueba las medidas antes de comprar: 14,5 cm de diámetro. Esta colección incluye platos similares en otros tamaños, así que confirma que este se ajusta a tu vajilla y al uso que le vas a dar.",
    ],
    desc:
      "Este plato redondo de cristal transparente de 14,5 cm está pensado para servir pan, bollería o pequeños aperitivos en la mesa. Su superficie lisa y brillante combina con un relieve grabado floral en el borde y una textura facetada en el centro, aportando un detalle elegante y clásico a la presentación. El tamaño compacto lo hace útil para el desayuno, la merienda, las cenas o las reuniones con invitados, y permite colocar porciones individuales de forma ordenada. Es una pieza de vajilla versátil que se integra con facilidad en distintos estilos de mantelería y menaje de cocina, tanto en el día a día como en ocasiones especiales.\n\nAntes de comprar, comprueba las medidas: 14,5 cm de diámetro. La misma colección incluye platos similares en otras medidas, por lo que conviene confirmar que este tamaño encaja con el uso previsto y con el resto de tu vajilla.\n\nMaterial: cristal. Color: transparente. Diámetro: 14,5 cm.",
  },
  DE: {
    bullets: [
      "Runder Servierteller aus transparentem Glas mit 14,5 cm Durchmesser – kompakte Größe für Brot, Häppchen und Einzelportionen.",
      "Reliefiertes Blumenmuster am Rand und facettierte Mitte für einen eleganten Look auf dem Tisch.",
      "Glatte, glänzende Oberfläche, die Brot, Gebäck, Tapas und kleine Vorspeisen schön präsentiert.",
      "Einzelportionen-Format, ideal für Frühstück, Kaffee, Abendessen und Gästerunden.",
      "Bitte prüfe vor dem Kauf die Maße: 14,5 cm Durchmesser. Die Kollektion enthält ähnliche Teller in anderen Größen – prüfe, ob dieser Teller zu deinem Geschirr und Einsatzzweck passt.",
    ],
    desc:
      "Dieser runde Servierteller aus transparentem Glas mit 14,5 cm Durchmesser ist für Brot, Gebäck und kleine Vorspeisen gedacht. Die glatte, glänzende Oberfläche trifft auf ein reliefiertes Blumenmuster am Rand und eine facettierte Mitte und verleiht dem Tisch einen eleganten, klassischen Akzent. Das kompakte Format eignet sich für Frühstück, Kaffee, Abendessen oder Gästerunden und erlaubt es, Einzelportionen ordentlich zu servieren. Ein vielseitiges Geschirrteil, das sich mühelos in verschiedene Tischstile einfügt – im Alltag wie zu besonderen Anlässen.\n\nBitte prüfe vor dem Kauf die Maße: 14,5 cm Durchmesser. Die Kollektion enthält ähnliche Teller in anderen Größen – prüfe daher, ob dieses Format zu deinem Einsatzzweck und zum restlichen Geschirr passt.\n\nMaterial: Glas. Farbe: transparent. Durchmesser: 14,5 cm.",
  },
  FR: {
    bullets: [
      "Assiette ronde en verre transparent de 14,5 cm de diamètre, format compact pour le pain, les amuse-bouches et les portions individuelles.",
      "Motif floral en relief sur le bord et centre facetté pour une touche élégante sur la table.",
      "Surface lisse et brillante qui met en valeur pain, viennoiseries, tapas et petites entrées.",
      "Format individuel pratique pour le petit-déjeuner, le goûter, le dîner et les repas entre amis.",
      "Vérifiez les dimensions avant l'achat : 14,5 cm de diamètre. La collection comprend des assiettes similaires dans d'autres tailles ; assurez-vous que ce modèle correspond à votre vaisselle et à votre usage.",
    ],
    desc:
      "Cette assiette ronde en verre transparent de 14,5 cm est conçue pour servir du pain, des viennoiseries ou de petits amuse-bouches. Sa surface lisse et brillante s'accompagne d'un motif floral en relief sur le bord et d'un centre facetté, apportant une touche élégante et classique à la présentation. Son format compact la rend utile au petit-déjeuner, au goûter, au dîner ou lors de repas entre amis, et permet de disposer des portions individuelles de façon ordonnée. Une pièce de vaisselle polyvalente qui s'intègre facilement à différents styles de table, au quotidien comme pour les grandes occasions.\n\nAvant l'achat, vérifiez les dimensions : 14,5 cm de diamètre. La même collection comprend des assiettes similaires dans d'autres tailles ; il est donc conseillé de confirmer que ce format correspond à l'usage prévu et au reste de votre vaisselle.\n\nMatière : verre. Couleur : transparent. Diamètre : 14,5 cm.",
  },
  IT: {
    bullets: [
      "Piatto rotondo in vetro trasparente con diametro di 14,5 cm, formato compatto per pane, antipasti e porzioni individuali.",
      "Motivo floreale in rilievo sul bordo e centro sfaccettato per un tocco elegante sulla tavola.",
      "Superficie liscia e lucida che valorizza pane, lievitati, tapas e piccoli antipasti.",
      "Formato individuale ideale per colazione, merenda, cena e incontri con ospiti.",
      "Controlla le misure prima dell'acquisto: 14,5 cm di diametro. La collezione include piatti simili in altre dimensioni; verifica che questo formato sia adatto al tuo servizio e all'uso previsto.",
    ],
    desc:
      "Questo piatto rotondo in vetro trasparente da 14,5 cm è pensato per servire pane, lievitati o piccoli antipasti. La superficie liscia e lucida si unisce a un motivo floreale in rilievo sul bordo e a un centro sfaccettato, aggiungendo un dettaglio elegante e classico alla presentazione. Il formato compatto lo rende utile per colazione, merenda, cena o incontri con ospiti e permette di disporre le porzioni individuali in modo ordinato. Un pezzo di servizio versatile che si integra facilmente in diversi stili di tavola, nella vita quotidiana come nelle occasioni speciali.\n\nPrima dell'acquisto, controlla le misure: 14,5 cm di diametro. La stessa collezione include piatti simili in altre dimensioni, quindi è consigliabile verificare che questo formato sia adatto all'uso previsto e al resto del tuo servizio.\n\nMateriale: vetro. Colore: trasparente. Diametro: 14,5 cm.",
  },
};

const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };
const client = new SpApiClient({ credentials: env.spApi });

for (const cc of ["ES", "DE", "FR", "IT"] as Lang[]) {
  const mp = EU_MARKETPLACES[cc];
  const tag = { language_tag: LANGS[cc], marketplace_id: mp.id };
  const c = CONTENT[cc];
  const payload = {
    productType: "DISHWARE_PLATE",
    patches: [
      { op: "replace" as const, path: "/attributes/bullet_point", value: c.bullets.map((b) => ({ value: b, ...tag })) },
      { op: "replace" as const, path: "/attributes/product_description", value: [{ value: c.desc, ...tag }] },
    ],
  };
  const params = { sellerId: env.sellerId, sku: SKU, marketplaceIds: [mp.id] };

  const pv = await patchListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, payload);
  const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
  console.log(
    `${cc}: preview ${pv.status} · bullets ${c.bullets.length} (máx ${Math.max(...c.bullets.map((b) => b.length))} ch) · desc ${c.desc.length} ch` +
      (errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 90)}` : "")
  );
  if (APPLY && pv.status !== "INVALID") {
    const r = await patchListingsItem(client, params, payload);
    console.log(`   ${cc}: ${r.status}`);
  }
}

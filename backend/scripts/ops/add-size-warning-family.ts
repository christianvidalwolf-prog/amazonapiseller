/**
 * Extiende el aviso de comprobar medidas a toda la familia de platos de cristal
 * grabado (6 SKUs) en ES/DE/FR/IT, respetando el contenido existente de cada ficha.
 *
 *   npx tsx scripts/ops/add-size-warning-family.ts           (simulación)
 *   APPLY=1 npx tsx scripts/ops/add-size-warning-family.ts
 */
import { env } from "../../src/config/env";
import { EU_MARKETPLACES } from "../../src/modules/account-health/account-health.service";
import { SpApiClient } from "../../src/spapi/client";
import { getListingsItem, patchListingsItem } from "../../src/spapi/endpoints/listingsItems";

const APPLY = process.env.APPLY === "1";
type Lang = "ES" | "DE" | "FR" | "IT";
const LANGS: Record<Lang, string> = { ES: "es_ES", DE: "de_DE", FR: "fr_FR", IT: "it_IT" };

/** SKU → diámetro y tipo de plato. */
const FAMILY: Array<{ sku: string; cm: string; tipo: "pan" | "postre" | "llano" }> = [
  { sku: "247191DCI", cm: "14,5", tipo: "pan" },
  { sku: "247194CLM", cm: "15", tipo: "pan" },
  { sku: "247192CLM", cm: "19,5", tipo: "postre" },
  { sku: "247195CLM", cm: "19,8", tipo: "postre" },
  { sku: "247196CLM", cm: "24,7", tipo: "llano" },
  { sku: "247193CLM", cm: "25", tipo: "llano" },
];

const TIPO: Record<Lang, Record<"pan" | "postre" | "llano", string>> = {
  ES: { pan: "Plato para pan", postre: "Plato de postre", llano: "Plato llano" },
  DE: { pan: "Brotteller", postre: "Dessertteller", llano: "Speiseteller" },
  FR: { pan: "Assiette à pain", postre: "Assiette à dessert", llano: "Assiette plate" },
  IT: { pan: "Piatto per pane", postre: "Piatto da dessert", llano: "Piatto piano" },
};

const WARN_BULLET: Record<Lang, (cm: string) => string> = {
  ES: (cm) => `Comprueba las medidas antes de comprar: ${cm} cm de diámetro. Esta colección incluye platos similares en otros tamaños, así que confirma que este se ajusta a tu vajilla y al uso que le vas a dar.`,
  DE: (cm) => `Bitte prüfe vor dem Kauf die Maße: ${cm} cm Durchmesser. Die Kollektion enthält ähnliche Teller in anderen Größen – prüfe, ob dieser Teller zu deinem Geschirr und Einsatzzweck passt.`,
  FR: (cm) => `Vérifiez les dimensions avant l'achat : ${cm} cm de diamètre. La collection comprend des assiettes similaires dans d'autres tailles ; assurez-vous que ce modèle correspond à votre vaisselle et à votre usage.`,
  IT: (cm) => `Controlla le misure prima dell'acquisto: ${cm} cm di diametro. La collezione include piatti simili in altre dimensioni; verifica che questo formato sia adatto al tuo servizio e all'uso previsto.`,
};

const WARN_DESC: Record<Lang, (cm: string) => string> = {
  ES: (cm) => `Antes de comprar, comprueba las medidas: ${cm} cm de diámetro. La misma colección incluye platos similares en otras medidas, por lo que conviene confirmar que este tamaño encaja con el uso previsto y con el resto de tu vajilla.`,
  DE: (cm) => `Bitte prüfe vor dem Kauf die Maße: ${cm} cm Durchmesser. Die Kollektion enthält ähnliche Teller in anderen Größen – prüfe daher, ob dieses Format zu deinem Einsatzzweck und zum restlichen Geschirr passt.`,
  FR: (cm) => `Avant l'achat, vérifiez les dimensions : ${cm} cm de diamètre. La même collection comprend des assiettes similaires dans d'autres tailles ; il est donc conseillé de confirmer que ce format correspond à l'usage prévu et au reste de votre vaisselle.`,
  IT: (cm) => `Prima dell'acquisto, controlla le misure: ${cm} cm di diametro. La stessa collezione include piatti simili in altre dimensioni, quindi è consigliabile verificare che questo formato sia adatto all'uso previsto e al resto del tuo servizio.`,
};

/** Bullets completos para fichas vacías (DE/FR/IT sin contenido). */
const FULL: Record<Lang, (cm: string, tipo: string) => string[]> = {
  ES: (cm, tipo) => [
    `${tipo} de cristal transparente grabado con diámetro de ${cm} cm.`,
    "Relieve floral grabado en el borde y centro facetado que aporta un toque elegante a la mesa.",
    "Superficie lisa y brillante que realza la presentación de pan, bollería, tapas o pequeños entrantes.",
    "Apto para lavavajillas y de uso diario, tanto en casa como en ocasiones especiales.",
    WARN_BULLET.ES(cm),
  ],
  DE: (cm, tipo) => [
    `${tipo} aus transparentem, graviertem Glas mit ${cm} cm Durchmesser.`,
    "Reliefiertes Blumenmuster am Rand und facettierte Mitte für einen eleganten Look auf dem Tisch.",
    "Glatte, glänzende Oberfläche, die Brot, Gebäck, Tapas und kleine Vorspeisen schön präsentiert.",
    "Spülmaschinengeeignet und für den täglichen Gebrauch wie für besondere Anlässe geeignet.",
    WARN_BULLET.DE(cm),
  ],
  FR: (cm, tipo) => [
    `${tipo} en verre transparent gravé de ${cm} cm de diamètre.`,
    "Motif floral en relief sur le bord et centre facetté pour une touche élégante sur la table.",
    "Surface lisse et brillante qui met en valeur pain, viennoiseries, tapas et petites entrées.",
    "Compatible lave-vaisselle, pour un usage quotidien comme pour les grandes occasions.",
    WARN_BULLET.FR(cm),
  ],
  IT: (cm, tipo) => [
    `${tipo} in vetro trasparente inciso con diametro di ${cm} cm.`,
    "Motivo floreale in rilievo sul bordo e centro sfaccettato per un tocco elegante sulla tavola.",
    "Superficie liscia e lucida che valorizza pane, lievitati, tapas e piccoli antipasti.",
    "Adatto alla lavastoviglie e all'uso quotidiano, oltre che alle occasioni speciali.",
    WARN_BULLET.IT(cm),
  ],
};

const DESC_FULL: Record<Lang, (cm: string, tipo: string) => string> = {
  ES: (cm, tipo) =>
    `${tipo} de cristal transparente grabado de ${cm} cm de diámetro. El relieve floral en el borde y el centro facetado aportan un detalle elegante a la mesa, mientras la superficie lisa y brillante realza la presentación. Apto para lavavajillas.\n\n${WARN_DESC.ES(cm)}\n\nMaterial: cristal. Color: transparente. Diámetro: ${cm} cm.`,
  DE: (cm, tipo) =>
    `${tipo} aus transparentem, graviertem Glas mit ${cm} cm Durchmesser. Das reliefierte Blumenmuster am Rand und die facettierte Mitte setzen einen eleganten Akzent auf dem Tisch, während die glatte, glänzende Oberfläche die Präsentation unterstreicht. Spülmaschinengeeignet.\n\n${WARN_DESC.DE(cm)}\n\nMaterial: Glas. Farbe: transparent. Durchmesser: ${cm} cm.`,
  FR: (cm, tipo) =>
    `${tipo} en verre transparent gravé de ${cm} cm de diamètre. Le motif floral en relief sur le bord et le centre facetté apportent une touche élégante à la table, tandis que la surface lisse et brillante met en valeur la présentation. Compatible lave-vaisselle.\n\n${WARN_DESC.FR(cm)}\n\nMatière : verre. Couleur : transparent. Diamètre : ${cm} cm.`,
  IT: (cm, tipo) =>
    `${tipo} in vetro trasparente inciso da ${cm} cm di diametro. Il motivo floreale in rilievo sul bordo e il centro sfaccettato aggiungono un dettaglio elegante alla tavola, mentre la superficie liscia e lucida valorizza la presentazione. Adatto alla lavastoviglie.\n\n${WARN_DESC.IT(cm)}\n\nMateriale: vetro. Colore: trasparente. Diametro: ${cm} cm.`,
};

const client = new SpApiClient({ credentials: env.spApi });

for (const cc of ["ES", "DE", "FR", "IT"] as Lang[]) {
  const mp = EU_MARKETPLACES[cc];
  const lang = LANGS[cc];
  const tag = { language_tag: lang, marketplace_id: mp.id };
  console.log(`\n===== ${cc}`);

  for (const f of FAMILY) {
    let cur: any;
    try {
      cur = await getListingsItem(client, { sellerId: env.sellerId, sku: f.sku, marketplaceIds: [mp.id], includedData: ["attributes"] });
    } catch {
      console.log(`${f.sku}: no existe`);
      continue;
    }
    const curBullets = ((cur.attributes?.bullet_point ?? []) as any[]).map((b) => b.value as string).filter(Boolean);
    const curDesc = ((cur.attributes?.product_description ?? []) as any[])[0]?.value as string | undefined;
    const tipo = TIPO[cc][f.tipo];

    let bullets: string[];
    if (curBullets.length === 0) {
      bullets = FULL[cc](f.cm, tipo);
    } else {
      const head = curBullets.slice(0, Math.min(curBullets.length, 4));
      bullets = [...head, WARN_BULLET[cc](f.cm)];
    }
    const desc = curDesc && curDesc.trim().length > 40
      ? `${curDesc.trim()}\n\n${WARN_DESC[cc](f.cm)}`
      : DESC_FULL[cc](f.cm, tipo);

    const payload = {
      productType: "DISHWARE_PLATE",
      patches: [
        { op: "replace" as const, path: "/attributes/bullet_point", value: bullets.map((b) => ({ value: b, ...tag })) },
        { op: "replace" as const, path: "/attributes/product_description", value: [{ value: desc, ...tag }] },
      ],
    };
    const params = { sellerId: env.sellerId, sku: f.sku, marketplaceIds: [mp.id] };
    const pv = await patchListingsItem(client, { ...params, mode: "VALIDATION_PREVIEW" }, payload);
    const errs = ((pv.issues ?? []) as any[]).filter((i) => i.severity === "ERROR");
    console.log(`  ${f.sku} (${f.cm} cm) ${pv.status}${errs.length ? ` — ${errs[0].code}: ${String(errs[0].message).slice(0, 70)}` : ""}`);
    if (APPLY && pv.status !== "INVALID") await patchListingsItem(client, params, payload);
    await new Promise((r) => setTimeout(r, 800));
  }
}

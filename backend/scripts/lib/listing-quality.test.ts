import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyLanguage,
  evaluateListing,
  extractNumbers,
  findingKey,
  fixQueueKey,
  groupApprovedFixes,
  isAutoFixable,
  newFindings,
  numbersMatch,
  parseFixQueueKey,
  parseTextMeasures,
  patchedEntries,
  proposeTitle,
  scanBannedTerms,
  severityFor,
  type Finding,
  type ListingEvaluationInput,
} from "./listing-quality";

const baseInput = (over: Partial<ListingEvaluationInput> = {}): ListingEvaluationInput => ({
  sku: "12345VC",
  pais: "DE",
  asin: "B0TEST",
  comprable: true,
  titulo: "Dekorative Figur aus Kunstharz, ideal für Ihr Zuhause und als Geschenk",
  bullets: [
    "Handgefertigt aus Kunstharz mit großer Sorgfalt",
    "Ideal für Wohnzimmer, Büro und Garten",
    "Aus Kunstharz gefertigt, Maße wie angegeben",
  ],
  descripcion:
    "Diese dekorative Figur aus Kunstharz ist ideal für Ihr Zuhause und ein schönes Geschenk für Hochzeiten. Sie ist handgefertigt und in den Farben Gold, Silber und Bronze erhältlich, passend für Wohnzimmer, Büro und Garten.",
  keywords: [],
  sizeTexts: [],
  tags: { titulo: ["de_DE"], bullets: ["de_DE"], descripcion: ["de_DE"] },
  es: null,
  estructuradas: { item: null, paquete: null },
  imagenPrincipal: true,
  issues: [],
  ...over,
});
const codes = (input: ListingEvaluationInput) => evaluateListing(input).map((f) => f.codigo);

test("clasificador: ES/DE/FR/IT en frases reales, indeterminado en textos cortos", () => {
  assert.equal(classifyLanguage("Figura decorativa de resina, ideal para decorar tu hogar y regalar en bodas").lang, "es");
  assert.equal(classifyLanguage("Dekorative Figur aus Kunstharz, ideal für Ihr Zuhause und als Geschenk für Hochzeiten").lang, "de");
  assert.equal(classifyLanguage("Figurine décorative en résine, idéale pour décorer votre maison et offrir en cadeau").lang, "fr");
  assert.equal(classifyLanguage("Statuetta decorativa in resina, ideale per decorare la tua casa e regalare per matrimoni").lang, "it");
  const corto = classifyLanguage("Rocking Gifts 20 cm");
  assert.equal(corto.determinate, false);
  assert.equal(corto.lang, null);
});

test("listing limpio en DE no genera hallazgos", () => {
  assert.deepEqual(evaluateListing(baseInput()), []);
});

test("título idéntico al ES en DE comprable = LANG_IDENTICAL_ES P0 CONFIRMADO", () => {
  const esTitulo = "Figura decorativa de resina para decorar tu hogar";
  const findings = evaluateListing(
    baseInput({
      titulo: esTitulo,
      tags: { titulo: ["es_ES"], bullets: ["de_DE"], descripcion: ["de_DE"] },
      es: { titulo: esTitulo, bulletsJoined: "", descripcion: "" },
    }),
  );
  const f = findings.find((x) => x.codigo === "LANG_IDENTICAL_ES");
  assert.ok(f, JSON.stringify(findings));
  assert.equal(f.severidad, "P0");
  assert.equal(f.confianza, "CONFIRMADO");
  assert.ok(findings.some((x) => x.codigo === "LANG_TAG_MISMATCH"));
});

test("título DE truncado que es prefijo del ES también es copia sin traducir", () => {
  const esTitulo = "Figura decorativa de resina para decorar tu hogar con un acabado artesanal único";
  const findings = evaluateListing(
    baseInput({
      titulo: esTitulo.slice(0, 60),
      es: { titulo: esTitulo, bulletsJoined: "", descripcion: "" },
    }),
  );
  assert.ok(findings.some((f) => f.codigo === "LANG_IDENTICAL_ES" && f.campo === "titulo"), JSON.stringify(findings));
});

test("bullets en francés dentro de DE = LANG_MISMATCH en campo bullets", () => {
  const findings = evaluateListing(
    baseInput({
      bullets: [
        "Figurine décorative en résine, idéale pour décorer votre maison et offrir en cadeau pour les mariages",
        "Fabriqué à la main avec soin pour votre intérieur et votre jardin",
      ],
    }),
  );
  const f = findings.find((x) => x.codigo === "LANG_MISMATCH" && x.campo === "bullets");
  assert.ok(f, JSON.stringify(findings));
  assert.match(f.detalle, /fr/);
});

test("parser de medidas: triples cm con coma, dobles en pulgadas, diámetro suelto, sin falsos positivos de cantidad", () => {
  const triples = parseTextMeasures("Figurine x2 Modèles 11x7x10,5 cm");
  assert.deepEqual(triples[0]?.dimsCm, [11, 7, 10.5]);
  const pulgadas = parseTextMeasures("Frame 4 x 2 inches");
  assert.deepEqual(pulgadas[0]?.dimsCm, [10.16, 5.08]);
  const diametro = parseTextMeasures("Plato con Ø 23 cm de Durchmesser número 4");
  assert.ok(diametro.some((m) => m.contexto === "diametro" && m.valueCm === 23), JSON.stringify(diametro));
  assert.deepEqual(parseTextMeasures("Paquete de 20 varillas gruesas x2"), []);
});

test("medida del texto que no casa con el atributo = MEASURE_MISMATCH P1", () => {
  const findings = evaluateListing(
    baseInput({
      titulo: "Dekorative Figur 25 x 10 x 5 cm aus Kunstharz für Ihr Zuhause",
      estructuradas: { item: [20, 10, 5], paquete: null },
    }),
  );
  const f = findings.find((x) => x.codigo === "MEASURE_MISMATCH");
  assert.ok(f, JSON.stringify(findings));
  assert.equal(f.severidad, "P1");
});

test("texto con la medida del paquete en vez de la del producto = MEASURE_PACKAGE_CONFUSION", () => {
  const findings = evaluateListing(
    baseInput({
      descripcion: "Verpackung: 30 x 20 x 10 cm. Diese dekorative Figur aus Kunstharz ist ideal für Ihr Zuhause.",
      estructuradas: { item: [20, 10, 5], paquete: [30, 20, 10] },
    }),
  );
  assert.ok(findings.some((x) => x.codigo === "MEASURE_PACKAGE_CONFUSION"), JSON.stringify(findings));
});

test("cociente cm/pulgadas = MEASURE_UNIT_CONVERSION", () => {
  const findings = evaluateListing(
    baseInput({
      titulo: "Dekorativer Würfel 10 x 10 x 10 cm für Ihr Zuhause und als Geschenk",
      estructuradas: { item: [25.4, 25.4, 25.4], paquete: null },
    }),
  );
  assert.ok(findings.some((x) => x.codigo === "MEASURE_UNIT_CONVERSION"), JSON.stringify(findings));
});

test("términos prohibidos: Sagrada Madre en cualquier país y claims curativos en FR", () => {
  assert.deepEqual(scanBannedTerms("Figura de la Sagrada Madre en resina", "ES"), ["sagrada madre"]);
  assert.ok(scanBannedTerms("pierres à propriétés curatives et pouvoir de guérison", "FR").some((t) => t.includes("curativ")));
  assert.ok(scanBannedTerms("guérison énergétique", "FR").length >= 1);
  assert.deepEqual(scanBannedTerms("Figura decorativa ideal para regalar", "ES"), []);
  const f = evaluateListing(baseInput({ pais: "FR", titulo: "Statuette décorative avec propriétés curatives pour votre maison" }));
  assert.ok(f.some((x) => x.codigo === "BANNED_TERM" && x.severidad === "P0"), JSON.stringify(f));
});

test("completitud: sin bullets, descripción corta y sin imagen", () => {
  const findings = evaluateListing(
    baseInput({ bullets: [], descripcion: "Kurz.", imagenPrincipal: false }),
  );
  const cs = findings.map((f) => f.codigo);
  assert.ok(cs.includes("NO_BULLETS"));
  assert.ok(cs.includes("SHORT_DESCRIPTION") || cs.includes("NO_DESCRIPTION"));
  assert.ok(cs.includes("NO_MAIN_IMAGE"));
});

test("higiene de título: DE >75 caracteres, SKU en título, todo mayúsculas", () => {
  const largo = evaluateListing(baseInput({ titulo: "Dekorative Figur aus Kunstharz handgefertigt ideal für Ihr Zuhause und als Geschenk für Hochzeiten" }));
  assert.ok(largo.some((f) => f.codigo === "TITLE_TOO_LONG"), JSON.stringify(largo));
  const conSku = evaluateListing(baseInput({ titulo: "Dekorative Figur 12345VC aus Kunstharz für Ihr Zuhause" }));
  assert.ok(conSku.some((f) => f.codigo === "SKU_IN_TITLE"));
  const caps = evaluateListing(baseInput({ titulo: "DEKORATIVE FIGUR AUS KUNSTHARZ FÜR IHR ZUHAUSE" }));
  assert.ok(caps.some((f) => f.codigo === "TITLE_ALL_CAPS"));
});

test("issues de Amazon se convierten en hallazgos con su código", () => {
  const findings = evaluateListing(
    baseInput({ issues: [{ code: "90220", message: "Attribut erforderlich", severity: "ERROR" }] }),
  );
  const f = findings.find((x) => x.codigo === "ISSUE_ERROR");
  assert.ok(f);
  assert.match(f.detalle, /^90220:/);
  assert.equal(f.severidad, "P0");
});

test("issues duplicados de la API se reportan una sola vez", () => {
  const findings = evaluateListing(
    baseInput({
      issues: [
        { code: "90225", message: "Titel zu lang", severity: "ERROR" },
        { code: "90225", message: "Titel zu lang", severity: "ERROR" },
      ],
    }),
  );
  assert.equal(findings.filter((f) => f.codigo === "ISSUE_ERROR").length, 1);
});

test("severityFor: idéntico-a-ES es P0 solo si es comprable", () => {
  assert.equal(severityFor("LANG_IDENTICAL_ES", true), "P0");
  assert.equal(severityFor("LANG_IDENTICAL_ES", false), "P1");
  assert.equal(severityFor("BANNED_TERM", false), "P0");
  assert.equal(severityFor("FEW_BULLETS", true), "P2");
});

test("diff de estado: findingKey estable y newFindings filtra lo ya visto", () => {
  const f = (codigo: string): Finding => ({
    sku: "1", pais: "DE", asin: null, codigo, severidad: "P1", campo: "titulo", detalle: "x", confianza: "PROBABLE",
  });
  const prev = new Set([findingKey(f("LANG_MISMATCH"))]);
  const nuevos = newFindings(prev, [f("LANG_MISMATCH"), f("MEASURE_MISMATCH")]);
  assert.deepEqual(nuevos.map((x) => x.codigo), ["MEASURE_MISMATCH"]);
  assert.equal(findingKey(f("LANG_MISMATCH")), "1|DE|LANG_MISMATCH|titulo");
  assert.ok(codes(baseInput({ bullets: ["uno"] })).includes("FEW_BULLETS"));
});

test("extractNumbers/numbersMatch: invarianza numérica para traducciones", () => {
  assert.deepEqual(extractNumbers("Mide 20 cm y pesa 1,5 kg, pack de 3"), [1.5, 3, 20]);
  assert.equal(numbersMatch("Figur 20 cm, 1.5 kg", "Mide 20 cm y pesa 1,5 kg"), true);
  assert.equal(numbersMatch("Mide 25 cm", "Mide 20 cm"), false);
  assert.equal(numbersMatch("Sin números", "También sin"), true);
});

test("isAutoFixable: idioma y huecos sí; medidas, prohibidos e issues no (manual/otros agentes)", () => {
  assert.equal(isAutoFixable("LANG_IDENTICAL_ES"), true);
  assert.equal(isAutoFixable("LANG_MISMATCH"), true);
  assert.equal(isAutoFixable("NO_BULLETS"), true);
  assert.equal(isAutoFixable("SHORT_DESCRIPTION"), true);
  assert.equal(isAutoFixable("MEASURE_MISMATCH"), false);
  assert.equal(isAutoFixable("BANNED_TERM"), false);
  assert.equal(isAutoFixable("ISSUE_ERROR"), false);
});

test("cola de arreglos: clave estable, parseo y agrupación solo de aprobados", () => {
  assert.equal(fixQueueKey("123VC", "DE", "LANG_IDENTICAL_ES"), "rules:quality-fix:123VC:DE:LANG_IDENTICAL_ES");
  assert.deepEqual(parseFixQueueKey("rules:quality-fix:123VC:DE:LANG_IDENTICAL_ES"), {
    sku: "123VC",
    pais: "DE",
    codigo: "LANG_IDENTICAL_ES",
  });
  assert.equal(parseFixQueueKey("rules:otra-cosa:123VC:DE:X"), null);
  const groups = groupApprovedFixes([
    { key: fixQueueKey("1", "DE", "LANG_IDENTICAL_ES"), value: { status: "approved" } },
    { key: fixQueueKey("1", "DE", "NO_BULLETS"), value: { status: "approved" } },
    { key: fixQueueKey("2", "FR", "LANG_MISMATCH"), value: { status: "applied" } },
    { key: fixQueueKey("3", "IT", "NO_DESCRIPTION"), value: { status: "cancelled" } },
  ]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0], { sku: "1", pais: "DE", codigos: ["LANG_IDENTICAL_ES", "NO_BULLETS"] });
});

test("proposeTitle DE: ≤75 caracteres conservando la medida y creando highlight con lo retirado", () => {
  const p = proposeTitle({
    titulo: "ROCKING GIFTS Dekorative Schale aus Kunstharz mit floralem Muster ideal für Ihr Zuhause 23 x 18 x 6 cm",
    pais: "DE",
    sku: "999VC",
    bullets: ["Handgefertigte Schale aus Kunstharz", "Ideal für Wohnzimmer und Garten"],
    highlightActual: null,
  });
  assert.ok(p, "debe haber propuesta");
  assert.ok(p.tituloNuevo.length <= 75, p.tituloNuevo);
  assert.ok(p.tituloNuevo.includes("23 x 18 x 6 cm"), p.tituloNuevo);
  assert.ok(p.highlightNuevo && p.highlightNuevo.length <= 125, JSON.stringify(p));
  assert.ok(!p.tituloNuevo.includes("999VC"));
});

test("proposeTitle: título ES >200 bytes queda ≤200 bytes; SKU fuera; sin números perdidos", () => {
  const titulo = "Figura decorativa de resina 999VC con acabado artesanal pintado a mano pieza única ideal para decorar tu hogar estilo boho";
  const p = proposeTitle({ titulo, pais: "ES", sku: "999VC", bullets: [], highlightActual: "Brillo" });
  assert.ok(p);
  assert.ok(new TextEncoder().encode(p.tituloNuevo).length <= 200, p.tituloNuevo);
  assert.ok(!p.tituloNuevo.includes("999VC"));
  assert.equal(p.highlightNuevo, null, "ya hay highlight: no se crea otro");
});

test("proposeTitle: ALL CAPS pasa a sentence case; con término prohibido devuelve null (manual)", () => {
  const caps = proposeTitle({
    titulo: "DEKORATIVE FIGUR AUS KUNSTHARZ FÜR IHR ZUHAUSE UND ALS GESCHENK FÜR HOCHZEITEN",
    pais: "DE",
    sku: "1",
    bullets: [],
    highlightActual: null,
  });
  assert.ok(caps);
  assert.ok(!caps.tituloNuevo.includes("FÜR IHR ZUHAUSE UND ALS"), caps.tituloNuevo);
  const banned = proposeTitle({
    titulo: "Statuette décorative aux propriétés curatives pour votre maison et votre jardin intérieur",
    pais: "FR",
    sku: "1",
    bullets: [],
    highlightActual: null,
  });
  assert.equal(banned, null);
});

test("proposeTitle: highlight con claims de eficacia se descarta (Amazon lo rechaza, error 99300)", () => {
  const p = proposeTitle({
    titulo: "DEKORATIVE SCHALE AUS KUNSTHARZ MIT FLORALEM MUSTER IDEAL FÜR IHR ZUHAUSE 23 x 18 x 6 cm",
    pais: "DE",
    sku: "999VC",
    bullets: ["Jadestein - strafft, reduziert dunkle Augenringe und sorgt für Schönheit"],
    highlightActual: null,
  });
  assert.ok(p);
  assert.equal(p.highlightNuevo, null, JSON.stringify(p));
});

test("evaluateListing: TITLE_TOO_LONG trae propuesta y el highlight en español se detecta", () => {
  const findings = evaluateListing(
    baseInput({
      titulo: "Dekorative Figur aus Kunstharz handgefertigt ideal für Ihr Zuhause und als Geschenk für Hochzeiten",
      highlight: "Figura decorativa de resina ideal para decorar tu hogar",
      highlightEs: "Figura decorativa de resina ideal para decorar tu hogar",
    }),
  );
  const largo = findings.find((f) => f.codigo === "TITLE_TOO_LONG");
  assert.ok(largo?.propuesta?.tituloNuevo, JSON.stringify(findings));
  assert.ok(largo.propuesta.tituloNuevo.length <= 75);
  assert.ok(findings.some((f) => f.codigo === "LANG_IDENTICAL_ES" && f.campo === "highlight"));
  assert.equal(isAutoFixable("TITLE_TOO_LONG"), true);
});

test("patchedEntries: conserva otros marketplaces y sustituye solo el del país", () => {
  const current = [
    { value: "Titulo ES", language_tag: "es_ES", marketplace_id: "MID-ES" },
    { value: "Titulo DE viejo", language_tag: "de_DE", marketplace_id: "MID-DE" },
    { value: "Titulo FR", language_tag: "fr_FR", marketplace_id: "MID-FR" },
  ];
  const out = patchedEntries(current, { value: "Neuer Titel", language_tag: "de_DE", marketplace_id: "MID-DE" });
  assert.deepEqual(
    out.map((e) => e.value),
    ["Titulo ES", "Titulo FR", "Neuer Titel"],
  );
});

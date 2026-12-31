import { describe, expect, it } from "vitest";
import { caseKey, classifyCase, evaluateFamilyLot, lexicalCandidate, planFixes, summarizePlan, type SculptureCase } from "./sculpture-case";

const base: SculptureCase = {
  sku: "12345DCI",
  country: "ES",
  asin: "B00TEST0001",
  title: "Lámpara de mesa de tela a rayas 33 cm",
  productType: "SCULPTURE",
  siblingProductTypes: {},
  catalogProductType: null,
  hasBrowseNode: false,
  isVariation: false,
  status: ["BUYABLE"],
};

const make = (patch: Partial<SculptureCase> = {}): SculptureCase => ({ ...base, ...patch });

describe("lexicalCandidate", () => {
  it("reconoce el sustantivo en español, alemán, francés e italiano", () => {
    expect(lexicalCandidate("Lámpara de mesa", "ES")).toBe("LAMP");
    expect(lexicalCandidate("Bandeja de melamina floral", "ES")).toBe("TRAY");
    expect(lexicalCandidate("Serviertablett aus Holz", "DE")).toBe("TRAY");
    expect(lexicalCandidate("Plateau décoratif poisson", "FR")).toBe("TRAY");
    expect(lexicalCandidate("Distributeur de savon x3", "FR")).toBe("SOAP_DISPENSER");
    expect(lexicalCandidate("Horloge murale engrenages", "FR")).toBe("CLOCK");
    expect(lexicalCandidate("Sac papier cadeau Noël x2", "FR")).toBe("PAPER_BAG");
    expect(lexicalCandidate("Vassoio in legno di mango", "IT")).toBe("TRAY");
    expect(lexicalCandidate("Tetera de porcelana vintage", "ES")).toBe("TEAPOT");
    expect(lexicalCandidate("Papel de regalo navideño x5", "ES")).toBe("GIFT_WRAP");
    expect(lexicalCandidate("Neceser de tela acolchado", "ES")).toBe("COSMETIC_CASE");
    expect(lexicalCandidate("Espejo de maquillaje con luz LED", "ES")).toBe("MIRROR");
    expect(lexicalCandidate("Tope de puerta de hierro colado", "ES")).toBe("DOORSTOP");
    expect(lexicalCandidate("Salvamanteles de cerámica gato", "ES")).toBe("TRIVET");
  });

  it("usa el título en español de un listing sin traducir en DE/FR/IT", () => {
    expect(lexicalCandidate("Bandeja Tortuga Hierro Colado", "DE")).toBe("TRAY");
    expect(lexicalCandidate("Bandeja de melamina", "IT")).toBe("TRAY");
  });

  it("no confunde «tablett» (bandeja) con «tablet» (funda de tablet)", () => {
    expect(lexicalCandidate("Funda de tablet 11 pulgadas vichy", "ES")).toBeNull();
    expect(lexicalCandidate("Tablet Hülle 11 Zoll", "DE")).toBeNull();
  });

  it("«reloj de arena» no es un CLOCK (caso real 12792SGI)", () => {
    expect(lexicalCandidate("Reloj de Arena Decorativo Dorado Vidrio 33 cm", "ES")).toBeNull();
    expect(lexicalCandidate("Reloj de pared vintage engranajes", "ES")).toBe("CLOCK");
    expect(lexicalCandidate("Sanduhren Deko aus Glas", "DE")).toBeNull();
  });

  it("no propone tipo para títulos genéricos de decoración", () => {
    expect(lexicalCandidate("Bola decorativa gris contemporánea", "FR")).toBeNull();
    expect(lexicalCandidate("Adorno decorativo para estantería", "ES")).toBeNull();
  });
});

describe("classifyCase", () => {
  it("ignora lo que no es SCULPTURE", () => {
    const c = classifyCase(make({ productType: "LAMP" }));
    expect(c.action).toBe("ignore");
  });

  it("CONFIRMADO: mismo ASIN en otro país y catálogo coinciden -> auto-retype con nodo", () => {
    const c = classifyCase(
      make({
        siblingProductTypes: { ES: "SCULPTURE", DE: "LAMP", FR: "LAMP" },
        catalogProductType: "LAMP",
        hasBrowseNode: true,
      }),
    );
    expect(c).toMatchObject({ action: "auto-retype", auto: true, confidence: "CONFIRMADO", targetProductType: "LAMP" });
  });

  it("CONFIRMADO en familia de variantes -> propose (lote familiar, nunca un hijo solo)", () => {
    const c = classifyCase(
      make({ siblingProductTypes: { DE: "LAMP" }, catalogProductType: "LAMP", hasBrowseNode: true, isVariation: true }),
    );
    expect(c).toMatchObject({ action: "propose", auto: false, confidence: "CONFIRMADO", targetProductType: "LAMP" });
  });

  it("CONFIRMADO sin nodo destino -> propose", () => {
    const c = classifyCase(
      make({ siblingProductTypes: { DE: "LAMP" }, catalogProductType: "LAMP", hasBrowseNode: false }),
    );
    expect(c).toMatchObject({ action: "propose", auto: false, confidence: "CONFIRMADO" });
  });

  it("S1 (mismo ASIN en otro país) + título coincidente -> auto CONFIRMADO", () => {
    const c = classifyCase(make({ siblingProductTypes: { DE: "LAMP" }, hasBrowseNode: true }));
    expect(c).toMatchObject({ action: "auto-retype", auto: true, confidence: "CONFIRMADO", targetProductType: "LAMP" });
  });

  it("S1 sin confirmación del título -> propose PROBABLE", () => {
    const c = classifyCase(make({ title: "Bola decorativa contemporánea", siblingProductTypes: { DE: "LAMP" }, hasBrowseNode: true }));
    expect(c).toMatchObject({ action: "propose", auto: false, confidence: "PROBABLE", targetProductType: "LAMP" });
  });

  it("S2 (catálogo) contra el título -> propose PROBABLE con el tipo del catálogo", () => {
    const c = classifyCase(make({ catalogProductType: "FIGURINE", title: "Bandeja de melamina floral", hasBrowseNode: true }));
    expect(c).toMatchObject({ action: "propose", auto: false, confidence: "PROBABLE", targetProductType: "FIGURINE", lexicalProductType: "TRAY" });
  });

  it("solo señal de catálogo (título coincidente) -> auto CONFIRMADO", () => {
    const c = classifyCase(make({ catalogProductType: "TRAY", title: "Bandeja ovalada de fibra natural", hasBrowseNode: true }));
    expect(c).toMatchObject({ action: "auto-retype", auto: true, confidence: "CONFIRMADO", targetProductType: "TRAY" });
  });

  it("dispensador de jabón: SOAP_DISPENSER no es auto (4000003 verificado en ES)", () => {
    const c = classifyCase(make({ title: "Dispensador de jabón Bath Essentials con flores", hasBrowseNode: true }));
    expect(c).toMatchObject({ action: "propose", auto: false, confidence: "PROBABLE", targetProductType: "SOAP_DISPENSER" });
  });

  it("léxico funcional claro con nodo aprendido -> auto CONFIRMADO", () => {
    const c = classifyCase(make({ title: "Bandeja de melamina floral", browseNodeId: "123456789", nodeSource: "exemplar", hasBrowseNode: undefined }));
    expect(c).toMatchObject({ action: "auto-retype", auto: true, confidence: "CONFIRMADO", targetProductType: "TRAY" });
  });

  it("FIGURINE solo por léxico nunca es auto (frontera difusa con SCULPTURE)", () => {
    const c = classifyCase(make({ title: "Figurine décorative en résine dorée", country: "FR", browseNodeId: "123456789" }));
    expect(c).toMatchObject({ action: "propose", auto: false, confidence: "PROBABLE", targetProductType: "FIGURINE" });
  });

  it("hermanos en dos países con tipos distintos no cuentan como señal S1", () => {
    const c = classifyCase(
      make({ siblingProductTypes: { DE: "LAMP", FR: "FIGURINE" }, catalogProductType: null }),
    );
    expect(c.signals.join(" ")).toContain("inconsistente");
    expect(c.action).toBe("propose"); // cae al léxico (LAMP del título), no a auto
    expect(c.auto).toBe(false);
  });

  it("SCULPTURE correcto acreditado: escultura, faro decorativo, termómetro de pared", () => {
    expect(classifyCase(make({ title: "Escultura decorativa hombre anatómico resina" })).action).toBe("legit");
    expect(classifyCase(make({ title: "Faro decorativo de madera y cuerda 40 cm" })).action).toBe("legit");
    expect(classifyCase(make({ title: "Termómetro de pared lagarto decorativo", country: "ES" })).action).toBe("legit");
  });

  it("nodo de catálogo incoherente con el destino -> propose (caso 20223SGI: Figuritas vs TRAY)", () => {
    const c = classifyCase(
      make({
        title: "Tortugas Decorativas con Bandeja x12 Resina",
        browseNodeId: "2844253031",
        catalogClassificationName: "Figuritas",
      }),
    );
    expect(c).toMatchObject({ action: "propose", auto: false, confidence: "PROBABLE", targetProductType: "TRAY" });
    expect(c.reason).toContain("Figuritas");
  });

  it("nodo de catálogo coherente no bloquea el auto (caso 16864SGI: Tablas para picar)", () => {
    const c = classifyCase(
      make({
        title: "Tabla de Cortar de Madera de Mango con Diseño de Limones",
        browseNodeId: "3215195031",
        hasBrowseNode: undefined,
        catalogClassificationName: "Tablas para picar",
      }),
    );
    expect(c).toMatchObject({ action: "auto-retype", auto: true, confidence: "CONFIRMADO", targetProductType: "CUTTING_BOARD" });
  });

  it("las señales de Amazon ganan al término legítimo del título", () => {
    const c = classifyCase(
      make({
        title: "Escultura decorativa de resina estilo vintage",
        siblingProductTypes: { DE: "FIGURINE" },
        catalogProductType: "FIGURINE",
        hasBrowseNode: true,
      }),
    );
    expect(c).toMatchObject({ action: "auto-retype", auto: true, targetProductType: "FIGURINE" });
  });

  it("sin señal alguna -> legit (no es una incidencia)", () => {
    const c = classifyCase(make({ title: "Bola decorativa contemporánea de diseño" }));
    expect(c.action).toBe("legit");
  });
});

describe("evaluateFamilyLot (lotes familiares automáticos)", () => {
  const members = [
    { sku: "PARENT-BANDEJAS", productType: "SCULPTURE", brand: "ROCKING GIFTS" },
    { sku: "11111SGI", productType: "SCULPTURE", brand: "ROCKING GIFTS" },
    { sku: "22222SGI", productType: "TRAY", brand: "ROCKING GIFTS" },
  ];
  const ok = { members, confirmedTargets: ["TRAY"], hasNode: true, themeAllowed: true, hasParent: true };

  it("lote limpio (todo SCULPTURE o ya en destino, una marca) -> eligible", () => {
    expect(evaluateFamilyLot(ok)).toMatchObject({ eligible: true, targetProductType: "TRAY" });
  });

  it("un miembro con tipo ajeno aborta el lote entero", () => {
    const c = evaluateFamilyLot({ ...ok, members: [...members, { sku: "33333SGI", productType: "FIGURINE", brand: "ROCKING GIFTS" }] });
    expect(c.eligible).toBe(false);
    expect(c.abortReason).toContain("33333SGI");
  });

  it("marcas distintas abortan (riesgo 100898)", () => {
    const c = evaluateFamilyLot({ ...ok, members: [{ sku: "11111SGI", productType: "SCULPTURE", brand: "Dcasa" }, ...members.slice(1)] });
    expect(c.eligible).toBe(false);
    expect(c.abortReason).toContain("marcas distintas");
  });

  it("objetivos en conflicto o sin CONFIRMADO abortan", () => {
    expect(evaluateFamilyLot({ ...ok, confirmedTargets: ["TRAY", "FIGURINE"] }).abortReason).toContain("conflicto");
    expect(evaluateFamilyLot({ ...ok, confirmedTargets: [] }).abortReason).toContain("CONFIRMADO");
  });

  it("sin nodo, tema no permitido o sin padre abortan", () => {
    expect(evaluateFamilyLot({ ...ok, hasNode: false }).abortReason).toContain("nodo");
    expect(evaluateFamilyLot({ ...ok, themeAllowed: false }).abortReason).toContain("tema");
    expect(evaluateFamilyLot({ ...ok, hasParent: false }).abortReason).toContain("sin padre");
  });
});

describe("planFixes", () => {
  const autoCase = (patch: Partial<SculptureCase> = {}): SculptureCase =>
    make({
      siblingProductTypes: { DE: "LAMP", FR: "LAMP" },
      catalogProductType: "LAMP",
      hasBrowseNode: true,
      ...patch,
    });

  it("solo entran los auto-retype, con tope por ejecución", () => {
    const cases = [
      autoCase({ sku: "11111DCI" }),
      autoCase({ sku: "22222DCI" }),
      make({ sku: "33333DCI", title: "Bandeja de melamina" }), // solo léxico: propose
      make({ sku: "44444DCI", title: "Escultura de resina" }), // legit
    ];
    const plan = planFixes(cases, { maxFixes: 1 });
    expect(plan.work).toHaveLength(1);
    expect(plan.manual.map((p) => p.item.sku)).toEqual(["33333DCI"]);
    expect(plan.ignored.map((p) => p.item.sku)).toEqual(["44444DCI"]);
  });

  it("los BUYABLE van antes que el resto y deduplica por SKU|país|destino", () => {
    const cases = [
      autoCase({ sku: "11111DCI", status: ["DISCOVERABLE"] }),
      autoCase({ sku: "22222DCI", status: ["BUYABLE"] }),
      autoCase({ sku: "22222DCI", status: ["BUYABLE"] }),
    ];
    const plan = planFixes(cases, { maxFixes: 10 });
    expect(plan.work.map((p) => p.item.sku)).toEqual(["22222DCI", "11111DCI"]);
  });

  it("escala tras maxAttempts fallos (la clave incluye el destino)", () => {
    const c = autoCase();
    const key = caseKey({ ...c, targetProductType: "LAMP" });
    expect(key).toBe("12345DCI|ES|SCULPTURE>LAMP");
    const plan = planFixes([c], { maxFixes: 10, attempts: { [key]: 2 }, maxAttempts: 2 });
    expect(plan.work).toHaveLength(0);
    expect(plan.manual).toHaveLength(1);
    expect(plan.manual[0].attempts).toBe(2);
  });

  it("summarizePlan cuenta por acción y confianza", () => {
    const plan = planFixes(
      [autoCase(), make({ sku: "99999DCI", title: "Bandeja de melamina" }), make({ sku: "88888DCI", title: "Escultura" })],
      { maxFixes: 10 },
    );
    expect(summarizePlan(plan)).toMatchObject({
      "auto-retype:CONFIRMADO": 1,
      "propose:CONFIRMADO": 1,
      "legit:DETECTADO": 1,
    });
  });
});

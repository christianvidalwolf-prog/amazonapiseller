import { describe, expect, it } from "vitest";
import { repairMojibake, repairMojibakeText } from "./catalogCsv";

const broken = (text: string) => Buffer.from(text, "utf-8").toString("latin1");

describe("repairMojibake", () => {
  it("repairs UTF-8 text that was read as latin1", () => {
    for (const text of ["Thermomètre de Galilée", "Plüsch, 14 cm große Figur", "cerámica con el diseño", "talla 38–40"]) {
      expect(repairMojibake(broken(text))).toBe(text);
    }
  });

  it("leaves correct text alone", () => {
    for (const text of ["Thermomètre de Galilée", "Bambù – 35 cm", "Plain ASCII", "Größe 5 €"]) {
      expect(repairMojibake(text)).toBe(text);
    }
  });

  it("handles files that mix broken and correct lines", () => {
    expect(repairMojibakeText(`${broken("Latón")}\nLatón\r\nx`)).toBe("Latón\nLatón\r\nx");
  });
});

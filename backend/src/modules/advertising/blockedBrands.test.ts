import { describe, expect, it } from "vitest";
import { blockedBrandIn } from "./blockedBrands";

describe("blockedBrands", () => {
  it("detects blocked third-party trademarks with word boundaries and accents", () => {
    expect(blockedBrandIn("jellycat croissant original")).toBe("jellycat");
    expect(blockedBrandIn("Peluche Jelly Cat croissant")).toBe("jelly cat");
    expect(blockedBrandIn("Buzón LEGO Navidad")).toBe("lego");
    expect(blockedBrandIn("Incienso Sagrada Madre palo santo")).toBe("sagrada madre");
    expect(blockedBrandIn("Figura Lladró porcelana")).toBe("lladro");
    expect(blockedBrandIn("Taza Pokémon Pikachu")).toBe("pokemon");
  });

  it("supports custom extra and env blocked brands without substring false positives", () => {
    expect(blockedBrandIn("alegoria decorativa")).toBeNull();
    expect(blockedBrandIn("rocking gifts buzon navidad")).toBeNull();
    expect(blockedBrandIn("taza zarahome", ["zarahome"])).toBe("zarahome");

    const prev = process.env.ADS_BLOCKED_BRANDS;
    process.env.ADS_BLOCKED_BRANDS = "Villeroy, Rosenthal";
    try {
      expect(blockedBrandIn("plato villeroy boch")).toBe("villeroy");
    } finally {
      if (prev === undefined) delete process.env.ADS_BLOCKED_BRANDS;
      else process.env.ADS_BLOCKED_BRANDS = prev;
    }
  });
});

import fs from "node:fs";

/**
 * Lee catalogo_completo.csv reparando el texto mal decodificado.
 *
 * Versiones anteriores de get_full_catalog.py decodificaban como latin1 un
 * informe que Amazon envía en UTF-8 ("Decoración" → "DecoraciÃ³n"), y CI
 * conserva ese fichero en caché. Cada línea se vuelve a sus bytes latin1 y se
 * relee como UTF-8; si eso no da UTF-8 válido, la línea ya estaba bien.
 */
export function readCatalogCsvLines(filePath: string): string[] {
  const text = fs.readFileSync(filePath, "utf-8").replace(/^﻿/, "");
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map(repairMojibake)
    .map((line, i) => (i === 0 ? line.replace(/^﻿/, "") : line));
}

/** Repara un texto UTF-8 leído como latin1; lo devuelve igual si ya estaba bien. También sirve para ventas_*.csv. */
export function repairMojibake(line: string): string {
  // Solo aplica a líneas con caracteres 0x80–0xFF y ninguno por encima (latin1 puro).
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the range detects latin1 mojibake by design.
  if (!/[\u0080-ÿ]/.test(line) || /[^\u0000-ÿ]/.test(line)) return line;
  const repaired = Buffer.from(line, "latin1").toString("utf-8");
  return repaired.includes("�") ? line : repaired;
}

/** Igual, línea a línea, para un fichero entero (puede mezclar líneas buenas y rotas). */
export const repairMojibakeText = (text: string): string => text.split("\n").map(repairMojibake).join("\n");

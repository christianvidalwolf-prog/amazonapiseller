/** Spanish formatters for the sales dashboard. `useGrouping: "always"` keeps the dot in 4-digit figures (4.637,13 €). */
const GROUPING = { useGrouping: "always" } as unknown as Intl.NumberFormatOptions;

const eurInt = new Intl.NumberFormat("es-ES", { ...GROUPING, style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eurFull = new Intl.NumberFormat("es-ES", { ...GROUPING, style: "currency", currency: "EUR" });
const integer = new Intl.NumberFormat("es-ES", { ...GROUPING, maximumFractionDigits: 0 });

const sign = (value: number) => (value > 0 ? "+" : "");

export const formatEur = (value: number) => eurInt.format(value);
export const formatEurFull = (value: number) => eurFull.format(value);
export const formatInt = (value: number) => integer.format(value);
export const formatEurSigned = (value: number) => `${sign(value)}${formatEur(value)}`;
export const formatIntSigned = (value: number) => `${sign(value)}${formatInt(value)}`;

/** 15 → "15,0" (no percent sign, for "pp" and similar suffixes). */
export const formatDecimal = (value: number, digits = 1) =>
  value.toLocaleString("es-ES", { ...GROUPING, minimumFractionDigits: digits, maximumFractionDigits: digits });
export const formatPct = (value: number, digits = 1) => `${formatDecimal(value, digits)} %`;
export const formatPctSigned = (value: number, digits = 1) => `${sign(value)}${formatPct(value, digits)}`;

// Pure functions: how Amazon's buyer messages look by e-mail. No network, no storage.
const COUNTRIES = ["es", "de", "fr", "it", "nl", "be", "pl", "se", "ie", "co.uk"] as const;
export type Country = (typeof COUNTRIES)[number];

export const AMAZON_DOMAINS = COUNTRIES.map((country) => `marketplace.amazon.${country}`);

const ADDRESS = new RegExp(
  `^[a-z0-9]+\\+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})@marketplace\\.amazon\\.(${COUNTRIES.join("|").replace(".", "\\.")})$`,
);
const ORDER_ID = /\b\d{3}-\d{7}-\d{7}\b/;
const ASIN = /\bASIN:?\s+([A-Z0-9]{10})\b/;

export interface BuyerAddress {
  address: string;
  /** Same for every e-mail of a conversation, even when Gmail splits it into threads. */
  caseId: string;
  country: Country;
}

/** Accepts `Name <address>` or the bare address. Null for anything that is not a buyer alias of Amazon. */
export function parseBuyerAddress(header: string): BuyerAddress | null {
  const bracketed = /<([^<>]+)>\s*$/.exec(header.trim());
  const address = (bracketed ? bracketed[1] : header).trim().toLowerCase();
  const match = ADDRESS.exec(address);
  return match ? { address, caseId: match[1], country: match[2] as Country } : null;
}

export function displayName(header: string): string {
  const name = header.replace(/<[^<>]*>\s*$/, "").trim().replace(/^"(.*)"$/, "$1").trim();
  return name && !name.includes("@") ? name : "Cliente";
}

export const findOrderId = (text: string): string | null => ORDER_ID.exec(text)?.[0] ?? null;
export const findAsin = (text: string): string | null => ASIN.exec(text)?.[1] ?? null;

/** Subject without the order number and without "Re:". */
export const topicOf = (subject: string): string =>
  subject.replace(/^\s*(re|rv|aw|r)\s*:\s*/i, "").replace(/\s*\([^()]*\d{3}-\d{7}-\d{7}\)\s*$/, "").trim() || "Mensaje del cliente";

export interface BuyerMessage {
  text: string;
  /** False when the expected markers are missing and the whole e-mail is shown instead. */
  recognized: boolean;
  product: { asin: string; title: string | null } | null;
}

/** The buyer's words sit between two dashed lines: "------- Message: -------" and "------- End message -------". */
export function parseBuyerMessage(body: string): BuyerMessage {
  const text = body.replace(/\r\n?/g, "\n");
  const block = /^-{5,}[^\n-][^\n]*:\s*-{5,}[ \t]*\n([\s\S]*)\n-{5,}\s*[^\s-][^\n]*-{5,}[ \t]*$/m.exec(text);
  const line = /^\s*\d+\s*\/\s*(.+?)\s*\[ASIN:\s*([A-Z0-9]{10})\]/m.exec(text);
  const asin = line?.[2] ?? findAsin(text);
  return {
    text: (block ? block[1] : text).trim(),
    recognized: block !== null,
    product: asin ? { asin, title: line?.[1] ?? null } : null,
  };
}

/** Drops the quoted original from a reply written in Gmail itself. */
export function withoutQuote(body: string): string {
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const quote = lines.findIndex((line) => line.startsWith(">"));
  if (quote === -1) return body.trim();
  const intro = lines.slice(0, quote).findLastIndex((line) => line.trim() !== "");
  const hasIntro = intro >= 0 && /:\s*$/.test(lines[intro]);
  return lines.slice(0, hasIntro ? intro : quote).join("\n").trim();
}

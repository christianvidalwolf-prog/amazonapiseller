// Pure functions shared by the reply box and the server: what Amazon does not let through.
export const MAX_REPLY_LENGTH = 4000;

export interface ReplyCheck {
  /** Block the message. */
  errors: string[];
  /** Shown, but the person decides. */
  warnings: string[];
}

const URL_LIKE = /\b(?:https?:\/\/|www\.)[^\s]+/gi;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/;
const ORDER_ID = /\b\d{3}-\d{7}-\d{7}\b/g;
const PHONE = /(?:\+|\b00)?\b\d(?:[\s().-]?\d){8,12}\b/;
const REVIEW = /\b(rese[ñn]as?|valoraci[oó]n(?:es)?|reviews?|bewertung(?:en)?|recensio(?:ne|ni)|[ée]toiles|estrellas)\b/i;

const isAmazon = (url: string): boolean => /^(?:https?:\/\/)?(?:[\w-]+\.)*amazon\.(?:es|de|fr|it|nl|com\.be|pl|se|ie|co\.uk|com)(?:[/?#]|$)/i.test(url);

export function checkReply(text: string): ReplyCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!text.trim()) errors.push("Escribe una respuesta.");
  if (text.length > MAX_REPLY_LENGTH) errors.push(`La respuesta supera ${MAX_REPLY_LENGTH} caracteres.`);
  if ((text.match(URL_LIKE) ?? []).some((url) => !isAmazon(url))) errors.push("Quita los enlaces externos: Amazon no los permite.");
  if (EMAIL.test(text)) errors.push("Quita las direcciones de correo: Amazon no las permite.");
  if (PHONE.test(text.replace(ORDER_ID, ""))) warnings.push("Parece que hay un teléfono. Amazon solo lo permite para la garantía o el transportista.");
  if (REVIEW.test(text)) warnings.push("Menciona valoraciones. Amazon prohíbe pedir opiniones positivas o ofrecer algo a cambio.");
  return { errors, warnings };
}

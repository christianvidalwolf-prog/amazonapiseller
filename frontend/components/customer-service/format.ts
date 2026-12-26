import type { ConversationState } from "@/lib/customer-service/conversations";

const DAY_TIME = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
const DAY = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" });

export const dateTime = (at: number | string): string => DAY_TIME.format(new Date(at));
export const day = (at: string): string => DAY.format(new Date(at));

const REPLY_DEADLINE_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Time left of the 24 hours to answer. */
export function deadline(lastBuyerAt: number, now: number): { text: string; late: boolean } {
  const left = lastBuyerAt + REPLY_DEADLINE_MS - now;
  const hours = Math.floor(Math.abs(left) / HOUR_MS);
  if (left <= 0) return { text: hours < 24 ? "Fuera de plazo" : `Fuera de plazo ${Math.floor(hours / 24)} d`, late: true };
  return { text: hours < 1 ? "Queda menos de 1 h" : `Quedan ${hours} h`, late: false };
}

export const STATE_LABEL: Record<ConversationState, string> = {
  pending: "Pendiente",
  answered: "Respondida",
  done: "Resuelta",
  previous: "Anterior",
};

const ORDER_STATUS: Record<string, string> = {
  Pending: "Pago pendiente",
  Unshipped: "Sin enviar",
  PartiallyShipped: "Enviado en parte",
  Shipped: "Enviado",
  Canceled: "Cancelado",
  Unfulfillable: "No se puede enviar",
};
export const orderStatus = (status: string): string => ORDER_STATUS[status] ?? status;

export const sellerCentralOrder = (country: string, orderId: string): string => `https://sellercentral.amazon.${country}/orders-v3/order/${orderId}`;
export const sellerCentralCase = (country: string, caseId: string): string => `https://sellercentral.amazon.${country}/messaging/inbox?fi=caseId&ss=${caseId}&cc=${caseId}`;
export const productPage = (country: string, asin: string): string => `https://www.amazon.${country === "be" ? "com.be" : country}/dp/${asin}`;

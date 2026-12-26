// Pure functions: groups e-mail headers into conversations and decides their state.
import { type Country, displayName, findAsin, findOrderId, parseBuyerAddress, topicOf } from "./amazonMail";

export interface MailHeader {
  id: string;
  threadId: string;
  at: number;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  /** Sent from our mailbox. */
  sent: boolean;
}

export type ConversationState = "pending" | "answered" | "done" | "previous";

export interface Conversation {
  caseId: string;
  buyerName: string;
  country: Country;
  orderId: string | null;
  asin: string | null;
  topic: string;
  lastBuyerAt: number;
  lastReplyAt: number | null;
  lastBuyerMessageId: string;
  messageIds: string[];
  state: ConversationState;
}

export interface CaseMark {
  status: "open" | "done";
  at: number;
}

const PREVIOUS_MARGIN_MS = 48 * 60 * 60 * 1000;
export const REPLY_DEADLINE_MS = 24 * 60 * 60 * 1000;

function stateOf(lastBuyerAt: number, lastReplyAt: number | null, mark: CaseMark | undefined, connectedAt: number): ConversationState {
  if (lastReplyAt !== null && lastReplyAt > lastBuyerAt) return "answered";
  if (mark && mark.at >= lastBuyerAt) return mark.status === "done" ? "done" : "pending";
  return lastBuyerAt < connectedAt - PREVIOUS_MARGIN_MS ? "previous" : "pending";
}

function build(caseId: string, mails: MailHeader[], mark: CaseMark | undefined, connectedAt: number): Conversation | null {
  const sorted = mails.toSorted((a, b) => a.at - b.at);
  const last = sorted.findLast((mail) => !mail.sent);
  const buyer = last && parseBuyerAddress(last.from);
  if (!last || !buyer) return null;
  const lastReplyAt = sorted.findLast((mail) => mail.sent)?.at ?? null;
  const first = <T>(find: (mail: MailHeader) => T | null): T | null => sorted.map(find).findLast((value) => value !== null) ?? null;
  return {
    caseId,
    buyerName: displayName(last.from),
    country: buyer.country,
    orderId: first((mail) => findOrderId(mail.subject) ?? (mail.sent ? null : findOrderId(mail.snippet))),
    asin: first((mail) => (mail.sent ? null : findAsin(mail.snippet))),
    topic: topicOf(last.subject),
    lastBuyerAt: last.at,
    lastReplyAt,
    lastBuyerMessageId: last.id,
    messageIds: sorted.map((mail) => mail.id),
    state: stateOf(last.at, lastReplyAt, mark, connectedAt),
  };
}

export function buildConversations(mails: MailHeader[], marks: ReadonlyMap<string, CaseMark>, connectedAt: number): Conversation[] {
  const groups = new Map<string, MailHeader[]>();
  for (const mail of mails) {
    const buyer = parseBuyerAddress(mail.sent ? mail.to : mail.from);
    if (buyer) groups.set(buyer.caseId, [...(groups.get(buyer.caseId) ?? []), mail]);
  }
  return [...groups]
    .map(([caseId, group]) => build(caseId, group, marks.get(caseId), connectedAt))
    .filter((conversation): conversation is Conversation => conversation !== null)
    .toSorted((a, b) => b.lastBuyerAt - a.lastBuyerAt);
}

// Server-side only. Joins Gmail, the marks of each case and the reply switch.
import { parseBuyerMessage, withoutQuote } from "./amazonMail";
import { buildConversations, type CaseMark, type Conversation } from "./conversations";
import { db, readSetting, writeSetting } from "./db";
import { type Attachment, connection, type FullMail, GmailNotConnectedError, listMail, readMails } from "./gmail";

export type SendMode = "off" | "test" | "on";
export const SEND_MODES: readonly SendMode[] = ["off", "test", "on"];

export async function sendMode(): Promise<SendMode> {
  const mode = (await readSetting<{ mode: SendMode }>("send_mode"))?.value.mode;
  return mode && SEND_MODES.includes(mode) ? mode : "off";
}

export const setSendMode = (mode: SendMode): Promise<void> => writeSetting("send_mode", { mode });

/** True once: the database flips "test" to "off" in the same step, so two people cannot both use it. */
export async function takeTestSend(): Promise<boolean> {
  const rows = await db("PATCH", "cs_settings", { key: "eq.send_mode", "value->>mode": "eq.test", select: "key" }, { value: { mode: "off" }, updated_at: new Date().toISOString() });
  return rows.length === 1;
}

async function caseMarks(): Promise<Map<string, CaseMark>> {
  const rows = await db<{ case_id: string; status: "open" | "done"; updated_at: string }>("GET", "cs_cases", {
    select: "case_id,status,updated_at",
    order: "updated_at.desc",
    limit: "1000",
  });
  return new Map(rows.map((row) => [row.case_id, { status: row.status, at: Date.parse(row.updated_at) }]));
}

export async function markCase(caseId: string, status: "open" | "done", userId: string): Promise<void> {
  await db("POST", "cs_cases", { on_conflict: "case_id" }, { case_id: caseId, status, updated_by: userId, updated_at: new Date().toISOString() }, "resolution=merge-duplicates,return=minimal");
}

export async function listConversations(): Promise<{ conversations: Conversation[]; truncated: boolean }> {
  const gmail = await connection();
  if (!gmail) throw new GmailNotConnectedError("Gmail no está conectado.");
  const [{ mails, truncated }, marks] = await Promise.all([listMail(), caseMarks()]);
  return { conversations: buildConversations(mails, marks, Date.parse(gmail.connectedAt)), truncated };
}

export interface ThreadMessage {
  id: string;
  at: number;
  from: "customer" | "store";
  text: string;
  recognized: boolean;
  attachments: Attachment[];
}

export interface ConversationDetail {
  conversation: Conversation;
  messages: ThreadMessage[];
  product: { asin: string; title: string | null } | null;
  /** Last message of the customer, with what a reply needs. Never sent to the browser. */
  original: FullMail;
}

export async function readConversation(caseId: string): Promise<ConversationDetail | null> {
  const conversation = (await listConversations()).conversations.find((candidate) => candidate.caseId === caseId);
  if (!conversation) return null;
  const mails = await readMails(conversation.messageIds);
  const original = mails.find((mail) => mail.id === conversation.lastBuyerMessageId);
  if (!original) return null;
  const parsed = mails.map((mail) => ({ mail, buyer: mail.sent ? null : parseBuyerMessage(mail.text) }));
  return {
    conversation,
    original,
    product: parsed.findLast(({ buyer }) => buyer?.product)?.buyer?.product ?? null,
    messages: parsed.map(({ mail, buyer }) => ({
      id: mail.id,
      at: mail.at,
      from: buyer ? "customer" : "store",
      text: buyer ? buyer.text : withoutQuote(mail.text),
      recognized: buyer?.recognized ?? true,
      attachments: mail.attachments,
    })),
  };
}

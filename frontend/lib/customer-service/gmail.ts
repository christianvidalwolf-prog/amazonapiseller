// Server-side only. Gmail is the single store of the messages: nothing read here is written anywhere.
import { AMAZON_DOMAINS, parseBuyerAddress } from "./amazonMail";
import type { MailHeader } from "./conversations";
import { readSetting, writeSetting } from "./db";
import { decrypt, encrypt } from "./secrets";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPES = "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send";
const SETTING = "gmail";
export const WINDOW_DAYS = 30;
const MAX_MESSAGES = 500;
const PARALLEL = 20;
const TIMEOUT_MS = 15_000;

export class GmailNotConnectedError extends Error {}
/** The request may have reached Gmail, so nobody knows whether the message left. */
export class SendUnknownError extends Error {}

interface Connection {
  address: string;
  token: string;
  connectedAt: string;
}

interface Part {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: { name: string; value: string }[];
  body?: { size?: number; data?: string; attachmentId?: string };
  parts?: Part[];
}

interface GmailMessage {
  id: string;
  threadId: string;
  internalDate: string;
  snippet?: string;
  labelIds?: string[];
  payload: Part;
}

export const googleConfigured = (): boolean => Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());

const clientParams = () => ({
  client_id: (process.env.GOOGLE_CLIENT_ID ?? "").trim(),
  client_secret: (process.env.GOOGLE_CLIENT_SECRET ?? "").trim(),
});

export function consentUrl(redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: clientParams().client_id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent select_account",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function tokenRequest(params: Record<string, string>): Promise<{ access_token: string; expires_in: number; refresh_token?: string; scope?: string }> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({ ...clientParams(), ...params }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.ok) return res.json();
  const { error } = (await res.json().catch(() => ({}))) as { error?: string };
  if (error === "invalid_grant") throw new GmailNotConnectedError("Google ha retirado el permiso. Vuelve a conectar Gmail en Ajustes.");
  throw new Error(`Google rechazó la conexión (${error ?? res.status}).`);
}

let access: { sealed: string; token: string; expiresAt: number } | null = null;

export async function connection(): Promise<{ address: string; connectedAt: string } | null> {
  const stored = (await readSetting<Connection>(SETTING))?.value;
  return stored ? { address: stored.address, connectedAt: stored.connectedAt } : null;
}

async function accessToken(): Promise<string> {
  const stored = (await readSetting<Connection>(SETTING))?.value;
  if (!stored) throw new GmailNotConnectedError("Gmail no está conectado.");
  if (access?.sealed === stored.token && access.expiresAt > Date.now()) return access.token;
  const fresh = await tokenRequest({ grant_type: "refresh_token", refresh_token: decrypt(stored.token) });
  access = { sealed: stored.token, token: fresh.access_token, expiresAt: Date.now() + (fresh.expires_in - 60) * 1000 };
  return fresh.access_token;
}

/** Finishes the Google consent and stores the encrypted token. Returns the connected address. */
export async function connect(code: string, redirectUri: string): Promise<string> {
  const grant = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
  if (!grant.refresh_token || !SCOPES.split(" ").every((scope) => grant.scope?.split(" ").includes(scope))) {
    throw new Error("Falta algún permiso. Vuelve a conectar y deja marcadas las dos casillas: leer y enviar.");
  }
  const res = await fetch(`${API}/profile`, { headers: { Authorization: `Bearer ${grant.access_token}` }, cache: "no-store" });
  if (!res.ok) throw new Error(`Gmail respondió ${res.status}. Comprueba que la API de Gmail está activada en Google.`);
  const address = ((await res.json()) as { emailAddress: string }).emailAddress.toLowerCase();
  const expected = process.env.CS_GMAIL_ADDRESS?.trim().toLowerCase();
  if (expected && address !== expected) throw new Error(`Has elegido ${address}. Hay que conectar ${expected}.`);
  const previous = (await readSetting<Connection>(SETTING))?.value;
  const connectedAt = previous?.address === address ? previous.connectedAt : new Date().toISOString();
  await writeSetting(SETTING, { address, token: encrypt(grant.refresh_token), connectedAt } satisfies Connection);
  return address;
}

async function gmail<T>(token: string, path: string): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok) return res.json();
    const retry = res.status === 429 || res.status === 403 || res.status >= 500;
    if (!retry || attempt >= 2) throw new Error(`Gmail respondió ${res.status}.`);
    await new Promise((resolve) => setTimeout(resolve, 600 * 2 ** attempt));
  }
}

async function mapParallel<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await run(items[index]);
      }
    }),
  );
  return results;
}

async function searchIds(token: string, query: string): Promise<{ ids: string[]; truncated: boolean }> {
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({ q: query, maxResults: "250", ...(pageToken ? { pageToken } : {}) });
    const page = await gmail<{ messages?: { id: string }[]; nextPageToken?: string }>(token, `/messages?${params}`);
    ids.push(...(page.messages ?? []).map((message) => message.id));
    pageToken = page.nextPageToken;
  } while (pageToken && ids.length < MAX_MESSAGES);
  return { ids: ids.slice(0, MAX_MESSAGES), truncated: Boolean(pageToken) || ids.length > MAX_MESSAGES };
}

const headerOf = (message: GmailMessage, name: string): string =>
  message.payload.headers?.find((header) => header.name.toLowerCase() === name.toLowerCase())?.value ?? "";

const toHeader = (message: GmailMessage): MailHeader => ({
  id: message.id,
  threadId: message.threadId,
  at: Number(message.internalDate),
  from: headerOf(message, "From"),
  to: headerOf(message, "To"),
  subject: headerOf(message, "Subject"),
  snippet: message.snippet ?? "",
  sent: message.labelIds?.includes("SENT") ?? false,
});

// Headers never change, so each instance asks for them once. Memory only.
const headerCache = new Map<string, MailHeader>();

async function readHeader(token: string, id: string): Promise<MailHeader> {
  const cached = headerCache.get(id);
  if (cached) return cached;
  const params = new URLSearchParams([["format", "metadata"], ...["From", "To", "Subject"].map((name) => ["metadataHeaders", name])]);
  const header = toHeader(await gmail<GmailMessage>(token, `/messages/${id}?${params}`));
  if (headerCache.size > 4 * MAX_MESSAGES) headerCache.clear();
  headerCache.set(id, header);
  return header;
}

export async function listMail(): Promise<{ mails: MailHeader[]; truncated: boolean }> {
  const token = await accessToken();
  const domains = `(${AMAZON_DOMAINS.join(" OR ")})`;
  const [received, sent] = await Promise.all([
    searchIds(token, `from:${domains} newer_than:${WINDOW_DAYS}d`),
    searchIds(token, `in:sent to:${domains} newer_than:${WINDOW_DAYS}d`),
  ]);
  const mails = await mapParallel([...new Set([...received.ids, ...sent.ids])], (id) => readHeader(token, id));
  return { mails, truncated: received.truncated || sent.truncated };
}

const decode = (data: string): Buffer => Buffer.from(data, "base64url");
const flatten = (part: Part): Part[] => [part, ...(part.parts ?? []).flatMap(flatten)];

function bodyText(payload: Part): string {
  const parts = flatten(payload).filter((part) => !part.filename && part.body?.data);
  const plain = parts.find((part) => part.mimeType === "text/plain");
  if (plain?.body?.data) return decode(plain.body.data).toString("utf8");
  const html = parts.find((part) => part.mimeType === "text/html");
  if (!html?.body?.data) return "";
  return decode(html.body.data)
    .toString("utf8")
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(?:p|div|tr|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n");
}

export interface Attachment {
  partId: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface FullMail extends MailHeader {
  text: string;
  messageIdHeader: string;
  references: string;
  attachments: Attachment[];
}

/** Null when the message is not part of an Amazon buyer conversation: the rest of the mailbox is off limits. */
async function readAmazonMessage(token: string, id: string): Promise<GmailMessage | null> {
  if (!/^[0-9a-f]{10,32}$/.test(id)) return null;
  const message = await gmail<GmailMessage>(token, `/messages/${id}?format=full`);
  const header = toHeader(message);
  return parseBuyerAddress(header.sent ? header.to : header.from) ? message : null;
}

const attachmentParts = (message: GmailMessage): Part[] => flatten(message.payload).filter((part) => part.filename && part.body?.attachmentId && part.partId);

export async function readMails(ids: string[]): Promise<FullMail[]> {
  const token = await accessToken();
  const messages = await mapParallel(ids, (id) => readAmazonMessage(token, id));
  return messages
    .filter((message): message is GmailMessage => message !== null)
    .map((message) => ({
      ...toHeader(message),
      text: bodyText(message.payload),
      messageIdHeader: headerOf(message, "Message-ID"),
      references: headerOf(message, "References"),
      attachments: attachmentParts(message).map((part) => ({
        partId: part.partId as string,
        name: part.filename as string,
        mimeType: part.mimeType ?? "application/octet-stream",
        size: part.body?.size ?? 0,
      })),
    }));
}

export async function readAttachment(messageId: string, partId: string): Promise<{ meta: Attachment; data: Buffer } | null> {
  const token = await accessToken();
  const message = await readAmazonMessage(token, messageId);
  const part = message && attachmentParts(message).find((candidate) => candidate.partId === partId);
  if (!part?.body?.attachmentId) return null;
  const { data } = await gmail<{ data: string }>(token, `/messages/${messageId}/attachments/${part.body.attachmentId}`);
  const bytes = decode(data);
  return { meta: { partId, name: part.filename ?? "adjunto", mimeType: part.mimeType ?? "application/octet-stream", size: bytes.length }, data: bytes };
}

const singleLine = (text: string): string => text.replace(/[\r\n]+/g, " ").trim();

/** RFC 2047 words of at most 75 characters, never splitting a letter. */
function encodeSubject(subject: string): string {
  const chunks: string[] = [];
  for (const char of singleLine(subject)) {
    const last = chunks.at(-1);
    if (last !== undefined && Buffer.byteLength(last + char) <= 42) chunks[chunks.length - 1] = last + char;
    else chunks.push(char);
  }
  return chunks.map((chunk) => `=?UTF-8?B?${Buffer.from(chunk).toString("base64")}?=`).join("\r\n ");
}

/** Plain-text reply inside the buyer's own thread. */
export function buildReply(original: Pick<FullMail, "from" | "subject" | "messageIdHeader" | "references">, text: string): string {
  const buyer = parseBuyerAddress(original.from);
  if (!buyer) throw new Error("El destinatario no es un cliente de Amazon.");
  const subject = /^\s*re\s*:/i.test(original.subject) ? original.subject : `Re: ${original.subject}`;
  const references = singleLine(`${original.references} ${original.messageIdHeader}`);
  return [
    `To: ${buyer.address}`,
    `Subject: ${encodeSubject(subject)}`,
    ...(original.messageIdHeader ? [`In-Reply-To: ${singleLine(original.messageIdHeader)}`, `References: ${references}`] : []),
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    (Buffer.from(text.replace(/\r?\n/g, "\r\n")).toString("base64").match(/.{1,76}/g) ?? []).join("\r\n"),
  ].join("\r\n");
}

/** Never retried: a retry could write twice to the customer. */
export async function sendReply(original: FullMail, text: string): Promise<void> {
  const token = await accessToken();
  const raw = Buffer.from(buildReply(original, text)).toString("base64url");
  let res: Response;
  try {
    res = await fetch(`${API}/messages/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ raw, threadId: original.threadId }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new SendUnknownError("Gmail no ha confirmado el envío. Mira en Enviados antes de repetirlo.");
  }
  if (res.status >= 500) throw new SendUnknownError("Gmail no ha confirmado el envío. Mira en Enviados antes de repetirlo.");
  if (!res.ok) throw new Error(`Gmail no ha aceptado el mensaje (${res.status}). No se ha enviado.`);
}

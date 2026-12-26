import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { displayName, parseBuyerAddress, parseBuyerMessage, topicOf, withoutQuote } from "../lib/customer-service/amazonMail";
import { buildConversations, type MailHeader } from "../lib/customer-service/conversations";
import { anonymize } from "../lib/customer-service/draft";
import { buildReply } from "../lib/customer-service/gmail";
import { checkReply } from "../lib/customer-service/replyRules";
import { decrypt, encrypt, hashPassword, verifyPassword } from "../lib/customer-service/secrets";
import { signSession, verifySession } from "../lib/userSession";

// Invented data with the layout of the real e-mails.
const CASE = "02327ef2-8996-4fc9-87b7-5731a02887bb";
const OTHER_CASE = "c70bcbef-0b80-4f20-b32a-f3160a830efa";
const ADDRESS = `2b5pns854hj6v6r+${CASE}@marketplace.amazon.it`;
const ORDER = "408-1111111-2222222";
const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 26, 12);

const mail = (change: Partial<MailHeader>): MailHeader => ({
  id: "a1",
  threadId: "t1",
  at: NOW,
  from: `Prueba <${ADDRESS}>`,
  to: "tienda@example.com",
  subject: `Articolo danneggiato(Ordine: ${ORDER})`,
  snippet: "",
  sent: false,
  ...change,
});

const realSecret = process.env.AUTH_SECRET;
beforeEach(() => {
  process.env.AUTH_SECRET = "secreto-de-pruebas-largo";
});
afterEach(() => {
  process.env.AUTH_SECRET = realSecret;
});

test("only the buyer aliases of Amazon are accepted", () => {
  assert.deepEqual(parseBuyerAddress(`"Ana M." <${ADDRESS}>`), { address: ADDRESS, caseId: CASE, country: "it" });
  assert.equal(parseBuyerAddress(ADDRESS.replace(".it", ".co.uk"))?.country, "co.uk");
  for (const bad of [
    "Amazon <no-reply@amazon.es>",
    `x+${CASE}@marketplace.amazon.es.evil.com`,
    `x+${CASE}@marketplaceXamazon.es`,
    `x+${CASE}@marketplace.amazon.coxuk`,
    `<${ADDRESS}> <otro@example.com>`,
    "abc@marketplace.amazon.es",
    "",
  ]) {
    assert.equal(parseBuyerAddress(bad), null, bad);
  }
});

test("name and topic", () => {
  assert.equal(displayName(`"Ana" <${ADDRESS}>`), "Ana");
  assert.equal(displayName(ADDRESS), "Cliente");
  assert.equal(topicOf(`Re: Frage zu Produktdetails (Bestellung: ${ORDER})`), "Frage zu Produktdetails");
  assert.equal(topicOf("Consulta sobre la entrega"), "Consulta sobre la entrega");
});

test("the buyer's words are taken from the four languages", () => {
  const body = (start: string, end: string, text: string) =>
    `Aviso.\r\n\r\n# ${ORDER}:\r\n1 / Cómoda roja [ASIN: B0G1J5Y67D]\r\n\r\n------------- ${start}: -------------\r\n\r\n${text}\r\n\r\n------------- ${end} -------------\r\n\r\nhttps://sellercentral.amazon.it/x\r\n\r\n--------------------------\r\n\r\nCopyright`;
  for (const [start, end] of [["Message", "Finalizar mensaje"], ["Messaggio", "Fine messaggio"], ["Message", "End message"], ["Message", "Fin du message"]]) {
    const parsed = parseBuyerMessage(body(start, end, "Hola\r\n-----\r\nllegó roto"));
    assert.equal(parsed.text, "Hola\n-----\nllegó roto");
    assert.deepEqual(parsed.product, { asin: "B0G1J5Y67D", title: "Cómoda roja" });
    assert.equal(parsed.recognized, true);
  }
  assert.deepEqual(parseBuyerMessage("Ha recibido un mensaje.\n\nASIN: B0HKNFNSM3\n\n------ Message: ------\n\n¿Hay en verde?\n\n------ Finalizar mensaje ------\n"), {
    text: "¿Hay en verde?",
    recognized: true,
    product: { asin: "B0HKNFNSM3", title: null },
  });
  assert.equal(parseBuyerMessage("Otro formato").recognized, false);
  assert.equal(withoutQuote("Gracias.\n\nEl vie, 25 dic escribió:\n> Hola"), "Gracias.");
});

test("e-mails of one case are joined and ordered, whatever the thread", () => {
  const list = buildConversations(
    [
      mail({ id: "2", threadId: "t2", at: NOW + HOUR, subject: "Altra domanda" }),
      mail({ id: "1" }),
      mail({ id: "9", from: `Bea <y+${OTHER_CASE}@marketplace.amazon.de>`, at: NOW + 2 * HOUR, subject: "Frage", snippet: "ASIN: B0HKNFNSM3 Message" }),
      mail({ id: "8", from: "Banco <aviso@example.com>" }),
    ],
    new Map(),
    NOW,
  );
  assert.deepEqual(list.map((item) => item.caseId), [OTHER_CASE, CASE]);
  assert.deepEqual(list[1].messageIds, ["1", "2"]);
  assert.equal(list[1].orderId, ORDER);
  assert.equal(list[1].lastBuyerMessageId, "2");
  assert.equal(list[0].orderId, null);
  assert.equal(list[0].asin, "B0HKNFNSM3");
});

test("state follows replies, marks and the connection date", () => {
  const state = (mails: MailHeader[], mark?: { status: "open" | "done"; at: number }, connectedAt = NOW) =>
    buildConversations(mails, new Map(mark ? [[CASE, mark]] : []), connectedAt)[0].state;
  const sent = mail({ id: "3", sent: true, from: "tienda@example.com", to: ADDRESS, at: NOW + HOUR });
  assert.equal(state([mail({})]), "pending");
  assert.equal(state([mail({}), sent]), "answered");
  assert.equal(state([mail({}), sent, mail({ id: "4", at: NOW + 2 * HOUR })]), "pending");
  assert.equal(state([mail({})], { status: "done", at: NOW + 1 }), "done");
  assert.equal(state([mail({ at: NOW + HOUR })], { status: "done", at: NOW }), "pending", "a new message reopens the case");
  assert.equal(state([mail({})], undefined, NOW + 72 * HOUR), "previous");
  assert.equal(state([mail({})], { status: "open", at: NOW + 1 }, NOW + 72 * HOUR), "pending");
});

test("reply rules", () => {
  assert.deepEqual(checkReply(`Su pedido ${ORDER} sale mañana.`), { errors: [], warnings: [] });
  assert.equal(checkReply("Mire https://correos.es/x").errors.length, 1);
  assert.equal(checkReply("Mire https://amazon.es.evil.com/x").errors.length, 1);
  assert.equal(checkReply("Mire https://www.amazon.es/gp/x").errors.length, 0);
  assert.equal(checkReply("Escriba a hola@tienda.es").errors.length, 1);
  assert.equal(checkReply("Llame al 93 180 16 17").warnings.length, 1);
  assert.equal(checkReply("Déjenos una reseña").warnings.length, 1);
  assert.equal(checkReply("  ").errors.length, 1);
});

test("the reply goes only to Amazon, in the same thread, without header injection", () => {
  const original = { from: `Ana <${ADDRESS}>`, subject: "Pregunta larguísima sobre ñandúes y cañones ".repeat(3) + "\r\nBcc: otro@example.com", messageIdHeader: "<id@amazon>", references: "<viejo@amazon>" };
  const raw = buildReply(original, "Grüße, ñ €\nlínea 2");
  const [head, body] = raw.split("\r\n\r\n");
  const headers = head.replace(/\r\n /g, "").split("\r\n");
  assert.equal(headers[0], `To: ${ADDRESS}`);
  assert.ok(headers.includes("References: <viejo@amazon> <id@amazon>"));
  assert.ok(!headers.some((line) => /^bcc/i.test(line)));
  assert.ok(head.split("\r\n").every((line) => line.length <= 998 && (!line.includes("=?") || line.length <= 85)));
  const words = [...head.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)].map((match) => Buffer.from(match[1], "base64").toString());
  assert.ok(words.join("").startsWith("Re: Pregunta larguísima sobre ñandúes"));
  assert.equal(Buffer.from(body, "base64").toString(), "Grüße, ñ €\r\nlínea 2");
  assert.throws(() => buildReply({ ...original, from: "x@example.com" }, "hola"));
});

test("customer data is removed before asking for a draft", () => {
  assert.equal(
    anonymize(`Soy Ana García, pedido ${ORDER}, tel. +34 600 11 22 33, ana@example.com. La banana llegó rota.`, "Ana García"),
    "Soy [nombre] [nombre], pedido [pedido], tel. [número], [correo]. La banana llegó rota.",
  );
});

test("passwords, sealed token and sessions", async () => {
  const hash = await hashPassword("una clave larga");
  assert.equal(await verifyPassword("una clave larga", hash), true);
  assert.equal(await verifyPassword("otra", hash), false);
  const sealed = encrypt("token");
  assert.equal(decrypt(sealed), "token");
  assert.throws(() => decrypt(`${sealed.slice(0, -4)}AAAA`));

  const session = { uid: "u1", version: 1, exp: Math.floor(Date.now() / 1000) + 60 };
  const token = await signSession(session);
  assert.deepEqual(await verifySession(token), session);
  assert.equal(await verifySession(token, Date.now() + 120_000), null);
  const forged = `${Buffer.from(JSON.stringify({ ...session, uid: "admin" })).toString("base64url")}.${token.split(".")[1]}`;
  assert.equal(await verifySession(forged), null);
  process.env.AUTH_SECRET = "otro-secreto-de-pruebas";
  assert.equal(await verifySession(token), null);
  process.env.AUTH_SECRET = "";
  assert.equal(await verifySession(token), null, "without a secret nobody gets in");
});

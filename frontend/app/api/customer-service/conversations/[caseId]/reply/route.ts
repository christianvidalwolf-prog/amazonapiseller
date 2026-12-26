import { type NextRequest, NextResponse } from "next/server";
import { DuplicateError, db, logEvent } from "@/lib/customer-service/db";
import { SendUnknownError, sendReply } from "@/lib/customer-service/gmail";
import { readConversation, sendMode, setSendMode, takeTestSend } from "@/lib/customer-service/inbox";
import { checkReply } from "@/lib/customer-service/replyRules";
import { type CsUser, fail, withUser } from "@/lib/customer-service/users";

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const setResult = (id: number, result: string) => db("PATCH", "cs_events", { id: `eq.${id}` }, { result }, "return=minimal");

interface ReplyBody {
  text: string;
  requestId: string;
  lastBuyerMessageId: string;
}

function parseBody(input: unknown): ReplyBody | string {
  const { text, requestId, lastBuyerMessageId } = (input ?? {}) as Partial<ReplyBody>;
  if (typeof text !== "string" || typeof lastBuyerMessageId !== "string" || typeof requestId !== "string" || !UUID.test(requestId)) return "Petición no válida.";
  return checkReply(text).errors[0] ?? { text: text.trim(), requestId, lastBuyerMessageId };
}

async function reply(caseId: string, body: ReplyBody, user: CsUser): Promise<NextResponse> {
  const mode = await sendMode();
  if (mode === "off") return fail(403, "El envío está desactivado. Un administrador puede activarlo en Ajustes.", "sending_off");
  const detail = await readConversation(caseId);
  if (!detail) return fail(404, "No encuentro esa conversación.");
  if (detail.original.id !== body.lastBuyerMessageId) return fail(409, "El cliente ha escrito otra vez. Lee su último mensaje antes de responder.", "new_message");

  let eventId: number;
  try {
    eventId = await logEvent({ user, action: "reply", caseId, orderId: detail.conversation.orderId, requestId: body.requestId, result: "sending" });
  } catch (error) {
    if (error instanceof DuplicateError) return fail(409, "Esta respuesta ya se ha enviado.", "duplicate");
    throw error;
  }
  if (mode === "test" && !(await takeTestSend())) {
    await setResult(eventId, "not_sent");
    return fail(403, "El envío de prueba ya se ha usado.", "sending_off");
  }
  try {
    await sendReply(detail.original, body.text);
  } catch (error) {
    const unknown = error instanceof SendUnknownError;
    await setResult(eventId, unknown ? "unknown" : "not_sent");
    if (mode === "test" && !unknown) await setSendMode("test");
    return fail(502, error instanceof Error ? error.message : "No se ha podido enviar.", unknown ? "unknown" : "not_sent");
  }
  // The message is out: a failure to note it down must not look like a failure to send.
  await setResult(eventId, "sent").catch(() => console.error("[customer-service] reply sent but not marked"));
  return NextResponse.json({ sent: true });
}

export async function POST(req: NextRequest, { params }: { params: { caseId: string } }) {
  return withUser(req, async (user) => {
    const body = parseBody(await req.json().catch(() => null));
    return typeof body === "string" ? fail(400, body) : reply(params.caseId, body, user);
  });
}

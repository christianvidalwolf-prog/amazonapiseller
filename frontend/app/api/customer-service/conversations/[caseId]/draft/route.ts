import { type NextRequest, NextResponse } from "next/server";
import { aiConfigured, writeDraft } from "@/lib/customer-service/draft";
import { readConversation } from "@/lib/customer-service/inbox";
import { readOrder } from "@/lib/customer-service/order";
import { fail, withUser } from "@/lib/customer-service/users";

export const maxDuration = 60;

export async function POST(req: NextRequest, { params }: { params: { caseId: string } }) {
  return withUser(req, async () => {
    if (!aiConfigured()) return fail(503, "Los borradores no están activados.");
    const detail = await readConversation(params.caseId);
    if (!detail) return fail(404, "No encuentro esa conversación.");
    const { conversation, messages, product } = detail;
    const order = conversation.orderId ? await readOrder(conversation.orderId).catch(() => null) : null;
    if (conversation.orderId && !order) return fail(502, "Amazon no ha devuelto los datos del pedido. Prueba otra vez.");
    const draft = await writeDraft({ messages, buyerName: conversation.buyerName, product: product?.title ?? product?.asin ?? null, order });
    return NextResponse.json(draft);
  });
}

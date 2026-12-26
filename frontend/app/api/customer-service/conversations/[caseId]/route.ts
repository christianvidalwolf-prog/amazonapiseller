import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/customer-service/db";
import { readConversation } from "@/lib/customer-service/inbox";
import { type OrderFacts, readOrder } from "@/lib/customer-service/order";
import { fail, withUser } from "@/lib/customer-service/users";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface EventRow {
  at: string;
  user_name: string;
  action: string;
  result: string | null;
}

async function orderOrNull(orderId: string | null): Promise<OrderFacts | null> {
  if (!orderId) return null;
  try {
    return await readOrder(orderId);
  } catch (error) {
    console.error("[customer-service] order:", error instanceof Error ? error.name : "error");
    return null; // The conversation matters more than the order card.
  }
}

export async function GET(req: NextRequest, { params }: { params: { caseId: string } }) {
  return withUser(req, async () => {
    const detail = await readConversation(params.caseId);
    if (!detail) return fail(404, "No encuentro esa conversación en los últimos 30 días.");
    const [order, history] = await Promise.all([
      orderOrNull(detail.conversation.orderId),
      db<EventRow>("GET", "cs_events", { case_id: `eq.${detail.conversation.caseId}`, select: "at,user_name,action,result", order: "at.desc", limit: "20" }),
    ]);
    const { conversation, messages, product } = detail;
    return NextResponse.json({ conversation, messages, product, order, history }, { headers: { "Cache-Control": "no-store" } });
  });
}

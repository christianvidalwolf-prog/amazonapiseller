import { type NextRequest, NextResponse } from "next/server";
import { GmailNotConnectedError } from "@/lib/customer-service/gmail";
import { listConversations } from "@/lib/customer-service/inbox";
import { fail, withUser } from "@/lib/customer-service/users";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    try {
      const { conversations, truncated } = await listConversations();
      const list = conversations.map(({ messageIds, lastBuyerMessageId: _id, ...rest }) => ({ ...rest, messages: messageIds.length }));
      return NextResponse.json({ conversations: list, truncated }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      if (error instanceof GmailNotConnectedError) return fail(409, error.message, "gmail_not_connected");
      throw error;
    }
  });
}

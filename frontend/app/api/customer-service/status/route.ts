import { type NextRequest, NextResponse } from "next/server";
import { TablesMissingError } from "@/lib/customer-service/db";
import { aiConfigured } from "@/lib/customer-service/draft";
import { connection, googleConfigured } from "@/lib/customer-service/gmail";
import { sendMode } from "@/lib/customer-service/inbox";
import { currentUser, fail, hasUsers } from "@/lib/customer-service/users";

export const dynamic = "force-dynamic";

/** What is ready and who is asking. Without a personal user it only says which step comes next. */
export async function GET(req: NextRequest) {
  try {
    const user = await currentUser(req);
    if (!user) return NextResponse.json({ step: (await hasUsers()) ? "login" : "first_admin" });
    const [gmail, mode] = await Promise.all([connection(), sendMode()]);
    return NextResponse.json({
      step: "ready",
      user,
      gmail: { configured: googleConfigured(), address: gmail?.address ?? null, connectedAt: gmail?.connectedAt ?? null },
      sendMode: mode,
      ai: aiConfigured(),
    });
  } catch (error) {
    if (error instanceof TablesMissingError) return NextResponse.json({ step: "tables" });
    console.error("[customer-service] status:", error instanceof Error ? error.message : "error");
    return fail(502, "No se ha podido comprobar el estado. Inténtalo de nuevo.");
  }
}

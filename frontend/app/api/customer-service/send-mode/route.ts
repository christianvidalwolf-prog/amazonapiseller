import { type NextRequest, NextResponse } from "next/server";
import { logEvent } from "@/lib/customer-service/db";
import { SEND_MODES, type SendMode, setSendMode } from "@/lib/customer-service/inbox";
import { fail, withUser } from "@/lib/customer-service/users";

export async function PUT(req: NextRequest) {
  return withUser(
    req,
    async (admin) => {
      const { mode } = ((await req.json().catch(() => null)) ?? {}) as { mode?: SendMode };
      if (!mode || !SEND_MODES.includes(mode)) return fail(400, "Modo de envío no válido.");
      await setSendMode(mode);
      await logEvent({ user: admin, action: "send_mode", result: mode });
      return NextResponse.json({ sendMode: mode });
    },
    "admin",
  );
}

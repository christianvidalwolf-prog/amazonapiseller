import { type NextRequest, NextResponse } from "next/server";
import { logEvent } from "@/lib/customer-service/db";
import { connect } from "@/lib/customer-service/gmail";
import { CALLBACK_PATH, callbackUrl, STATE_COOKIE, stateMatches } from "@/lib/customer-service/oauthState";
import { withUser } from "@/lib/customer-service/users";

export const dynamic = "force-dynamic";

function backToSettings(req: NextRequest, params: Record<string, string>): NextResponse {
  const url = new URL("/dashboard/customer-service/ajustes", callbackUrl(req));
  url.search = new URLSearchParams(params).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set(STATE_COOKIE, "", { path: CALLBACK_PATH, maxAge: 0 });
  return res;
}

export async function GET(req: NextRequest) {
  return withUser(
    req,
    async (admin) => {
      const code = req.nextUrl.searchParams.get("code");
      if (!code) return backToSettings(req, { error: "Has cancelado la conexión con Google." });
      if (!stateMatches(req)) return backToSettings(req, { error: "La conexión ha caducado. Vuelve a pulsar Conectar." });
      try {
        await connect(code, callbackUrl(req));
        await logEvent({ user: admin, action: "gmail_connected" });
        return backToSettings(req, { connected: "1" });
      } catch (error) {
        return backToSettings(req, { error: error instanceof Error ? error.message : "No se ha podido conectar Gmail." });
      }
    },
    "admin",
  );
}

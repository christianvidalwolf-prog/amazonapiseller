import { type NextRequest, NextResponse } from "next/server";
import { consentUrl, googleConfigured } from "@/lib/customer-service/gmail";
import { CALLBACK_PATH, callbackUrl, newState, STATE_COOKIE, STATE_SECONDS } from "@/lib/customer-service/oauthState";
import { fail, withUser } from "@/lib/customer-service/users";

export async function POST(req: NextRequest) {
  return withUser(
    req,
    async () => {
      if (!googleConfigured()) return fail(503, "Faltan las claves de Google en Vercel.");
      const state = newState();
      const res = NextResponse.json({ url: consentUrl(callbackUrl(req), state) });
      res.cookies.set(STATE_COOKIE, state, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: CALLBACK_PATH,
        maxAge: STATE_SECONDS,
      });
      return res;
    },
    "admin",
  );
}

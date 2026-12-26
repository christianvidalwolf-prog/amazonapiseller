import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, expectedToken, safeEqual } from "@/lib/auth";
import { USER_COOKIE, verifySession } from "@/lib/userSession";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname === "/api/login") return NextResponse.next();
  // Public chatbot of www.vidalregals.com (specs/chatbot/chatbot.spec.md): widget script + its API only.
  if (pathname === "/chat-widget.js" || pathname === "/api/public/chat") return NextResponse.next();

  const expected = await expectedToken();

  // Local dev without a password stays open; in production a missing APP_PASSWORD fails closed.
  if (!expected) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse("APP_PASSWORD no configurada en el servidor.", { status: 503 });
  }

  const cookie = req.cookies.get(AUTH_COOKIE)?.value ?? "";
  if (cookie && safeEqual(cookie, expected)) return NextResponse.next();
  // Personal users (specs/customer-service). Their API routes also check that the user is still active.
  if (await verifySession(req.cookies.get(USER_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const loginUrl = req.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

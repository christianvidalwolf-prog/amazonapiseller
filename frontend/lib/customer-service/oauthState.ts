// Ties the answer of Google to the browser and the administrator that started the connection.
import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { safeEqual } from "@/lib/auth";

export const STATE_COOKIE = "gmail_state";
export const STATE_SECONDS = 600;
export const CALLBACK_PATH = "/api/customer-service/gmail/callback";

export const newState = (): string => randomBytes(24).toString("base64url");

/** The address Google must have registered. Behind Vercel the public host comes in the forwarded headers. */
export function callbackUrl(req: NextRequest): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const protocol = req.headers.get("x-forwarded-proto")?.split(",")[0] ?? req.nextUrl.protocol.replace(":", "");
  return `${protocol}://${host}${CALLBACK_PATH}`;
}

export function stateMatches(req: NextRequest): boolean {
  const expected = req.cookies.get(STATE_COOKIE)?.value ?? "";
  return expected !== "" && safeEqual(expected, req.nextUrl.searchParams.get("state") ?? "");
}

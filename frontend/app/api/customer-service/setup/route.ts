import { type NextRequest, NextResponse } from "next/server";
import { createUser, fail, hasUsers, openSession, parseNewUser } from "@/lib/customer-service/users";

/** Creates the first administrator. Closed for good once any user exists. */
export async function POST(req: NextRequest) {
  try {
    if (await hasUsers()) return fail(409, "Ya existe un administrador. Entra con tu usuario.");
    const input = parseNewUser(await req.json().catch(() => null));
    if (typeof input === "string") return fail(400, input);
    const user = await createUser({ ...input, role: "admin" });
    return await openSession(NextResponse.json({ ok: true }), user.id, 1);
  } catch (error) {
    console.error("[customer-service] setup:", error instanceof Error ? error.message : "error");
    return fail(502, "No se ha podido crear el usuario.");
  }
}

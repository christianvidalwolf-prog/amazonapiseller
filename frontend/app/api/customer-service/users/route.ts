import { type NextRequest, NextResponse } from "next/server";
import { DuplicateError, logEvent } from "@/lib/customer-service/db";
import { createUser, fail, listUsers, parseNewUser, withUser } from "@/lib/customer-service/users";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return withUser(req, async () => NextResponse.json({ users: await listUsers() }), "admin");
}

export async function POST(req: NextRequest) {
  return withUser(
    req,
    async (admin) => {
      const input = parseNewUser(await req.json().catch(() => null));
      if (typeof input === "string") return fail(400, input);
      try {
        const created = await createUser(input);
        await logEvent({ user: admin, action: "user_created", result: created.username });
        return NextResponse.json({ user: created }, { status: 201 });
      } catch (error) {
        if (error instanceof DuplicateError) return fail(409, "Ese usuario ya existe.");
        throw error;
      }
    },
    "admin",
  );
}

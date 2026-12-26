import { type NextRequest, NextResponse } from "next/server";
import { logEvent } from "@/lib/customer-service/db";
import { checkPassword, fail, updateUser, withUser } from "@/lib/customer-service/users";

const UUID = /^[0-9a-f-]{36}$/;

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  return withUser(
    req,
    async (admin) => {
      const body = ((await req.json().catch(() => null)) ?? {}) as { active?: unknown; password?: unknown };
      if (!UUID.test(params.id)) return fail(400, "Usuario no válido.");
      const active = typeof body.active === "boolean" ? body.active : undefined;
      const password = body.password === undefined ? undefined : body.password;
      if (active === undefined && password === undefined) return fail(400, "No hay nada que cambiar.");
      if (active === false && params.id === admin.id) return fail(400, "No puedes desactivar tu propio usuario.");
      const passwordError = password === undefined ? null : checkPassword(password);
      if (passwordError) return fail(400, passwordError);
      const user = await updateUser(params.id, { active, password: password as string | undefined });
      if (!user) return fail(404, "Ese usuario no existe.");
      const action = active === undefined ? "password_changed" : active ? "user_enabled" : "user_disabled";
      await logEvent({ user: admin, action, result: user.username });
      return NextResponse.json({ user });
    },
    "admin",
  );
}

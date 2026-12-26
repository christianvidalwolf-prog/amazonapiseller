import { type NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, expectedToken, passwordMatches } from "@/lib/auth";
import { login, openSession } from "@/lib/customer-service/users";

const BRUTE_FORCE_DELAY_MS = 800;
const slowDown = () => new Promise((resolve) => setTimeout(resolve, BRUTE_FORCE_DELAY_MS));

async function personalLogin(username: string, password: string): Promise<NextResponse> {
  try {
    const result = await login(username, password);
    if (result.ok) return await openSession(NextResponse.json({ ok: true }), result.user.id, result.version);
    await slowDown();
    return result.locked
      ? NextResponse.json({ error: "Demasiados intentos. Espera 15 minutos." }, { status: 429 })
      : NextResponse.json({ error: "Usuario o contraseña incorrectos" }, { status: 401 });
  } catch (error) {
    console.error("[login]", error instanceof Error ? error.message : "error");
    return NextResponse.json({ error: "Los usuarios personales no están disponibles ahora mismo" }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const { password, username } = ((await req.json().catch(() => null)) ?? {}) as { password?: unknown; username?: unknown };
  if (typeof username === "string" && username.trim()) {
    return personalLogin(username.slice(0, 60), typeof password === "string" ? password.slice(0, 200) : "");
  }

  const token = await expectedToken();
  if (!token) return NextResponse.json({ error: "APP_PASSWORD no configurada" }, { status: 503 });

  if (typeof password !== "string" || !(await passwordMatches(password))) {
    await slowDown();
    return NextResponse.json({ error: "Contraseña incorrecta" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

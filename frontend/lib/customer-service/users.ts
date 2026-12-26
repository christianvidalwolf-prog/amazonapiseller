import { type NextRequest, NextResponse } from "next/server";
import { signSession, USER_COOKIE, USER_SESSION_SECONDS, verifySession } from "@/lib/userSession";
import { db, TablesMissingError } from "./db";
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "./secrets";

export type Role = "admin" | "agent";
export interface CsUser {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  active: boolean;
}

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  role: Role;
  active: boolean;
  session_version: number;
  failed_logins: number;
  locked_until: string | null;
}

const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;
// Compared when the user does not exist, so both cases take the same time.
let decoyHash: Promise<string> | null = null;

const toUser = (row: UserRow): CsUser => ({
  id: row.id,
  username: row.username,
  displayName: row.display_name,
  role: row.role,
  active: row.active,
});

async function findRow(filter: Record<string, string>): Promise<UserRow | null> {
  return (await db<UserRow>("GET", "cs_users", { ...filter, select: "*", limit: "1" }))[0] ?? null;
}

export async function listUsers(): Promise<CsUser[]> {
  return (await db<UserRow>("GET", "cs_users", { select: "*", order: "created_at.asc" })).map(toUser);
}

export const hasUsers = async (): Promise<boolean> => (await db("GET", "cs_users", { select: "id", limit: "1" })).length > 0;

export interface NewUser {
  username: string;
  displayName: string;
  password: string;
  role: Role;
}

export function parseNewUser(input: unknown): NewUser | string {
  const raw = (input ?? {}) as Record<string, unknown>;
  const username = typeof raw.username === "string" ? raw.username.trim().toLowerCase() : "";
  const displayName = typeof raw.displayName === "string" ? raw.displayName.trim() : "";
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return "El usuario debe tener de 3 a 30 letras sin acentos, números, puntos o guiones.";
  if (!displayName || displayName.length > 60) return "Escribe el nombre de la persona.";
  const passwordError = checkPassword(raw.password);
  if (passwordError) return passwordError;
  return { username, displayName, password: raw.password as string, role: raw.role === "admin" ? "admin" : "agent" };
}

export function checkPassword(password: unknown): string | null {
  return typeof password === "string" && password.length >= MIN_PASSWORD_LENGTH && password.length <= 200
    ? null
    : `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
}

export async function createUser(user: NewUser): Promise<CsUser> {
  const rows = await db<UserRow>("POST", "cs_users", {}, {
    username: user.username,
    display_name: user.displayName,
    password_hash: await hashPassword(user.password),
    role: user.role,
  });
  return toUser(rows[0]);
}

/** Any change ends the sessions that user has open. */
export async function updateUser(id: string, change: { active?: boolean; password?: string }): Promise<CsUser | null> {
  const row = await findRow({ id: `eq.${id}` });
  if (!row) return null;
  const rows = await db<UserRow>("PATCH", "cs_users", { id: `eq.${id}` }, {
    ...(change.active === undefined ? {} : { active: change.active }),
    ...(change.password === undefined ? {} : { password_hash: await hashPassword(change.password), failed_logins: 0, locked_until: null }),
    session_version: row.session_version + 1,
  });
  return rows[0] ? toUser(rows[0]) : null;
}

export type LoginResult = { ok: true; user: CsUser; version: number } | { ok: false; locked: boolean };

export async function login(username: string, password: string): Promise<LoginResult> {
  const row = await findRow({ username: `eq.${username.trim().toLowerCase()}` });
  if (row?.locked_until && Date.parse(row.locked_until) > Date.now()) return { ok: false, locked: true };
  decoyHash ??= hashPassword("no-such-user");
  const valid = await verifyPassword(password, row?.password_hash ?? (await decoyHash));
  if (!row) return { ok: false, locked: false };
  if (!valid || !row.active) {
    const failed = row.failed_logins + 1;
    const locked = failed >= MAX_FAILED_LOGINS;
    await db("PATCH", "cs_users", { id: `eq.${row.id}` }, {
      failed_logins: locked ? 0 : failed,
      locked_until: locked ? new Date(Date.now() + LOCK_MS).toISOString() : null,
    });
    return { ok: false, locked };
  }
  if (row.failed_logins > 0) await db("PATCH", "cs_users", { id: `eq.${row.id}` }, { failed_logins: 0, locked_until: null });
  return { ok: true, user: toUser(row), version: row.session_version };
}

export async function openSession(res: NextResponse, userId: string, version: number): Promise<NextResponse> {
  const exp = Math.floor(Date.now() / 1000) + USER_SESSION_SECONDS;
  res.cookies.set(USER_COOKIE, await signSession({ uid: userId, version, exp }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: USER_SESSION_SECONDS,
  });
  return res;
}

export async function currentUser(req: NextRequest): Promise<CsUser | null> {
  const session = await verifySession(req.cookies.get(USER_COOKIE)?.value);
  if (!session) return null;
  const row = await findRow({ id: `eq.${session.uid}` });
  return row?.active && row.session_version === session.version ? toUser(row) : null;
}

export const fail = (status: number, message: string, code = "error"): NextResponse => NextResponse.json({ error: code, message }, { status });

/** Runs the handler only for an active personal user, and turns errors into readable answers. */
export async function withUser(req: NextRequest, handler: (user: CsUser) => Promise<NextResponse>, role: Role = "agent"): Promise<NextResponse> {
  try {
    const user = await currentUser(req);
    if (!user) return fail(401, "Entra con tu usuario personal.", "personal_login_required");
    if (role === "admin" && user.role !== "admin") return fail(403, "Solo un administrador puede hacer esto.");
    return await handler(user);
  } catch (error) {
    if (error instanceof TablesMissingError) return fail(503, error.message, "tables_missing");
    // Messages here come from our own code and never include customer data.
    console.error("[customer-service]", error instanceof Error ? error.message : "error");
    return fail(502, error instanceof Error ? error.message : "Error inesperado");
  }
}

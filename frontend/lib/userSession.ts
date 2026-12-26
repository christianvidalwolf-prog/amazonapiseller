// Personal sessions, shared by the middleware (edge) and the API routes. Web Crypto only.
export const USER_COOKIE = "seller_user";
export const USER_SESSION_SECONDS = 60 * 60 * 24 * 7;
const MIN_SECRET_LENGTH = 16;

export interface UserSession {
  uid: string;
  /** cs_users.session_version when the session was opened. */
  version: number;
  /** Unix seconds. */
  exp: number;
}

const encoder = new TextEncoder();

const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

async function sessionKey(): Promise<CryptoKey | null> {
  const secret = process.env.AUTH_SECRET ?? "";
  if (secret.length < MIN_SECRET_LENGTH) return null;
  return crypto.subtle.importKey("raw", encoder.encode(`user-session|${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSession(session: UserSession): Promise<string> {
  const key = await sessionKey();
  if (!key) throw new Error("AUTH_SECRET no configurado");
  const payload = toBase64Url(encoder.encode(JSON.stringify(session)));
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

/** Valid signature and not expired. Whether the user is still active is checked against the database by the API routes. */
export async function verifySession(token: string | undefined, now = Date.now()): Promise<UserSession | null> {
  const [payload, signature, extra] = (token ?? "").split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const key = await sessionKey();
  if (!key) return null;
  try {
    const valid = await crypto.subtle.verify("HMAC", key, fromBase64Url(signature), encoder.encode(payload));
    if (!valid) return null;
    const session = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as Partial<UserSession>;
    if (typeof session.uid !== "string" || typeof session.version !== "number" || typeof session.exp !== "number") return null;
    return session.exp * 1000 > now ? { uid: session.uid, version: session.version, exp: session.exp } : null;
  } catch {
    return null;
  }
}

// Session פשוט: cookie חתום ב-HMAC-SHA256 (Web Crypto — עובד גם ב-proxy וגם ב-route handlers).
// תוכן ה-cookie: base64url(JSON {n: שם, iat: מועד הנפקה}) + "." + base64url(חתימה).
// מפתח החתימה תלוי גם ב-APP_PASSWORD: החלפת הסיסמה מנתקת מיד את כל המחוברים.
// בלי ספריית auth: אין חשבונות, יש סיסמה משותפת (APP_PASSWORD) ושם שהמשתמש מצהיר עליו.

export const SESSION_COOKIE = "niro_session";
export const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 יום

// חלק ממפתח החתימה. העלאת המספר מנתקת את כל המחוברים גם בלי להחליף סיסמה.
const SESSION_VERSION = 2;

export interface Session {
  name: string;
  issuedAt: number; // ms
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64urlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s: string): Uint8Array {
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function getSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    throw new Error("SESSION_SECRET is missing or too short (16+ chars)");
  }
  const password = process.env.APP_PASSWORD;
  if (!password) throw new Error("APP_PASSWORD is missing");
  return `${s}:v${SESSION_VERSION}:${password}`;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/** יוצר ערך cookie חתום עבור השם הנתון. */
export async function createSessionToken(name: string, now = Date.now()): Promise<string> {
  const payload = b64urlEncode(enc.encode(JSON.stringify({ n: name, iat: now })));
  const key = await hmacKey(getSecret());
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(payload)));
  return `${payload}.${b64urlEncode(sig)}`;
}

/** מאמת חתימה ותוקף. מחזיר null לכל ערך לא תקין, מזויף או שפג תוקפו. */
export async function verifySessionToken(
  token: string | undefined | null,
  now = Date.now()
): Promise<Session | null> {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot === token.length - 1) return null;
  const payload = token.slice(0, dot);
  const sigPart = token.slice(dot + 1);

  let secret: string;
  try {
    secret = getSecret();
  } catch {
    return null;
  }

  try {
    const key = await hmacKey(secret);
    // crypto.subtle.verify משווה בזמן קבוע.
    const sig = b64urlDecode(sigPart);
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      sig as BufferSource,
      enc.encode(payload)
    );
    if (!ok) return null;

    const data = JSON.parse(dec.decode(b64urlDecode(payload))) as { n?: unknown; iat?: unknown };
    if (typeof data.n !== "string" || typeof data.iat !== "number") return null;
    if (now - data.iat > SESSION_MAX_AGE_SEC * 1000 || data.iat > now + 60_000) return null;
    return { name: data.n, issuedAt: data.iat };
  } catch {
    return null;
  }
}

/** ולידציה של השם שהמשתמש מזין בלוגין. מחזיר שם מנורמל או null. */
export function normalizeName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 40) return null;
  return name;
}

/** cookie options אחידים. */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  };
}

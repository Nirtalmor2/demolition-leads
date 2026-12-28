// POST /api/login — { password, name } → cookie session.
// הסיסמה המשותפת נשמרת רק ב-APP_PASSWORD (משתנה סביבה), לא בקוד: ה-repo ציבורי.
// כל ניסיון נרשם ב-LoginEvent (חוץ מכניסות מוצלחות של UNTRACKED_NAMES); אחרי 5 כשלונות מאותה IP ב-15 דקות — 429.
import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import {
  SESSION_COOKIE,
  createSessionToken,
  normalizeName,
  sessionCookieOptions,
} from "@/lib/session";
import { isUntracked } from "@/lib/untracked";

export const dynamic = "force-dynamic";

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

/** השוואה בזמן קבוע (גם כשהאורכים שונים — משווים digest). */
function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

function clientIp(req: NextRequest): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim() || null;
  return req.headers.get("x-real-ip");
}

export async function POST(req: NextRequest) {
  const expected = process.env.APP_PASSWORD;
  if (!expected) {
    return NextResponse.json(
      { error: "הכניסה למערכת לא הוגדרה (APP_PASSWORD חסר)" },
      { status: 500 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    password?: unknown;
    name?: unknown;
  };
  const name = normalizeName(body.name);
  if (!name) {
    return NextResponse.json({ error: "נא להזין שם (2–40 תווים)" }, { status: 400 });
  }
  const password = typeof body.password === "string" ? body.password : "";

  const ip = clientIp(req);
  const userAgent = req.headers.get("user-agent")?.slice(0, 300) ?? null;

  try {
    if (ip) {
      const failures = await prisma.loginEvent.count({
        where: {
          ip,
          success: false,
          createdAt: { gte: new Date(Date.now() - WINDOW_MS) },
        },
      });
      if (failures >= MAX_FAILURES) {
        return NextResponse.json(
          { error: "יותר מדי ניסיונות כושלים. נסו שוב בעוד רבע שעה." },
          { status: 429 }
        );
      }
    }

    const ok = safeEqual(password, expected);
    // כישלון נרשם תמיד: ממנו נספרת החסימה, ואחרת השם היה עוקף אותה. במסך הוא מוסתר.
    if (!ok || !isUntracked(name)) {
      await prisma.loginEvent.create({
        data: { name, success: ok, ip, userAgent },
      });
    }

    if (!ok) {
      return NextResponse.json(
        { error: "תוקף הסיסמה פג. יש לפנות למנהל המערכת." },
        { status: 401 }
      );
    }
  } catch (error) {
    console.error("Login failed", error);
    return NextResponse.json({ error: "שגיאת מסד נתונים — נסו שוב" }, { status: 503 });
  }

  const res = NextResponse.json({ ok: true, name });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(name), sessionCookieOptions());
  return res;
}

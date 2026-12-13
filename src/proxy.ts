// שער הכניסה: כל דף ו-API דורשים session חתום (cookie), בכל סביבה — ייצור, preview ופיתוח.
// פתוחים בלי session: דף הלוגין, /api/login, ו-/api/cron/* (מוגנים ע"י CRON_SECRET בתוך ה-route).
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

const PUBLIC_PATHS = new Set(["/login", "/api/login", "/api/logout"]);

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.has(pathname) || pathname.startsWith("/api/cron/");

  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  if (session && pathname === "/login") {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (session || isPublic) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/" || search) loginUrl.searchParams.set("callbackUrl", pathname + search);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // מחוץ לשער: קבצים סטטיים של Next ותמונות מ-public (לוגו בדף הלוגין).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|avif|webp|ico)$).*)",
  ],
};

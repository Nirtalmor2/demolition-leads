// POST /api/admin/logins — { password } → משתמשים, ביקורים וניסיונות כניסה.
// מוגן פעמיים: session (ב-proxy) + סיסמת צפייה נפרדת ב-LOGINS_PASSWORD (משתנה סביבה; ה-repo ציבורי).
import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { UNTRACKED_NAMES } from "@/lib/untracked";

export const dynamic = "force-dynamic";

function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function POST(req: NextRequest) {
  const expected = process.env.LOGINS_PASSWORD;
  if (!expected) {
    return NextResponse.json({ error: "סיסמת הצפייה לא הוגדרה (LOGINS_PASSWORD חסר)" }, { status: 500 });
  }
  const body = (await req.json().catch(() => ({}))) as { password?: unknown };
  const password = typeof body.password === "string" ? body.password : "";
  if (!safeEqual(password, expected)) {
    // השהיה קטנה מאטה ניחוש של סיסמה קצרה.
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "סיסמה שגויה" }, { status: 401 });
  }

  try {
    const [loginsByName, visitTotals, visits, logins] = await Promise.all([
      prisma.loginEvent.groupBy({
        by: ["name"],
        where: { success: true, name: { notIn: UNTRACKED_NAMES } },
        _count: { _all: true },
        _max: { createdAt: true },
      }),
      prisma.$queryRaw<{ name: string; totalMs: number; visits: number; lastSeenAt: Date }[]>`
        SELECT "name",
               COALESCE(SUM(EXTRACT(EPOCH FROM ("lastSeenAt" - "startedAt")) * 1000), 0)::float8 AS "totalMs",
               COUNT(*)::int AS "visits",
               MAX("lastSeenAt") AS "lastSeenAt"
        FROM "UserVisit" WHERE "name" <> ALL(${UNTRACKED_NAMES}) GROUP BY "name"`,
      prisma.userVisit.findMany({
        where: { name: { notIn: UNTRACKED_NAMES } },
        orderBy: { startedAt: "desc" },
        take: 100,
        select: { id: true, name: true, startedAt: true, lastSeenAt: true },
      }),
      prisma.loginEvent.findMany({
        where: { name: { notIn: UNTRACKED_NAMES } },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, name: true, success: true, createdAt: true },
      }),
    ]);

    const users = new Map<
      string,
      { name: string; logins: number; visits: number; totalMs: number; lastSeenAt: Date | null }
    >();
    for (const l of loginsByName) {
      users.set(l.name, {
        name: l.name,
        logins: l._count._all,
        visits: 0,
        totalMs: 0,
        lastSeenAt: l._max.createdAt,
      });
    }
    for (const v of visitTotals) {
      const u = users.get(v.name) ?? { name: v.name, logins: 0, visits: 0, totalMs: 0, lastSeenAt: null };
      u.visits = v.visits;
      u.totalMs = Number(v.totalMs);
      if (!u.lastSeenAt || v.lastSeenAt > u.lastSeenAt) u.lastSeenAt = v.lastSeenAt;
      users.set(v.name, u);
    }

    return NextResponse.json({
      users: [...users.values()].sort(
        (a, b) => (b.lastSeenAt?.getTime() ?? 0) - (a.lastSeenAt?.getTime() ?? 0)
      ),
      visits: visits.map((v) => ({
        ...v,
        durationMs: v.lastSeenAt.getTime() - v.startedAt.getTime(),
      })),
      logins,
    });
  } catch (error) {
    console.error("Failed to load logins", error);
    return NextResponse.json({ error: "database-unavailable" }, { status: 503 });
  }
}

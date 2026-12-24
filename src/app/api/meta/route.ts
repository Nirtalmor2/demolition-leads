// GET /api/meta — נתונים שלא משתנים בין דפדוף לדפדוף: מצב ה-ingest, המשתמש המחובר, שמות משתמשים, ערים.
// נטען פעם אחת בפתיחת האפליקציה (ולא בכל בקשת רשימה).
import { NextResponse } from "next/server";
import { getIngestStatus } from "@/lib/ingestStatus";
import { getCurrentUserName } from "@/lib/currentUser";
import { prisma } from "@/lib/db";
import { buildLeadWhere } from "@/lib/leadQuery";

export const dynamic = "force-dynamic";

/** הערים שיש להן לידים בלשונית נתונה (העיר עם הכי הרבה לידים קודם). */
async function citiesIn(view: "hot" | "all" | "mine", userName: string | null): Promise<string[]> {
  const rows = await prisma.lead.groupBy({
    by: ["city"],
    where: {
      AND: [{ city: { not: null } }, buildLeadWhere(new URLSearchParams({ view }), { userName })],
    },
    _count: { city: true },
    orderBy: { _count: { city: "desc" } },
  });
  return rows.flatMap((r) => (r.city ? [r.city] : []));
}

export async function GET() {
  try {
    const user = await getCurrentUserName();
    const [ingest, users, hot, all, mine] = await Promise.all([
      getIngestStatus(),
      // שמות שנכנסו בהצלחה בשנה האחרונה — הצעות ל"הקצאה" ולפילטר "שלי"
      prisma.loginEvent.findMany({
        where: { success: true, createdAt: { gte: new Date(Date.now() - 365 * 864e5) } },
        distinct: ["name"],
        select: { name: true },
        orderBy: { name: "asc" },
        take: 100,
      }),
      citiesIn("hot", user),
      citiesIn("all", user),
      citiesIn("mine", user),
    ]);
    return NextResponse.json({
      ingest,
      user,
      users: users.map((u) => u.name),
      cities: { hot, all, mine },
    });
  } catch (error) {
    console.error("Failed to load meta", error);
    return NextResponse.json({ error: "database-unavailable" }, { status: 503 });
  }
}

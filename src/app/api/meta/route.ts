// GET /api/meta — נתונים שלא משתנים בין דפדוף לדפדוף: מצב ה-ingest, המשתמש המחובר, שמות משתמשים.
// נטען פעם אחת בפתיחת האפליקציה (ולא בכל בקשת רשימה).
import { NextResponse } from "next/server";
import { getIngestStatus } from "@/lib/ingestStatus";
import { getCurrentUserName } from "@/lib/currentUser";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [ingest, user, users] = await Promise.all([
      getIngestStatus(),
      getCurrentUserName(),
      // שמות שנכנסו בהצלחה בשנה האחרונה — הצעות ל"הקצאה" ולפילטר "שלי"
      prisma.loginEvent.findMany({
        where: { success: true, createdAt: { gte: new Date(Date.now() - 365 * 864e5) } },
        distinct: ["name"],
        select: { name: true },
        orderBy: { name: "asc" },
        take: 100,
      }),
    ]);
    return NextResponse.json({ ingest, user, users: users.map((u) => u.name) });
  } catch (error) {
    console.error("Failed to load meta", error);
    return NextResponse.json({ error: "database-unavailable" }, { status: 503 });
  }
}

// POST /api/heartbeat — הדפדפן שולח דופק כל דקה כשהלשונית גלויה.
// מאריך את הביקור הפתוח של ה-session, או פותח ביקור חדש אחרי הפסקה של 10+ דקות.
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { isUntracked } from "@/lib/untracked";

export const dynamic = "force-dynamic";

const VISIT_GAP_MS = 10 * 60 * 1000;

export async function POST() {
  const store = await cookies();
  const session = await verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (isUntracked(session.name)) return NextResponse.json({ ok: true });

  const now = new Date();
  const sessionIat = BigInt(session.issuedAt);
  try {
    const open = await prisma.userVisit.findFirst({
      where: {
        name: session.name,
        sessionIat,
        lastSeenAt: { gte: new Date(now.getTime() - VISIT_GAP_MS) },
      },
      orderBy: { lastSeenAt: "desc" },
      select: { id: true },
    });
    if (open) {
      await prisma.userVisit.update({ where: { id: open.id }, data: { lastSeenAt: now } });
    } else {
      await prisma.userVisit.create({
        data: { name: session.name, sessionIat, startedAt: now, lastSeenAt: now },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Heartbeat failed", error);
    return NextResponse.json({ error: "database-unavailable" }, { status: 503 });
  }
}

// POST /api/leads/:id/view — רישום צפייה (נצפה). כותב לכל היותר פעם בשעה לליד,
// כדי שפתיחה חוזרת של אותו ליד לא תייצר כתיבה ל-DB בכל פעם.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const THROTTLE_MS = 60 * 60 * 1000;

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const now = new Date();
  try {
    const r = await prisma.lead.updateMany({
      where: {
        id,
        OR: [
          { lastViewedAt: null },
          { lastViewedAt: { lt: new Date(now.getTime() - THROTTLE_MS) } },
        ],
      },
      data: { lastViewedAt: now },
    });
    return NextResponse.json({ ok: true, written: r.count > 0 });
  } catch (error) {
    console.error("Failed to record view", error);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}

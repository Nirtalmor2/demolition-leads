// GET    /api/leads/:id        — ליד בודד + הערות
// PATCH  /api/leads/:id        — עדכון status / assignee
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { LEAD_STATUSES, type LeadStatus } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const groupSelect = {
      id: true,
      source: true,
      stage: true,
      title: true,
      sourceStatus: true,
      firstSeenAt: true,
      lastChangedAt: true,
      missingSince: true,
    } as const;
    const lead = await prisma.lead.findUnique({
      where: { id },
      include: {
        notes: { orderBy: { createdAt: "desc" } },
        events: { orderBy: { createdAt: "desc" }, take: 50 },
        dupes: { select: groupSelect, orderBy: { score: "desc" } },
        dupeOf: { select: groupSelect },
      },
    });
    if (!lead) return NextResponse.json({ error: "not found" }, { status: 404 });

    // רישום צפייה ע"י משתמש — מעדכן את מועד הצפייה האחרון (נצפה).
    try {
      await prisma.lead.update({
        where: { id },
        data: { lastViewedAt: new Date() },
      });
      lead.lastViewedAt = new Date();
    } catch {
      // כשל ברישום הצפייה לא אמור להפיל את הצגת הליד.
    }

    return NextResponse.json({ lead });
  } catch (error) {
    console.error("Failed to load lead from database", error);
    return NextResponse.json({ error: "database-unavailable" }, { status: 503 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = (await req.json()) as { status?: string; assignee?: string | null };

    const data: { status?: string; assignee?: string | null; dupeOfId?: null } = {};
    if (body.status !== undefined) {
      if (!LEAD_STATUSES.includes(body.status as LeadStatus)) {
        return NextResponse.json({ error: "invalid status" }, { status: 400 });
      }
      data.status = body.status;
      // ליד שעובדים עליו לא נשאר מקובץ תחת ליד אחר — הופך לשורה גלויה מיד.
      if (body.status !== "NEW") data.dupeOfId = null;
    }
    if (body.assignee !== undefined) data.assignee = body.assignee || null;

    const lead = await prisma.lead.update({ where: { id }, data });
    return NextResponse.json({ lead });
  } catch (error) {
    console.error("Failed to update lead in database", error);
    return NextResponse.json({ error: "database-unavailable" }, { status: 503 });
  }
}

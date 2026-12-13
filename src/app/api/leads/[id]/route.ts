// GET    /api/leads/:id        — ליד בודד + הערות
// PATCH  /api/leads/:id        — עדכון status / assignee
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { LEAD_STATUSES, type LeadStatus } from "@/lib/domain";
import { getCurrentUserName } from "@/lib/currentUser";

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
    if (body.assignee !== undefined) {
      data.assignee = body.assignee?.trim().slice(0, 80) || null;
    }

    const prev = await prisma.lead.findUnique({
      where: { id },
      select: { status: true, assignee: true },
    });
    if (!prev) return NextResponse.json({ error: "not found" }, { status: 404 });

    // היסטוריית פעולות משתמש — מי שינה מה.
    const actor = await getCurrentUserName();
    const events: { leadId: string; type: string; fromValue: string | null; toValue: string | null; actor: string | null }[] = [];
    if (data.status !== undefined && data.status !== prev.status) {
      events.push({ leadId: id, type: "USER_STATUS_CHANGED", fromValue: prev.status, toValue: data.status, actor });
    }
    if (data.assignee !== undefined && data.assignee !== prev.assignee) {
      events.push({ leadId: id, type: "USER_ASSIGNED", fromValue: prev.assignee, toValue: data.assignee, actor });
    }

    const [lead] = await prisma.$transaction([
      prisma.lead.update({ where: { id }, data }),
      prisma.leadEvent.createMany({ data: events }),
    ]);
    return NextResponse.json({ lead });
  } catch (error) {
    console.error("Failed to update lead in database", error);
    return NextResponse.json({ error: "database-unavailable" }, { status: 503 });
  }
}

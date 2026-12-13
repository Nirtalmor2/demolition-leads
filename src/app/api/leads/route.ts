// GET /api/leads — רשימת לידים עם סינון (מקור/עיר/סטטוס/score/חדשים-ששונו) ומיון.
// כל שורה היא ליד ראשי של נכס; לידים נוספים לאותו נכס מוחזרים ב-related.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserName } from "@/lib/currentUser";
import { Prisma } from "@prisma/client";
import {
  buildLeadOrder,
  buildLeadWhere,
  changedSinceWhere,
  parseSince,
} from "@/lib/leadQuery";

export const dynamic = "force-dynamic";

function clampInt(v: string | null, def: number, min: number, max: number): number {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const take = clampInt(sp.get("take"), 25, 1, 200);
  const skip = clampInt(sp.get("skip"), 0, 0, 1_000_000);
  const since = parseSince(sp.get("since"));

  const userName = await getCurrentUserName();
  const where = buildLeadWhere(sp, { userName });

  // מונה "חדש/השתנה" — לפי כל הסינונים חוץ מ"רק חדשים" עצמו.
  const spNoChanged = new URLSearchParams(sp);
  spNoChanged.delete("changed");
  // כשהסינון "רק חדשים" פעיל, המונה שווה ל-total — לא צריך שאילתה נוספת.
  const changedOnly = sp.get("changed") === "1";
  const changedWhere: Prisma.LeadWhereInput | null =
    since && !changedOnly
      ? { AND: [buildLeadWhere(spNoChanged, { userName }), changedSinceWhere(since)] }
      : null;

  try {
    const [leads, total, totalUrgent, totalChanged] = await Promise.all([
      prisma.lead.findMany({
        where,
        orderBy: buildLeadOrder(sp),
        take,
        skip,
        select: {
          id: true,
          source: true,
          externalId: true,
          title: true,
          url: true,
          address: true,
          city: true,
          block: true,
          parcel: true,
          lat: true,
          lng: true,
          stage: true,
          expectedMonths: true,
          units: true,
          score: true,
          status: true,
          assignee: true,
          sourceStatus: true,
          sourceDate: true,
          sourceDateKind: true,
          firstSeenAt: true,
          lastSeenAt: true,
          lastChangedAt: true,
          missingSince: true,
          lastViewedAt: true,
          _count: { select: { notes: true } },
          dupes: {
            select: {
              id: true,
              source: true,
              stage: true,
              title: true,
              sourceStatus: true,
              firstSeenAt: true,
              lastChangedAt: true,
              missingSince: true,
            },
            orderBy: { score: "desc" },
          },
        },
      }),
      prisma.lead.count({ where }),
      prisma.lead.count({ where: { AND: [where, { score: { gte: 85 } }] } }),
      changedWhere ? prisma.lead.count({ where: changedWhere }) : Promise.resolve(0),
    ]);

    return NextResponse.json({
      total,
      totalUrgent,
      totalChanged: changedOnly ? total : totalChanged,
      count: leads.length,
      leads: leads.map(({ dupes, ...l }) => ({ ...l, related: dupes })),
    });
  } catch (error) {
    console.error("Failed to load leads from database", error);
    return NextResponse.json(
      {
        total: 0,
        totalUrgent: 0,
        totalChanged: 0,
        count: 0,
        leads: [],
        warning: "database-unavailable",
      },
      { status: 200 }
    );
  }
}

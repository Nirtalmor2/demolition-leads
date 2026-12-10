// GET /api/leads — רשימת לידים עם סינון (מקור/עיר/סטטוס/score/חדשים-ששונו) ומיון.
// כל שורה היא ליד ראשי של נכס; לידים נוספים לאותו נכס מוחזרים ב-related.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";
import {
  buildLeadOrder,
  buildLeadWhere,
  changedSinceWhere,
  parseSince,
} from "@/lib/leadQuery";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const take = Math.min(Number(sp.get("take") || "25"), 200);
  const skip = Number(sp.get("skip") || "0");
  const since = parseSince(sp.get("since"));

  const where = buildLeadWhere(sp);

  // מונה "חדש/השתנה" — לפי כל הסינונים חוץ מ"רק חדשים" עצמו.
  const spNoChanged = new URLSearchParams(sp);
  spNoChanged.delete("changed");
  const changedWhere: Prisma.LeadWhereInput | null = since
    ? { AND: [buildLeadWhere(spNoChanged), changedSinceWhere(since)] }
    : null;

  try {
    const [leads, total, totalUrgent, totalChanged, lastRun] = await Promise.all([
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
      prisma.ingestRun.findFirst({
        where: { finished: { not: null } },
        orderBy: { finished: "desc" },
        select: { finished: true },
      }),
    ]);

    return NextResponse.json({
      total,
      totalUrgent,
      totalChanged,
      lastIngestAt: lastRun?.finished ?? null,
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
        lastIngestAt: null,
        count: 0,
        leads: [],
        warning: "database-unavailable",
      },
      { status: 200 }
    );
  }
}

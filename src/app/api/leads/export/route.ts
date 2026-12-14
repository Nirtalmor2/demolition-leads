// GET /api/leads/export — מייצא את כל הלידים המסוננים ל-CSV.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserName } from "@/lib/currentUser";
import { buildLeadOrder, buildLeadWhere } from "@/lib/leadQuery";
import {
  SOURCE_LABELS,
  STAGE_LABELS,
  STATUS_LABELS,
} from "@/lib/domain";
import type { Source, Stage, LeadStatus } from "@/lib/domain";
import { displayTitle } from "@/lib/domain";

export const dynamic = "force-dynamic";

const HEADER =
  "כותרת,מקור,מקורות נוספים,עיר,כתובת,שלב,סטטוס במקור,דחיפות,יח״ד,סטטוס,תאריך במקור,סוג תאריך,שינוי אחרון,הוסר מהמקור,נצפה,מוקצה,הערות\n";

function esc(v: unknown): string {
  if (v == null) return "";
  const s = String(v).replace(/"/g, '""');
  return /[",\n\r]/.test(s) ? `"${s}"` : s;
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("he-IL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;

  const where = buildLeadWhere(sp, { userName: await getCurrentUserName() });
  const orderBy = buildLeadOrder(sp);

  try {
    const leads = await prisma.lead.findMany({
      where,
      orderBy,
      take: 10000,
      select: {
        title: true,
        source: true,
        city: true,
        address: true,
        stage: true,
        score: true,
        units: true,
        status: true,
        sourceStatus: true,
        sourceDate: true,
        sourceDateKind: true,
        lastChangedAt: true,
        missingSince: true,
        lastViewedAt: true,
        assignee: true,
        _count: { select: { notes: true } },
        dupes: { select: { source: true } },
      },
    });

    const rows = leads.map((l) =>
      [
        esc(displayTitle(l.title)),
        esc(SOURCE_LABELS[l.source as Source] ?? l.source),
        esc(l.dupes.map((d) => SOURCE_LABELS[d.source as Source] ?? d.source).join(" + ")),
        esc(l.city),
        esc(l.address),
        esc(STAGE_LABELS[l.stage as Stage] ?? l.stage),
        esc(l.sourceStatus),
        l.score,
        l.units ?? "",
        esc(STATUS_LABELS[l.status as LeadStatus] ?? l.status),
        esc(l.sourceDate ? fmtDate(l.sourceDate.toISOString()) : ""),
        esc(l.sourceDateKind),
        esc(l.lastChangedAt ? fmtDate(l.lastChangedAt.toISOString()) : ""),
        esc(l.missingSince ? fmtDate(l.missingSince.toISOString()) : ""),
        esc(l.lastViewedAt ? fmtDate(l.lastViewedAt.toISOString()) : ""),
        esc(l.assignee),
        l._count.notes,
      ].join(",")
    );

    const csv = HEADER + rows.join("\n");
    const bom = "\uFEFF"; // BOM for Excel Hebrew

    return new NextResponse(bom + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="niro-leads.csv"',
      },
    });
  } catch (error) {
    console.error("Export failed", error);
    return NextResponse.json({ error: "export-failed" }, { status: 500 });
  }
}

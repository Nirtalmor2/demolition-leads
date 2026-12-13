// POST /api/admin/purge?source=GOV_TENDER&token=<ADMIN_TOKEN> — מחיקת לידים של מקור שהוסר.
// משמש לניקוי חד-פעמי כשמסירים connector מהפרויקט. POST בלבד (פעולה הרסנית),
// דורש ADMIN_TOKEN (אין ברירת מחדל) + session (proxy). מקור פעיל לא נמחק.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { SOURCES } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected) {
    return NextResponse.json({ error: "ADMIN_TOKEN is not configured" }, { status: 503 });
  }
  if (req.nextUrl.searchParams.get("token") !== expected) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const source = req.nextUrl.searchParams.get("source");
  if (!source) {
    return NextResponse.json({ error: "missing source" }, { status: 400 });
  }
  if ((SOURCES as readonly string[]).includes(source)) {
    return NextResponse.json(
      { error: "refusing to purge an active source" },
      { status: 400 }
    );
  }

  const deleted = await prisma.lead.deleteMany({ where: { source } });
  return NextResponse.json({ ok: true, source, deleted: deleted.count });
}

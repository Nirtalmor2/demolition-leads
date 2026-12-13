// POST /api/leads/:id/notes — הוספת הערה לליד.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUserName } from "@/lib/currentUser";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { body?: string };
  const text = body.body?.trim();
  if (!text) {
    return NextResponse.json({ error: "empty note" }, { status: 400 });
  }
  if (text.length > 5000) {
    return NextResponse.json({ error: "note too long" }, { status: 400 });
  }
  try {
    // המחבר נלקח מה-session בשרת — לא מהלקוח (שם שלא ניתן לזייף מהדפדפן).
    const author = await getCurrentUserName();
    const note = await prisma.note.create({
      data: { leadId: id, body: text, author },
    });
    // ליד שעובדים עליו לא נשאר מקובץ תחת ליד אחר — הופך לשורה גלויה מיד.
    await prisma.lead.updateMany({
      where: { id, dupeOfId: { not: null } },
      data: { dupeOfId: null },
    });
    return NextResponse.json({ note });
  } catch (error) {
    console.error("Failed to add note", error);
    return NextResponse.json({ error: "database-unavailable" }, { status: 503 });
  }
}

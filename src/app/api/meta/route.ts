// GET /api/meta — נתונים שלא משתנים בין דפדוף לדפדוף: מצב ה-ingest לכל מקור.
// נטען פעם אחת בפתיחת האפליקציה (ולא בכל בקשת רשימה).
import { NextResponse } from "next/server";
import { getIngestStatus } from "@/lib/ingestStatus";
import { getCurrentUserName } from "@/lib/currentUser";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [ingest, user] = await Promise.all([getIngestStatus(), getCurrentUserName()]);
    return NextResponse.json({ ingest, user });
  } catch (error) {
    console.error("Failed to load meta", error);
    return NextResponse.json({ error: "database-unavailable" }, { status: 503 });
  }
}

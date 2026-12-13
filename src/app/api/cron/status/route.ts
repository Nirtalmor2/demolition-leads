// GET /api/cron/status — מועד ה-ingest האחרון. משמש את ה-GitHub Action כגיבוי:
// הוא מריץ ingest רק אם הריצה האחרונה ישנה מדי (כדי שלא יהיו ריצות כפולות).
import { NextRequest, NextResponse } from "next/server";
import { checkCronAuth } from "@/lib/cronAuth";
import { getIngestStatus } from "@/lib/ingestStatus";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = checkCronAuth(req);
  if (denied) return denied;

  const s = await getIngestStatus();
  return NextResponse.json({ lastIngestAt: s.lastIngestAt, ageHours: s.ageHours });
}

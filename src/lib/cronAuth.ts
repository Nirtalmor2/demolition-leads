// אימות קריאות cron (Vercel Cron / GitHub Actions) — header `Authorization: Bearer <CRON_SECRET>`.
// בייצור CRON_SECRET חובה: בלעדיו כל אחד יכול להפעיל ingest ולהעיר את ה-DB.
import { NextRequest, NextResponse } from "next/server";

/** מחזיר תגובת שגיאה אם הקריאה לא מורשית, או null אם מותר להמשיך. */
export function checkCronAuth(req: NextRequest): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    if (process.env.VERCEL_ENV === "production") {
      return NextResponse.json(
        { error: "CRON_SECRET is not configured" },
        { status: 500 }
      );
    }
    return null; // פיתוח מקומי בלי סוד — מותר
  }
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

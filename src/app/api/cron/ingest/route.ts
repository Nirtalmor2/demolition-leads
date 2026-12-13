// GET /api/cron/ingest — מריץ את כל ה-connectors + dedup חוצה-מקורות.
// טריגר ראשי: Vercel Cron (03:00 UTC). גיבוי: GitHub Actions, רק אם הריצה האחרונה ישנה.
// אבטחה: header `Authorization: Bearer <CRON_SECRET>` (חובה בייצור).
import { NextRequest, NextResponse } from "next/server";
import { CONNECTORS, getConnector } from "@/lib/connectors";
import { pruneOldRecords, retireSources, runConnectors } from "@/lib/ingest";
import { runCrossSourceDedup } from "@/lib/dedup";
import { checkCronAuth } from "@/lib/cronAuth";
import { sendDailyDigest } from "@/lib/digest";
import type { Source } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // שניות (serverless)

export async function GET(req: NextRequest) {
  const denied = checkCronAuth(req);
  if (denied) return denied;

  // ?source=DEMOLITION_PERMIT להרצת מקור בודד (debug)
  const sourceParam = req.nextUrl.searchParams.get("source") as Source | null;
  const connectors = sourceParam
    ? [getConnector(sourceParam)].filter(Boolean as unknown as <T>(x: T) => x is NonNullable<T>)
    : CONNECTORS;

  const startedAt = new Date();
  const results = await runConnectors(connectors);
  // ניקוי מקורות שהופסקו — רק בריצה מלאה
  const retired = sourceParam ? null : await retireSources().catch(() => null);
  const dedup = await runCrossSourceDedup();
  const pruned = await pruneOldRecords().catch(() => null);

  // מייל יומי — רק בריצה מלאה (לא בהרצת debug של מקור בודד)
  const baseUrl = process.env.APP_URL || req.nextUrl.origin;
  const digest = sourceParam
    ? null
    : await sendDailyDigest(startedAt, baseUrl).catch((e) => ({
        sent: false,
        reason: "send-failed" as const,
        error: String(e).slice(0, 200),
      }));

  return NextResponse.json({ ok: true, results, retired, dedup, pruned, digest });
}

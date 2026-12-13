// GET /api/admin/init?token=<ADMIN_TOKEN> — יצירת סכמת ה-DB פעם אחת מתוך ה-runtime של Vercel
// (ה-runtime מגיע ל-Neon; ה-build ורשת מקומית חסומים בפורט 5432). אידמפוטנטי.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// משפטי DDL אידמפוטנטיים (תואמים ל-prisma/migrations/0_init).
const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "Lead" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "address" TEXT,
    "city" TEXT,
    "block" TEXT,
    "parcel" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "stage" TEXT NOT NULL,
    "expectedMonths" INTEGER,
    "units" INTEGER,
    "score" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "assignee" TEXT,
    "dupeOfId" TEXT,
    "rawData" TEXT NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "Note" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "author" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "IngestRun" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished" TIMESTAMP(3),
    "created" INTEGER NOT NULL DEFAULT 0,
    "updated" INTEGER NOT NULL DEFAULT 0,
    "errors" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT,
    CONSTRAINT "IngestRun_pkey" PRIMARY KEY ("id")
  )`,
  // העשרת יזם (מדלן) — נוסף אחרי הסכמה המקורית, לכן ALTER אידמפוטנטי.
  `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "developer" TEXT`,
  `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "developerUrl" TEXT`,
  `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "developerSource" TEXT`,
  `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "lastViewedAt" TIMESTAMP(3)`,
  // זיהוי שינויים + היסטוריה + קיבוץ נכסים (prisma/migrations/1_changes_and_grouping).
  `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "sourceStatus" TEXT`,
  `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "contentHash" TEXT`,
  `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "lastChangedAt" TIMESTAMP(3)`,
  `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "missingSince" TIMESTAMP(3)`,
  `CREATE TABLE IF NOT EXISTS "LeadEvent" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "fromValue" TEXT,
    "toValue" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeadEvent_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "Lead_dupeOfId_idx" ON "Lead"("dupeOfId")`,
  `CREATE INDEX IF NOT EXISTS "Lead_lastChangedAt_idx" ON "Lead"("lastChangedAt")`,
  `CREATE INDEX IF NOT EXISTS "Lead_firstSeenAt_idx" ON "Lead"("firstSeenAt")`,
  `CREATE INDEX IF NOT EXISTS "LeadEvent_leadId_createdAt_idx" ON "LeadEvent"("leadId", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "LeadEvent_createdAt_idx" ON "LeadEvent"("createdAt")`,
  `UPDATE "Lead" SET "dupeOfId" = NULL WHERE "dupeOfId" IS NOT NULL AND "dupeOfId" NOT IN (SELECT "id" FROM "Lead")`,
  `UPDATE "Lead" SET "lastChangedAt" = "firstSeenAt" WHERE "lastChangedAt" IS NULL`,
  `CREATE INDEX IF NOT EXISTS "Lead_city_idx" ON "Lead"("city")`,
  `CREATE INDEX IF NOT EXISTS "Lead_status_idx" ON "Lead"("status")`,
  `CREATE INDEX IF NOT EXISTS "Lead_source_idx" ON "Lead"("source")`,
  `CREATE INDEX IF NOT EXISTS "Lead_score_idx" ON "Lead"("score")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Lead_source_externalId_key" ON "Lead"("source", "externalId")`,
  `CREATE INDEX IF NOT EXISTS "Note_leadId_idx" ON "Note"("leadId")`,
  // לוגין פשוט + שם המשתמש בפעולות (prisma/migrations/2_login_events).
  `CREATE TABLE IF NOT EXISTS "LoginEvent" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LoginEvent_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "LoginEvent_createdAt_idx" ON "LoginEvent"("createdAt")`,
  `CREATE INDEX IF NOT EXISTS "LoginEvent_ip_createdAt_idx" ON "LoginEvent"("ip", "createdAt")`,
  `ALTER TABLE "LeadEvent" ADD COLUMN IF NOT EXISTS "actor" TEXT`,
  // rawData רזה: בלי גאומטריה ושדות פנימיים (prisma/migrations/3_slim_raw_data). אידמפוטנטי.
  `UPDATE "Lead" SET "rawData" = ("rawData"::jsonb - '__geometry' - '__fields' - '__city' - 'Shape__Area' - 'Shape__Length')::text
   WHERE "rawData" LIKE '%"\\_\\_geometry"%' OR "rawData" LIKE '%"\\_\\_fields"%'`,
  // מדידת זמן שהייה (prisma/migrations/5_user_visits).
  `CREATE TABLE IF NOT EXISTS "UserVisit" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sessionIat" BIGINT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserVisit_pkey" PRIMARY KEY ("id")
)`,
  `CREATE INDEX IF NOT EXISTS "UserVisit_name_sessionIat_lastSeenAt_idx" ON "UserVisit"("name", "sessionIat", "lastSeenAt")`,
  `CREATE INDEX IF NOT EXISTS "UserVisit_startedAt_idx" ON "UserVisit"("startedAt")`,
  // תאריך אמיתי במקור + מילוי ללידים קיימים (prisma/migrations/6_source_date). אידמפוטנטי.
  `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "sourceDate" TIMESTAMP(3)`,
  `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "sourceDateKind" TEXT`,
  `CREATE INDEX IF NOT EXISTS "Lead_sourceDate_idx" ON "Lead"("sourceDate")`,
  `UPDATE "Lead" SET
  "sourceDate" = CASE
    WHEN ("rawData"::jsonb->>'permission_date') ~ '^[0-9]+$' AND ("rawData"::jsonb->>'permission_date')::bigint > 0
      THEN to_timestamp(("rawData"::jsonb->>'permission_date')::bigint / 1000.0) AT TIME ZONE 'UTC'
    WHEN ("rawData"::jsonb->>'open_request') ~ '^[0-9]+$' AND ("rawData"::jsonb->>'open_request')::bigint > 0
      THEN to_timestamp(("rawData"::jsonb->>'open_request')::bigint / 1000.0) AT TIME ZONE 'UTC'
  END,
  "sourceDateKind" = CASE
    WHEN ("rawData"::jsonb->>'permission_date') ~ '^[0-9]+$' AND ("rawData"::jsonb->>'permission_date')::bigint > 0 THEN 'היתר'
    WHEN ("rawData"::jsonb->>'open_request') ~ '^[0-9]+$' AND ("rawData"::jsonb->>'open_request')::bigint > 0 THEN 'הגשה'
  END
WHERE "source" = 'DEMOLITION_PERMIT' AND "sourceDate" IS NULL`,
  `UPDATE "Lead" SET
  "sourceDate" = make_timestamp(
    split_part("rawData"::jsonb->>'submitted', '/', 3)::int,
    split_part("rawData"::jsonb->>'submitted', '/', 2)::int,
    split_part("rawData"::jsonb->>'submitted', '/', 1)::int, 12, 0, 0),
  "sourceDateKind" = 'הגשה'
WHERE "source" = 'CITY_PERMIT' AND "sourceDate" IS NULL
  AND ("rawData"::jsonb->>'submitted') ~ '^[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}'`,
];

// ה-FK בנפרד — Postgres לא תומך ב-IF NOT EXISTS ל-ADD CONSTRAINT, לכן עוטפים ב-DO.
const FK_STATEMENTS = [
  `DO $$ BEGIN
  ALTER TABLE "Note" ADD CONSTRAINT "Note_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN
  ALTER TABLE "Lead" ADD CONSTRAINT "Lead_dupeOfId_fkey"
    FOREIGN KEY ("dupeOfId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
  `DO $$ BEGIN
  ALTER TABLE "LeadEvent" ADD CONSTRAINT "LeadEvent_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;`,
];

export async function GET(req: NextRequest) {
  // ADMIN_TOKEN חובה — אין ברירת מחדל בקוד (ה-repo ציבורי). בנוסף נדרש session (proxy).
  const expected = process.env.ADMIN_TOKEN;
  if (!expected) {
    return NextResponse.json({ error: "ADMIN_TOKEN is not configured" }, { status: 503 });
  }
  const token = req.nextUrl.searchParams.get("token");
  if (token !== expected) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const done: string[] = [];
  try {
    for (const sql of STATEMENTS) {
      await prisma.$executeRawUnsafe(sql);
      done.push(sql.slice(0, 48).replace(/\s+/g, " "));
    }
    for (const fk of FK_STATEMENTS) await prisma.$executeRawUnsafe(fk);
    done.push("FKs");

    const leadCount = await prisma.lead.count();
    return NextResponse.json({ ok: true, statements: done.length, leadCount });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String(err), completed: done },
      { status: 500 }
    );
  }
}

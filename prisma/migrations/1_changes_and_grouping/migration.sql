-- זיהוי שינויים + היסטוריה + קיבוץ נכסים. תוספתי בלבד (אין מחיקת עמודות/נתונים).

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "sourceStatus" TEXT;
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "contentHash" TEXT;
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "lastChangedAt" TIMESTAMP(3);
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "missingSince" TIMESTAMP(3);

-- CreateTable
CREATE TABLE IF NOT EXISTS "LeadEvent" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "fromValue" TEXT,
    "toValue" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeadEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Lead_dupeOfId_idx" ON "Lead"("dupeOfId");
CREATE INDEX IF NOT EXISTS "Lead_lastChangedAt_idx" ON "Lead"("lastChangedAt");
CREATE INDEX IF NOT EXISTS "Lead_firstSeenAt_idx" ON "Lead"("firstSeenAt");
CREATE INDEX IF NOT EXISTS "LeadEvent_leadId_createdAt_idx" ON "LeadEvent"("leadId", "createdAt");
CREATE INDEX IF NOT EXISTS "LeadEvent_createdAt_idx" ON "LeadEvent"("createdAt");

-- הפניות קבוצה יתומות (אם יש) מתאפסות לפני הוספת ה-FK
UPDATE "Lead" SET "dupeOfId" = NULL
WHERE "dupeOfId" IS NOT NULL AND "dupeOfId" NOT IN (SELECT "id" FROM "Lead");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "Lead" ADD CONSTRAINT "Lead_dupeOfId_fkey"
    FOREIGN KEY ("dupeOfId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeadEvent" ADD CONSTRAINT "LeadEvent_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- לידים קיימים: "שינוי אחרון" מתחיל ממועד היצירה
UPDATE "Lead" SET "lastChangedAt" = "firstSeenAt" WHERE "lastChangedAt" IS NULL;

-- תאריך אמיתי במקור (היתר / הגשת בקשה) במקום "נוצר" (מועד הכניסה למערכת שלנו)
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "sourceDate" TIMESTAMP(3);
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "sourceDateKind" TEXT;
CREATE INDEX IF NOT EXISTS "Lead_sourceDate_idx" ON "Lead"("sourceDate");

-- מילוי ללידים קיימים (ingest לא נוגע בלידים שהתוכן שלהם לא השתנה). זהה ל-sourceDateOf.
UPDATE "Lead" SET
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
WHERE "source" = 'DEMOLITION_PERMIT' AND "sourceDate" IS NULL;

UPDATE "Lead" SET
  "sourceDate" = make_timestamp(
    split_part("rawData"::jsonb->>'submitted', '/', 3)::int,
    split_part("rawData"::jsonb->>'submitted', '/', 2)::int,
    split_part("rawData"::jsonb->>'submitted', '/', 1)::int, 12, 0, 0),
  "sourceDateKind" = 'הגשה'
WHERE "source" = 'CITY_PERMIT' AND "sourceDate" IS NULL
  AND ("rawData"::jsonb->>'submitted') ~ '^[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}';

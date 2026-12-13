-- הסרת גאומטריה ושדות פנימיים מ-rawData ברשומות שה-ingest כבר לא מעדכן (הוסרו מהמקור).
-- רשומות פעילות מנוקות אוטומטית ב-ingest הבא (storedRaw ב-src/lib/ingest.ts).
UPDATE "Lead"
SET "rawData" = ("rawData"::jsonb - '__geometry' - '__fields' - '__city' - 'Shape__Area' - 'Shape__Length')::text
WHERE "rawData" LIKE '%"\_\_geometry"%' OR "rawData" LIKE '%"\_\_fields"%';

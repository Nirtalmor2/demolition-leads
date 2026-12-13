# שלב 0 — החזרת ה-ingest לחיים (דחוף)

## הבעיה

"לא רואים עדכון בלידים" — ארבע סיבות שנמצאו:

1. **ה-ingest לא רץ מאז 10.12 03:17.** אין `IngestRun` ל-11–13.12. השערה (לא מאומתת — לוגים ב-Hobby נשמרים שעה בלבד): כשל מול ה-DB הישן לפני המעבר ל-Neon החדש.
2. **ה-GitHub Action כבוי** (`disabled_inactivity` מאז 7.11). רק Vercel Cron נשאר, בלי גיבוי ובלי התראה.
3. **מנגנון זיהוי השינויים לא רץ אף פעם** — `contentHash` ריק לכל 3,198 הלידים, 0 אירועים. לכן `lastChangedAt = firstSeenAt` לכולם, ו"השתנה" לא מופיע.
4. **מעט לידים חדשים באמת** (~20–40 בחודש), והם טובעים ברעש של iplan (ראה שלב 3).

## משימות

### 0.1 הרצה ידנית ואימות
- [ ] לוודא ש-`DATABASE_URL` ב-Vercel (Production) מצביע לפרויקט Neon החדש `polished-shape-11525086`.
- [ ] להריץ ידנית: `GET https://demolition-leads.vercel.app/api/cron/ingest` (עם `Authorization: Bearer $CRON_SECRET` אם מוגדר).
- [ ] לאמת ב-DB:
  ```sql
  SELECT source, "startedAt", created, updated, errors, message FROM "IngestRun" ORDER BY "startedAt" DESC LIMIT 4;
  SELECT count(*) FILTER (WHERE "contentHash" IS NULL) AS no_hash FROM "Lead";
  ```
  צפוי: 4 ריצות חדשות; `no_hash` ≈ 0 (פרט ללידים שהוסרו מהמקור).
- [ ] הריצה הראשונה = backfill שקט (מעדכנת את כל הלידים פעם אחת, בלי אירועים). צפויים ~32 אירועי `REMOVED` למבנים מסוכנים (618 ב-DB מול 586 במקור).

### 0.2 טריגר גיבוי בלי ריצות כפולות
- [ ] להשאיר את Vercel Cron כטריגר ראשי (03:00 UTC).
- [ ] להחזיר את ה-GitHub Action (`gh workflow enable daily-ingest`) ולשנות אותו לגיבוי:
  - שעה: 06:00 UTC.
  - קודם קורא endpoint קל חדש `GET /api/cron/status` שמחזיר את מועד ה-ingest האחרון.
  - מריץ ingest **רק אם** האחרון ישן מ-20 שעות.
- [ ] בעיית ה-inactivity חוזרת כל 60 יום בלי commit. פתרון: צעד keepalive ב-workflow (למשל `gautamkrishnar/keepalive-workflow`) או תזכורת.

### 0.3 ניטור ב-UI
- [ ] בכותרת: אם `lastIngestAt` ישן מ-30 שעות → תג אדום "הנתונים לא עודכנו מאז …".
- [ ] להציג גם את תוצאת הריצה האחרונה לכל מקור (חדשים / השתנו / הוסרו / שגיאות) — הנתונים כבר נשמרים ב-`IngestRun.message`.
- [ ] ריצה עם `errors > 0` או `total = 0` למקור → תג אזהרה.

### 0.4 אבטחת ה-cron
- [ ] לוודא ש-`CRON_SECRET` מוגדר ב-Vercel. בלעדיו כל אחד יכול להפעיל ingest (הנתיב פתוח ב-proxy) ולהעיר את ה-DB.
- [ ] להפוך את `CRON_SECRET` לחובה: אם לא מוגדר בייצור → 500 ולא ריצה.

## הגדרת "בוצע"
- ingest רץ אוטומטית 3 לילות ברצף.
- ב-UI מופיעים לידים "השתנה" (ולא רק "חדש").
- כשל יומי מופיע ב-UI כתג אדום.

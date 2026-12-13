# שלב 4 — ביצועים, אבטחה ואיכות קוד

## 4.1 ביצועי UI
- [ ] **רינדור כל שנייה:** ב-`CrmApp.tsx` יש `setInterval(() => setNow(new Date()), 1000)`, שגורם לרינדור מחדש של כל האפליקציה (כולל הטבלה והקנבן) כל שנייה. לפתרון: להוציא את השעון לקומפוננטה `<Clock />` נפרדת, ולעדכן כל 30 שניות (מוצגות רק שעות ודקות).
- [ ] `LeadsTable` / `KanbanBoard` — לעטוף ב-`React.memo` ולייצב callbacks (`useCallback`) כדי שעדכון סטטוס לא ירנדר את כל השורות.
- [ ] `fetchLeads` — לבטל בקשה קודמת (`AbortController`) כשמשנים סינון מהר, כדי שתשובה ישנה לא תדרוס חדשה.
- [ ] Bundle: לוודא ש-`lucide-react` מייבא אייקונים בודדים (tree-shaking), ולהסיר את התלות `l` מ-`package.json` (לא בשימוש).

## 4.2 טיפול בשגיאות
- [ ] `fetchLeads`: אין `try/catch` ואין בדיקה של `res.ok`. כשל רשת משאיר `loading=true` לתמיד. להוסיף מצב שגיאה + כפתור "נסה שוב".
- [ ] `/api/leads` מחזיר `warning: "database-unavailable"` — להציג אותו ב-UI (היום נבלע, והמשתמש רואה טבלה ריקה).
- [ ] `onStatusChange`: עדכון אופטימי בלי rollback. אם ה-PATCH נכשל → להחזיר את הסטטוס הקודם ולהציג הודעה.
- [ ] `POST /api/leads/:id/notes`: אין `try/catch` → 500 לא מטופל.

## 4.3 אבטחה
- [ ] **preview deployments פתוחים לגמרי** (ה-proxy בודק רק `VERCEL_ENV === "production"`) — מטופל בשלב 1.
- [ ] `ADMIN_TOKEN` עם ברירת מחדל `"niro-setup"` כתובה בקוד ב-repo ציבורי (`admin/init`, `admin/purge`). להסיר את ברירת המחדל: אם לא מוגדר → 503.
- [ ] `admin/purge` מוחק לידים ב-`GET` — להפוך ל-`POST`, ולדרוש גם session.
- [ ] `CRON_SECRET` חובה בייצור (שלב 0).
- [ ] רשימת המיילים ב-`authorized-users.ts` חשופה ב-repo הציבורי — נמחקת בשלב 1. **היא תישאר בהיסטוריית git** — לשקול אם זה מפריע.
- [ ] ולידציה ל-`take`/`skip` ב-`/api/leads` (`Number("abc")` = NaN).

## 4.4 קוד מת וניקיון
- [ ] `src/lib/connectors/ckan.ts` — לא בשימוש (ראו שלב 3).
- [ ] תלות `l` ב-`package.json`.
- [ ] `prisma/schema.prisma` — להעיר שהערות ה-"SQLite" ב-`domain.ts` מיושנות.
- [ ] `admin/init` מכפיל את ה-migrations. בטווח הארוך: `prisma migrate deploy` ב-build (Neon על 443 דרך driver adapter) במקום DDL ידני.

## 4.5 בדיקות
אין היום בדיקות בכלל.
- [ ] להוסיף `vitest` (devDependency).
- [ ] בדיקות יחידה:
  - `toLead` לכל connector, עם fixture של רשומה גולמית אמיתית (קובץ JSON קטן).
  - `contentHashOf` — שדות volatile לא משנים את ה-hash.
  - `runCrossSourceDedup` — לוגיקת הקיבוץ (בלי DB, עם הפרדת החישוב מהכתיבה).
  - `scoreLead`.
  - `session.ts` (שלב 1) — חתימה, זיוף, תוקף.
- [ ] `npm test` + `npm run lint` כחלק מ-build מקומי לפני פריסה.

## 4.6 תפעול
- [ ] ה-`maxDuration = 300` ב-cron: היום ריצה מלאה ~60 שניות. אחרי הוספת ערים — לעקוב. אם מתקרבים ל-300 → לפצל לריצה לכל מקור (`?source=`).
- [ ] `README.md` + `docs/DEPLOY.md` — לעדכן אחרי שלבים 0–1 (Google login, GitHub Action).

## הגדרת "בוצע"
- React DevTools Profiler: אין רינדור של הטבלה בלי פעולת משתמש.
- כל כשל API מוצג למשתמש.
- `npm test` עובר.

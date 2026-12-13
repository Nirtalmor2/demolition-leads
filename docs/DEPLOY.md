# העלאה ל-Vercel — מדריך פשוט (ללא GitHub)

המערכת מוכנה לעלייה. צריך שני דברים שדורשים חשבון אישי שלך:
**(א)** מסד נתונים חינמי בענן, **(ב)** חשבון Vercel.
כל השאר זה העתק-הדבק של פקודות בטרמינל.

> כל הפקודות מורצות בתיקיית הפרויקט (`C:\ewp\nir\niro`).

---

## שלב 1 — מסד נתונים חינמי (Neon)
1. היכנס ל-https://neon.tech → הירשם (חינם, אפשר עם Google).
2. צור פרויקט (Create Project). בחר אזור קרוב (Europe).
3. בעמוד **Connection string** העתק את הכתובת שמתחילה ב-`postgresql://...`
   (ודא שהיא כוללת `?sslmode=require`).

## שלב 2 — חיבור המסד והעלאת הטבלאות
1. פתח את הקובץ `.env` בפרויקט והדבק את אותה הכתובת גם ב-Vercel:
   ```
   DATABASE_URL="postgresql://...הכתובת-מ-Neon..."
   ```
   אם אתה משתמש ב-Neon או ב-Postgres אחר, השתמש באותה הכתובת גם בסביבה של Vercel.
2. צור את הטבלאות במסד (פעם אחת):
   ```
   npm run db:deploy
   ```
3. משוך נתונים אמיתיים לראשונה (כ-40 שניות):
   ```
   npm run ingest
   ```
   זהו — המסד מלא בלידים מכל הארץ.

## שלב 3 — העלאה ל-Vercel (דרך הטרמינל, בלי GitHub)
1. התקן את כלי Vercel (פעם אחת):
   ```
   npm i -g vercel
   ```
2. התחבר (ייפתח דפדפן לאישור):
   ```
   vercel login
   ```
3. העלאה ראשונה (ענה על השאלות עם Enter; שם פרויקט: niro):
   ```
   vercel
   ```
4. הגדר את משתני הסביבה ב-Vercel (ראו טבלה ב-README):
   ```
   vercel env add DATABASE_URL production
   vercel env add APP_PASSWORD production
   vercel env add SESSION_SECRET production
   vercel env add CRON_SECRET production
   ```
   בלי `APP_PASSWORD` ו-`SESSION_SECRET` אי אפשר להיכנס למערכת.
5. העלאה לאוויר (פרודקשן):
   ```
   vercel --prod
   ```
   בסיום תקבל כתובת אתר חיה (כמו `https://niro.vercel.app`). זהו!

---

## עדכון יומי אוטומטי
- כבר מוגדר ב-[`vercel.json`](vercel.json) — Vercel ירענן את הנתונים כל יום ב-03:00.
- במסלול Hobby מותר cron אחד ביום — מספיק. ריצה מלאה לוקחת 10–70 שניות (מגבלה: 300).
- גיבוי: GitHub Action שרץ ב-06:00 UTC רק אם ה-ingest האחרון ישן מ-20 שעות.
  דורש Secret בשם `CRON_SECRET` ב-GitHub (Settings → Secrets → Actions), עם אותו ערך כמו ב-Vercel.
- **חלופה פשוטה וחינמית:** בכל פעם שתרצה לרענן נתונים, הרץ מהמחשב שלך:
  ```
  npm run ingest
  ```
  זה מעדכן ישירות את המסד בענן, והאתר יציג את העדכון מיד.

## הערות
- `CRON_SECRET` חובה בייצור — בלעדיו ה-cron מחזיר 500.
- שינוי סכמה: migration חדשה ב-`prisma/migrations/` + עדכון `src/app/api/admin/init/route.ts`,
  ואז `GET /api/admin/init?token=<ADMIN_TOKEN>` אחרי הפריסה.
- לפיתוח מקומי ללא ענן: יש `docker compose up -d` שמרים Postgres מקומי (ראו `docker-compose.yml`).
- העלאות עתידיות של שינויים: פשוט הרץ שוב `vercel --prod`.

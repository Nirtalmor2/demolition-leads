# שלב 1 — הסרת Google login והחלפה בלוגין פשוט

## הדרישה

- להסיר לגמרי את מנגנון הלוגין הנוכחי (NextAuth + Google + רשימת מיילים מורשים).
- במקומו: חלון פשוט עם 2 שדות:
  1. **סיסמה** — סיסמה משותפת אחת לכל המשתמשים.
  2. **שם** — שם חופשי של מי שנכנס.
- השם נשמר כדי לדעת מי נכנס למערכת.

> **חשוב:** ה-repo ציבורי. הסיסמה **לא** נכתבת בקוד ולא במסמך הזה. היא נשמרת רק כמשתנה סביבה `APP_PASSWORD` ב-Vercel (הערך נמסר בשיחה). מי שרואה את הקוד לא רואה את הסיסמה.

## מה מוסר

| קובץ / רכיב | פעולה |
|---|---|
| `src/auth.ts` | מחיקה |
| `src/app/api/auth/[...nextauth]/route.ts` | מחיקה |
| `src/lib/authorized-users.ts` | מחיקה (גם מסיר מיילים פרטיים מה-repo הציבורי) |
| `next-auth` ב-`package.json` | הסרה + עדכון `package-lock.json` |
| משתני סביבה `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | הסרה מ-Vercel אחרי הפריסה |
| OAuth client ב-Google Cloud | אפשר למחוק אחרי הפריסה |

## מה נבנה

### 1.1 מודל נתונים — תיעוד כניסות
```prisma
model LoginEvent {
  id        String   @id @default(cuid())
  name      String
  success   Boolean
  ip        String?
  userAgent String?
  createdAt DateTime @default(now())

  @@index([createdAt])
}
```
- migration `2_login_events` + עדכון `admin/init`.
- נרשמים גם ניסיונות כושלים (`success=false`), כדי לזהות ניחושי סיסמה.

### 1.2 Session — cookie חתום, בלי ספרייה
- `src/lib/session.ts`:
  - `createSession(name)` → cookie `niro_session` = `base64(name|issuedAt).HMAC-SHA256` עם `SESSION_SECRET`.
  - `readSession(req)` → מחזיר `{ name }` או `null` (אימות חתימה + תוקף 30 יום).
  - Web Crypto (`crypto.subtle`) — עובד גם ב-proxy וגם ב-route handlers.
- cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, `Max-Age=30d`.

### 1.3 API
- `POST /api/login` — body `{ password, name }`:
  - `name` נדרש, אחרי trim, 2–40 תווים.
  - השוואת סיסמה מול `APP_PASSWORD` בהשוואה בזמן קבוע (timing-safe).
  - רישום `LoginEvent` (הצלחה או כשל).
  - הגבלת ניסיונות: אחרי 5 כשלונות מאותה IP ב-15 דקות → 429 (נספר מתוך `LoginEvent`).
  - הצלחה → set cookie + `{ ok: true }`.
- `POST /api/logout` — מוחק את ה-cookie.

### 1.4 דף `/login`
- כרטיס במרכז המסך, בעיצוב הקיים (כהה, RTL, Heebo):
  - שדה "סיסמה" (`type=password`, `autoFocus`).
  - שדה "שם".
  - כפתור "כניסה".
  - הודעת שגיאה: "סיסמה שגויה" / "נא להזין שם".
- השם נשמר ב-`localStorage`, כדי שבכניסה הבאה הוא כבר ממולא.
- אחרי הצלחה → redirect ל-`callbackUrl` או ל-`/`.

### 1.5 proxy (`src/proxy.ts`)
- להחליף את `auth()` ב-`readSession(request)`.
- **להגן גם על preview deployments** (היום ההגנה רק ב-`VERCEL_ENV === "production"`). לוותר על ההגנה רק ב-`next dev` מקומי.
- פתוחים בלי session: `/login`, `/api/login`, `/api/cron/*` (מוגן ב-`CRON_SECRET`).
- בקשת API בלי session → `401 JSON` (לא redirect ל-HTML).

### 1.6 שימוש בשם בתוך המערכת
- הערות: `author` נלקח מה-session בשרת (היום הלקוח שולח אותו, וזה ניתן לזיוף/ריק).
- שינוי סטטוס/assignee: לרשום `LeadEvent` מסוג `USER_STATUS_CHANGED` עם שם המשתמש — היסטוריה "מי עשה מה".
- בכותרת האפליקציה: "מחובר כ-<שם>" + כפתור יציאה.

### 1.7 צפייה בכניסות
- `GET /api/admin/logins` (דורש session) → 100 הכניסות האחרונות.
- ב-UI: לשונית קטנה "כניסות" או מודאל מתפריט: שם · תאריך ושעה · הצלחה/כשל.

### 1.8 משתני סביבה (Vercel → Production + Preview)
| משתנה | תוכן |
|---|---|
| `APP_PASSWORD` | הסיסמה המשותפת |
| `SESSION_SECRET` | 32+ בתים אקראיים (`openssl rand -base64 32`) |

## סיכונים והערות
- סיסמה משותפת קצרה חלשה מטבעה. הגבלת הניסיונות + תיעוד הכשלונות מפצים חלקית. החלפת סיסמה = עדכון משתנה ב-Vercel + redeploy. כדי לנתק את כולם — להחליף גם את `SESSION_SECRET`.
- השם הוא הצהרה עצמית ולא זיהוי מאומת — מספיק למטרה "לדעת מי נכנס".

## הגדרת "בוצע"
- אין `next-auth` ב-`package.json`, ואין קבצי auth ישנים.
- כניסה עם סיסמה נכונה + שם → המערכת נפתחת, ושורה נרשמת ב-`LoginEvent`.
- סיסמה שגויה → שגיאה + שורת כשל.
- preview deployment בלי cookie → מפנה ל-`/login`.
- הערה חדשה נשמרת עם שם המשתמש המחובר.

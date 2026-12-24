// מודל הדומיין — הערכים החוקיים לשדות ה-"enum" (ב-DB נשמרים כ-String).
// מקור אמת יחיד לטיפוסים, ולמיפוי שלב→score/צפי-חודשים (סעיפים 5 ו-8 בתוכנית).
import { z } from "zod";

export const SOURCES = [
  "URBAN_RENEWAL",
  "DANGEROUS_BUILDING",
  "IPLAN_PLAN",
  "DEMOLITION_PERMIT",
  "JERUSALEM_PERMIT",
] as const;
export type Source = (typeof SOURCES)[number];

/**
 * מקורות שהופסקו: לא נמשכים יותר. לידים שלא עבדו עליהם נמחקים בריצת ה-ingest
 * (retireSources); לידים שעבדו עליהם נשארים, ולכן המקור נשאר ב-SOURCES (תוויות, ולידציה).
 * iplan: כמחצית מהלידים כפילות של התחדשות עירונית, והשאר תכניות שנים לפני הריסה.
 * התחדשות עירונית: מתחמים שנים לפני הריסה; ההריסה בפועל מגיעה דרך בקשות ההריסה.
 */
export const RETIRED_SOURCES: readonly Source[] = ["IPLAN_PLAN", "URBAN_RENEWAL"];
export const ACTIVE_SOURCES: readonly Source[] = SOURCES.filter(
  (s) => !RETIRED_SOURCES.includes(s)
);

export const STAGES = [
  "PLANNING",
  "DEPOSITED",
  "APPROVED",
  "DANGEROUS_DECLARED",
  "DEMOLITION_PERMIT",
] as const;
export type Stage = (typeof STAGES)[number];

export const LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "PROPOSAL",
  "WON",
  "LOST",
  "IRRELEVANT",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

// תוויות לתצוגה בעברית
export const SOURCE_LABELS: Record<Source, string> = {
  URBAN_RENEWAL: "התחדשות עירונית",
  DANGEROUS_BUILDING: "מבנה מסוכן",
  IPLAN_PLAN: "תכנית (iplan)",
  DEMOLITION_PERMIT: "בקשת הריסה (ת״א)",
  JERUSALEM_PERMIT: "בקשת הריסה (ירושלים)",
};

/** מקורות של בקשות/היתרי הריסה — אותם סטטוסים ואותו ניקוד. */
export const PERMIT_SOURCES: readonly Source[] = ["DEMOLITION_PERMIT", "JERUSALEM_PERMIT"];

export const STAGE_LABELS: Record<Stage, string> = {
  PLANNING: "תכנון מוקדם",
  DEPOSITED: "הופקדה",
  APPROVED: "אושרה",
  DANGEROUS_DECLARED: "הוכרז מסוכן",
  DEMOLITION_PERMIT: "בקשת/היתר הריסה",
};

export const STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: "חדש",
  CONTACTED: "נוצר קשר",
  QUALIFIED: "מוסמך",
  PROPOSAL: "הצעה",
  WON: "נסגר בהצלחה",
  LOST: "אבד",
  IRRELEVANT: "לא רלוונטי",
};

// סעיף 8 — ניקוד דחיפות + צפי חודשים עד הריסה, נגזר מהשלב.
const STAGE_META: Record<Stage, { score: number; expectedMonths: number }> = {
  DANGEROUS_DECLARED: { score: 90, expectedMonths: 3 },
  DEMOLITION_PERMIT: { score: 88, expectedMonths: 3 },
  APPROVED: { score: 60, expectedMonths: 24 },
  DEPOSITED: { score: 50, expectedMonths: 36 },
  PLANNING: { score: 20, expectedMonths: 60 }, // ~5 שנים עד הריסה — עדיפות נמוכה
};

export function expectedMonthsForStage(stage: Stage): number {
  return STAGE_META[stage].expectedMonths;
}

// score = בסיס לפי שלב + בונוס קטן לפי מס' יח"ד (פרויקט גדול = ערך גבוה יותר), תקרה 100.
export function scoreLead(stage: Stage, units?: number | null): number {
  const base = STAGE_META[stage].score;
  let bonus = 0;
  if (units && units > 0) {
    if (units >= 500) bonus = 10;
    else if (units >= 200) bonus = 7;
    else if (units >= 100) bonus = 5;
    else if (units >= 30) bonus = 3;
    else bonus = 1;
  }
  return Math.min(100, base + bonus);
}

// סטטוסים במקור שאומרים שההריסה כבר מאחורינו (הבניין נבנה/הושלם) — לא ליד.
export const DONE_PERMIT_RE = /^(בבניה|קיימת לפחות תעודת גמר|קיים אכלוס)/;
// סוגי צווי מבנה מסוכן — לפי עד כמה הם קרובים להריסה בפועל.
const DANGER_WEAK_RE = /אטימה|קירות תומכים|נכס עירוני|סעיף 9/;
const DANGER_DEMOLISH_RE = /הריס/;
const DANGER_IMMEDIATE_RE = /צו 7/;

/**
 * ציון סופי לליד: בסיס לפי שלב + יח"ד, מתוקן לפי הסטטוס במקור.
 * דוגמה: "צו 7 - הריסה מיידית" (95) ≠ "צו 3 - בדיקת מהנדס פרטי" (70).
 */
export function scoreFor(lead: {
  source: string;
  stage: Stage;
  units?: number | null;
  sourceStatus?: string | null;
}): number {
  const base = scoreLead(lead.stage, lead.units);
  const st = lead.sourceStatus ?? "";
  let score = base;
  if (lead.source === "DANGEROUS_BUILDING") {
    if (DANGER_WEAK_RE.test(st)) score = 55;
    else if (DANGER_DEMOLISH_RE.test(st)) score = 95;
    else if (DANGER_IMMEDIATE_RE.test(st)) score = 85;
    else score = 70; // צו/הודעה לפי סעיף 3 — בדיקה וחיזוק, לא בהכרח הריסה
  } else if (PERMIT_SOURCES.includes(lead.source as Source)) {
    if (DONE_PERMIT_RE.test(st)) score = 10;
    else if (/^(קיים היתר|הופק)/.test(st)) score = Math.min(100, base + 5);
  }
  return Math.max(0, Math.min(100, score));
}

export type SourceDateKind = "היתר" | "הגשה";

function msToDate(v: unknown): Date | null {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n);
}

/** תאריך טקסט dd/mm/yyyy או d.m.yy → Date (UTC), או null אם אינו תאריך תקין. */
export function parseDmy(v: unknown): Date | null {
  const m = String(v ?? "").trim().match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})$/);
  if (!m) return null;
  const [day, month] = [Number(m[1]), Number(m[2])];
  const d = new Date(Date.UTC(Number(m[3].length === 2 ? `20${m[3]}` : m[3]), month - 1, day));
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? d : null;
}

/**
 * התאריך האמיתי של הליד במקור — לא מתי נכנס למערכת שלנו.
 * ת"א: תאריך ההיתר, ואם אין עדיין היתר — תאריך פתיחת הבקשה.
 * ירושלים: תאריך הסטטוס האחרון (טקסט), ואם חסר — תאריך פתיחת התיק.
 * למבנים מסוכנים אין תאריך צו בשכבה (date_import הוא תאריך טעינה, לא של הצו).
 */
export function sourceDateOf(
  source: string,
  raw: unknown
): { date: Date | null; kind: SourceDateKind | null } {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (source === "DEMOLITION_PERMIT") {
    const permit = msToDate(r.permission_date);
    if (permit) return { date: permit, kind: "היתר" };
    const opened = msToDate(r.open_request);
    if (opened) return { date: opened, kind: "הגשה" };
  }
  if (source === "JERUSALEM_PERMIT") {
    const date = parseDmy(r.date) ?? parseDmy(r.open_);
    if (date) return { date, kind: /^הופק/.test(String(r.status ?? "").trim()) ? "היתר" : "הגשה" };
  }
  return { date: null, kind: null };
}

// סכמת ליד מנורמל שכל connector מחזיר (לפני upsert).
export const NormalizedLeadSchema = z.object({
  source: z.enum(SOURCES),
  externalId: z.string().min(1),
  title: z.string().min(1),
  url: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  block: z.string().optional().nullable(),
  parcel: z.string().optional().nullable(),
  lat: z.number().optional().nullable(),
  lng: z.number().optional().nullable(),
  stage: z.enum(STAGES),
  units: z.number().int().optional().nullable(),
  /** הסטטוס כפי שמופיע במקור — שינוי בו נרשם כאירוע "השתנה" */
  sourceStatus: z.string().optional().nullable(),
  rawData: z.unknown(),
});

export type NormalizedLead = z.infer<typeof NormalizedLeadSchema>;

/**
 * כותרת לתצוגה: בלי התחילית "בקשת הריסה —" שנשמרה ברשומות ישנות
 * (סוג המקור כבר מוצג בתג נפרד), כך שהכותרת מתחילה בכתובת.
 */
export function displayTitle(title: string): string {
  const t = title.replace(/^בקשת הריסה\s*[—–-]\s*/, "");
  return t || title;
}

// בניית סינון/מיון משותפת ל-/api/leads ול-/api/leads/export.
import type { Prisma } from "@prisma/client";
import { PERMIT_SOURCES } from "@/lib/domain";

/** תנאי "חדש או השתנה מאז": הליד עצמו, או אחד מהלידים המקובצים תחתיו. */
export function changedSinceWhere(since: Date): Prisma.LeadWhereInput {
  return {
    OR: [
      { firstSeenAt: { gte: since } },
      { lastChangedAt: { gte: since } },
      {
        dupes: {
          some: {
            OR: [
              { firstSeenAt: { gte: since } },
              { lastChangedAt: { gte: since } },
            ],
          },
        },
      },
    ],
  };
}

export function parseSince(v: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** מקורות "חמים": הריסה ודאית/קרובה (משמש את המייל היומי). */
export const HOT_SOURCES = ["DEMOLITION_PERMIT", "CITY_PERMIT", "DANGEROUS_BUILDING"];
/** סף "דחוף" — היתר הריסה פעיל, צו הריסה/צו 7. */
export const HOT_SCORE = 85;
/** "חם עכשיו": דחיפות 85+, או ליד חדש/שהשתנה ב-14 הימים האחרונים. */
export const HOT_WINDOW_DAYS = 14;

export function hotWhere(now = Date.now()): Prisma.LeadWhereInput {
  const since = new Date(now - HOT_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  return {
    OR: [
      { score: { gte: HOT_SCORE } },
      { firstSeenAt: { gte: since } },
      { lastChangedAt: { gte: since } },
    ],
  };
}

/** ליד שמישהו כבר עבד עליו — תמיד נשאר גלוי (גם אם הפך "לא רלוונטי" לפי הכללים). */
const WORKED: Prisma.LeadWhereInput = {
  OR: [{ status: { notIn: ["NEW"] } }, { assignee: { not: null } }, { notes: { some: {} } }],
};

/**
 * "רלוונטי" — ברירת המחדל בכל התצוגות. מסתיר:
 *  - לידים שסומנו ידנית "אבד" / "לא רלוונטי"
 *  - לידים שנעלמו מהמקור (אלא אם עבדו עליהם)
 *  - היתרי הריסה של בניין שכבר בבנייה / קיבל תעודת גמר / מאוכלס (ההריסה מאחורינו)
 *  - פרויקטים בשלב תכנון ראשוני (שנים לפני הריסה)
 *  - מסמכי מדיניות (לא תכנית)
 */
export function relevantWhere(): Prisma.LeadWhereInput {
  return {
    AND: [
      { status: { notIn: ["LOST", "IRRELEVANT"] } },
      {
        OR: [
          WORKED,
          {
            missingSince: null,
            stage: { not: "PLANNING" },
            NOT: [
              ...["בבניה", "קיימת לפחות תעודת גמר", "קיים אכלוס", "בוטלה"].map((st) => ({
                source: { in: PERMIT_SOURCES as string[] },
                sourceStatus: { startsWith: st },
              })),
              { sourceStatus: "מסמך מדיניות" },
            ],
          },
        ],
      },
    ],
  };
}

export function buildLeadWhere(
  sp: URLSearchParams,
  opts: { userName?: string | null } = {}
): Prisma.LeadWhereInput {
  const source = sp.get("source") || undefined;
  const city = sp.get("city") || undefined;
  const status = sp.get("status") || undefined;
  const minScore = sp.get("minScore");
  const q = sp.get("q") || undefined;
  const since = parseSince(sp.get("since"));
  const changedOnly = sp.get("changed") === "1";
  const view = sp.get("view"); // hot | mine | (all)
  const showAll = sp.get("all") === "1"; // "הצג גם לא רלוונטיים"

  const and: Prisma.LeadWhereInput[] = [{ dupeOfId: null }];
  if (source) and.push({ source });
  if (status) and.push({ status });
  if (city) and.push({ city: { contains: city } });
  if (minScore) and.push({ score: { gte: Number(minScore) } });
  if (q) {
    and.push({
      OR: [
        { title: { contains: q } },
        { address: { contains: q } },
        { block: { contains: q } },
        { parcel: { contains: q } },
      ],
    });
  }
  if (changedOnly && since) and.push(changedSinceWhere(since));
  // סינון לפי סטטוס מפורש (למשל "לא רלוונטי") גובר על ברירת המחדל
  if (!showAll && !status) and.push(relevantWhere());
  if (view === "hot") and.push(hotWhere());
  if (view === "mine") {
    // "שלי" = מוקצה למשתמש המחובר (לפי השם בכניסה). בלי session — אין תוצאות.
    and.push(opts.userName ? { assignee: opts.userName } : { id: { in: [] } });
  }
  return { AND: and };
}

export function buildLeadOrder(
  sp: URLSearchParams
): Prisma.LeadOrderByWithRelationInput[] {
  const sort = sp.get("sort") || "score";
  const dir = sp.get("dir") === "asc" ? "asc" : "desc";
  const nulls = dir === "desc" ? "last" : "first";
  const primary: Prisma.LeadOrderByWithRelationInput =
    sort === "lastChangedAt"
      ? { lastChangedAt: { sort: dir, nulls } }
      : sort === "lastViewedAt"
        ? { lastViewedAt: { sort: dir, nulls } }
        : sort === "firstSeenAt"
          ? { firstSeenAt: dir }
          : sort === "sourceDate"
            ? { sourceDate: { sort: dir, nulls } }
          : sort === "city"
            ? { city: { sort: dir, nulls } }
            : { score: dir };
  // שוברי שוויון: דחיפות, ואז תאריך במקור (החדש קודם) — כך גם תיקו (למשל טעינה גדולה
  // שקיבלה אותו "שינוי אחרון") ממוין בצורה שימושית. id בסוף = סדר יציב לדפדוף.
  const ties: Prisma.LeadOrderByWithRelationInput[] = [];
  if (sort !== "score") ties.push({ score: "desc" });
  if (sort !== "sourceDate") ties.push({ sourceDate: { sort: "desc", nulls: "last" } });
  return [primary, ...ties, { id: "asc" }];
}

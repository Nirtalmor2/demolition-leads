// קיבוץ נכסים חוצה-מקורות: לידים ממקורות שונים שמתייחסים לאותו נכס מקובצים תחת ליד ראשי.
// הליד הראשי מוצג ברשימה, ושאר חברי הקבוצה מוצגים עליו כ"מקורות נוספים" (לא נעלמים).
//
// כללים:
//   1. ליד שעבדו עליו (סטטוס ≠ חדש, או שיש לו הערות) תמיד נשאר שורה גלויה משלו.
//   2. אין שרשור: ליד מצטרף לקבוצה רק אם הוא קרוב לליד הראשי שלה עצמו (לא ל"שכן של שכן").
//   3. לכל היותר ליד אחד מכל מקור בקבוצה — שתי תכניות שונות ליד אותו מתחם לא "נבלעות".
//   4. הראשי נבחר לפי: עבדו עליו → קיים במקור → דחיפות → עדיפות מקור → ותיק יותר.
//
// עומס DB: קריאה אחת (שדות קלים), ואז כתיבה רק ללידים שהשיוך שלהם השתנה.
import { prisma } from "@/lib/db";
import { computeGroups, type DedupResult, type Row } from "@/lib/dedupCore";

export type { DedupResult };

/** מחשב קבוצות מחדש ומעדכן dupeOfId רק היכן שהשתנה. אידמפוטנטי. */
export async function runCrossSourceDedup(): Promise<DedupResult> {
  const leads: Row[] = await prisma.lead.findMany({
    select: {
      id: true,
      source: true,
      block: true,
      parcel: true,
      lat: true,
      lng: true,
      score: true,
      status: true,
      firstSeenAt: true,
      missingSince: true,
      dupeOfId: true,
      _count: { select: { notes: true } },
    },
  });

  const { target, groups } = computeGroups(leads);

  // כתיבה רק להפרשים, מקובצת לפי יעד (updateMany אחד לכל ראשי שהשתנה).
  const byTarget = new Map<string | null, string[]>();
  for (const l of leads) {
    const next = target.get(l.id) ?? null;
    if (next !== l.dupeOfId) {
      (byTarget.get(next) ?? byTarget.set(next, []).get(next)!).push(l.id);
    }
  }

  let changed = 0;
  // קודם משחררים (null) — כדי שליד שהפך לראשי לא יצביע זמנית על אחר.
  const ordered = [...byTarget.entries()].sort(([a], [b]) =>
    a === null ? -1 : b === null ? 1 : 0
  );
  for (const [to, ids] of ordered) {
    for (let i = 0; i < ids.length; i += 500) {
      const part = ids.slice(i, i + 500);
      await prisma.lead.updateMany({
        where: { id: { in: part } },
        data: { dupeOfId: to },
      });
      changed += part.length;
    }
  }

  const multi = groups.filter((g) => g.size > 1);
  return {
    groups: multi.length,
    grouped: multi.reduce((s, g) => s + g.size - 1, 0),
    changed,
  };
}

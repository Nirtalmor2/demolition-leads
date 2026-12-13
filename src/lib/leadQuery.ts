// בניית סינון/מיון משותפת ל-/api/leads ול-/api/leads/export.
import type { Prisma } from "@prisma/client";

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

/** מקורות "חמים": הריסה ודאית/קרובה. */
export const HOT_SOURCES = ["DEMOLITION_PERMIT", "DANGEROUS_BUILDING"];
/** "חם עכשיו": מקור חם, או ליד חדש/שהשתנה ב-14 הימים האחרונים. */
export const HOT_WINDOW_DAYS = 14;

export function hotWhere(now = Date.now()): Prisma.LeadWhereInput {
  const since = new Date(now - HOT_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  return {
    OR: [
      { source: { in: HOT_SOURCES } },
      { firstSeenAt: { gte: since } },
      { lastChangedAt: { gte: since } },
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
          : sort === "city"
            ? { city: { sort: dir, nulls } }
            : { score: dir };
  // מיון משני יציב — אחרת דפדוף בין עמודים עלול לדלג/לשכפל שורות.
  return [primary, { id: "asc" }];
}

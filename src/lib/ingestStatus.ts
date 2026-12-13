// מצב ה-ingest: מועד הריצה האחרונה ותוצאת הריצה האחרונה לכל מקור.
import { prisma } from "@/lib/db";
import { ACTIVE_SOURCES } from "@/lib/domain";

/** מעל זה (שעות) — הנתונים נחשבים לא מעודכנים. */
export const STALE_AFTER_HOURS = 30;

export interface SourceRunDTO {
  source: string;
  finished: string | null;
  created: number;
  updated: number;
  errors: number;
  message: string | null;
}

export interface IngestStatusDTO {
  lastIngestAt: string | null;
  ageHours: number | null;
  stale: boolean;
  sources: SourceRunDTO[];
}

export async function getIngestStatus(): Promise<IngestStatusDTO> {
  // הריצה הגמורה האחרונה לכל מקור (DISTINCT ON — שאילתה אחת).
  const rows = await prisma.$queryRaw<
    {
      source: string;
      finished: Date | null;
      created: number;
      updated: number;
      errors: number;
      message: string | null;
    }[]
  >`SELECT DISTINCT ON (source) source, finished, created, updated, errors, message
    FROM "IngestRun"
    WHERE finished IS NOT NULL
    ORDER BY source, finished DESC`.then((all) =>
    // רק מקורות פעילים (ריצות של מקורות שהוסרו נשארות בהיסטוריה)
    all.filter((r) => (ACTIVE_SOURCES as readonly string[]).includes(r.source))
  );

  const last = rows.reduce<Date | null>(
    (acc, r) => (r.finished && (!acc || r.finished > acc) ? r.finished : acc),
    null
  );
  const ageHours = last ? (Date.now() - last.getTime()) / 3_600_000 : null;

  return {
    lastIngestAt: last?.toISOString() ?? null,
    ageHours: ageHours === null ? null : Math.round(ageHours * 10) / 10,
    stale: ageHours === null || ageHours > STALE_AFTER_HOURS,
    sources: rows.map((r) => ({
      source: r.source,
      finished: r.finished?.toISOString() ?? null,
      created: Number(r.created),
      updated: Number(r.updated),
      errors: Number(r.errors),
      message: r.message,
    })),
  };
}

// צינור ה-ingest האחיד: fetchRaw → toLead → validate → score → סנכרון מול ה-DB.
//
// עיקרון מנחה: לא להעמיס על ה-DB (Neon משותף לכמה פרויקטים).
//   • קריאה אחת מרוכזת של הלידים הקיימים למקור (לא findUnique לכל רשומה).
//   • כתיבה רק לרשומות שבאמת השתנו (לפי contentHash). רשומה זהה = 0 כתיבות.
//   • יצירה ואירועים ב-batch (createMany), סימון "הוסר" ב-updateMany אחד.
// בנוסף נרשמת היסטוריה (LeadEvent) לשינויים משמעותיים: חדש, שינוי שלב, שינוי סטטוס במקור,
// הוסר מהמקור, חזר למקור.
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import {
  NormalizedLeadSchema,
  expectedMonthsForStage,
  scoreLead,
  type NormalizedLead,
} from "@/lib/domain";
import type { Connector } from "@/lib/connectors/types";

export interface IngestResult {
  source: string;
  created: number;
  updated: number;
  unchanged: number;
  removed: number;
  events: number;
  errors: number;
  total: number;
  /** רשומות שה-connector דחה כלא רלוונטיות */
  skipped: number;
  message?: string;
}

export type LeadEventType =
  | "CREATED"
  | "STAGE_CHANGED"
  | "STATUS_CHANGED"
  | "REMOVED"
  | "RETURNED";

interface EventRow {
  leadId: string;
  type: LeadEventType;
  fromValue?: string | null;
  toValue?: string | null;
}

/**
 * סימון "הוסר מהמקור" רק אם המשיכה נראית שלמה: לפחות 80% מהלידים הפעילים חזרו.
 * מגן מפני משיכה חלקית (WAF, timeout, רשות שנכשלה) שהייתה מסמנת מאות לידים כהוסרו.
 */
const MIN_COMPLETENESS_FOR_REMOVAL = 0.8;
const CHUNK = 200;

// שדות במטען הגולמי שמשתנים בלי שהנכס השתנה — לא נכנסים לטביעת האצבע.
const VOLATILE_RAW_KEYS = new Set([
  "date_import", // מבנים מסוכנים: תאריך טעינה לשכבה, מתחלף כל יום
]);

// שדות שלא נשמרים ב-DB בכלל: גאומטריה (עד 95% מנפח הרשומה — נשמר רק lat/lng),
// שדות פנימיים של ה-connector (מתחילים ב-"__") ושטחי צורה טכניים.
const DROPPED_RAW_KEYS = new Set(["Shape__Area", "Shape__Length", "Shape_Area", "Shape_Length"]);

/** המטען הגולמי כפי שנשמר ב-DB: ממוין, בלי גאומטריה ובלי שדות פנימיים. */
export function storedRaw(lead: NormalizedLead): Record<string, unknown> {
  const raw = (lead.rawData ?? {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(raw).sort()) {
    if (k.startsWith("__") || DROPPED_RAW_KEYS.has(k)) continue;
    out[k] = raw[k];
  }
  return out;
}

const round6 = (n: number | null | undefined) =>
  n == null ? null : Math.round(n * 1e6) / 1e6;

export function contentHashOf(lead: NormalizedLead): string {
  const raw = storedRaw(lead);
  const stableRaw: Record<string, unknown> = {};
  for (const k of Object.keys(raw)) {
    if (!VOLATILE_RAW_KEYS.has(k)) stableRaw[k] = raw[k];
  }
  const payload = JSON.stringify([
    lead.title,
    lead.url ?? null,
    lead.address ?? null,
    lead.city ?? null,
    lead.block ?? null,
    lead.parcel ?? null,
    round6(lead.lat),
    round6(lead.lng),
    lead.stage,
    lead.units ?? null,
    lead.sourceStatus ?? null,
    // ערכים נגזרים: שינוי בנוסחת הניקוד/הצפי מתעדכן אוטומטית בריצה הבאה (בלי אירועים)
    scoreLead(lead.stage, lead.units),
    expectedMonthsForStage(lead.stage),
    stableRaw,
  ]);
  return createHash("sha1").update(payload).digest("hex");
}

function leadData(lead: NormalizedLead, hash: string) {
  return {
    title: lead.title,
    url: lead.url ?? null,
    address: lead.address ?? null,
    city: lead.city ?? null,
    block: lead.block ?? null,
    parcel: lead.parcel ?? null,
    lat: lead.lat ?? null,
    lng: lead.lng ?? null,
    stage: lead.stage,
    units: lead.units ?? null,
    expectedMonths: expectedMonthsForStage(lead.stage),
    score: scoreLead(lead.stage, lead.units),
    sourceStatus: lead.sourceStatus ?? null,
    contentHash: hash,
    rawData: JSON.stringify(storedRaw(lead)),
  };
}

function chunks<T>(arr: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

interface UpdateRow {
  id: string;
  lead: NormalizedLead;
  hash: string;
  /** שינוי משמעותי (שלב/סטטוס במקור/חזר) → מעדכן lastChangedAt */
  changed: boolean;
  events: EventRow[];
}

/** UPDATE ... FROM unnest(...) — עדכון של עד CHUNK רשומות בשאילתה אחת. */
async function batchUpdate(rows: UpdateRow[], now: Date): Promise<void> {
  const d = rows.map((r) => ({ id: r.id, changed: r.changed, ...leadData(r.lead, r.hash) }));
  await prisma.$executeRaw`
    UPDATE "Lead" AS l SET
      "title" = v.title,
      "url" = v.url,
      "address" = v.address,
      "city" = v.city,
      "block" = v.block,
      "parcel" = v.parcel,
      "lat" = v.lat,
      "lng" = v.lng,
      "stage" = v.stage,
      "units" = v.units,
      "expectedMonths" = v.expected_months,
      "score" = v.score,
      "sourceStatus" = v.source_status,
      "contentHash" = v.content_hash,
      "rawData" = v.raw_data,
      "missingSince" = NULL,
      "lastSeenAt" = ${now},
      "lastChangedAt" = CASE WHEN v.changed THEN ${now} ELSE l."lastChangedAt" END
    FROM unnest(
      ${d.map((x) => x.id)}::text[],
      ${d.map((x) => x.title)}::text[],
      ${d.map((x) => x.url)}::text[],
      ${d.map((x) => x.address)}::text[],
      ${d.map((x) => x.city)}::text[],
      ${d.map((x) => x.block)}::text[],
      ${d.map((x) => x.parcel)}::text[],
      ${d.map((x) => x.lat)}::double precision[],
      ${d.map((x) => x.lng)}::double precision[],
      ${d.map((x) => x.stage)}::text[],
      ${d.map((x) => x.units)}::int[],
      ${d.map((x) => x.expectedMonths)}::int[],
      ${d.map((x) => x.score)}::int[],
      ${d.map((x) => x.sourceStatus)}::text[],
      ${d.map((x) => x.contentHash)}::text[],
      ${d.map((x) => x.rawData)}::text[],
      ${d.map((x) => x.changed)}::boolean[]
    ) AS v(id, title, url, address, city, block, parcel, lat, lng, stage, units,
           expected_months, score, source_status, content_hash, raw_data, changed)
    WHERE l.id = v.id`;
}

async function insertEvents(events: EventRow[]): Promise<void> {
  for (const part of chunks(events)) {
    await prisma.leadEvent.createMany({ data: part });
  }
}

/** מריץ connector בודד מקצה לקצה, עם לוג IngestRun. */
export async function runConnector(connector: Connector): Promise<IngestResult> {
  const run = await prisma.ingestRun.create({
    data: { source: connector.source },
  });

  const res: IngestResult = {
    source: connector.source,
    created: 0,
    updated: 0,
    unchanged: 0,
    removed: 0,
    events: 0,
    errors: 0,
    total: 0,
    skipped: 0,
  };
  const notes: string[] = [];

  try {
    const raws = await connector.fetchRaw({ warn: (m) => notes.push(m) });
    res.total = raws.length;

    // נרמול + איחוד לפי externalId (רשומה ראשונה גוברת; הסדר יציב בזכות orderByFields).
    const incoming = new Map<string, NormalizedLead>();
    for (const raw of raws) {
      try {
        const normalized = connector.toLead(raw);
        if (!normalized) {
          res.skipped++; // לא רלוונטי לפי כללי ה-connector
          continue;
        }
        const parsed = NormalizedLeadSchema.safeParse(normalized);
        if (!parsed.success) {
          res.errors++;
          continue;
        }
        if (!incoming.has(parsed.data.externalId)) {
          incoming.set(parsed.data.externalId, parsed.data);
        }
      } catch {
        res.errors++;
      }
    }

    // קריאה אחת של כל הלידים הקיימים למקור (שדות קלים בלבד).
    const existingRows = await prisma.lead.findMany({
      where: { source: connector.source },
      select: {
        id: true,
        externalId: true,
        contentHash: true,
        stage: true,
        sourceStatus: true,
        missingSince: true,
      },
    });
    const existing = new Map(existingRows.map((r) => [r.externalId, r]));
    // טעינה ראשונה של מקור (DB ריק) — לא מציפים את ההיסטוריה ב"חדש" לכל רשומה.
    const initialLoad = existingRows.length === 0;

    const now = new Date();
    const events: EventRow[] = [];
    const toCreate: { lead: NormalizedLead; hash: string }[] = [];
    const toUpdate: UpdateRow[] = [];

    for (const lead of incoming.values()) {
      const hash = contentHashOf(lead);
      const prev = existing.get(lead.externalId);

      if (!prev) {
        toCreate.push({ lead, hash });
        continue;
      }

      if (prev.contentHash === hash && !prev.missingSince) {
        res.unchanged++;
        continue;
      }

      // contentHash ריק = ליד מלפני מנגנון זיהוי השינויים. ממלאים בשקט, בלי אירועים.
      const backfill = prev.contentHash === null;
      const leadEvents: EventRow[] = [];
      if (prev.missingSince) {
        leadEvents.push({ leadId: prev.id, type: "RETURNED" });
      }
      if (!backfill && prev.stage !== lead.stage) {
        leadEvents.push({
          leadId: prev.id,
          type: "STAGE_CHANGED",
          fromValue: prev.stage,
          toValue: lead.stage,
        });
      }
      const nextStatus = lead.sourceStatus ?? null;
      if (!backfill && prev.sourceStatus !== null && prev.sourceStatus !== nextStatus) {
        leadEvents.push({
          leadId: prev.id,
          type: "STATUS_CHANGED",
          fromValue: prev.sourceStatus,
          toValue: nextStatus,
        });
      }

      toUpdate.push({ id: prev.id, lead, hash, changed: leadEvents.length > 0, events: leadEvents });
    }

    // עדכון ב-batch: UPDATE אחד לכל 200 רשומות (במקום UPDATE לכל רשומה).
    for (const part of chunks(toUpdate)) {
      try {
        await batchUpdate(part, now);
        res.updated += part.length;
        for (const u of part) events.push(...u.events);
      } catch (err) {
        res.errors += part.length;
        notes.push(`כשל בעדכון: ${String(err).slice(0, 200)}`);
      }
    }

    // יצירה ב-batch, ואז אירוע CREATED לכל ליד חדש.
    for (const part of chunks(toCreate)) {
      try {
        const created = await prisma.lead.createManyAndReturn({
          data: part.map(({ lead, hash }) => ({
            source: lead.source,
            externalId: lead.externalId,
            ...leadData(lead, hash),
            lastChangedAt: now,
          })),
          select: { id: true },
        });
        res.created += created.length;
        if (!initialLoad) {
          for (const c of created) events.push({ leadId: c.id, type: "CREATED" });
        }
      } catch {
        res.errors += part.length;
      }
    }

    // לידים שלא חזרו מהמקור.
    let vanished = existingRows.filter(
      (r) => !r.missingSince && !incoming.has(r.externalId)
    );

    // "סונן" ≠ "הוסר": ליד שכללי הסינון של ה-connector כבר לא מקבלים (הכללים השתנו).
    // לא עבדו עליו → נמחק. עבדו עליו (סטטוס/הערות) → נשאר כמו שהוא.
    let filteredOut = 0;
    if (connector.isStillRelevant && vanished.length > 0) {
      const filteredIds = new Set<string>();
      const toDelete: string[] = [];
      for (const part of chunks(vanished, 500)) {
        const rows = await prisma.lead.findMany({
          where: { id: { in: part.map((r) => r.id) } },
          select: { id: true, rawData: true, status: true, _count: { select: { notes: true } } },
        });
        for (const row of rows) {
          let relevant = true;
          try {
            relevant = connector.isStillRelevant(JSON.parse(row.rawData));
          } catch {
            /* rawData לא תקין — מתייחסים כרלוונטי (זהירות) */
          }
          if (relevant) continue;
          filteredIds.add(row.id);
          if (row.status === "NEW" && row._count.notes === 0) toDelete.push(row.id);
        }
      }
      for (const part of chunks(toDelete, 500)) {
        await prisma.lead.deleteMany({ where: { id: { in: part } } });
      }
      filteredOut = toDelete.length;
      vanished = vanished.filter((r) => !filteredIds.has(r.id));
      if (filteredIds.size > 0) {
        notes.push(
          `סוננו לפי כללי המקור: ${filteredIds.size} (נמחקו ${toDelete.length}, נשמרו ${filteredIds.size - toDelete.length} שעבדו עליהם)`
        );
      }
    }

    // "הוסר מהמקור" (לא נמחקים: יש עליהם עבודה/הערות) — רק אם המשיכה נראית שלמה.
    const activeBefore =
      existingRows.filter((r) => !r.missingSince).length - filteredOut;
    const completeEnough =
      incoming.size > 0 &&
      incoming.size >= activeBefore * MIN_COMPLETENESS_FOR_REMOVAL;

    if (vanished.length > 0 && completeEnough) {
      for (const part of chunks(vanished, 500)) {
        await prisma.lead.updateMany({
          where: { id: { in: part.map((r) => r.id) } },
          data: { missingSince: now, lastChangedAt: now },
        });
      }
      res.removed = vanished.length;
      for (const r of vanished) events.push({ leadId: r.id, type: "REMOVED" });
    } else if (vanished.length > 0) {
      notes.push(
        `משיכה חלקית (${incoming.size}/${activeBefore}) — ${vanished.length} לא סומנו כהוסרו`
      );
    }

    await insertEvents(events);
    res.events = events.length;

    notes.unshift(
      `נמשכו ${res.total} רשומות${res.skipped ? ` (${res.skipped} לא רלוונטיות)` : ""} · חדשים ${res.created} · עודכנו ${res.updated} · ללא שינוי ${res.unchanged} · הוסרו ${res.removed}`
    );
  } catch (err) {
    res.errors++;
    notes.push(`כשל במשיכה: ${String(err)}`);
  }

  res.message = notes.join(" | ");
  await prisma.ingestRun.update({
    where: { id: run.id },
    data: {
      finished: new Date(),
      created: res.created,
      updated: res.updated,
      errors: res.errors,
      message: res.message,
    },
  });

  return res;
}

/** מריץ רשימת connectors ברצף ומחזיר סיכום לכל אחד. */
export async function runConnectors(
  connectors: Connector[]
): Promise<IngestResult[]> {
  const results: IngestResult[] = [];
  for (const c of connectors) {
    results.push(await runConnector(c));
  }
  return results;
}

/** מדיניות שמירה: מוחק היסטוריה טכנית ישנה, כדי שהטבלאות לא יגדלו לנצח. */
export async function pruneOldRecords(): Promise<{ ingestRuns: number; logins: number }> {
  const day = 24 * 60 * 60 * 1000;
  const [runs, logins] = await Promise.all([
    prisma.ingestRun.deleteMany({
      where: { startedAt: { lt: new Date(Date.now() - 180 * day) } },
    }),
    prisma.loginEvent.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 365 * day) } },
    }),
  ]);
  return { ingestRuns: runs.count, logins: logins.count };
}

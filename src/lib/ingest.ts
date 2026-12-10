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
  "Shape__Area",
  "Shape__Length",
]);

function contentHashOf(lead: NormalizedLead): string {
  const raw = (lead.rawData ?? {}) as Record<string, unknown>;
  const stableRaw: Record<string, unknown> = {};
  for (const k of Object.keys(raw).sort()) {
    if (!VOLATILE_RAW_KEYS.has(k)) stableRaw[k] = raw[k];
  }
  const payload = JSON.stringify([
    lead.title,
    lead.url ?? null,
    lead.address ?? null,
    lead.city ?? null,
    lead.block ?? null,
    lead.parcel ?? null,
    lead.lat ?? null,
    lead.lng ?? null,
    lead.stage,
    lead.units ?? null,
    lead.sourceStatus ?? null,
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
    rawData: JSON.stringify(lead.rawData ?? {}),
  };
}

function chunks<T>(arr: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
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
  };
  const notes: string[] = [];

  try {
    const raws = await connector.fetchRaw();
    res.total = raws.length;

    // נרמול + איחוד לפי externalId (רשומה ראשונה גוברת; הסדר יציב בזכות orderByFields).
    const incoming = new Map<string, NormalizedLead>();
    for (const raw of raws) {
      try {
        const normalized = connector.toLead(raw);
        if (!normalized) continue; // לא רלוונטי — דילוג שקט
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

      try {
        await prisma.lead.update({
          where: { id: prev.id },
          data: {
            ...leadData(lead, hash),
            missingSince: null,
            ...(leadEvents.length ? { lastChangedAt: now } : {}),
          },
        });
        res.updated++;
        events.push(...leadEvents);
      } catch {
        res.errors++;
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

    // לידים שלא חזרו מהמקור → "הוסר מהמקור" (לא נמחקים: יש עליהם עבודה/הערות).
    const vanished = existingRows.filter(
      (r) => !r.missingSince && !incoming.has(r.externalId)
    );
    const activeBefore = existingRows.filter((r) => !r.missingSince).length;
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
      `נמשכו ${res.total} רשומות · חדשים ${res.created} · עודכנו ${res.updated} · ללא שינוי ${res.unchanged} · הוסרו ${res.removed}`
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

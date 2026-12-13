// טביעת אצבע של ליד + המטען הגולמי כפי שנשמר — פונקציות טהורות (בלי DB), לבדיקות.
import { createHash } from "node:crypto";
import {
  expectedMonthsForStage,
  scoreLead,
  type NormalizedLead,
} from "@/lib/domain";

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

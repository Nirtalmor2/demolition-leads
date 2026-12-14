"use client";
// רכיבים משותפים לזיהוי שינויים: "מאז הביקור הקודם", תגי חדש/השתנה/הוסר, מקורות נוספים, היסטוריה.
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { LeadDTO, LeadEventDTO, RelatedLeadDTO } from "@/lib/types";
import {
  SOURCE_LABELS,
  STAGE_LABELS,
  STATUS_LABELS,
  type LeadStatus,
  type Stage,
} from "@/lib/domain";
import { SOURCE_BADGE, NEUTRAL_BADGE } from "@/lib/leadColors";
import { displayTitle } from "@/lib/domain";

const LAST_ACTIVE_KEY = "niro.lastActiveAt";
const SINCE_KEY = "niro.visitSince";
/** הפסקה ארוכה מזה = ביקור חדש (ה"מאז" מתקדם). רענון באמצע עבודה לא מאפס את התגים. */
const NEW_VISIT_GAP_MS = 30 * 60 * 1000;
const FIRST_VISIT_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * מועד הביקור הקודם (לפי הדפדפן הזה). נשמר ב-localStorage — ללא קריאות ל-DB.
 * מחזיר null עד שהקומפוננטה נטענה בצד הלקוח.
 */
let visitSinceMs: number | null = null;

/** מחושב פעם אחת לכל טעינת דף (צד לקוח בלבד). */
function readVisitSince(): number {
  if (visitSinceMs !== null) return visitSinceMs;
  const now = Date.now();
  let value: number;
  try {
    const lastActive = Number(localStorage.getItem(LAST_ACTIVE_KEY) || 0);
    const stored = Number(localStorage.getItem(SINCE_KEY) || 0);
    if (lastActive && stored && now - lastActive < NEW_VISIT_GAP_MS) {
      value = stored; // אותו ביקור — שומרים על נקודת ההשוואה
    } else {
      value = lastActive || now - FIRST_VISIT_LOOKBACK_MS;
      localStorage.setItem(SINCE_KEY, String(value));
    }
    localStorage.setItem(LAST_ACTIVE_KEY, String(now));
  } catch {
    value = now - FIRST_VISIT_LOOKBACK_MS;
  }
  visitSinceMs = value;
  return value;
}

const noopSubscribe = () => () => {};

export function useVisitSince(): Date | null {
  const ms = useSyncExternalStore(noopSubscribe, readVisitSince, () => null);
  const since = useMemo(() => (ms === null ? null : new Date(ms)), [ms]);

  useEffect(() => {
    const t = setInterval(() => {
      try {
        localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
    }, 60_000);
    return () => clearInterval(t);
  }, []);

  return since;
}

type Changeable = Pick<
  LeadDTO,
  "firstSeenAt" | "lastChangedAt" | "missingSince"
>;

export function changeKind(
  l: Changeable,
  since: Date | null
): "new" | "changed" | null {
  if (!since) return null;
  if (new Date(l.firstSeenAt) >= since) return "new";
  if (l.lastChangedAt && new Date(l.lastChangedAt) >= since) return "changed";
  return null;
}

/** האם הליד או אחד מהלידים המקובצים תחתיו חדש/השתנה. */
export function groupChangeKind(
  l: Changeable & { related?: RelatedLeadDTO[] },
  since: Date | null
): "new" | "changed" | null {
  const own = changeKind(l, since);
  if (own === "new") return own;
  const relatedChanged = (l.related ?? []).some((r) => changeKind(r, since));
  return own ?? (relatedChanged ? "changed" : null);
}

const pill =
  "inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ring-1 ring-inset";

export function ChangeBadges({
  lead,
  since,
}: {
  lead: Changeable & { related?: RelatedLeadDTO[] };
  since: Date | null;
}) {
  const kind = groupChangeKind(lead, since);
  return (
    <>
      {kind === "new" && (
        <span className={`${pill} bg-emerald-500/20 text-emerald-300 ring-emerald-500/40`}>
          חדש
        </span>
      )}
      {kind === "changed" && (
        <span className={`${pill} bg-sky-500/20 text-sky-300 ring-sky-500/40`}>
          השתנה
        </span>
      )}
      {lead.missingSince && (
        <span
          className={`${pill} bg-slate-500/20 text-slate-300 ring-slate-500/40`}
          title="הליד כבר לא מופיע במקור המידע"
        >
          הוסר מהמקור
        </span>
      )}
    </>
  );
}

/** תגיות קטנות של מקורות נוספים לאותו נכס. */
export function RelatedSources({ related }: { related?: RelatedLeadDTO[] }) {
  if (!related || related.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {related.map((r) => (
        <span
          key={r.id}
          className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${
            SOURCE_BADGE[r.source] ?? NEUTRAL_BADGE
          }`}
          title={`${SOURCE_LABELS[r.source]} · ${r.sourceStatus ?? STAGE_LABELS[r.stage]}`}
        >
          + {SOURCE_LABELS[r.source]}
        </span>
      ))}
    </span>
  );
}

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("he-IL", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

const statusLabel = (v: string | null) =>
  v ? (STATUS_LABELS[v as LeadStatus] ?? v) : "—";

const stageLabel = (v: string | null) =>
  v ? (STAGE_LABELS[v as Stage] ?? v) : "—";

function describe(e: LeadEventDTO): { title: string; detail?: string } {
  switch (e.type) {
    case "CREATED":
      return { title: "ליד חדש נמשך מהמקור" };
    case "STAGE_CHANGED":
      return {
        title: "שינוי שלב",
        detail: `${stageLabel(e.fromValue)} ← ${stageLabel(e.toValue)}`,
      };
    case "STATUS_CHANGED":
      return {
        title: "שינוי סטטוס במקור",
        detail: `${e.fromValue ?? "—"} ← ${e.toValue ?? "—"}`,
      };
    case "REMOVED":
      return { title: "הוסר מהמקור" };
    case "RETURNED":
      return { title: "חזר להופיע במקור" };
    case "USER_STATUS_CHANGED":
      return {
        title: `${e.actor ?? "משתמש"} שינה סטטוס`,
        detail: `${statusLabel(e.fromValue)} ← ${statusLabel(e.toValue)}`,
      };
    case "USER_ASSIGNED":
      return {
        title: `${e.actor ?? "משתמש"} עדכן הקצאה`,
        detail: `${e.fromValue ?? "—"} ← ${e.toValue ?? "ללא"}`,
      };
    default:
      return { title: e.type };
  }
}

export function EventList({ events }: { events?: LeadEventDTO[] }) {
  if (!events || events.length === 0) {
    return (
      <p className="py-2 text-center text-xs text-white/40">
        אין שינויים מתועדים עדיין.
      </p>
    );
  }
  return (
    <ol className="flex flex-col gap-2">
      {events.map((e) => {
        const d = describe(e);
        return (
          <li
            key={e.id}
            className="rounded-md border border-white/10 bg-white/[0.02] p-2.5 text-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-white/90">{displayTitle(d.title)}</span>
              <span className="text-[11px] text-white/40">
                {fmtDateTime(e.createdAt)}
              </span>
            </div>
            {d.detail && (
              <p className="mt-1 text-xs text-white/60">{d.detail}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export { fmtDateTime };

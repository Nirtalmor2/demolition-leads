"use client";
// תג "עדכון מהמקורות": מועד ה-ingest האחרון, אדום כשהנתונים ישנים,
// ופירוט התוצאה האחרונה לכל מקור בלחיצה.
import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { IngestStatusDTO } from "@/lib/ingestStatus";
import { SOURCE_LABELS, type Source } from "@/lib/domain";
import { fmtDateTime } from "./changes";

const sourceProblem = (s: IngestStatusDTO["sources"][number]) =>
  s.errors > 0 || /כשל|נמשכו 0 רשומות/.test(s.message ?? "");

/** "לפני 5 דק'", "לפני 3 שע'", "אתמול", או תאריך. */
function ago(iso: string, now: number): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (min < 2) return "עכשיו";
  if (min < 60) return `לפני ${min} דק'`;
  const h = Math.round(min / 60);
  if (h < 24) return `לפני ${h} שע'`;
  if (h < 48) return "אתמול";
  return new Date(iso).toLocaleDateString("he-IL", { day: "2-digit", month: "2-digit" });
}

/** שעון שמתעדכן כל דקה — רק לזמן היחסי. */
function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function IngestStatusBadge({ status }: { status: IngestStatusDTO | null }) {
  const [open, setOpen] = useState(false);
  const now = useNow();
  if (!status) return null;

  const problems = status.sources.filter(sourceProblem);
  // שלושה מצבים: תקין (ירוק), תקלה במקור (כתום), נתונים ישנים (אדום)
  const level = status.stale ? "stale" : problems.length > 0 ? "warn" : "ok";
  const dot = {
    ok: "bg-status-passed",
    warn: "bg-urgency-high",
    stale: "bg-status-failed",
  }[level];
  const when = status.lastIngestAt
    ? now
      ? ago(status.lastIngestAt, now)
      : fmtDateTime(status.lastIngestAt)
    : "אין נתונים";
  const label =
    level === "stale"
      ? `לא עודכן מאז ${when.replace(/^לפני /, "")}`
      : `עודכן ${when}`;
  const issue =
    level === "warn"
      ? problems.length === 1
        ? "תקלה במקור אחד"
        : `תקלה ב-${problems.length} מקורות`
      : null;

  return (
    <div
      className="relative"
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="ingest-status-panel"
        className={`pressable group inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-[13px] tabular-nums transition-colors hover:bg-white/[0.06] ${
          level === "stale" ? "text-red-200" : "text-white/70"
        } ${open ? "bg-white/[0.06]" : ""}`}
        title={
          status.lastIngestAt
            ? `משיכה אחרונה מהמקורות: ${fmtDateTime(status.lastIngestAt)}. לחצו לפירוט לפי מקור`
            : "לחצו לפירוט לפי מקור"
        }
      >
        <span aria-hidden className="relative flex h-2 w-2">
          {level !== "ok" && (
            <span className={`absolute inset-0 rounded-full ${dot} opacity-60 motion-safe:animate-ping`} />
          )}
          <span className={`relative h-2 w-2 rounded-full ${dot}`} />
        </span>
        <span>{label}</span>
        {issue && <span className="text-urgency-high">{issue}</span>}
        <ChevronDown
          aria-hidden
          className={`h-3.5 w-3.5 text-white/35 transition-transform duration-200 ease-[var(--ease-out-strong)] ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          id="ingest-status-panel"
          className="absolute inset-x-0 top-full z-30 mt-2 max-h-[60dvh] overflow-y-auto overscroll-contain rounded-xl border border-white/10 bg-dashboard-card p-3 text-xs shadow-xl animate-fade-in sm:left-0 sm:right-auto sm:w-[min(22rem,calc(100vw-2rem))] sm:origin-top-left"
        >
          <h3 className="mb-2 font-semibold text-white">ריצה אחרונה לכל מקור</h3>
          <ul className="flex flex-col gap-2">
            {status.sources.map((s) => (
              <li
                key={s.source}
                className={`rounded-md border p-2 ${
                  sourceProblem(s)
                    ? "border-red-400/30 bg-red-500/10"
                    : "border-white/10 bg-white/[0.02]"
                }`}
              >
                <div className="flex justify-between gap-2 text-white/90">
                  <span className="font-medium">
                    {SOURCE_LABELS[s.source as Source] ?? s.source}
                  </span>
                  <span className="shrink-0 tabular-nums text-white/45">
                    {s.finished ? fmtDateTime(s.finished) : "—"}
                  </span>
                </div>
                {s.message && (
                  <p className="mt-1 leading-relaxed text-white/60">{s.message}</p>
                )}
              </li>
            ))}
            {status.sources.length === 0 && (
              <li className="text-white/50">אין ריצות מתועדות.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

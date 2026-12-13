"use client";
// תג "עדכון מהמקורות": מועד ה-ingest האחרון, אדום כשהנתונים ישנים,
// ופירוט התוצאה האחרונה לכל מקור בלחיצה.
import { useState } from "react";
import { DatabaseZap, AlertTriangle } from "lucide-react";
import type { IngestStatusDTO } from "@/lib/ingestStatus";
import { SOURCE_LABELS, type Source } from "@/lib/domain";
import { fmtDateTime } from "./changes";

const sourceProblem = (s: IngestStatusDTO["sources"][number]) =>
  s.errors > 0 || /כשל|נמשכו 0 רשומות/.test(s.message ?? "");

export function IngestStatusBadge({ status }: { status: IngestStatusDTO | null }) {
  const [open, setOpen] = useState(false);
  if (!status) return null;

  const problems = status.sources.filter(sourceProblem);
  const bad = status.stale || problems.length > 0;
  const tone = bad
    ? "border-red-400/40 bg-red-500/15 text-red-200"
    : "border-white/[0.12] bg-white/[0.08] text-white/70";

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
        className={`pressable inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs sm:py-1 tabular-nums backdrop-blur-sm hover:bg-white/15 ${tone}`}
        title="מועד המשיכה האחרונה מהמקורות — לחץ לפירוט"
      >
        {bad ? <AlertTriangle aria-hidden className="h-3 w-3" /> : <DatabaseZap aria-hidden className="h-3 w-3" />}
        <span className="hidden 2xl:inline">
          {status.stale ? "הנתונים לא עודכנו מאז " : "עדכון מהמקורות: "}
        </span>
        {status.lastIngestAt ? fmtDateTime(status.lastIngestAt) : "—"}
        {!status.stale && problems.length > 0 && ` · ${problems.length} תקלות`}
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

"use client";
// תג "עדכון מהמקורות": רק לפני כמה זמן נמשכו הנתונים לאחרונה (אדום כשהם ישנים).
import { useEffect, useState } from "react";
import type { IngestStatusDTO } from "@/lib/ingestStatus";
import { fmtDateTime } from "./changes";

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
  const now = useNow();
  if (!status) return null;

  const when = status.lastIngestAt
    ? now
      ? ago(status.lastIngestAt, now)
      : fmtDateTime(status.lastIngestAt)
    : "אין נתונים";
  const label = status.stale ? `לא עודכן מאז ${when.replace(/^לפני /, "")}` : `עודכן ${when}`;

  return (
    <span
      className={`inline-flex h-9 items-center px-2.5 text-[13px] tabular-nums ${
        status.stale ? "text-red-200" : "text-white/70"
      }`}
      title={
        status.lastIngestAt
          ? `משיכה אחרונה מהמקורות: ${fmtDateTime(status.lastIngestAt)}`
          : undefined
      }
    >
      {label}
    </span>
  );
}

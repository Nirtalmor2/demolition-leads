"use client";
// עמוד הבית במובייל: כרטיס hero (ברכה, מספר גדול, מצב העדכון ומונה "חדשים"), וטבעת ציון לכרטיסי הלידים.
import { useEffect, useRef, useState } from "react";
import { Sparkles, Flame, Layers, UserRound } from "lucide-react";
import type { IngestStatusDTO } from "@/lib/ingestStatus";
import type { LeadView } from "./FilterBar";
import { IngestStatusBadge } from "./IngestStatusBadge";
import { urgencyOf } from "@/lib/leadColors";

const VIEW_COPY: Record<LeadView, { label: string; Icon: typeof Flame }> = {
  hot: { label: "לידים חמים עכשיו", Icon: Flame },
  all: { label: "לידים בכל הארץ", Icon: Layers },
  mine: { label: "לידים שמוקצים לך", Icon: UserRound },
};

function greeting(h: number): string {
  if (h >= 5 && h < 12) return "בוקר טוב";
  if (h >= 12 && h < 17) return "צהריים טובים";
  if (h >= 17 && h < 22) return "ערב טוב";
  return "לילה טוב";
}

/** ספירה מהערך הקודם לחדש (ease-out). בלי אנימציה כשהמשתמש ביקש תנועה מופחתת. */
function useCountUp(value: number, duration = 900): number {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(0);
  useEffect(() => {
    const from = fromRef.current;
    fromRef.current = value;
    if (from === value) return;
    const d = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration;
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => {
      const p = d === 0 ? 1 : Math.min(1, (t - start) / d);
      const eased = 1 - Math.pow(1 - p, 4);
      setShown(Math.round(from + (value - from) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return shown;
}

export function MobileHero({
  userName,
  view,
  total,
  totalChanged,
  changedActive,
  onToggleChanged,
  ingest,
  loading,
}: {
  userName: string | null;
  view: LeadView;
  total: number;
  totalChanged: number;
  changedActive: boolean;
  onToggleChanged: () => void;
  ingest: IngestStatusDTO | null;
  loading: boolean;
}) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- שעה מקומית רק בצד הלקוח
    setNow(new Date());
  }, []);
  const shownTotal = useCountUp(total);
  const shownChanged = useCountUp(totalChanged);
  const { label, Icon } = VIEW_COPY[view];
  const firstName = userName?.trim().split(/\s+/)[0];

  return (
    <section
      aria-label="סיכום"
      className="hero-surface relative z-20 mb-4 rounded-[28px] p-5 animate-fade-in md:hidden"
    >
      {/* שכבות דקורטיביות */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[28px]">
        <div className="hero-grid absolute inset-0" />
        <div className="absolute -left-16 -top-20 h-56 w-56 rounded-full bg-white/[0.06]" />
        <div className="absolute -bottom-24 right-1/4 h-48 w-48 rounded-full bg-white/[0.04]" />
        <div className="hero-sheen absolute inset-y-0 w-1/3" />
        <HeroSkyline />
        <div className="hazard-tape absolute inset-x-0 bottom-0 h-1" />
      </div>

      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-white/60">
              {now ? greeting(now.getHours()) : "שלום"}
              {firstName ? `, ${firstName}` : ""}
            </p>
            <p className="mt-0.5 text-xs text-white/40 tabular-nums">
              {now?.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </div>
          <span className="glass-tile inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-white/85">
            <Icon className="h-3.5 w-3.5 text-urgency-high" aria-hidden />
            {view === "hot" ? "חם עכשיו" : view === "all" ? "הכל" : "שלי"}
          </span>
        </div>

        <div className="mt-5 flex items-end gap-3" aria-live="polite">
          <span
            className={`hero-number text-[64px] font-bold leading-[0.9] tracking-tight tabular-nums transition-opacity duration-200 ${
              loading ? "opacity-60" : ""
            }`}
          >
            {shownTotal.toLocaleString("he-IL")}
          </span>
          <span className="mb-1.5 text-sm font-medium leading-tight text-white/65">{label}</span>
        </div>

        <div className="mt-5 grid grid-cols-[1fr_auto] items-stretch gap-2">
          <div className="glass-tile flex min-w-0 items-center rounded-2xl ps-1 [&_button]:w-full [&_button]:justify-start [&>div]:w-full">
            {ingest ? (
              <IngestStatusBadge status={ingest} />
            ) : (
              <span className="px-3 py-2 text-[13px] text-white/45">בודק עדכונים…</span>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleChanged}
            aria-pressed={changedActive}
            className={`pressable flex cursor-pointer items-center gap-2 rounded-2xl px-3.5 text-sm transition-colors ${
              changedActive
                ? "bg-status-passed/30 text-white ring-1 ring-inset ring-status-passed/70"
                : "glass-tile text-white/80"
            }`}
          >
            <span className="relative grid h-7 w-7 place-items-center rounded-full bg-status-passed/20">
              <Sparkles className="h-4 w-4 text-status-passed" aria-hidden />
              {totalChanged > 0 && !changedActive && (
                <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-status-passed motion-safe:animate-pulse" />
              )}
            </span>
            <span className="flex flex-col items-start leading-tight">
              <b className="font-bold tabular-nums text-white">{shownChanged.toLocaleString("he-IL")}</b>
              <span className="text-[11px] text-white/55">{changedActive ? "מסונן ✓" : "חדשים"}</span>
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}

/** קו רקיע של בניינים בתחתית ה-hero — אחד מהם "נופל" (הסימן של המערכת). */
function HeroSkyline() {
  return (
    <svg
      viewBox="0 0 200 60"
      preserveAspectRatio="xMaxYMax meet"
      className="absolute bottom-1 left-0 h-24 w-auto opacity-[0.16]"
      fill="white"
    >
      <rect x="6" y="22" width="22" height="38" rx="2" />
      <rect x="32" y="10" width="18" height="50" rx="2" />
      <rect x="54" y="30" width="26" height="30" rx="2" />
      <rect x="84" y="16" width="16" height="44" rx="2" />
      <rect x="104" y="36" width="20" height="24" rx="2" />
      <rect x="130" y="44" width="22" height="16" rx="2" opacity="0.6" />
      <rect x="134" y="18" width="14" height="14" rx="2" fill="var(--urgency-medium)" opacity="0.9" transform="rotate(18 141 25)" />
      <rect x="156" y="28" width="18" height="32" rx="2" />
    </svg>
  );
}

/** טבעת ציון: הקשת מתמלאת לפי הדחיפות, בצבע הדחיפות. */
export function ScoreRing({ score, size = 46 }: { score: number; size?: number }) {
  const u = urgencyOf(score);
  const r = 18;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  return (
    <span
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      title={`${u.label} · ${score}`}
    >
      <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="22" cy="22" r={r} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="4" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={u.color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          style={{ filter: `drop-shadow(0 0 4px ${u.color})` }}
        />
      </svg>
      <span className="text-[13px] font-bold tabular-nums text-white">{score}</span>
      <span className="sr-only">{u.label}</span>
    </span>
  );
}

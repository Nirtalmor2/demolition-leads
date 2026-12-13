"use client";
// אייקון "איך מחושב ציון הדחיפות?" + פופאפ הסבר קצר. הכללים עצמם: src/lib/domain.ts (scoreFor).
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Gauge, X, FileCheck2, TriangleAlert, Building, Flame } from "lucide-react";
import { urgencyOf } from "@/lib/leadColors";

const SCALE = [
  { range: "85–100", sample: 90 },
  { range: "70–84", sample: 75 },
  { range: "55–69", sample: 60 },
  { range: "40–54", sample: 45 },
  { range: "0–39", sample: 10 },
];

function Pts({ n }: { n: number }) {
  const u = urgencyOf(n);
  return (
    <span
      className={`inline-flex min-w-[2.25rem] justify-center rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${u.badge}`}
    >
      {n}
    </span>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 py-1">
      <span className="text-white/75">{label}</span>
      {children}
    </li>
  );
}

function Card({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Gauge;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <h3 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-white">
        <Icon aria-hidden className="h-4 w-4 text-white/60" />
        {title}
      </h3>
      <ul className="text-sm">{children}</ul>
    </section>
  );
}

function ScoreGuideDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-sm animate-backdrop-in sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="score-guide-title"
        className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-2xl border border-white/10 bg-dashboard-card pb-safe shadow-xl animate-sheet-up sm:max-h-[85vh] sm:rounded-2xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 p-4">
          <div>
            <h2 id="score-guide-title" className="text-base font-semibold text-white">
              איך מחושב ציון הדחיפות?
            </h2>
            <p className="mt-0.5 text-sm text-white/55">
              ציון 0–100: כמה ההריסה קרובה וּודאית. ציון גבוה = להתקשר קודם.
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-white sm:h-8 sm:w-8"
            aria-label="סגור"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-3 overflow-y-auto overscroll-contain p-4">
          {/* סולם צבעים */}
          <div>
            <div className="flex h-2 overflow-hidden rounded-full" aria-hidden>
              {SCALE.map((s) => (
                <span key={s.range} className="flex-1" style={{ backgroundColor: urgencyOf(s.sample).color }} />
              ))}
            </div>
            <ul className="mt-2 grid grid-cols-5 gap-1 text-center">
              {SCALE.map((s) => {
                const u = urgencyOf(s.sample);
                return (
                  <li key={s.range} className="flex flex-col">
                    <span className="text-[11px] font-medium" style={{ color: u.color }}>
                      {u.label}
                    </span>
                    <span dir="ltr" className="text-[10px] tabular-nums text-white/40">{s.range}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <Card icon={FileCheck2} title="בקשה / היתר הריסה">
            <Row label="בקשה בתהליך">
              <Pts n={88} />
            </Row>
            <Row label="כבר יש היתר">
              <span dir="ltr" className="text-xs font-semibold text-emerald-300">+5</span>
            </Row>
            <Row label="בבנייה, גמר או בוטלה (מוסתר)">
              <Pts n={10} />
            </Row>
          </Card>

          <Card icon={TriangleAlert} title="מבנה מסוכן — לפי סוג הצו">
            <Row label="צו הריסה">
              <Pts n={95} />
            </Row>
            <Row label="צו 7 — פינוי / סגירה מיידית">
              <Pts n={85} />
            </Row>
            <Row label="צו 3 — בדיקת מהנדס">
              <Pts n={70} />
            </Row>
            <Row label="אטימה / קירות תומכים">
              <Pts n={55} />
            </Row>
          </Card>

          <Card icon={Building} title="בונוס לפי גודל הפרויקט">
            <Row label='ככל שיש יותר יחידות דיור'>
              <span dir="ltr" className="text-xs font-semibold text-emerald-300">+1 … +10</span>
            </Row>
          </Card>

          <p className="flex items-start gap-2 rounded-xl bg-urgency-critical/10 p-3 text-sm text-white/75">
            <Flame aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-urgency-critical" />
            <span>
              <b className="text-white">&quot;חם עכשיו&quot;</b> = ציון 85 ומעלה, או ליד שנוסף / השתנה
              ב-14 הימים האחרונים.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

export function ScoreGuideButton({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const sm = size === "sm";
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`pressable group relative flex ${sm ? "h-6 w-6" : "h-9 w-9"} cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-urgency-critical/90 via-urgency-high/90 to-urgency-medium/90 p-[1.5px] shadow-[0_0_12px_-2px_var(--urgency-high)] transition-shadow hover:shadow-[0_0_18px_-2px_var(--urgency-high)] ${className}`}
        aria-label="איך מחושב ציון הדחיפות?"
        title="איך מחושב ציון הדחיפות?"
      >
        <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--primary-color)]/90 text-white transition-colors group-hover:bg-[var(--primary-color)]/70">
          <Gauge aria-hidden className={sm ? "h-3 w-3" : "h-4 w-4"} />
        </span>
      </button>
      {/* portal: הכפתור יושב בתוך אלמנט עם transform/opacity, שהיה "כולא" את ה-fixed של הפופאפ */}
      {open && createPortal(<ScoreGuideDialog onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

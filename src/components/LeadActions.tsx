"use client";
// פעולות מהירות על ליד מתוך הרשימה: כפתור "לא רלוונטי", תפריט כפתור ימני, והודעת ביטול.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Ban, Check, ExternalLink, PanelLeftOpen, UserRoundPlus, Undo2 } from "lucide-react";
import type { LeadDTO } from "@/lib/types";
import { LEAD_STATUSES, STATUS_LABELS, type LeadStatus } from "@/lib/domain";
import { displayTitle } from "@/lib/domain";

/** כפתור "לא רלוונטי" לשורה / כרטיס. עוצר את הלחיצה כדי שלא תפתח את הליד. */
export function IrrelevantButton({
  onClick,
  className = "",
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      // בלוח הביצוע הכרטיס נגרר — לחיצה על הכפתור לא מתחילה גרירה
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      aria-label="סימון הליד כלא רלוונטי"
      title="לא רלוונטי"
      className={`pressable flex shrink-0 cursor-pointer items-center justify-center rounded-md text-white/40 transition-colors hover:bg-red-500/15 hover:text-red-300 focus-visible:bg-red-500/15 focus-visible:text-red-300 ${className}`}
    >
      <Ban aria-hidden className="h-4 w-4" />
    </button>
  );
}

export interface MenuState {
  lead: LeadDTO;
  x: number;
  y: number;
}

/** מיקום התפריט מאירוע contextmenu. ממקלדת (Shift+F10) אין קואורדינטות — נצמדים לאלמנט. */
export function menuPosition(e: React.MouseEvent): { x: number; y: number } {
  if (e.clientX === 0 && e.clientY === 0) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: r.right - 16, y: r.top + r.height / 2 };
  }
  return { x: e.clientX, y: e.clientY };
}

type Item =
  | { kind: "item"; label: string; Icon: typeof Ban; onSelect: () => void; danger?: boolean; checked?: boolean }
  | { kind: "sep" }
  | { kind: "heading"; label: string };

/** תפריט כפתור ימני על ליד. נפתח בנקודת הלחיצה, נסגר ב-Esc / לחיצה בחוץ / גלילה. */
export function LeadContextMenu({
  state,
  currentUser,
  onClose,
  onOpen,
  onStatus,
  onAssignMe,
  onIrrelevant,
}: {
  state: MenuState;
  currentUser: string | null;
  onClose: () => void;
  onOpen: (id: string) => void;
  onStatus: (id: string, status: LeadStatus) => void;
  onAssignMe: (id: string) => void;
  onIrrelevant: (id: string) => void;
}) {
  const { lead } = state;
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: state.x, top: state.y });

  const items: Item[] = [
    { kind: "item", label: "פתיחת פרטי הליד", Icon: PanelLeftOpen, onSelect: () => onOpen(lead.id) },
    ...(currentUser && lead.assignee !== currentUser
      ? [{ kind: "item" as const, label: "הקצה לי", Icon: UserRoundPlus, onSelect: () => onAssignMe(lead.id) }]
      : []),
    ...(lead.url
      ? [
          {
            kind: "item" as const,
            label: "פתיחת המקור",
            Icon: ExternalLink,
            onSelect: () => window.open(lead.url!, "_blank", "noopener,noreferrer"),
          },
        ]
      : []),
    { kind: "sep" },
    { kind: "heading", label: "סטטוס" },
    ...LEAD_STATUSES.filter((s) => s !== "IRRELEVANT").map((s) => ({
      kind: "item" as const,
      label: STATUS_LABELS[s],
      Icon: Check,
      checked: lead.status === s,
      onSelect: () => lead.status !== s && onStatus(lead.id, s),
    })),
    { kind: "sep" },
    ...(lead.status !== "IRRELEVANT"
      ? [
          {
            kind: "item" as const,
            label: "סימון כלא רלוונטי",
            Icon: Ban,
            danger: true,
            onSelect: () => onIrrelevant(lead.id),
          },
        ]
      : []),
  ];

  // הצמדה לגבולות המסך (RTL: התפריט נפתח שמאלה מנקודת הלחיצה)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const m = 8;
    let left = state.x - width;
    if (left < m) left = Math.min(state.x, window.innerWidth - width - m);
    let top = state.y;
    if (top + height > window.innerHeight - m) top = Math.max(m, window.innerHeight - height - m);
    setPos({ left, top });
    el.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [state.x, state.y]);

  useEffect(() => {
    const close = () => onClose();
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [onClose]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const all = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []);
    const i = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      all[(i + 1) % all.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      all[(i - 1 + all.length) % all.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      all[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      all[all.length - 1]?.focus();
    }
  };

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={`פעולות על הליד: ${displayTitle(lead.title)}`}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-[80] w-max min-w-[13rem] max-w-[min(18rem,calc(100vw-1rem))] rounded-xl border border-white/10 bg-[#1a1e2e]/95 p-1 text-sm shadow-[0_16px_40px_-8px_rgb(0_0_0/0.7)] backdrop-blur-md animate-menu-in"
    >
      <p className="truncate px-2.5 pb-1.5 pt-1 text-xs text-white/40" title={displayTitle(lead.title)}>
        {displayTitle(lead.title)}
      </p>
      {items.map((it, i) =>
        it.kind === "sep" ? (
          <div key={i} role="separator" className="my-1 h-px bg-white/[0.08]" />
        ) : it.kind === "heading" ? (
          <p key={i} className="px-2.5 pb-0.5 pt-1 text-[11px] font-medium text-white/35">
            {it.label}
          </p>
        ) : (
          <button
            key={i}
            type="button"
            role={it.checked !== undefined ? "menuitemradio" : "menuitem"}
            aria-checked={it.checked}
            onClick={() => {
              it.onSelect();
              onClose();
            }}
            className={`flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-right outline-none transition-colors ${
              it.danger
                ? "text-red-300 hover:bg-red-500/15 focus-visible:bg-red-500/15"
                : "text-white/85 hover:bg-white/[0.07] focus-visible:bg-white/[0.07]"
            }`}
          >
            <it.Icon
              aria-hidden
              className={`h-4 w-4 shrink-0 ${
                it.checked === false ? "invisible" : it.danger ? "" : "text-white/50"
              }`}
            />
            <span className="flex-1">{it.label}</span>
          </button>
        )
      )}
    </div>,
    document.body
  );
}

/** הודעת ביטול: מוצגת כמה שניות אחרי פעולה שמעלימה ליד מהרשימה. */
export function UndoToast({
  message,
  onUndo,
  onDone,
  ms = 6000,
}: {
  message: string;
  onUndo: () => void;
  onDone: () => void;
  ms?: number;
}) {
  useEffect(() => {
    const t = setTimeout(onDone, ms);
    return () => clearTimeout(t);
  }, [onDone, ms]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] left-4 right-4 z-[70] flex items-center gap-3 overflow-hidden rounded-xl border border-white/10 bg-[#1a1e2e]/95 py-2 pe-2 ps-4 text-sm text-white/90 shadow-[0_16px_40px_-8px_rgb(0_0_0/0.7)] backdrop-blur-md animate-fade-in sm:right-auto sm:min-w-[20rem] md:bottom-4"
    >
      <Ban aria-hidden className="h-4 w-4 shrink-0 text-white/45" />
      <span className="flex-1">{message}</span>
      <button
        type="button"
        onClick={onUndo}
        className="pressable inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 font-medium text-[var(--dashboard-accent)] hover:bg-white/[0.07]"
      >
        <Undo2 aria-hidden className="h-4 w-4" />
        ביטול
      </button>
      {/* פס זמן: כמה זמן נשאר לבטל */}
      <span
        aria-hidden
        className="toast-timer absolute inset-x-0 bottom-0 h-0.5 origin-right bg-[var(--dashboard-accent)]/60"
        style={{ animationDuration: `${ms}ms` }}
      />
    </div>
  );
}

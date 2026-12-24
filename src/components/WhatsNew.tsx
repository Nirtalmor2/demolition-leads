"use client";
// פופאפ "עלתה גרסה חדשה" — מוצג פעם אחת בכל דפדפן לכל גרסה.
// לגרסה הבאה: מעדכנים את RELEASE (id חדש = הפופאפ יקפוץ שוב לכולם).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Sparkles, X } from "lucide-react";

const RELEASE = {
  id: "2026-12-jerusalem",
  items: ["הוספת לידים של ירושלים"],
};

const SEEN_KEY = "niro.seenRelease";

const noopSubscribe = () => () => {};

function readUnseen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== RELEASE.id;
  } catch {
    return false; // אין localStorage — עדיף לא להציג מאשר להציק בכל טעינה
  }
}

function WhatsNewDialog({ onClose }: { onClose: () => void }) {
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 backdrop-blur-sm animate-backdrop-in sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="whats-new-title"
        className="flex max-h-[90dvh] w-full flex-col rounded-t-2xl border border-white/10 bg-dashboard-card pb-safe shadow-xl animate-sheet-up sm:max-w-xs sm:rounded-2xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 p-4">
          <h2 id="whats-new-title" className="flex items-center gap-2 text-base font-semibold text-white">
            <Sparkles aria-hidden className="h-4 w-4 text-white/70" />
            עלתה גרסה חדשה
          </h2>
          <button
            onClick={onClose}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-white sm:h-8 sm:w-8"
            aria-label="סגור"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-4 text-sm">
          <p className="mb-2 text-white/60">תכולה:</p>
          <ul className="list-disc space-y-1.5 ps-5 text-white/90">
            {RELEASE.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="p-4 pt-0">
          <button
            ref={okRef}
            onClick={onClose}
            className="pressable h-11 w-full cursor-pointer rounded-lg bg-[var(--primary-color)] px-4 text-sm font-medium text-white"
          >
            הבנתי
          </button>
        </div>
      </div>
    </div>
  );
}

export function WhatsNew() {
  const unseen = useSyncExternalStore(noopSubscribe, readUnseen, () => false);
  const [dismissed, setDismissed] = useState(false);

  if (!unseen || dismissed) return null;

  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, RELEASE.id);
    } catch {
      /* ignore */
    }
    setDismissed(true);
  };
  return createPortal(<WhatsNewDialog onClose={close} />, document.body);
}

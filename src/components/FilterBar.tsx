"use client";
import { useState } from "react";
import { Field, Select } from "./ui";
import { SearchIcon } from "./icons";
import {
  ACTIVE_SOURCES,
  LEAD_STATUSES,
  SOURCE_LABELS,
  STATUS_LABELS,
} from "@/lib/domain";

/** לשונית תצוגה: חם עכשיו (ברירת מחדל) / הכל / שלי */
export type LeadView = "hot" | "all" | "mine";

export interface Filters {
  view: LeadView;
  source: string;
  city: string;
  status: string;
  minScore: string;
  q: string;
  sort: string;
  dir: string;
  /** רק לידים חדשים או שהשתנו מאז הביקור הקודם */
  changed: boolean;
  /** מציג גם לידים שהוסתרו כלא רלוונטיים (נגמרו, תכנון ראשוני, הוסרו מהמקור) */
  showAll: boolean;
}

export const EMPTY_FILTERS: Filters = {
  view: "hot",
  source: "",
  city: "",
  status: "",
  minScore: "",
  q: "",
  // הכי שווה להתקשר קודם: דחיפות, ובתיקו — תאריך במקור חדש יותר (ראו buildLeadOrder)
  sort: "score",
  dir: "desc",
  changed: false,
  showAll: false,
};

export function FilterBar({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (next: Filters) => void;
}) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  // במובייל הסינון מקופל כברירת מחדל — הוא תופס מסך שלם
  const [open, setOpen] = useState(false);
  const activeCount = [filters.changed, filters.showAll, filters.source, filters.city, filters.status, filters.minScore, filters.q].filter(Boolean).length;

  return (
    <>
    <button
      type="button"
      onClick={() => setOpen((o) => !o)}
      aria-expanded={open}
      aria-controls="lead-filters"
      className="pressable mb-3 flex h-10 w-full items-center justify-between rounded-xl border border-white/10 bg-dashboard-card px-4 text-sm text-white/80 sm:hidden"
    >
      <span className="inline-flex items-center gap-2">
        <SearchIcon aria-hidden className="text-white/50" />
        סינון וחיפוש
        {activeCount > 0 && (
          <span className="rounded-full bg-[var(--dashboard-accent)]/25 px-2 py-0.5 text-xs tabular-nums text-white">
            {activeCount}
          </span>
        )}
      </span>
      <span aria-hidden className={`text-white/40 transition-transform duration-200 ${open ? "rotate-180" : ""}`}>⌄</span>
    </button>
    <search
      id="lead-filters"
      aria-label="סינון לידים"
      className={`mb-4 ${open ? "grid" : "hidden"} grid-cols-2 items-end gap-3 rounded-xl border border-white/10 bg-dashboard-card px-3 py-3 animate-fade-in sm:flex sm:flex-wrap sm:px-4`}
    >
      <div className="col-span-2 sm:col-span-1">
      <Field label="חיפוש חופשי">
        <div className="relative">
          <SearchIcon aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-white/40" />
          <input
            type="search"
            name="q"
            autoComplete="off"
            spellCheck={false}
            value={filters.q}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="כותרת, כתובת, גוש/חלקה…"
            className="h-9 w-full rounded-md sm:w-56 border border-white/10 bg-white/5 pr-8 pl-2 text-sm text-white outline-none transition-colors placeholder:text-white/30 focus:border-[var(--dashboard-accent)] focus:ring-2 focus:ring-[var(--dashboard-accent)]/20"
          />
        </div>
      </Field>
      </div>

      <Field label="מקור">
        <Select
          value={filters.source}
          onChange={(e) => set({ source: e.target.value })}
        >
          <option value="">הכל</option>
          {ACTIVE_SOURCES.map((s) => (
            <option key={s} value={s}>
              {SOURCE_LABELS[s]}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="עיר">
        <input
          name="city"
          autoComplete="off"
          value={filters.city}
          onChange={(e) => set({ city: e.target.value })}
          placeholder="למשל: חולון…"
          className="h-9 w-full rounded-md sm:w-36 border border-white/10 bg-white/5 px-2 text-sm text-white outline-none transition-colors placeholder:text-white/30 focus:border-[var(--dashboard-accent)] focus:ring-2 focus:ring-[var(--dashboard-accent)]/20"
        />
      </Field>

      <Field label="סטטוס">
        <Select
          value={filters.status}
          onChange={(e) => set({ status: e.target.value })}
        >
          <option value="">הכל</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="דחיפות מינ׳">
        <Select
          value={filters.minScore}
          onChange={(e) => set({ minScore: e.target.value })}
        >
          <option value="">הכל</option>
          <option value="85">דחוף מאוד (85+)</option>
          <option value="70">דחוף (70+)</option>
          <option value="55">בינוני (55+)</option>
          <option value="40">נמוך (40+)</option>
        </Select>
      </Field>

      <label className="col-span-2 flex h-9 cursor-pointer items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-sm text-white/80 transition-colors hover:bg-white/10 sm:col-span-1">
        <input
          type="checkbox"
          checked={filters.changed}
          onChange={(e) => set({ changed: e.target.checked })}
          className="h-4 w-4 cursor-pointer accent-[var(--dashboard-accent)]"
        />
        רק חדשים / שהשתנו
      </label>

      <label
        className="col-span-2 flex h-9 cursor-pointer items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-sm text-white/60 transition-colors hover:bg-white/10 sm:col-span-1"
        title="כולל היתרים שהבנייה בהם כבר התחילה/הסתיימה, פרויקטים בתכנון ראשוני, לידים שהוסרו מהמקור ולידים שסומנו 'אבד' / 'לא רלוונטי'"
      >
        <input
          type="checkbox"
          checked={filters.showAll}
          onChange={(e) => set({ showAll: e.target.checked })}
          className="h-4 w-4 cursor-pointer accent-[var(--dashboard-accent)]"
        />
        הצג גם לא רלוונטיים
      </label>

      {(filters.changed ||
        filters.showAll ||
        filters.source ||
        filters.city ||
        filters.status ||
        filters.minScore ||
        filters.q) && (
        <button
          onClick={() =>
            onChange({
              ...EMPTY_FILTERS,
              view: filters.view,
              sort: filters.sort,
              dir: filters.dir,
            })
          }
          className="pressable col-span-2 h-9 cursor-pointer rounded-md px-3 text-sm font-medium text-[var(--dashboard-accent)] hover:bg-white/5 sm:col-span-1"
        >
          נקה סינון
        </button>
      )}
    </search>
    </>
  );
}

const VIEW_TABS: { id: LeadView; label: string; hint: string }[] = [
  {
    id: "hot",
    label: "חם עכשיו",
    hint: "דחיפות 85+ (היתר הריסה פעיל, צו הריסה), וכל ליד שנוסף או השתנה ב-14 הימים האחרונים",
  },
  { id: "all", label: "הכל", hint: "כל הלידים מכל המקורות" },
  { id: "mine", label: "שלי", hint: "לידים שמוקצים לך" },
];

/** לשוניות התצוגה מעל שורת הסינון. */
export function ViewTabs({
  value,
  onChange,
}: {
  value: LeadView;
  onChange: (v: LeadView) => void;
}) {
  return (
    <div role="tablist" aria-label="תצוגת לידים" className="flex rounded-lg border border-white/10 bg-dashboard-card p-1">
      {VIEW_TABS.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          title={t.hint}
          onClick={() => onChange(t.id)}
          className={`pressable cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium sm:px-4 ${
            value === t.id
              ? "bg-[var(--dashboard-accent)]/25 text-white"
              : "text-white/50 hover:text-white"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

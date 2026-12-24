"use client";
import { useState } from "react";
import { Field, Select } from "./ui";
import { SearchIcon } from "./icons";
import { SlidersHorizontal } from "lucide-react";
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
};

export function FilterBar({
  filters,
  cities,
  onChange,
}: {
  filters: Filters;
  /** הערים שיש להן לידים בלשונית הפתוחה (מ-/api/meta) */
  cities: string[];
  onChange: (next: Filters) => void;
}) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  // במובייל הסינון מקופל כברירת מחדל — הוא תופס מסך שלם
  const [open, setOpen] = useState(false);
  const activeCount = [filters.changed, filters.source, filters.city, filters.status, filters.minScore, filters.q].filter(Boolean).length;

  return (
    <>
    <button
      type="button"
      onClick={() => setOpen((o) => !o)}
      aria-expanded={open}
      aria-controls="lead-filters"
      className="pressable mb-3 flex h-12 w-full items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] pe-1.5 ps-4 text-right text-sm text-white/55 sm:hidden"
    >
      <SearchIcon aria-hidden className="shrink-0 text-white/45" />
      <span className="flex-1 truncate">
        {filters.q ? <span className="text-white/90">{filters.q}</span> : "חיפוש כתובת, עיר, גוש/חלקה…"}
      </span>
      <span
        className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors ${
          open || activeCount > 0 ? "bg-[var(--dashboard-accent)]/30 text-white" : "bg-white/[0.06] text-white/60"
        }`}
      >
        <SlidersHorizontal aria-hidden className="h-4 w-4" />
        {activeCount > 0 && (
          <span className="absolute -left-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--dashboard-accent)] px-1 text-[10px] font-bold tabular-nums text-white">
            {activeCount}
          </span>
        )}
      </span>
      <span className="sr-only">סינון וחיפוש</span>
    </button>
    <search
      id="lead-filters"
      aria-label="סינון לידים"
      className={`mb-3 ${open ? "grid" : "hidden"} grid-cols-2 items-center gap-2 rounded-2xl border border-white/10 bg-dashboard-card p-3 sm:rounded-xl sm:py-2 animate-fade-in sm:flex sm:flex-wrap sm:px-3`}
    >
      <div className="col-span-2 sm:col-span-1">
      <Field hideLabel label="חיפוש חופשי">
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
            className="h-11 w-full rounded-md sm:h-9 sm:w-48 border border-white/10 bg-white/5 pr-8 pl-2 text-sm text-white outline-none transition-colors placeholder:text-white/30 focus:border-[var(--dashboard-accent)] focus:ring-2 focus:ring-[var(--dashboard-accent)]/20"
          />
        </div>
      </Field>
      </div>

      <Field hideLabel label="מקור">
        <Select
          value={filters.source}
          onChange={(e) => set({ source: e.target.value })}
        >
          <option value="">כל המקורות</option>
          {ACTIVE_SOURCES.map((s) => (
            <option key={s} value={s}>
              {SOURCE_LABELS[s]}
            </option>
          ))}
        </Select>
      </Field>

      <Field hideLabel label="עיר">
        <Select
          name="city"
          value={filters.city}
          onChange={(e) => set({ city: e.target.value })}
        >
          <option value="">כל הערים</option>
          {/* עיר שנבחרה ואין לה לידים בלשונית הנוכחית נשארת ברשימה, כדי שהסינון הפעיל יהיה גלוי */}
          {(filters.city && !cities.includes(filters.city) ? [...cities, filters.city] : cities).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>

      <Field hideLabel label="סטטוס">
        <Select
          value={filters.status}
          onChange={(e) => set({ status: e.target.value })}
        >
          <option value="">כל הסטטוסים</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
      </Field>

      <Field hideLabel label="דחיפות מינ׳">
        <Select
          value={filters.minScore}
          onChange={(e) => set({ minScore: e.target.value })}
        >
          <option value="">כל רמות הדחיפות</option>
          <option value="85">דחוף מאוד (85+)</option>
          <option value="70">דחוף (70+)</option>
          <option value="55">בינוני (55+)</option>
          <option value="40">נמוך (40+)</option>
        </Select>
      </Field>

      {(filters.changed ||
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
          className="pressable col-span-2 h-11 cursor-pointer sm:h-9 rounded-md px-3 text-sm font-medium text-[var(--dashboard-accent)] hover:bg-white/5 sm:col-span-1"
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
  const index = Math.max(0, VIEW_TABS.findIndex((t) => t.id === value));
  return (
    <div
      role="tablist"
      aria-label="תצוגת לידים"
      className="relative flex w-full rounded-2xl border border-white/[0.08] bg-white/[0.04] p-1 sm:w-auto sm:rounded-lg sm:border-white/10 sm:bg-dashboard-card"
    >
      {/* מובייל: מחוון שגולש מתחת ללשונית הפעילה (רוחב שווה לכל לשונית) */}
      <span
        aria-hidden
        className="segment-indicator pointer-events-none absolute inset-y-1 right-1 w-[calc((100%-0.5rem)/3)] rounded-xl sm:hidden"
        style={{ transform: `translateX(${-index * 100}%)` }}
      />
      {VIEW_TABS.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          title={t.hint}
          onClick={() => onChange(t.id)}
          className={`pressable relative flex-1 cursor-pointer rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors sm:flex-none sm:rounded-md sm:px-4 sm:py-1.5 sm:font-medium ${
            value === t.id
              ? "text-white sm:bg-[var(--dashboard-accent)]/25"
              : "text-white/50 hover:text-white"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

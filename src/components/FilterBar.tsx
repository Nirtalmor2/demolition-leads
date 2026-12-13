"use client";
import { Field, Select } from "./ui";
import { SearchIcon } from "./icons";
import {
  SOURCES,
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
  // חדשות קודם: מה שנוצר/השתנה לאחרונה למעלה
  sort: "lastChangedAt",
  dir: "desc",
  changed: false,
};

export function FilterBar({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (next: Filters) => void;
}) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-white/10 bg-dashboard-card px-4 py-3 mb-4 animate-fade-in">
      <Field label="חיפוש חופשי">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-white/40" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="כותרת, כתובת, גוש/חלקה…"
            className="h-9 w-56 rounded-md border border-white/10 bg-white/5 pr-8 pl-2 text-sm text-white outline-none transition-colors placeholder:text-white/30 focus:border-[var(--dashboard-accent)] focus:ring-2 focus:ring-[var(--dashboard-accent)]/20"
          />
        </div>
      </Field>

      <Field label="מקור">
        <Select
          value={filters.source}
          onChange={(e) => set({ source: e.target.value })}
        >
          <option value="">הכל</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {SOURCE_LABELS[s]}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="עיר">
        <input
          value={filters.city}
          onChange={(e) => set({ city: e.target.value })}
          placeholder="כל הערים"
          className="h-9 w-36 rounded-md border border-white/10 bg-white/5 px-2 text-sm text-white outline-none transition-colors placeholder:text-white/30 focus:border-[var(--dashboard-accent)] focus:ring-2 focus:ring-[var(--dashboard-accent)]/20"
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

      <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-sm text-white/80 transition-colors hover:bg-white/10">
        <input
          type="checkbox"
          checked={filters.changed}
          onChange={(e) => set({ changed: e.target.checked })}
          className="h-4 w-4 cursor-pointer accent-[var(--dashboard-accent)]"
        />
        רק חדשים / שהשתנו
      </label>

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
          className="h-9 cursor-pointer rounded-md px-3 text-sm font-medium text-[var(--dashboard-accent)] transition-colors hover:bg-white/5"
        >
          נקה סינון
        </button>
      )}
    </div>
  );
}

const VIEW_TABS: { id: LeadView; label: string; hint: string }[] = [
  {
    id: "hot",
    label: "חם עכשיו",
    hint: "בקשות הריסה, מבנים מסוכנים, וכל ליד שנוסף או השתנה ב-14 הימים האחרונים",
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
          className={`cursor-pointer rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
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

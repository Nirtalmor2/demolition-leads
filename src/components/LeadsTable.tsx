"use client";
import { memo, useLayoutEffect, useRef, useState } from "react";
import type { LeadDTO } from "@/lib/types";
import type { Filters } from "./FilterBar";
import { AssigneeBadge, ScoreBadge, SourceBadge, StageBadge, STATUS_LABELS } from "./ui";
import { ScoreGuideButton } from "./ScoreGuide";
import { SortIcon, PinIcon } from "./icons";
import { ChevronLeft, ChevronRight, FileSpreadsheet, MapPin, SearchX } from "lucide-react";
import { urgencyOf } from "@/lib/leadColors";
import { ScoreRing } from "./MobileHome";
import { ChangeBadges, RelatedSources } from "./changes";
import { IrrelevantButton, menuPosition, type MenuState } from "./LeadActions";
import { displayTitle } from "@/lib/domain";

const PAGE_SIZES = [25, 50, 100];

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("he-IL", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });

function SortHeader({
  label,
  field,
  filters,
  onSort,
  className = "",
  thRef,
}: {
  thRef?: React.Ref<HTMLTableCellElement>;
  label: string;
  field?: string;
  filters: Filters;
  onSort: (f: string) => void;
  className?: string;
}) {
  const active = Boolean(field && filters.sort === field);
  const th = `sticky top-0 z-10 whitespace-nowrap bg-dashboard-card px-3 py-2.5 text-right text-xs font-semibold text-white/55 shadow-[inset_0_-1px_0_rgb(255_255_255/0.1)] ${className}`;
  if (!field) return <th scope="col" className={th}>{label}</th>;
  return (
    <th
      ref={thRef}
      scope="col"
      className={th}
      aria-sort={active ? (filters.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={`inline-flex cursor-pointer items-center gap-1 rounded transition-colors hover:text-white ${
          active ? "text-white" : ""
        }`}
      >
        {label}
        <SortIcon
          width={12}
          height={12}
          aria-hidden
          className={active ? "text-[var(--dashboard-accent)]" : "text-white/30"}
        />
      </button>
    </th>
  );
}

/** כרטיס ליד למסכים צרים (במקום שורת טבלה רחבה). */
function LeadCard({
  lead: l,
  index,
  since,
  selected,
  onSelect,
  onMarkIrrelevant,
  onMenu,
}: {
  lead: LeadDTO;
  index: number;
  since: Date | null;
  selected: boolean;
  onSelect: (id: string) => void;
  onMarkIrrelevant: (id: string) => void;
  onMenu: (s: MenuState) => void;
}) {
  const u = urgencyOf(l.score);
  return (
    <li
      className="relative animate-card-in"
      // כניסה מדורגת — רק לכרטיסים הראשונים, כדי שהרשימה לא "תטפטף"
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      <button
        type="button"
        onClick={() => onSelect(l.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu({ lead: l, ...menuPosition(e) });
        }}
        aria-current={selected || undefined}
        className="lead-card pressable relative flex w-full flex-col gap-3 overflow-hidden rounded-[20px] py-4 pe-4 ps-5 text-right"
      >
        {/* פס דחיפות בקצה + זוהר עדין בפינה */}
        <span
          aria-hidden
          className="absolute inset-y-4 right-0 w-1 rounded-l-full"
          style={{ backgroundColor: u.color, boxShadow: `0 0 12px ${u.color}` }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -left-10 -top-10 h-28 w-28 rounded-full opacity-[0.13] blur-2xl"
          style={{ backgroundColor: u.color }}
        />

        <div className="relative flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-white">
              {displayTitle(l.title)}
            </span>
            <span className="mt-1.5 flex items-center gap-1 text-xs text-white/50">
              <MapPin aria-hidden className="h-3.5 w-3.5 shrink-0 text-white/35" />
              <span className="truncate">{l.city ?? "ללא עיר"}</span>
              {l.sourceDate && (
                <>
                  <span aria-hidden className="text-white/20">·</span>
                  <span className="shrink-0 tabular-nums">{fmtDate(l.sourceDate)}</span>
                </>
              )}
            </span>
          </div>
          <ScoreRing score={l.score} />
        </div>

        <div className="relative flex flex-wrap items-center gap-1.5 pe-10 text-xs">
          <SourceBadge source={l.source} />
          <StageBadge stage={l.stage} />
          <AssigneeBadge name={l.assignee} />
          <ChangeBadges lead={l} since={since} />
        </div>
      </button>
      {/* כפתור אח (לא בתוך כפתור הכרטיס) — בפינה השמאלית-תחתונה, בגודל אצבע */}
      {l.status !== "IRRELEVANT" && (
        <IrrelevantButton
          onClick={() => onMarkIrrelevant(l.id)}
          className="absolute bottom-1.5 left-1.5 h-11 w-11 rounded-full"
        />
      )}
    </li>
  );
}

function LeadsTableImpl({
  leads,
  filters,
  onChange,
  onSelect,
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
  since,
  selectedId = null,
  loading = false,
  onMarkIrrelevant,
  onRowMenu,
}: {
  leads: LeadDTO[];
  filters: Filters;
  onChange: (f: Filters) => void;
  onSelect: (id: string) => void;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (p: number) => void;
  onPageSizeChange: (sz: number) => void;
  since: Date | null;
  selectedId?: string | null;
  loading?: boolean;
  onMarkIrrelevant: (id: string) => void;
  onRowMenu: (s: MenuState) => void;
}) {
  // כפתור "איך מחושב הציון" בשורת הייצוא — ממוקם בדיוק מעל כותרת העמודה "דחיפות".
  const toolbarRef = useRef<HTMLDivElement>(null);
  const scoreThRef = useRef<HTMLTableCellElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [guideRight, setGuideRight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const bar = toolbarRef.current;
    const th = scoreThRef.current;
    const scroller = scrollRef.current;
    if (!bar || !th || !scroller) return;
    const place = () => {
      if (!th.offsetParent) return setGuideRight(null); // מובייל: הטבלה מוסתרת
      const label = (th.querySelector("button") ?? th).getBoundingClientRect();
      setGuideRight(bar.getBoundingClientRect().right - (label.left + label.right) / 2);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(bar);
    ro.observe(th);
    const table = th.closest("table");
    if (table) ro.observe(table);
    scroller.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      scroller.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [leads]); // רוחבי העמודות משתנים עם הנתונים

  // עמודות משניות: מוסתרות בטאבלט (md–lg), וגם כשכרטיס ליד פתוח לצד הטבלה (xl ומעלה)
  const secondary = `hidden lg:table-cell ${selectedId ? "xl:hidden" : ""}`;

  const onSort = (field: string) => {
    const dir =
      filters.sort === field && filters.dir === "desc" ? "asc" : "desc";
    onChange({ ...filters, sort: field, dir });
  };

  const from = total === 0 ? 0 : page * pageSize + 1;
  const to = Math.min((page + 1) * pageSize, total);

  const exportUrl = (() => {
    const sp = new URLSearchParams();
    if (since) sp.set("since", since.toISOString());
    if (filters.changed) sp.set("changed", "1");
    if (filters.view !== "all") sp.set("view", filters.view);
    if (filters.source) sp.set("source", filters.source);
    if (filters.city) sp.set("city", filters.city);
    if (filters.status) sp.set("status", filters.status);
    if (filters.minScore) sp.set("minScore", filters.minScore);
    if (filters.q) sp.set("q", filters.q);
    sp.set("sort", filters.sort);
    sp.set("dir", filters.dir);
    return `/api/leads/export?${sp.toString()}`;
  })();

  return (
    <div className={`flex h-full flex-col transition-opacity duration-150 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
      {/* Export toolbar */}
      <div ref={toolbarRef} className="relative mb-2.5 flex items-center justify-between px-1 md:mb-0 md:border-b md:border-white/10 md:px-4 md:py-2">
        <div className="flex items-center gap-2">
          <a
            href={exportUrl}
            download
            className="pressable flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/75 hover:bg-white/10 hover:text-white md:rounded-md md:py-1.5"
          >
            <FileSpreadsheet className="h-4 w-4 text-status-passed" aria-hidden />
            ייצוא לאקסל
          </a>
          <span className="text-xs tabular-nums text-white/40">
            {total.toLocaleString("he-IL")} רשומות
          </span>
        </div>
        {guideRight === null ? (
          <ScoreGuideButton size="sm" />
        ) : (
          <div className="absolute top-1/2 -translate-y-1/2 translate-x-1/2" style={{ right: guideRight }}>
            <ScoreGuideButton size="sm" />
          </div>
        )}
      </div>

      {/* מובייל: כרטיסים */}
      <ul className="flex flex-col gap-2.5 md:hidden">
        {leads.map((l, i) => (
          <LeadCard
            key={l.id}
            index={i}
            lead={l}
            since={since}
            selected={l.id === selectedId}
            onSelect={onSelect}
            onMarkIrrelevant={onMarkIrrelevant}
            onMenu={onRowMenu}
          />
        ))}
      </ul>

      {/* דסקטופ: טבלה עם כותרת דביקה (גלילה פנימית) */}
      <div ref={scrollRef} className="hidden max-h-[calc(100vh-15rem)] min-h-[20rem] flex-1 overflow-auto overscroll-contain md:block">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">רשימת לידים. Enter על שורה פותח את פרטי הליד.</caption>
          <thead>
            <tr>
              <SortHeader label="כותרת" filters={filters} onSort={onSort} />
              <SortHeader label="מקור" filters={filters} onSort={onSort} />
              <SortHeader
                label="עיר"
                field="city"
                filters={filters}
                onSort={onSort}
              />
              <SortHeader label="שלב" filters={filters} onSort={onSort} className={secondary} />
              <SortHeader
                label="דחיפות"
                thRef={scoreThRef}
                field="score"
                filters={filters}
                onSort={onSort}
              />
              <SortHeader label="יח״ד מתוכננות" filters={filters} onSort={onSort} className={secondary} />
              <SortHeader label="סטטוס" filters={filters} onSort={onSort} />
              <SortHeader
                label="תאריך במקור"
                field="sourceDate"
                filters={filters}
                onSort={onSort}
              />
              <SortHeader
                label="שינוי אחרון"
                field="lastChangedAt"
                filters={filters}
                onSort={onSort}
              />
              <SortHeader
                label="נצפה"
                field="lastViewedAt"
                filters={filters}
                onSort={onSort}
                className={secondary}
              />
              <SortHeader label="הערות" filters={filters} onSort={onSort} className={secondary} />
              <th scope="col" className="sticky left-0 top-0 z-20 w-10 bg-dashboard-card shadow-[inset_0_-1px_0_rgb(255_255_255/0.1)]">
                <span className="sr-only">פעולות</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr
                key={l.id}
                onClick={() => onSelect(l.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(l.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onRowMenu({ lead: l, ...menuPosition(e) });
                }}
                tabIndex={0}
                aria-selected={l.id === selectedId}
                className={`group cursor-pointer border-b border-white/5 outline-none transition-colors focus-visible:bg-white/[0.06] focus-visible:shadow-[inset_-3px_0_0_var(--dashboard-accent)] ${
                  l.id === selectedId
                    ? "bg-[var(--dashboard-accent)]/10 shadow-[inset_-3px_0_0_var(--dashboard-accent)]"
                    : "hover:bg-white/[0.04]"
                }`}
              >
                <td className="max-w-xs px-3 py-2 font-medium text-white">
                  <div className="flex items-center gap-1.5">
                    {l.lat != null && (
                      <PinIcon
                        width={13}
                        height={13}
                        className="shrink-0 text-white/30"
                        aria-label="יש מיקום על המפה"
                      />
                    )}
                    <span className="truncate" title={displayTitle(l.title)}>{displayTitle(l.title)}</span>
                    <ChangeBadges lead={l} since={since} />
                  </div>
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-col items-start gap-1">
                    <SourceBadge source={l.source} />
                    <RelatedSources related={l.related} />
                  </div>
                </td>
                <td className="max-w-[9rem] truncate whitespace-nowrap px-3 py-2 text-white/55" title={l.city ?? undefined}>
                  {l.city ?? "—"}
                </td>
                <td className={`px-3 py-2 ${secondary}`}>
                  <div className="flex flex-col items-start gap-0.5">
                    <StageBadge stage={l.stage} />
                    {l.sourceStatus && (
                      <span className="max-w-[11rem] truncate text-[11px] text-white/40" title={l.sourceStatus}>
                        {l.sourceStatus}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2">
                  <ScoreBadge score={l.score} />
                </td>
                <td className={`px-3 py-2 tabular-nums text-white/55 ${secondary}`}>
                  {l.units != null ? l.units.toLocaleString("he-IL") : "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-white/50">
                  <div className="flex flex-col items-start gap-1">
                    {STATUS_LABELS[l.status]}
                    <AssigneeBadge name={l.assignee} />
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums text-white/45">
                  {l.sourceDate ? (
                    <span title={l.sourceDateKind === "היתר" ? "תאריך ההיתר" : "תאריך הגשת הבקשה"}>
                      {fmtDate(l.sourceDate)}
                      <span className="mr-1 text-[10px] text-white/30">{l.sourceDateKind}</span>
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums text-white/45">
                  {l.lastChangedAt ? fmtDate(l.lastChangedAt) : ""}
                </td>
                <td className={`whitespace-nowrap px-3 py-2 tabular-nums text-white/45 ${secondary}`}>
                  {l.lastViewedAt ? fmtDate(l.lastViewedAt) : ""}
                </td>
                <td className={`px-3 py-2 text-center tabular-nums text-white/55 ${secondary}`}>
                  {l._count?.notes ? l._count.notes : "—"}
                </td>
                {/* עמודת פעולות דביקה לקצה השמאלי — נראית גם כשהטבלה נגללת לרוחב */}
                {/* צל פנימי במקום רקע שקוף — התא הדביק צריך רקע אטום, והגוון תואם לשורה */}
                <td
                  className={`sticky left-0 z-[1] w-10 bg-dashboard-card px-1 py-1 ${
                    l.id === selectedId
                      ? "shadow-[inset_0_0_0_999px_color-mix(in_srgb,var(--dashboard-accent)_10%,transparent)]"
                      : "group-hover:shadow-[inset_0_0_0_999px_rgb(255_255_255/0.04)]"
                  }`}
                >
                  {l.status !== "IRRELEVANT" && (
                    // מוצג במעבר עכבר / פוקוס על השורה; במסכי מגע — תמיד
                    <IrrelevantButton
                      onClick={() => onMarkIrrelevant(l.id)}
                      className="h-8 w-8 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 [@media(pointer:coarse)]:opacity-100"
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {leads.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-[20px] border border-dashed border-white/10 p-10 text-center md:rounded-none md:border-0">
          <SearchX className="h-8 w-8 text-white/25" aria-hidden />
          <p className="text-sm font-medium text-white/70">אין לידים שמתאימים לסינון</p>
          <p className="text-xs text-white/40">נסו לשנות את הסינון, או לעבור ללשונית &quot;הכל&quot;.</p>
        </div>
      )}

      {/* Pagination footer */}
      {total > 0 && (
        <nav aria-label="דפדוף" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-sm md:mt-0 md:rounded-none md:border-x-0 md:border-b-0 md:border-t-white/10 md:bg-transparent md:px-4">
          <div className="flex items-center gap-3 text-white/50">
            <span className="tabular-nums">
              {from.toLocaleString("he-IL")}–{to.toLocaleString("he-IL")} מתוך{" "}
              {total.toLocaleString("he-IL")}
            </span>
            <div className="flex items-center gap-1.5">
              <label htmlFor="page-size" className="text-xs">הצג:</label>
              <select
                id="page-size"
                value={pageSize}
                onChange={(e) => onPageSizeChange(Number(e.target.value))}
                className="h-9 cursor-pointer rounded border border-white/10 bg-white/5 px-1.5 text-xs text-white sm:h-7"
              >
                {PAGE_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page === 0}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded border border-white/10 text-white/50 transition-colors sm:h-8 sm:w-8 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
              aria-label="העמוד הקודם"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* מובייל: במקום מספרי עמודים — "עמוד x / y" */}
            <span className="px-2 text-xs tabular-nums text-white/55 sm:hidden" aria-live="polite">
              עמוד {page + 1} / {totalPages}
            </span>

            {Array.from({ length: totalPages }, (_, i) => {
              if (
                totalPages <= 7 ||
                i === 0 ||
                i === totalPages - 1 ||
                Math.abs(i - page) <= 1
              ) {
                return (
                  <button
                    key={i}
                    onClick={() => onPageChange(i)}
                    aria-label={`עמוד ${i + 1}`}
                    aria-current={i === page ? "page" : undefined}
                    className={`pressable hidden h-8 w-8 tabular-nums sm:flex cursor-pointer items-center justify-center rounded text-xs transition-colors ${
                      i === page
                        ? "bg-[var(--dashboard-accent)] text-white"
                        : "text-white/50 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              }
              if (
                i === 1 ||
                i === totalPages - 2
              ) {
                return (
                  <span
                    key={i}
                    className="hidden h-8 w-8 items-center justify-center text-xs text-white/30 sm:flex"
                  >
                    …
                  </span>
                );
              }
              return null;
            })}

            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages - 1}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded border border-white/10 text-white/50 transition-colors sm:h-8 sm:w-8 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
              aria-label="העמוד הבא"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

/** memo: לא מרנדר מחדש כשרק חלקים אחרים באפליקציה משתנים (כותרת, תג סטטוס וכו'). */
export const LeadsTable = memo(LeadsTableImpl);

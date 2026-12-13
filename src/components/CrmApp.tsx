"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LeadDTO } from "@/lib/types";
import type { LeadStatus } from "@/lib/domain";
import { FilterBar, EMPTY_FILTERS, ViewTabs, type Filters } from "./FilterBar";
import { LeadsTable } from "./LeadsTable";
import { KanbanBoard } from "./KanbanBoard";
import { LeadDrawer } from "./LeadDrawer";
import { RefreshIcon } from "./icons";
import { useVisitSince, fmtDateTime } from "./changes";
import { IngestStatusBadge } from "./IngestStatusBadge";
import { UserMenu } from "./UserMenu";
import { ScoreGuideButton } from "./ScoreGuide";
import type { IngestStatusDTO } from "@/lib/ingestStatus";
import {
  Building2,
  AlertTriangle,
  ChevronRight,
  Clock,
  Table,
  ClipboardList,
  Sparkles,
} from "lucide-react";

import type { ComponentType } from "react";

type View = "table" | "kanban";

type ViewIcon = ComponentType<{ className?: string; width?: number; height?: number }>;

const VIEWS: { id: View; label: string; Icon: ViewIcon }[] = [
  { id: "table", label: "טבלה", Icon: Table as ViewIcon },
  { id: "kanban", label: "לוח ביצוע", Icon: ClipboardList as ViewIcon },
];

function buildQuery(
  f: Filters,
  take: number,
  skip: number,
  since: Date | null
): string {
  const sp = new URLSearchParams();
  if (since) sp.set("since", since.toISOString());
  if (f.changed) sp.set("changed", "1");
  if (f.view !== "all") sp.set("view", f.view);
  if (f.showAll) sp.set("all", "1");
  if (f.source) sp.set("source", f.source);
  if (f.city) sp.set("city", f.city);
  if (f.status) sp.set("status", f.status);
  if (f.minScore) sp.set("minScore", f.minScore);
  if (f.q) sp.set("q", f.q);
  sp.set("sort", f.sort);
  sp.set("dir", f.dir);
  sp.set("take", String(take));
  sp.set("skip", String(skip));
  return sp.toString();
}

export function CrmApp() {
  const [view, setView] = useState<View>("table");
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [leads, setLeads] = useState<LeadDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalUrgent, setTotalUrgent] = useState(0);
  const [totalChanged, setTotalChanged] = useState(0);
  const [ingest, setIngest] = useState<IngestStatusDTO | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [knownUsers, setKnownUsers] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const since = useVisitSince();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // קישור ישיר לליד: /?lead=<id> פותח את המגירה (מהמייל היומי / שיתוף בין משתמשים).
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("lead");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- קריאה חד-פעמית מה-URL
    if (id) setSelectedId(id);
  }, []);

  // מצב ה-ingest — פעם אחת בפתיחה (לא בכל דפדוף).
  useEffect(() => {
    fetch("/api/meta", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ingest) setIngest(d.ingest);
        if (d?.user) setUserName(d.user);
        if (Array.isArray(d?.users)) setKnownUsers(d.users);
      })
      .catch(() => {});
  }, []);

  const abortRef = useRef<AbortController | null>(null);

  const fetchLeads = useCallback(
    async (f: Filters, pg: number, sz: number) => {
      // ביטול בקשה קודמת — כדי שתשובה ישנה לא תדרוס סינון חדש.
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch(
          `/api/leads?${buildQuery(f, sz, pg * sz, since)}`,
          { cache: "no-store", signal: ctrl.signal }
        );
        if (res.status === 401) {
          window.location.assign("/login");
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.warning === "database-unavailable") {
          setLoadError("מסד הנתונים לא זמין כרגע. נסו לרענן בעוד רגע.");
        }
        setLeads(data.leads ?? []);
        setTotal(data.total ?? 0);
        setTotalUrgent(data.totalUrgent ?? 0);
        setTotalChanged(data.totalChanged ?? 0);
        setLoading(false);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setLoadError("טעינת הלידים נכשלה. בדקו את החיבור ונסו שוב.");
        setLoading(false);
      }
    },
    [since]
  );

  const reload = useCallback(
    () => fetchLeads(filters, page, pageSize),
    [fetchLeads, filters, page, pageSize]
  );

  useEffect(() => {
    if (!since) return; // ממתינים לחישוב "מאז הביקור הקודם" (צד לקוח)
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(reload, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [reload, since]);

  const stats = useMemo(() => ({
    total,
    urgent: totalUrgent,
  }), [total, totalUrgent]);

  const onStatusChange = useCallback(async (id: string, status: LeadStatus) => {
    let previous: LeadStatus | undefined;
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        previous = l.status;
        return { ...l, status };
      })
    );
    try {
      const r = await fetch(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    } catch {
      // החזרה למצב הקודם + הודעה
      if (previous) {
        const back = previous;
        setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: back } : l)));
      }
      setToast("שמירת הסטטוס נכשלה — השינוי בוטל.");
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleFilterChange = useCallback((next: Filters) => {
    setFilters(next);
    setPage(0);
  }, []);

  const handlePageSizeChange = useCallback((sz: number) => {
    setPageSize(sz);
    setPage(0);
  }, []);

  const closeDrawer = useCallback(() => setSelectedId(null), []);


  return (
    <div className="min-h-screen bg-dashboard-bg">
      {/* Sidebar */}
      <aside
        className={`fixed right-0 top-0 bottom-0 z-50 hidden transition-[width] duration-300 ease-[var(--ease-out-strong)] md:block ${
          sidebarOpen ? "w-64" : "w-16"
        }`}
      >
        <div className="relative w-full h-full overflow-hidden rounded-l-2xl bg-gradient-to-b from-[var(--sidebar-from)] to-[var(--sidebar-to)] border-l border-white/10 shadow-xl">
          <div className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 bg-white/[0.04] rounded-full" />
          <div className="pointer-events-none absolute bottom-20 -right-6 w-20 h-20 bg-white/[0.03] rounded-full" />

          {/* Logo */}
          <div className="flex justify-center px-4 pt-6 pb-4">
            {sidebarOpen ? (
              <img
                src="/greenmix.avif"
                alt="Greenmix"
                width={112}
                height={56}
                className="h-14 w-auto"
              />
            ) : (
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/10 backdrop-blur-sm border border-white/10">
                <Building2 className="w-5 h-5 text-white" aria-hidden />
              </div>
            )}
          </div>

          {/* Nav */}
          <nav className="flex flex-col gap-1 px-3 mt-2" aria-label="ניווט ראשי">
            {VIEWS.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setView(id)}
                aria-current={view === id ? "page" : undefined}
                aria-label={sidebarOpen ? undefined : label}
                title={sidebarOpen ? undefined : label}
                className={`pressable flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                  view === id
                    ? "bg-white/20 text-white"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon width={18} height={18} aria-hidden />
                {sidebarOpen && (
                  <>
                    <span className="flex-1 text-right">{label}</span>
                    {view === id && <ChevronRight className="w-4 h-4" />}
                  </>
                )}
              </button>
            ))}
          </nav>

          {/* Footer */}
          {sidebarOpen && (
            <div className="absolute bottom-0 left-0 right-0 flex flex-col items-center gap-1.5 border-t border-white/10 px-4 py-3">
              <img
                src="/niro-logo.png"
                alt="Niro"
                width={480}
                height={202}
                loading="lazy"
                className="h-9 w-auto"
              />
              <p className="text-[10px] text-white/30">
                כל הזכויות שמורות © {new Date().getFullYear()}
              </p>
            </div>
          )}
        </div>

        {/* Collapse toggle */}
        <button
          onClick={() => setSidebarOpen((p) => !p)}
          className="absolute -left-3 top-1/2 -translate-y-1/2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-white/10 border border-white/20 text-white/60 hover:text-white hover:bg-white/20 transition-colors"
          aria-label={sidebarOpen ? "כווץ סרגל" : "הרחב סרגל"}
        >
          <ChevronRight
            className={`w-3.5 h-3.5 transition-transform duration-300 ${
              sidebarOpen ? "rotate-180" : ""
            }`}
          />
        </button>
      </aside>

      {/* Main */}
      <main
        id="main"
        className={`min-h-screen transition-[margin] duration-300 ease-[var(--ease-out-strong)] ${
          sidebarOpen ? "md:mr-64" : "md:mr-16"
        }`}
      >
        <div className="p-3 sm:p-6">
          {/* Gradient Header */}
          <header className="relative mb-4 overflow-hidden rounded-2xl p-4 animate-fade-in sm:mb-6 sm:p-6">
            <div className="absolute inset-0 bg-gradient-to-l from-[var(--primary-color)] via-[var(--secondary-color)] to-[var(--primary-color)]" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
            <div aria-hidden className="pointer-events-none absolute top-0 right-0 w-72 h-72 bg-white/[0.06] rounded-full -translate-x-1/3 -translate-y-1/2" />
            <div aria-hidden className="pointer-events-none absolute bottom-0 left-1/3 w-48 h-48 bg-white/[0.05] rounded-full translate-y-1/2" />
            <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <div className="min-w-0">
                <h1 className="text-xl font-bold tracking-tight text-white text-balance sm:text-2xl">
                  לידים להריסות
                </h1>
                <p className="mt-0.5 text-sm text-white/60">כל הארץ · ממקורות פתוחים</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <IngestStatusBadge status={ingest} />
                <span className="hidden lg:inline-flex">
                  <HeaderClock />
                </span>
                {view !== "table" && <ScoreGuideButton />}
                <UserMenu name={userName} />
                <button
                  onClick={reload}
                  className="pressable flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-white/20 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
                  aria-label="רענון הרשימה"
                  title="רענון הרשימה"
                >
                  <RefreshIcon aria-hidden className={loading ? "animate-spin" : ""} />
                </button>
              </div>
            </div>
          </header>

          {/* Stats cards row — כל כרטיס הוא גם קיצור לסינון */}
          <div className="mb-4 grid grid-cols-3 gap-2 animate-fade-in sm:mb-6 sm:gap-4">
            <StatsCard
              icon={<Building2 className="h-5 w-5" aria-hidden />}
              title="לידים בתצוגה"
              value={stats.total}
              color="blue"
            />
            <StatsCard
              icon={<AlertTriangle className="h-5 w-5" aria-hidden />}
              title="דחופים מאוד"
              value={stats.urgent}
              color="red"
              active={filters.minScore === "85"}
              onClick={() =>
                handleFilterChange({ ...filters, minScore: filters.minScore === "85" ? "" : "85" })
              }
              hint="הצג רק לידים בדחיפות 85 ומעלה"
            />
            <StatsCard
              icon={<Sparkles className="h-5 w-5" aria-hidden />}
              title={filters.changed ? "חדשים / השתנו · מסונן" : "חדשים מאז הביקור"}
              value={totalChanged}
              color="green"
              active={filters.changed}
              onClick={() => handleFilterChange({ ...filters, changed: !filters.changed })}
              hint={
                since
                  ? `חדשים או שהשתנו מאז ${fmtDateTime(since.toISOString())}`
                  : "חדשים או שהשתנו מאז הביקור הקודם"
              }
            />
          </div>

          {/* View toggle */}
          <div className="mb-4 flex flex-wrap items-center gap-3 animate-fade-in">
            <ViewTabs
              value={filters.view}
              onChange={(v) => handleFilterChange({ ...filters, view: v })}
            />
            <div className="flex rounded-lg border border-white/10 bg-dashboard-card p-1 md:hidden">
              {VIEWS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => setView(id)}
                  className={`pressable flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${
                    view === id
                      ? "bg-white/10 text-white"
                      : "text-white/50 hover:text-white"
                  }`}
                  aria-pressed={view === id}
                >
                  <Icon width={15} height={15} aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <FilterBar filters={filters} onChange={handleFilterChange} />

          {/* Content area */}
          <div className="mt-4 flex overflow-hidden rounded-xl border border-white/10 bg-dashboard-card animate-fade-in">
            {selectedId && (
              <LeadDrawer
                key={selectedId}
                leadId={selectedId}
                onClose={closeDrawer}
                onChanged={reload}
                onSelect={setSelectedId}
                since={since}
                currentUser={userName}
                knownUsers={knownUsers}
              />
            )}

            <div className="relative min-w-0 flex-1 overflow-hidden">
              {loadError && !loading ? (
                <div role="alert" className="flex flex-col items-center gap-3 p-10 text-center">
                  <AlertTriangle className="h-8 w-8 text-status-failed" aria-hidden />
                  <p className="text-sm text-red-200">{loadError}</p>
                  <button
                    onClick={reload}
                    className="pressable cursor-pointer rounded-md bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/20"
                  >
                    נסו שוב
                  </button>
                </div>
              ) : loading && leads.length === 0 ? (
                <TableSkeleton />
              ) : view === "table" ? (
                <LeadsTable
                  leads={leads}
                  filters={filters}
                  onChange={handleFilterChange}
                  onSelect={setSelectedId}
                  page={page}
                  pageSize={pageSize}
                  total={total}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  onPageSizeChange={handlePageSizeChange}
                  since={since}
                  selectedId={selectedId}
                  loading={loading}
                />
              ) : (
                <KanbanBoard
                  leads={leads}
                  onSelect={setSelectedId}
                  onStatusChange={onStatusChange}
                  since={since}
                />
              )}
            </div>
          </div>
        </div>
      </main>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 z-[70] rounded-lg border border-red-400/40 bg-red-950/90 px-4 py-3 text-sm text-red-100 shadow-xl backdrop-blur-sm animate-fade-in sm:right-auto sm:max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

/** שעון בכותרת — מתעדכן כל 30 שניות ומרנדר רק את עצמו. */
function HeaderClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, []);
  if (!now) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.08] px-3 py-1 text-xs tabular-nums text-white/70 backdrop-blur-sm">
      <Clock className="h-3 w-3" aria-hidden />
      {now.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })} ·{" "}
      {now.toLocaleDateString("he-IL", { day: "2-digit", month: "2-digit", year: "numeric" })}
    </span>
  );
}

const STATS_TONE = {
  blue: { card: "from-status-info/15 to-status-info/5 border-status-info/25", icon: "text-status-info", ring: "ring-status-info/60" },
  red: { card: "from-status-failed/15 to-status-failed/5 border-status-failed/25", icon: "text-status-failed", ring: "ring-status-failed/60" },
  green: { card: "from-status-passed/15 to-status-passed/5 border-status-passed/25", icon: "text-status-passed", ring: "ring-status-passed/60" },
} as const;

function StatsCard({
  icon,
  title,
  value,
  color,
  active = false,
  onClick,
  hint,
}: {
  icon: React.ReactNode;
  title: string;
  value: number;
  color: keyof typeof STATS_TONE;
  active?: boolean;
  onClick?: () => void;
  hint?: string;
}) {
  const t = STATS_TONE[color];
  const body = (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="truncate text-xs text-white/60 sm:text-sm">{title}</p>
        <p className="mt-1 text-xl font-bold tabular-nums text-white sm:text-2xl">
          {value.toLocaleString("he-IL")}
        </p>
      </div>
      <div className={`hidden shrink-0 sm:block ${t.icon}`}>{icon}</div>
    </div>
  );
  const cls = `rounded-xl border bg-gradient-to-br p-3 text-right sm:p-4 ${t.card} ${
    active ? `ring-2 ${t.ring}` : ""
  }`;
  if (!onClick) return <div className={cls}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={hint}
      className={`${cls} card-hover pressable cursor-pointer`}
    >
      {body}
    </button>
  );
}

/** שלד טעינה בצורת הטבלה — במקום ספינר, כדי שהמסך לא "יקפוץ". */
function TableSkeleton() {
  return (
    <div role="status" aria-label="טוען לידים…" className="flex flex-col gap-3 p-4">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="skeleton h-4 flex-[3]" />
          <div className="skeleton h-4 flex-1" />
          <div className="skeleton hidden h-4 flex-1 sm:block" />
          <div className="skeleton h-4 w-10" />
        </div>
      ))}
    </div>
  );
}

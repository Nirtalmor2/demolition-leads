"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LeadDTO } from "@/lib/types";
import type { LeadStatus } from "@/lib/domain";
import { FilterBar, EMPTY_FILTERS, type Filters } from "./FilterBar";
import { LeadsTable } from "./LeadsTable";
import { KanbanBoard } from "./KanbanBoard";
import { LeadDrawer } from "./LeadDrawer";
import { Spinner } from "./ui";
import { RefreshIcon } from "./icons";
import { useVisitSince, fmtDateTime } from "./changes";
import { IngestStatusBadge } from "./IngestStatusBadge";
import { UserMenu } from "./UserMenu";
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
  const [now, setNow] = useState(new Date());
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalUrgent, setTotalUrgent] = useState(0);
  const [totalChanged, setTotalChanged] = useState(0);
  const [ingest, setIngest] = useState<IngestStatusDTO | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const since = useVisitSince();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // מצב ה-ingest — פעם אחת בפתיחה (לא בכל דפדוף).
  useEffect(() => {
    fetch("/api/meta", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ingest) setIngest(d.ingest);
        if (d?.user) setUserName(d.user);
      })
      .catch(() => {});
  }, []);

  const fetchLeads = useCallback(
    async (f: Filters, pg: number, sz: number) => {
      setLoading(true);
      const res = await fetch(
        `/api/leads?${buildQuery(f, sz, pg * sz, since)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      setLeads(data.leads ?? []);
      setTotal(data.total ?? 0);
      setTotalUrgent(data.totalUrgent ?? 0);
      setTotalChanged(data.totalChanged ?? 0);
      setLoading(false);
    },
    [since]
  );

  useEffect(() => {
    if (!since) return; // ממתינים לחישוב "מאז הביקור הקודם" (צד לקוח)
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(
      () => fetchLeads(filters, page, pageSize),
      300
    );
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [filters, page, pageSize, fetchLeads, since]);

  const stats = useMemo(() => ({
    total,
    urgent: totalUrgent,
  }), [total, totalUrgent]);

  const onStatusChange = async (id: string, status: LeadStatus) => {
    setLeads((prev) =>
      prev.map((l) => (l.id === id ? { ...l, status } : l))
    );
    await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleFilterChange = (next: Filters) => {
    setFilters(next);
    setPage(0);
  };

  const clock = now.toLocaleTimeString("he-IL", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const today = now.toLocaleDateString("he-IL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-dashboard-bg">
      {/* Sidebar */}
      <aside
        className={`fixed right-0 top-0 bottom-0 z-50 transition-all duration-300 ${
          sidebarOpen ? "w-64" : "w-16"
        }`}
      >
        <div className="relative w-full h-full overflow-hidden rounded-l-2xl bg-gradient-to-b from-[var(--primary-color)] to-[#0f1a30] border-l border-white/10 shadow-xl">
          <div className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 bg-white/[0.04] rounded-full" />
          <div className="pointer-events-none absolute bottom-20 -right-6 w-20 h-20 bg-white/[0.03] rounded-full" />

          {/* Logo */}
          <div className="flex justify-center px-4 pt-6 pb-4">
            {sidebarOpen ? (
              <img
                src="/greenmix.avif"
                alt="Niro"
                className="h-14 w-auto"
              />
            ) : (
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/10 backdrop-blur-sm border border-white/10">
                <Building2 className="w-5 h-5 text-white" />
              </div>
            )}
          </div>

          {/* Nav */}
          <nav className="flex flex-col gap-1 px-3 mt-2" aria-label="ניווט ראשי">
            {VIEWS.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setView(id)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  view === id
                    ? "bg-white/20 text-white"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon width={18} height={18} />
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
                src="/NiroLogo.png"
                alt="Niro"
                className="h-8 w-auto"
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
        className={`min-h-screen transition-all duration-300 ${
          sidebarOpen ? "mr-64" : "mr-16"
        }`}
      >
        <div className="p-6">
          {/* Gradient Header */}
          <header className="relative overflow-hidden rounded-2xl p-6 mb-6 animate-fade-in">
            <div className="absolute inset-0 bg-gradient-to-l from-[var(--primary-color)] via-[var(--secondary-color)] to-[var(--primary-color)]" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
            <div className="pointer-events-none absolute top-0 right-0 w-72 h-72 bg-white/[0.06] rounded-full -translate-x-1/3 -translate-y-1/2" />
            <div className="pointer-events-none absolute bottom-0 left-1/3 w-48 h-48 bg-white/[0.05] rounded-full translate-y-1/2" />
            <div className="relative flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-white tracking-tight">
                  לידים להריסות
                </h1>
                <p className="text-white/60 text-sm mt-1">
                  כל הארץ · ממקורות פתוחים
                </p>
              </div>
              <div className="flex items-center gap-4">
                {/* KPIs */}
                <div className="hidden items-center gap-6 sm:flex">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-white">
                      {stats.total.toLocaleString("he-IL")}
                    </div>
                    <div className="text-xs text-white/60">לידים</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-red-400">
                      {stats.urgent.toLocaleString("he-IL")}
                    </div>
                    <div className="text-xs text-white/60">דחופים</div>
                  </div>
                </div>

                {/* Last ingest badge */}
                <IngestStatusBadge status={ingest} />

                {/* Glass clock badge */}
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] border border-white/[0.12] px-3 py-1 text-xs text-white/70 font-mono backdrop-blur-sm">
                  <Clock className="w-3 h-3" />
                  {clock} · {today}
                </span>

                <UserMenu name={userName} />

                {/* Refresh button */}
                <button
                  onClick={() => fetchLeads(filters, page, pageSize)}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-white/20 bg-white/5 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                  aria-label="רענון"
                  title="רענון"
                >
                  <RefreshIcon />
                </button>
              </div>
            </div>
          </header>

          {/* Stats cards row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6 animate-fade-in">
            <StatsCard
              icon={<Building2 className="w-5 h-5" />}
              title="סה״כ לידים"
              value={stats.total}
              color="blue"
            />
            <StatsCard
              icon={<AlertTriangle className="w-5 h-5" />}
              title="דחופים"
              value={stats.urgent}
              color="red"
            />
            <button
              type="button"
              onClick={() =>
                handleFilterChange({ ...filters, changed: !filters.changed })
              }
              className="cursor-pointer text-right"
              aria-pressed={filters.changed}
              title={
                since
                  ? `חדשים או שהשתנו מאז ${fmtDateTime(since.toISOString())}`
                  : undefined
              }
            >
              <StatsCard
                icon={<Sparkles className="w-5 h-5" />}
                title={
                  filters.changed
                    ? "חדשים / השתנו · מוצגים (לחץ לביטול)"
                    : "חדשים / השתנו מאז הביקור הקודם"
                }
                value={totalChanged}
                color="green"
                active={filters.changed}
              />
            </button>
          </div>

          {/* View toggle */}
          <div className="mb-4 flex items-center gap-3 animate-fade-in">
            <div className="flex rounded-lg border border-white/10 bg-dashboard-card p-1">
              {VIEWS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => setView(id)}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                    view === id
                      ? "bg-white/10 text-white"
                      : "text-white/50 hover:text-white"
                  }`}
                  aria-pressed={view === id}
                >
                  <Icon width={15} height={15} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <FilterBar filters={filters} onChange={handleFilterChange} />

          {/* Content area */}
          <div className="flex rounded-xl border border-white/10 bg-dashboard-card overflow-hidden mt-4 animate-fade-in">
            {selectedId && (
              <LeadDrawer
                leadId={selectedId}
                onClose={() => setSelectedId(null)}
                onChanged={() => fetchLeads(filters, page, pageSize)}
                onSelect={setSelectedId}
                since={since}
              />
            )}

            <div className="relative min-w-0 flex-1 overflow-hidden">
              {loading ? (
                <Spinner />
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
                  onPageSizeChange={(sz) => {
                    setPageSize(sz);
                    setPage(0);
                  }}
                  since={since}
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
    </div>
  );
}

function StatsCard({
  icon,
  title,
  value,
  color,
  active = false,
}: {
  icon: React.ReactNode;
  title: string;
  value: number;
  color: "blue" | "red" | "green" | "purple" | "orange" | "yellow";
  active?: boolean;
}) {
  const colorMap = {
    blue: "from-blue-500/20 to-blue-600/20 border-blue-500/30 text-blue-400",
    red: "from-red-500/20 to-red-600/20 border-red-500/30 text-red-400",
    green:
      "from-green-500/20 to-green-600/20 border-green-500/30 text-green-400",
    purple:
      "from-purple-500/20 to-purple-600/20 border-purple-500/30 text-purple-400",
    orange:
      "from-orange-500/20 to-orange-600/20 border-orange-500/30 text-orange-400",
    yellow:
      "from-yellow-500/20 to-yellow-600/20 border-yellow-500/30 text-yellow-400",
  };

  return (
    <div
      className={`rounded-xl border bg-gradient-to-br p-4 card-hover ${colorMap[color]} ${
        active ? "ring-2 ring-green-400/60" : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-white/60">{title}</p>
          <p className="text-2xl font-bold text-white mt-1">
            {value.toLocaleString("he-IL")}
          </p>
        </div>
        <div className="text-white/40">{icon}</div>
      </div>
    </div>
  );
}

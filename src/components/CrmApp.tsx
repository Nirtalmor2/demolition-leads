"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LeadDTO } from "@/lib/types";
import type { LeadStatus } from "@/lib/domain";
import { FilterBar, EMPTY_FILTERS, ViewTabs, type Filters, type LeadView } from "./FilterBar";
import { LeadsTable } from "./LeadsTable";
import { KanbanBoard } from "./KanbanBoard";
import { LeadDrawer } from "./LeadDrawer";
import { useVisitSince, fmtDateTime } from "./changes";
import { IngestStatusBadge } from "./IngestStatusBadge";
import { UserMenu } from "./UserMenu";
import { WhatsNew } from "./WhatsNew";
import { ScoreGuideButton } from "./ScoreGuide";
import { LeadContextMenu, UndoToast, type MenuState } from "./LeadActions";
import { MobileHero } from "./MobileHome";
import type { IngestStatusDTO } from "@/lib/ingestStatus";
import {
  Building2,
  AlertTriangle,
  ChevronRight,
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
  const [pageSize, setPageSize] = useState(50);
  const [total, setTotal] = useState(0);
  const [totalChanged, setTotalChanged] = useState(0);
  const [ingest, setIngest] = useState<IngestStatusDTO | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [knownUsers, setKnownUsers] = useState<string[]>([]);
  const [cities, setCities] = useState<Record<LeadView, string[]>>({ hot: [], all: [], mine: [] });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [undo, setUndo] = useState<{ key: number; message: string; run: () => void } | null>(null);
  const since = useVisitSince();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // קישור ישיר לליד: /?lead=<id> פותח את המגירה (מהמייל היומי / שיתוף בין משתמשים).
  // טאבלט ומסכים בינוניים: סרגל הצד מתחיל מכווץ, כדי להשאיר רוחב לטבלה.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("lead");
    if (id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- קריאה חד-פעמית מה-URL
      setSelectedId(id);
      setSidebarOpen(false);
    } else if (!window.matchMedia("(min-width: 1280px)").matches) {
      setSidebarOpen(false);
    }
  }, []);

  // מצב ה-ingest — פעם אחת בפתיחה (לא בכל דפדוף).
  useEffect(() => {
    fetch("/api/meta", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ingest) setIngest(d.ingest);
        if (d?.user) setUserName(d.user);
        if (Array.isArray(d?.users)) setKnownUsers(d.users);
        if (d?.cities) setCities(d.cities);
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

  /** PATCH לליד; זורק אם נכשל. */
  const patchLead = useCallback(async (id: string, body: Record<string, unknown>) => {
    const r = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  }, []);

  // "לא רלוונטי": הליד יוצא מהרשימה מיד (הרשימה הרגילה לא מציגה לא-רלוונטיים), עם אפשרות ביטול.
  const markIrrelevant = useCallback(
    (id: string) => {
      const index = leads.findIndex((l) => l.id === id);
      const lead = leads[index];
      if (!lead || lead.status === "IRRELEVANT") return;
      const prevStatus = lead.status;
      // בסינון "סטטוס: לא רלוונטי" הליד נשאר ברשימה — רק משנים לו סטטוס
      const stays = filters.status === "IRRELEVANT";
      const apply = (on: boolean) => {
        if (stays) {
          setLeads((prev) =>
            prev.map((l) => (l.id === id ? { ...l, status: on ? "IRRELEVANT" : prevStatus } : l))
          );
          return;
        }
        if (on) {
          setLeads((prev) => prev.filter((l) => l.id !== id));
          setTotal((t) => Math.max(0, t - 1));
        } else {
          setLeads((prev) =>
            prev.some((l) => l.id === id)
              ? prev
              : [...prev.slice(0, index), { ...lead, status: prevStatus }, ...prev.slice(index)]
          );
          setTotal((t) => t + 1);
        }
      };

      apply(true);
      if (selectedId === id) setSelectedId(null);
      const request = patchLead(id, { status: "IRRELEVANT" }).catch(() => {
        apply(false);
        setUndo(null);
        setToast("הסימון כלא רלוונטי נכשל — הליד הוחזר לרשימה.");
        throw new Error("failed");
      });
      request.catch(() => {}); // הכשל כבר טופל למעלה

      setUndo({
        key: Date.now(),
        message: "הליד סומן כלא רלוונטי",
        run: () => {
          apply(false);
          // מחכים שהבקשה הראשונה תסתיים, כדי שהביטול לא יגיע לשרת לפניה
          request
            .then(() => patchLead(id, { status: prevStatus }))
            .catch((e: Error) => {
              if (e.message === "failed") return; // כבר הוחזר
              apply(true);
              setToast("הביטול נכשל — הליד נשאר מסומן כלא רלוונטי.");
            });
        },
      });
    },
    [leads, selectedId, filters.status, patchLead]
  );

  const assignToMe = useCallback(
    async (id: string) => {
      if (!userName) return;
      let previous: string | null = null;
      setLeads((prev) =>
        prev.map((l) => {
          if (l.id !== id) return l;
          previous = l.assignee;
          return { ...l, assignee: userName };
        })
      );
      try {
        await patchLead(id, { assignee: userName });
      } catch {
        setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, assignee: previous } : l)));
        setToast("ההקצאה נכשלה — השינוי בוטל.");
      }
    },
    [userName, patchLead]
  );

  const openMenu = useCallback((state: MenuState) => setMenu(state), []);
  const closeMenu = useCallback(() => setMenu(null), []);
  const clearUndo = useCallback(() => setUndo(null), []);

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

  // פתיחת ליד מכווצת את סרגל הצד — יותר מקום לטבלה ולכרטיס
  const openLead = useCallback((id: string) => {
    setSelectedId(id);
    setSidebarOpen(false);
  }, []);


  return (
    <div className="relative isolate min-h-screen min-h-dvh overflow-x-clip bg-dashboard-bg">
      <WhatsNew />
      {/* מובייל: זוהר סביבתי בראש המסך */}
      <div aria-hidden className="mobile-ambient pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] md:hidden" />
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
        className={`min-h-screen min-h-dvh px-safe pt-safe pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] transition-[margin] duration-300 ease-[var(--ease-out-strong)] md:pb-0 ${
          sidebarOpen ? "md:mr-64" : "md:mr-16"
        }`}
      >
        <div className="p-3 sm:p-6">
          {/* Gradient Header */}
          {/* כותרת: רצועת עבודה שקטה על משטח הכרטיס; האלמנט הבולט היחיד — סרט סימון של אתר הריסה בתחתית.
              בלי overflow-hidden על header עצמו — אחרת חלונית "עדכון מהמקורות" נחתכת. */}
          <header className="relative z-20 mb-3 animate-fade-in">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 hidden overflow-hidden rounded-2xl border border-white/[0.08] bg-dashboard-card shadow-[inset_0_1px_0_rgb(255_255_255/0.05),0_12px_32px_-16px_rgb(0_0_0/0.6)] md:block"
            >
              <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[var(--secondary-color)]/[0.12] to-transparent" />
              <div className="hazard-tape absolute inset-x-0 bottom-0 h-[3px]" />
            </div>

            {/* מובייל: שורה 1 = סימן + כותרת + משתמש, שורה 2 = מצב העדכון. דסקטופ: שורה אחת. */}
            <div className="relative flex flex-wrap items-center gap-x-2 gap-y-1 px-1 pb-1 pt-2 sm:gap-x-3 md:px-4 md:pb-3 md:pt-3">
              <div className="me-auto flex min-w-0 items-center gap-3">
                <span
                  aria-hidden
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#223a66] to-[#141d33] shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] ring-1 ring-white/[0.08]"
                >
                  <BrandMark />
                </span>
                <div className="min-w-0">
                  <h1 className="truncate text-[17px] font-bold leading-tight tracking-tight text-white sm:text-lg">
                    לידים להריסות
                  </h1>
                  <p className="hidden truncate text-xs text-white/45 sm:block">
                    כל הארץ, ממקורות פתוחים
                  </p>
                </div>
              </div>

              <div className="hidden empty:hidden md:block">
                <IngestStatusBadge status={ingest} />
              </div>
              <span className="hidden xl:inline-flex">
                <HeaderClock />
              </span>
              {view !== "table" && <ScoreGuideButton />}
              <span aria-hidden className="hidden h-6 w-px bg-white/10 sm:block" />
              <UserMenu name={userName} />
            </div>
          </header>

          <MobileHero
            userName={userName}
            view={filters.view}
            total={total}
            totalChanged={totalChanged}
            changedActive={filters.changed}
            onToggleChanged={() => handleFilterChange({ ...filters, changed: !filters.changed })}
            ingest={ingest}
            loading={loading}
          />

          {/* תצוגה + מונים — שורה אחת (במקום כרטיסי סטטיסטיקה גדולים) */}
          <div className="mb-3 grid grid-cols-2 items-center gap-2 animate-fade-in sm:flex sm:flex-wrap sm:gap-3">
            <div className="col-span-2 sm:contents">
              <ViewTabs
                value={filters.view}
                onChange={(v) => handleFilterChange({ ...filters, view: v })}
              />
            </div>
            <span className="hidden items-center justify-center gap-1.5 rounded-lg border border-status-info/25 md:inline-flex bg-status-info/10 px-3 py-2 text-sm text-white/70 sm:py-1.5">
              <Building2 className="h-4 w-4 text-status-info" aria-hidden />
              <b className="font-semibold tabular-nums text-white">{total.toLocaleString("he-IL")}</b>
              לידים
            </span>
            <button
              type="button"
              onClick={() => handleFilterChange({ ...filters, changed: !filters.changed })}
              aria-pressed={filters.changed}
              title={
                since
                  ? `חדשים או שהשתנו מאז ${fmtDateTime(since.toISOString())} — לחיצה מסננת`
                  : "חדשים או שהשתנו מאז הביקור הקודם — לחיצה מסננת"
              }
              className={`pressable hidden cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm transition-colors sm:py-1.5 md:inline-flex ${
                filters.changed
                  ? "border-status-passed/60 bg-status-passed/25 text-white ring-1 ring-status-passed/50"
                  : "border-status-passed/25 bg-status-passed/10 text-white/70 hover:bg-status-passed/20"
              }`}
            >
              <Sparkles className="h-4 w-4 text-status-passed" aria-hidden />
              <b className="font-semibold tabular-nums text-white">{totalChanged.toLocaleString("he-IL")}</b>
              <span className="sm:hidden">{filters.changed ? "חדשים · מסונן" : "חדשים"}</span>
              <span className="hidden sm:inline">
                {filters.changed ? "חדשים / השתנו · מסונן" : "חדשים מאז הביקור"}
              </span>
            </button>
          </div>

          <FilterBar filters={filters} cities={cities[filters.view]} onChange={handleFilterChange} />

          {/* Content area */}
          <div className="mt-4 flex animate-fade-in md:overflow-hidden md:rounded-xl md:border md:border-white/10 md:bg-dashboard-card">
            {selectedId && (
              <LeadDrawer
                key={selectedId}
                leadId={selectedId}
                onClose={closeDrawer}
                onChanged={reload}
                onSelect={openLead}
                since={since}
                currentUser={userName}
                knownUsers={knownUsers}
              />
            )}

            <div className="relative min-w-0 flex-1 overflow-hidden">
              {loadError && !loading ? (
                <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-dashboard-card p-10 text-center md:rounded-none md:border-0 md:bg-transparent">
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
                  onSelect={openLead}
                  page={page}
                  pageSize={pageSize}
                  total={total}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  onPageSizeChange={handlePageSizeChange}
                  since={since}
                  selectedId={selectedId}
                  loading={loading}
                  onMarkIrrelevant={markIrrelevant}
                  onRowMenu={openMenu}
                />
              ) : (
                <KanbanBoard
                  leads={leads}
                  onSelect={openLead}
                  onStatusChange={onStatusChange}
                  since={since}
                  onMarkIrrelevant={markIrrelevant}
                  onCardMenu={openMenu}
                />
              )}
            </div>
          </div>
        </div>
      </main>

      {/* מובייל: ניווט תחתון צף בסגנון אפליקציה (במקום סרגל הצד), מעל סרגל המחוות */}
      <nav
        aria-label="ניווט ראשי"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-safe pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:hidden"
      >
        <div className="floating-nav pointer-events-auto flex w-[min(20rem,calc(100%-2rem))] gap-1 rounded-full p-1.5">
          {VIEWS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              aria-current={view === id ? "page" : undefined}
              className={`pressable flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors ${
                view === id ? "nav-active-pill text-white" : "text-white/50 hover:text-white/80"
              }`}
            >
              <Icon width={19} height={19} aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </nav>

      {menu && (
        <LeadContextMenu
          state={menu}
          currentUser={userName}
          onClose={closeMenu}
          onOpen={openLead}
          onStatus={onStatusChange}
          onAssignMe={assignToMe}
          onIrrelevant={markIrrelevant}
        />
      )}

      {undo && !toast && (
        <UndoToast
          key={undo.key}
          message={undo.message}
          onUndo={() => {
            undo.run();
            setUndo(null);
          }}
          onDone={clearUndo}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] left-4 right-4 z-[70] md:bottom-4 rounded-lg border border-red-400/40 bg-red-950/90 px-4 py-3 text-sm text-red-100 shadow-xl backdrop-blur-sm animate-fade-in sm:right-auto sm:max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

/** סימן המערכת: שני גושי בניין עומדים וגוש שלישי שנופל — הריסה, בצבע סרט הסימון. */
function BrandMark() {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} fill="none">
      <rect x="3.5" y="9" width="7.5" height="12" rx="1.25" fill="white" fillOpacity="0.92" />
      <rect x="12.5" y="13.5" width="7.5" height="7.5" rx="1.25" fill="white" fillOpacity="0.5" />
      <rect
        x="13.25"
        y="3.75"
        width="6"
        height="6"
        rx="1.1"
        fill="var(--urgency-medium)"
        transform="rotate(16 16.25 6.75)"
      />
    </svg>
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
    <time
      dateTime={now.toISOString()}
      className="flex items-baseline gap-2 px-2 tabular-nums"
    >
      <span className="text-sm font-semibold text-white/85">
        {now.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}
      </span>
      <span className="text-xs text-white/40">
        {now.toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric" })}
      </span>
    </time>
  );
}

/** שלד טעינה בצורת הטבלה (ובמובייל — בצורת הכרטיסים), כדי שהמסך לא "יקפוץ". */
function TableSkeleton() {
  return (
    <div role="status" aria-label="טוען לידים…">
      <div className="flex flex-col gap-2.5 md:hidden">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="lead-card flex items-start gap-3 rounded-[20px] p-4">
            <div className="flex flex-1 flex-col gap-2.5">
              <div className="skeleton h-4 w-4/5" />
              <div className="skeleton h-3 w-1/3" />
              <div className="flex gap-1.5">
                <div className="skeleton h-5 w-16" />
                <div className="skeleton h-5 w-12" />
              </div>
            </div>
            <div className="skeleton h-11 w-11 rounded-full" />
          </div>
        ))}
      </div>
      <div className="hidden flex-col gap-3 p-4 md:flex">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-4">
            <div className="skeleton h-4 flex-[3]" />
            <div className="skeleton h-4 flex-1" />
            <div className="skeleton h-4 flex-1" />
            <div className="skeleton h-4 w-10" />
          </div>
        ))}
      </div>
    </div>
  );
}

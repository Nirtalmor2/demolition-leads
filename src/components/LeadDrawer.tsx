"use client";
import { useEffect, useState } from "react";
import type { LeadDTO, NoteDTO, RelatedLeadDTO } from "@/lib/types";
import {
  LEAD_STATUSES,
  STATUS_LABELS,
  SOURCE_LABELS,
  STAGE_LABELS,
} from "@/lib/domain";
import { ScoreBadge, SourceBadge, Select } from "./ui";
import {
  CloseIcon,
  LinkIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  UserIcon,
} from "./icons";
import { EXTRA_FIELDS, formatExtra } from "@/lib/sourceFields";
import { madlanSearchUrl } from "@/lib/externalLinks";
import { ChangeBadges, EventList } from "./changes";
import { displayTitle } from "@/lib/domain";

function GroupMember({
  lead,
  since,
  onSelect,
  primary = false,
}: {
  lead: RelatedLeadDTO;
  since: Date | null;
  onSelect: (id: string) => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(lead.id)}
      className="flex w-full cursor-pointer flex-col gap-1 rounded-md border border-white/10 bg-white/[0.02] p-2.5 text-right transition-colors hover:bg-white/[0.06]"
    >
      <span className="flex flex-wrap items-center gap-1.5">
        <SourceBadge source={lead.source} />
        {primary && (
          <span className="text-[10px] font-semibold text-white/50">ליד ראשי</span>
        )}
        <ChangeBadges lead={lead} since={since} />
      </span>
      <span className="line-clamp-2 text-xs font-medium text-white/90">
        {displayTitle(lead.title)}
      </span>
      <span className="text-[11px] text-white/50">
        {STAGE_LABELS[lead.stage]}
        {lead.sourceStatus ? ` · ${lead.sourceStatus}` : ""}
      </span>
    </button>
  );
}

const extLinkClass =
  "inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-white/10 bg-white/5 py-2 text-sm font-medium text-[var(--dashboard-accent)] transition-colors hover:bg-white/10";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("he-IL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString("he-IL", { day: "2-digit", month: "2-digit", year: "numeric" });

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-white/5 py-2 text-sm">
      <span className="text-white/50">{label}</span>
      <span className="text-left font-medium text-white/90">
        {value ?? "—"}
      </span>
    </div>
  );
}

function DeveloperSourceBadge({
  source,
}: {
  source: LeadDTO["developerSource"];
}) {
  if (!source) return null;
  const isMadlan = source === "madlan";
  const cls = isMadlan
    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
    : "border-amber-500/30 bg-amber-500/15 text-amber-400";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}
      title={
        isMadlan
          ? "אומת מתוך דף הפרויקט במדלן"
          : "ניחוש מחיפוש רשת כללי — לא אומת מול מדלן"
      }
    >
      {isMadlan ? "מדלן" : "רשת · לא מאומת"}
    </span>
  );
}

function ExtraDetails({ lead }: { lead: LeadDTO }) {
  const spec = EXTRA_FIELDS[lead.source];
  if (!spec || !lead.rawData) return null;

  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(lead.rawData);
  } catch {
    return null;
  }

  const rows = spec
    .map((f) => ({ f, val: formatExtra(raw[f.key], f.type) }))
    .filter((r) => r.val !== null);
  if (rows.length === 0) return null;

  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
      <h3 className="mb-2 text-sm font-semibold text-white">
        פרטי היתר ובקשה
      </h3>
      <div className="flex flex-col">
        {rows.map(({ f, val }) =>
          f.type === "long" ? (
            <div
              key={f.key}
              className="border-b border-white/5 py-2 text-sm last:border-0"
            >
              <span className="mb-0.5 block text-xs text-white/50">
                {f.label}
              </span>
              <span className="block whitespace-pre-wrap leading-relaxed text-white/80">
                {val}
              </span>
            </div>
          ) : (
            <div
              key={f.key}
              className="flex justify-between gap-3 border-b border-white/5 py-2 text-sm last:border-0"
            >
              <span className="text-white/50">{f.label}</span>
              <span className="text-left font-medium text-white/90">
                {val}
              </span>
            </div>
          )
        )}
      </div>
    </div>
  );
}

export function LeadDrawer({
  leadId,
  onClose,
  onChanged,
  onSelect,
  since,
  currentUser = null,
  knownUsers = [],
}: {
  leadId: string;
  onClose: () => void;
  onChanged: () => void;
  onSelect: (id: string) => void;
  since: Date | null;
  currentUser?: string | null;
  knownUsers?: string[];
}) {
  const [lead, setLead] = useState<LeadDTO | null>(null);
  const [notes, setNotes] = useState<NoteDTO[]>([]);
  const [assignee, setAssignee] = useState("");
  const [noteText, setNoteText] = useState("");
  const [saving, setSaving] = useState(false);
  const [madlanUrl, setMadlanUrl] = useState("");
  const [pulling, setPulling] = useState(false);
  const [pullErr, setPullErr] = useState<string | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [madlanMiss, setMadlanMiss] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // הקומפוננטה מקבלת key=leadId מההורה — כל ליד מתחיל ממצב נקי (בלי setState סינכרוני כאן).
  useEffect(() => {
    let alive = true;
    fetch(`/api/leads/${leadId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d) => {
        if (!alive) return;
        setLead(d.lead);
        setNotes(d.lead.notes ?? []);
        setAssignee(d.lead.assignee ?? "");
        // רישום צפייה (השרת כותב לכל היותר פעם בשעה)
        fetch(`/api/leads/${leadId}/view`, { method: "POST" }).catch(() => {});
      })
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, [leadId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // מתחת ל-xl המגירה צפה מעל הדף: נועלים את גלילת הרקע (אחרת באייפון/אנדרואיד
  // הגלילה "בורחת" לרשימה שמאחור כשמגיעים לסוף המגירה).
  useEffect(() => {
    if (window.matchMedia("(min-width: 1280px)").matches) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, []);

  const patch = async (body: Record<string, unknown>) => {
    setSaving(true);
    setSaveError(null);
    try {
      const r = await fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      if (!r.ok || !d.lead) throw new Error(d.error ?? `HTTP ${r.status}`);
      setLead((prev) => ({ ...(prev as LeadDTO), ...d.lead }));
      onChanged();
      // רענון ההיסטוריה (הפעולה נרשמה כאירוע עם שם המשתמש)
      fetch(`/api/leads/${leadId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((x) => x?.lead && setLead((prev) => (prev ? { ...prev, events: x.lead.events } : prev)))
        .catch(() => {});
    } catch {
      setSaveError("השמירה נכשלה. בדקו את החיבור ונסו שוב.");
    }
    setSaving(false);
  };

  const pull = async (body: Record<string, unknown>) => {
    if (pulling) return;
    setPulling(true);
    setPullErr(null);
    try {
      const r = await fetch(`/api/leads/${leadId}/madlan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      if (!r.ok) {
        setPullErr(d.error ?? "שגיאה במשיכת היזם");
        setMadlanMiss(Boolean(d.notFoundInMadlan));
      } else {
        setLead((prev) =>
          prev
            ? {
                ...prev,
                developer: d.developer,
                developerUrl: d.developerUrl,
                developerSource: d.developerSource,
              }
            : prev
        );
        setMadlanUrl("");
        setShowManual(false);
        setMadlanMiss(false);
        onChanged();
      }
    } catch {
      setPullErr("שגיאת רשת");
    }
    setPulling(false);
  };
  const pullAuto = () => pull({});
  const pullWeb = () => pull({ web: true });
  const pullManual = () => madlanUrl.trim() && pull({ url: madlanUrl.trim() });

  const addNote = async () => {
    if (!noteText.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      const r = await fetch(`/api/leads/${leadId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: noteText }),
      });
      const d = await r.json();
      if (!r.ok || !d.note) throw new Error(d.error ?? `HTTP ${r.status}`);
      setNotes((n) => [d.note, ...n]);
      setNoteText("");
      onChanged();
    } catch {
      setSaveError("שמירת ההערה נכשלה — הטקסט נשמר בתיבה, נסו שוב.");
    }
    setSaving(false);
  };

  return (
    <>
    {/* רקע כהה רק כשהמגירה צפה מעל התוכן (מסכים צרים) */}
    <div
      aria-hidden
      onClick={onClose}
      className="fixed inset-0 z-[55] bg-black/50 backdrop-blur-[2px] animate-backdrop-in xl:hidden"
    />
    <aside
      role="dialog"
      aria-label={lead ? `פרטי ליד: ${displayTitle(lead.title)}` : "פרטי ליד"}
      className="fixed inset-y-0 right-0 z-[60] flex w-full flex-col overflow-y-auto overscroll-contain px-safe pb-safe border-l border-white/10 bg-dashboard-card shadow-2xl animate-sheet-in sm:w-[420px] xl:static xl:z-auto xl:h-auto xl:max-h-[calc(100vh-11rem)] xl:w-[400px] xl:shrink-0 xl:px-0 xl:pb-0 xl:shadow-none xl:animate-slide-in"
    >
      {loadError ? (
        <div role="alert" className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-red-200">טעינת הליד נכשלה.</p>
          <button
            onClick={onClose}
            className="cursor-pointer rounded-md bg-white/10 px-4 py-2 text-sm text-white hover:bg-white/20"
          >
            סגירה
          </button>
        </div>
      ) : !lead ? (
        <div role="status" aria-label="טוען ליד…" className="flex flex-col gap-3 p-4">
          <div className="skeleton h-5 w-24" />
          <div className="skeleton h-6 w-4/5" />
          <div className="skeleton h-24 w-full" />
          <div className="skeleton h-40 w-full" />
        </div>
      ) : (
        <>
          <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-white/10 bg-dashboard-card/90 backdrop-blur-sm p-4 pt-[max(1rem,env(safe-area-inset-top,0px))] xl:pt-4">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SourceBadge source={lead.source} />
                <ScoreBadge score={lead.score} />
                <ChangeBadges lead={lead} since={since} />
              </div>
              <h2 className="text-base font-bold leading-snug text-white text-pretty break-words">
                {displayTitle(lead.title)}
              </h2>
            </div>
            <button
              onClick={onClose}
              autoFocus
              className="pressable flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md bg-white/5 text-white/70 hover:bg-white/10 hover:text-white sm:h-8 sm:w-8 sm:bg-transparent"
              aria-label="סגירת פרטי הליד (Esc)"
              title="סגירה (Esc)"
            >
              <CloseIcon />
            </button>
          </header>

          <div className="flex flex-col gap-4 p-4 pb-8 xl:pb-4">
            {lead.missingSince && (
              <p className="rounded-lg border border-slate-500/30 bg-slate-500/10 p-3 text-xs text-slate-300">
                הליד לא מופיע במקור המידע מאז {fmt(lead.missingSince)} — ייתכן
                שהתכנית/הבקשה בוטלה, נסגרה או שהמקור הסיר אותה.
              </p>
            )}

            {saveError && (
              <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">
                {saveError}
              </p>
            )}

            {/* CRM actions */}
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-white/10 bg-white/[0.02] p-3">
              <label className="flex flex-col gap-1 text-xs font-medium text-white/50">
                סטטוס ליד
                <Select
                  value={lead.status}
                  disabled={saving}
                  onChange={(e) => patch({ status: e.target.value })}
                >
                  {LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-white/50">
                הקצאה לאיש מכירות
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <UserIcon className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-white/30" />
                    <input
                      value={assignee}
                      onChange={(e) => setAssignee(e.target.value)}
                      placeholder="שם איש מכירות"
                      list="known-users"
                      className="h-11 w-full rounded-md border border-white/10 bg-white/5 pr-8 pl-2 text-sm sm:h-9 text-white outline-none transition-colors placeholder:text-white/30 focus:border-[var(--dashboard-accent)] focus:ring-2 focus:ring-[var(--dashboard-accent)]/20"
                    />
                  </div>
                  <button
                    onClick={() => patch({ assignee })}
                    disabled={saving || assignee === (lead.assignee ?? "")}
                    className="h-11 cursor-pointer rounded-md bg-white/10 px-4 text-sm font-medium text-white transition-colors hover:bg-white/20 sm:h-9 sm:px-3 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    שמירה
                  </button>
                </div>
                <datalist id="known-users">
                  {knownUsers.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
                {currentUser && lead.assignee !== currentUser && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setAssignee(currentUser);
                      patch({ assignee: currentUser });
                    }}
                    className="-my-1 cursor-pointer self-start py-2 text-xs font-medium text-[var(--dashboard-accent)] hover:underline disabled:opacity-40 sm:py-1"
                  >
                    הקצה לי
                  </button>
                )}
              </label>
            </div>

            {/* Lead details */}
            <div>
              <Row label="שלב" value={STAGE_LABELS[lead.stage]} />
              <Row label="סטטוס במקור" value={lead.sourceStatus} />
              <Row label="מקור" value={SOURCE_LABELS[lead.source]} />
              <Row label="עיר" value={lead.city} />
              <Row label="כתובת" value={lead.address} />
              <Row label="יח״ד מתוכננות" value={lead.units} />
              <Row
                label="צפי עד הריסה"
                value={
                  lead.expectedMonths ? `~${lead.expectedMonths} חודשים` : null
                }
              />
              <Row
                label="מיקום"
                value={
                  lead.lat != null ? (
                    <span className="inline-flex items-center gap-1 text-white/50">
                      <PinIcon width={13} height={13} />
                      {lead.lat.toFixed(4)}, {lead.lng!.toFixed(4)}
                    </span>
                  ) : null
                }
              />
              <Row
                label={lead.sourceDateKind === "היתר" ? "תאריך ההיתר" : "הוגשה במקור"}
                value={lead.sourceDate ? fmtDay(lead.sourceDate) : null}
              />
              <Row label="נכנס למערכת" value={fmt(lead.firstSeenAt)} />
              <Row
                label="שינוי אחרון"
                value={lead.lastChangedAt ? fmt(lead.lastChangedAt) : null}
              />
              <Row
                label="נצפה"
                value={lead.lastViewedAt ? fmt(lead.lastViewedAt) : null}
              />
            </div>

            {/* Same property, other sources */}
            {(lead.dupeOf || (lead.dupes && lead.dupes.length > 0)) && (
              <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <h3 className="text-sm font-semibold text-white">
                  אותו נכס במקורות נוספים
                </h3>
                {lead.dupeOf && (
                  <GroupMember
                    lead={lead.dupeOf}
                    since={since}
                    onSelect={onSelect}
                    primary
                  />
                )}
                {(lead.dupes ?? []).map((d) => (
                  <GroupMember
                    key={d.id}
                    lead={d}
                    since={since}
                    onSelect={onSelect}
                  />
                ))}
              </div>
            )}

            <ExtraDetails lead={lead} />

            {lead.url && (
              <a
                href={lead.url}
                target="_blank"
                rel="noreferrer"
                className={extLinkClass}
              >
                <LinkIcon width={15} height={15} />
                פתיחת המקור
              </a>
            )}

            {/* Developer lookup */}
            <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <UserIcon width={15} height={15} />
                יזם
              </h3>

              {lead.developer ? (
                <Row
                  label="שם היזם"
                  value={
                    <span className="inline-flex flex-wrap items-center gap-2">
                      {lead.developerUrl ? (
                        <a
                          href={lead.developerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[var(--dashboard-accent)] hover:underline"
                        >
                          {lead.developer}
                        </a>
                      ) : (
                        lead.developer
                      )}
                      <DeveloperSourceBadge source={lead.developerSource} />
                    </span>
                  }
                />
              ) : (
                <p className="text-xs text-white/40">
                  לחיצה תאתר את היזם במדלן לפי כתובת הליד.
                </p>
              )}

              <button
                onClick={pullAuto}
                disabled={pulling}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--dashboard-accent)] text-sm font-medium text-white transition-colors hover:bg-[var(--dashboard-accent)]/80 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <SearchIcon width={15} height={15} />
                {pulling
                  ? "מחפש…"
                  : lead.developer
                    ? "חפש שוב במדלן"
                    : "חפש יזם במדלן"}
              </button>

              {pullErr && (
                <p className="text-xs text-[var(--status-failed)]">{pullErr}</p>
              )}

              {madlanMiss && (
                <button
                  type="button"
                  onClick={pullWeb}
                  disabled={pulling}
                  className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-white/10 bg-transparent text-sm font-medium text-white/50 transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <SearchIcon width={14} height={14} />
                  הרחב חיפוש כללי ברשת
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowManual((s) => !s)}
                className="cursor-pointer self-start py-2 text-xs text-white/40 underline hover:text-white/60 sm:py-0"
              >
                {showManual ? "הסתר חיפוש ידני" : "לא נמצא? חיפוש ידני"}
              </button>

              {showManual && (
                <div className="flex flex-col gap-2">
                  <a
                    href={madlanSearchUrl(lead)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="חיפוש פרויקט היזם במדלן לפי כתובת"
                    className={extLinkClass}
                  >
                    <LinkIcon width={15} height={15} />
                    חיפוש פרויקט במדלן
                  </a>
                  <div className="flex gap-2">
                    <input
                      value={madlanUrl}
                      onChange={(e) => setMadlanUrl(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && pullManual()}
                      placeholder="הדבק קישור לדף הפרויקט במדלן"
                      dir="ltr"
                      className="h-11 min-w-0 flex-1 rounded-md border border-white/10 bg-white/5 px-2 text-sm sm:h-9 text-white outline-none placeholder:text-right focus:border-[var(--dashboard-accent)] focus:ring-2 focus:ring-[var(--dashboard-accent)]/20"
                    />
                    <button
                      onClick={pullManual}
                      disabled={pulling || !madlanUrl.trim()}
                      className="h-11 cursor-pointer rounded-md bg-[var(--dashboard-accent)] px-4 sm:h-9 sm:px-3 text-sm font-medium text-white transition-colors hover:bg-[var(--dashboard-accent)]/80 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      משוך
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* History */}
            <div>
              <h3 className="mb-2 text-sm font-semibold text-white">
                היסטוריית שינויים
              </h3>
              <EventList events={lead.events} />
            </div>

            {/* Notes */}
            <div>
              <h3 className="mb-2 text-sm font-semibold text-white">
                הערות ({notes.length})
              </h3>
              <div className="mb-2 flex gap-2">
                <textarea
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  rows={2}
                  placeholder="הוספת הערה…"
                  className="min-w-0 flex-1 resize-none rounded-md border border-white/10 bg-white/5 p-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-[var(--dashboard-accent)] focus:ring-2 focus:ring-[var(--dashboard-accent)]/20"
                />
                <button
                  onClick={addNote}
                  disabled={saving || !noteText.trim()}
                  className="flex h-11 items-center gap-1 self-end rounded-md bg-[var(--dashboard-accent)] px-3 text-sm sm:h-fit sm:py-2 font-medium text-white transition-colors hover:bg-[var(--dashboard-accent)]/80 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <PlusIcon width={15} height={15} />
                  הוסף
                </button>
              </div>
              <ul className="flex flex-col gap-2">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className="rounded-md border border-white/10 bg-white/[0.02] p-2.5 text-sm"
                  >
                    <p className="whitespace-pre-wrap text-white/80">
                      {n.body}
                    </p>
                    <span className="mt-1 block text-[11px] text-white/40">
                      {n.author ? `${n.author} · ` : ""}
                      {fmt(n.createdAt)}
                    </span>
                  </li>
                ))}
                {notes.length === 0 && (
                  <li className="py-2 text-center text-xs text-white/40">
                    אין הערות עדיין.
                  </li>
                )}
              </ul>
            </div>
          </div>
        </>
      )}
    </aside>
    </>
  );
}

"use client";
// "מחובר כ-<שם>" + יציאה + צפייה בכניסות (מוגנת בסיסמה) + דופק למדידת זמן שהייה.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { LogOut, History, X, Lock } from "lucide-react";
import { fmtDateTime } from "./changes";

interface LoginRow {
  id: string;
  name: string;
  success: boolean;
  createdAt: string;
}
interface UserRow {
  name: string;
  logins: number;
  visits: number;
  totalMs: number;
  lastSeenAt: string | null;
}
interface VisitRow {
  id: string;
  name: string;
  startedAt: string;
  lastSeenAt: string;
  durationMs: number;
}
interface LoginsData {
  users: UserRow[];
  visits: VisitRow[];
  logins: LoginRow[];
}

/** משך קריא: "פחות מדקה", "12 דק'", "2 שע' 5 דק'". */
function fmtDuration(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 1) return "פחות מדקה";
  if (min < 60) return `${min} דק'`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} שע' ${m} דק'` : `${h} שע'`;
}

type Tab = "users" | "visits" | "logins";
const TABS: { id: Tab; label: string }[] = [
  { id: "users", label: "משתמשים" },
  { id: "visits", label: "ביקורים" },
  { id: "logins", label: "ניסיונות כניסה" },
];

function PasswordStep({ onUnlock }: { onUnlock: (d: LoginsData) => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/admin/logins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        cache: "no-store",
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error ?? "שגיאה בטעינת הנתונים");
        setPassword("");
        return;
      }
      onUnlock(d as LoginsData);
    } catch {
      setError("שגיאת רשת — נסו שוב");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 p-4">
      <label htmlFor="logins-password" className="flex items-center gap-2 text-sm text-white/70">
        <Lock aria-hidden className="h-4 w-4" />
        הנתונים מוגנים בסיסמה
      </label>
      <input
        id="logins-password"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="h-12 rounded-lg border border-white/15 bg-white/5 px-3 text-center text-lg tracking-[0.4em] text-white outline-none focus:border-white/40"
        aria-invalid={!!error}
        aria-describedby={error ? "logins-password-error" : undefined}
      />
      {error && (
        <p id="logins-password-error" role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={!password || busy}
        className="pressable h-11 cursor-pointer rounded-lg bg-[var(--primary-color)] px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "בודק…" : "הצגה"}
      </button>
    </form>
  );
}

function LoginsTables({ data }: { data: LoginsData }) {
  const [tab, setTab] = useState<Tab>("users");
  const th = "p-2 text-right font-medium";
  return (
    <>
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-white/10 px-3 pt-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 cursor-pointer rounded-t-md px-3 py-2.5 text-xs sm:py-1.5 ${
              tab === t.id ? "bg-white/10 text-white" : "text-white/50 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="overflow-auto overscroll-contain p-2" role="tabpanel">
        {tab === "users" &&
          (data.users.length === 0 ? (
            <p className="p-4 text-sm text-white/50">אין משתמשים מתועדים.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-white/40">
                  <th className={th}>שם</th>
                  <th className={th}>זמן כולל</th>
                  <th className={th}>ביקורים</th>
                  <th className={th}>נראה לאחרונה</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.name} className="border-t border-white/5">
                    <td className="p-2 text-white/90">{u.name}</td>
                    <td className="whitespace-nowrap p-2 text-white/80 tabular-nums">
                      {u.visits ? fmtDuration(u.totalMs) : "—"}
                    </td>
                    <td className="whitespace-nowrap p-2 text-white/60 tabular-nums">{u.visits || "—"}</td>
                    <td className="whitespace-nowrap p-2 text-white/60 tabular-nums">
                      {u.lastSeenAt ? fmtDateTime(u.lastSeenAt) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        {tab === "visits" &&
          (data.visits.length === 0 ? (
            <p className="p-4 text-sm text-white/50">עדיין אין ביקורים מתועדים.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-white/40">
                  <th className={th}>שם</th>
                  <th className={th}>התחלה</th>
                  <th className={th}>משך</th>
                </tr>
              </thead>
              <tbody>
                {data.visits.map((v) => (
                  <tr key={v.id} className="border-t border-white/5">
                    <td className="p-2 text-white/90">{v.name}</td>
                    <td className="whitespace-nowrap p-2 text-white/60 tabular-nums">{fmtDateTime(v.startedAt)}</td>
                    <td className="whitespace-nowrap p-2 text-white/80 tabular-nums">{fmtDuration(v.durationMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        {tab === "logins" &&
          (data.logins.length === 0 ? (
            <p className="p-4 text-sm text-white/50">אין כניסות מתועדות.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-white/40">
                  <th className={th}>שם</th>
                  <th className={th}>מועד</th>
                  <th className={th}>תוצאה</th>
                </tr>
              </thead>
              <tbody>
                {data.logins.map((r) => (
                  <tr key={r.id} className="border-t border-white/5">
                    <td className="p-2 text-white/90">{r.name}</td>
                    <td className="whitespace-nowrap p-2 text-white/60 tabular-nums">{fmtDateTime(r.createdAt)}</td>
                    <td className="p-2">
                      {r.success ? (
                        <span className="text-emerald-300">נכנס</span>
                      ) : (
                        <span className="text-red-300">סיסמה שגויה</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
      </div>
    </>
  );
}

function LoginsDialog({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<LoginsData | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-sm animate-backdrop-in sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="logins-title"
        className={`flex max-h-[90dvh] w-full flex-col rounded-t-2xl border border-white/10 bg-dashboard-card pb-safe shadow-xl animate-sheet-up sm:max-h-[80vh] sm:rounded-2xl sm:pb-0 ${
          data ? "sm:max-w-lg" : "sm:max-w-xs"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 p-4">
          <h2 id="logins-title" className="text-base font-semibold text-white">
            כניסות אחרונות למערכת
          </h2>
          <button
            onClick={onClose}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-white sm:h-8 sm:w-8"
            aria-label="סגור"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {data ? <LoginsTables data={data} /> : <PasswordStep onUnlock={setData} />}
      </div>
    </div>
  );
}

/** מועד הדופק האחרון — מונע כפילות (StrictMode, חזרה מהירה ללשונית) שהייתה פותחת שני ביקורים. */
let lastBeatAt = 0;

/** דופק כל דקה כשהלשונית גלויה — מודד כמה זמן כל משתמש נמצא במערכת. */
function useHeartbeat(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastBeatAt < 30_000) return;
      lastBeatAt = now;
      fetch("/api/heartbeat", { method: "POST", keepalive: true })
        .then((r) => {
          // ההתחברות כבר לא תקפה (למשל הסיסמה הוחלפה) — לא משאירים לשונית פתוחה עם נתונים.
          if (r.status === 401) window.location.assign("/login");
        })
        .catch(() => {});
    };
    beat();
    const id = window.setInterval(beat, 60_000);
    document.addEventListener("visibilitychange", beat);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [enabled]);
}

export function UserMenu({ name }: { name: string | null }) {
  const [showLogins, setShowLogins] = useState(false);
  useHeartbeat(!!name);

  const logout = async () => {
    await fetch("/api/logout", { method: "POST" }).catch(() => {});
    window.location.assign("/login");
  };

  if (!name) return null;
  const initial = name.trim().charAt(0);
  const iconBtn =
    "pressable flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg sm:w-9 text-white/55 transition-colors hover:bg-white/[0.06] hover:text-white";
  return (
    <div className="flex items-center gap-0.5 sm:gap-1">
      <span className="flex min-w-0 items-center gap-2 sm:ps-1 sm:pe-1.5" title={`מחובר/ת בשם ${name}`}>
        <span
          role="img"
          aria-label={`מחובר/ת בשם ${name}`}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[var(--secondary-color)] to-[var(--primary-color)] text-sm font-semibold text-white ring-1 ring-white/15"
        >
          {initial}
        </span>
        <span aria-hidden className="hidden max-w-[9rem] truncate text-sm font-medium text-white/85 sm:inline">
          {name}
        </span>
      </span>
      <span aria-hidden className="mx-0.5 hidden h-5 w-px bg-white/10 sm:block" />
      <button onClick={() => setShowLogins(true)} className={iconBtn} aria-label="כניסות אחרונות" title="כניסות אחרונות">
        <History aria-hidden className="h-[18px] w-[18px]" />
      </button>
      <button onClick={logout} className={iconBtn} aria-label="יציאה" title="יציאה">
        <LogOut aria-hidden className="h-[18px] w-[18px]" />
      </button>
      {/* portal: הכותרת עם transform/overflow — הדיאלוג חייב לצאת ממנה כדי לכסות את כל המסך */}
      {showLogins &&
        createPortal(<LoginsDialog onClose={() => setShowLogins(false)} />, document.body)}
    </div>
  );
}

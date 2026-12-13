"use client";
// "מחובר כ-<שם>" + יציאה + צפייה בכניסות האחרונות למערכת.
import { useEffect, useState } from "react";
import { LogOut, UserRound, History, X } from "lucide-react";
import { fmtDateTime } from "./changes";

interface LoginRow {
  id: string;
  name: string;
  success: boolean;
  createdAt: string;
}

function LoginsDialog({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<LoginRow[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch("/api/admin/logins", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setRows(d.logins ?? []))
      .catch(() => setError(true));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="logins-title"
        className="flex max-h-[80vh] w-full max-w-md flex-col rounded-2xl border border-white/10 bg-dashboard-card shadow-xl animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 p-4">
          <h2 id="logins-title" className="text-base font-semibold text-white">
            כניסות אחרונות למערכת
          </h2>
          <button
            onClick={onClose}
            className="cursor-pointer rounded-md p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
            aria-label="סגור"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-2">
          {error && <p className="p-4 text-sm text-red-300">שגיאה בטעינת הכניסות.</p>}
          {!error && rows === null && <p className="p-4 text-sm text-white/50">טוען…</p>}
          {rows && rows.length === 0 && (
            <p className="p-4 text-sm text-white/50">אין כניסות מתועדות.</p>
          )}
          {rows && rows.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-white/40">
                  <th className="p-2 text-right font-medium">שם</th>
                  <th className="p-2 text-right font-medium">מועד</th>
                  <th className="p-2 text-right font-medium">תוצאה</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-white/5">
                    <td className="p-2 text-white/90">{r.name}</td>
                    <td className="p-2 text-white/60 tabular-nums">{fmtDateTime(r.createdAt)}</td>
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
          )}
        </div>
      </div>
    </div>
  );
}

export function UserMenu({ name }: { name: string | null }) {
  const [showLogins, setShowLogins] = useState(false);

  const logout = async () => {
    await fetch("/api/logout", { method: "POST" }).catch(() => {});
    window.location.assign("/login");
  };

  if (!name) return null;
  return (
    <div className="flex items-center gap-1">
      <span
        className="inline-flex max-w-[10rem] items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.08] px-3 py-1 text-xs text-white/80"
        title={`מחובר/ת בשם ${name}`}
      >
        <UserRound aria-hidden className="h-3 w-3 shrink-0" />
        <span className="truncate">{name}</span>
      </span>
      <button
        onClick={() => setShowLogins(true)}
        className="pressable flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
        aria-label="כניסות אחרונות"
        title="כניסות אחרונות"
      >
        <History aria-hidden className="h-4 w-4" />
      </button>
      <button
        onClick={logout}
        className="pressable flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
        aria-label="יציאה"
        title="יציאה"
      >
        <LogOut aria-hidden className="h-4 w-4" />
      </button>
      {showLogins && <LoginsDialog onClose={() => setShowLogins(false)} />}
    </div>
  );
}

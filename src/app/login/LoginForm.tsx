"use client";
// טופס כניסה פשוט: סיסמה משותפת + שם. השם נזכר ב-localStorage לכניסה הבאה.
import { useEffect, useRef, useState, type FormEvent } from "react";

const NAME_KEY = "niro.loginName";

const inputClass =
  "h-12 w-full rounded-lg border border-white/10 bg-white/5 px-3 text-sm sm:h-11 text-white outline-none transition-colors placeholder:text-white/30 focus:border-[var(--dashboard-accent)] focus:ring-2 focus:ring-[var(--dashboard-accent)]/20";

/** מונע open redirect: רק נתיב פנימי באותו אתר. */
function safeCallback(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

export function LoginForm() {
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(NAME_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- קריאה חד-פעמית מ-localStorage
      if (saved) setName(saved);
    } catch {
      /* ignore */
    }
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!password) return setError("נא להזין סיסמה");
    if (name.trim().length < 2) return setError("נא להזין שם");
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, name }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error ?? "הכניסה נכשלה");
        setPassword("");
        passwordRef.current?.focus();
        setBusy(false);
        return;
      }
      try {
        localStorage.setItem(NAME_KEY, d.name ?? name.trim());
      } catch {
        /* ignore */
      }
      const cb = new URLSearchParams(window.location.search).get("callbackUrl");
      window.location.assign(safeCallback(cb));
    } catch {
      setError("שגיאת רשת — נסו שוב");
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="relative w-full max-w-sm rounded-2xl border border-white/10 bg-dashboard-card/80 p-6 shadow-2xl backdrop-blur-md animate-fade-in sm:p-8"
      noValidate
    >
      <div className="mb-8 flex flex-col items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/greenmix.avif" alt="" width={96} height={48} className="h-12 w-auto" />
        <h1 className="text-xl font-bold text-white text-balance">לידים להריסות</h1>
        <p className="text-sm text-white/50">כניסה למערכת</p>
      </div>

      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-white/60">
          סיסמה
          <input
            ref={passwordRef}
            type="password"
            name="password"
            autoFocus
            autoComplete="current-password"
            enterKeyHint="next"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            dir="ltr"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-white/60">
          <span>
            שם <span className="font-normal text-white/35">(מופיע ליד הערות ושינויים)</span>
          </span>
          <input
            type="text"
            name="name"
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="go"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="למשל: דנה…"
            maxLength={40}
            className={inputClass}
          />
        </label>

        {error && (
          <p role="alert" className="rounded-md border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="pressable mt-2 inline-flex h-12 cursor-pointer sm:h-11 items-center justify-center gap-2 rounded-lg bg-[var(--dashboard-accent)] text-sm font-semibold text-white hover:bg-[var(--dashboard-accent)]/85 disabled:cursor-wait disabled:opacity-70"
        >
          {busy && (
            <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          )}
          {busy ? "נכנסים…" : "כניסה"}
        </button>
      </div>
    </form>
  );
}

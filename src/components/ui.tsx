"use client";
import type { ReactNode, SelectHTMLAttributes } from "react";
import { UserRound } from "lucide-react";
import { urgencyOf, SOURCE_BADGE, NEUTRAL_BADGE } from "@/lib/leadColors";
import {
  SOURCE_LABELS,
  STAGE_LABELS,
  STATUS_LABELS,
  type Source,
  type Stage,
} from "@/lib/domain";

export function Badge({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${className}`}
    >
      {children}
    </span>
  );
}

export function ScoreBadge({ score }: { score: number }) {
  const u = urgencyOf(score);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${u.badge}`}
      title={u.label}
    >
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: u.color }}
        aria-hidden
      />
      {score}
    </span>
  );
}

/** העובד שהליד מוקצה לו — מוצג בשורה/בכרטיס. */
export function AssigneeBadge({ name }: { name: string | null | undefined }) {
  if (!name) return null;
  return (
    <span
      className="inline-flex max-w-[9rem] items-center gap-1 whitespace-nowrap rounded-full bg-[var(--dashboard-accent)]/15 px-2 py-0.5 text-[11px] font-medium text-white/85 ring-1 ring-inset ring-[var(--dashboard-accent)]/35"
      title={`מוקצה ל${name}`}
    >
      <UserRound aria-hidden className="h-3 w-3 shrink-0" />
      <span className="truncate">{name}</span>
    </span>
  );
}

export function SourceBadge({ source }: { source: Source }) {
  return (
    <Badge
      className={
        SOURCE_BADGE[source] ?? NEUTRAL_BADGE
      }
    >
      {SOURCE_LABELS[source] ?? source}
    </Badge>
  );
}

export function StageBadge({ stage }: { stage: Stage }) {
  return (
    <Badge className={NEUTRAL_BADGE}>
      {STAGE_LABELS[stage] ?? stage}
    </Badge>
  );
}

export { STATUS_LABELS };

export function Field({
  label,
  children,
  hideLabel = false,
}: {
  label: string;
  children: ReactNode;
  /** תווית לקוראי מסך בלבד — חוסך שורה בסרגל צפוף */
  hideLabel?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-white/50">
      <span className={hideLabel ? "sr-only" : undefined}>{label}</span>
      {children}
    </label>
  );
}

export function Select({
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`h-11 w-full cursor-pointer rounded-md sm:h-9 border border-white/10 bg-dashboard-card px-2 text-sm text-white transition-colors focus-visible:border-[var(--dashboard-accent)] focus-visible:ring-2 focus-visible:ring-[var(--dashboard-accent)]/20 sm:w-auto ${className}`}
    />
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 p-8 text-sm text-white/50">
      <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-[var(--dashboard-accent)]" />
      {label ?? "טוען…"}
    </div>
  );
}

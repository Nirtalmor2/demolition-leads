"use client";
import { useMemo, memo } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useState } from "react";
import type { LeadDTO } from "@/lib/types";
import { LEAD_STATUSES, STATUS_LABELS, type LeadStatus } from "@/lib/domain";
import { AssigneeBadge, ScoreBadge, SourceBadge } from "./ui";
import { ChangeBadges, RelatedSources } from "./changes";
import { IrrelevantButton, menuPosition, type MenuState } from "./LeadActions";
import { displayTitle } from "@/lib/domain";

function Card({
  lead,
  onSelect,
  overlay = false,
  since = null,
  onMarkIrrelevant,
  onMenu,
}: {
  lead: LeadDTO;
  onSelect?: (id: string) => void;
  overlay?: boolean;
  since?: Date | null;
  onMarkIrrelevant?: (id: string) => void;
  onMenu?: (s: MenuState) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: lead.id,
    data: { status: lead.status },
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={() => onSelect?.(lead.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter") onSelect?.(lead.id);
      }}
      onContextMenu={(e) => {
        if (!onMenu) return;
        e.preventDefault();
        onMenu({ lead, ...menuPosition(e) });
      }}
      aria-label={`${displayTitle(lead.title)}. גררו לעמודה אחרת לשינוי סטטוס, או Enter לפתיחה`}
      // בלי touch-none: במגע הגלילה נשארת חופשית, וגרירה מתחילה רק בלחיצה ארוכה (TouchSensor)
      className={`group card-hover no-callout cursor-grab select-none rounded-lg border border-white/10 bg-dashboard-card p-2.5 active:cursor-grabbing ${
        isDragging && !overlay ? "opacity-30" : ""
      } ${overlay ? "rotate-[1.5deg] scale-[1.02] border-white/25 shadow-2xl" : ""}`}
    >
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <span className="line-clamp-2 text-xs font-medium text-white">
          {displayTitle(lead.title)}
        </span>
        <ScoreBadge score={lead.score} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <SourceBadge source={lead.source} />
        <span className="ms-auto truncate text-[11px] text-white/40">
          {lead.city ?? ""}
        </span>
        {onMarkIrrelevant && lead.status !== "IRRELEVANT" && (
          <IrrelevantButton
            onClick={() => onMarkIrrelevant(lead.id)}
            className="-my-1 -ms-1 h-7 w-7 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9 [@media(pointer:coarse)]:opacity-100"
          />
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1 empty:hidden">
        <AssigneeBadge name={lead.assignee} />
        <ChangeBadges lead={lead} since={since} />
        <RelatedSources related={lead.related} />
      </div>
    </div>
  );
}

function Column({
  status,
  leads,
  onSelect,
  since,
  onMarkIrrelevant,
  onCardMenu,
}: {
  status: LeadStatus;
  leads: LeadDTO[];
  onSelect: (id: string) => void;
  since: Date | null;
  onMarkIrrelevant: (id: string) => void;
  onCardMenu: (s: MenuState) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section aria-label={`${STATUS_LABELS[status]}: ${leads.length} לידים`} className="flex w-[85vw] max-w-72 shrink-0 snap-start flex-col sm:w-72">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-sm font-semibold text-white/80">
          {STATUS_LABELS[status]}
        </span>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium tabular-nums text-white/55">
          {leads.length}
        </span>
      </div>
      <div
        ref={setNodeRef}
        className={`flex min-h-24 flex-1 flex-col gap-2 rounded-xl border-2 border-dashed p-2 transition-colors ${
          isOver
            ? "border-[var(--dashboard-accent)] bg-[var(--dashboard-accent)]/10"
            : "border-white/5 bg-white/[0.02]"
        }`}
      >
        {leads.map((l) => (
          <Card
            key={l.id}
            lead={l}
            onSelect={onSelect}
            since={since}
            onMarkIrrelevant={onMarkIrrelevant}
            onMenu={onCardMenu}
          />
        ))}
        {leads.length === 0 && (
          <p className="py-6 text-center text-xs text-white/30">גררו לכאן ליד</p>
        )}
      </div>
    </section>
  );
}

function KanbanBoardImpl({
  leads,
  onSelect,
  onStatusChange,
  since,
  onMarkIrrelevant,
  onCardMenu,
}: {
  leads: LeadDTO[];
  onSelect: (id: string) => void;
  onStatusChange: (id: string, status: LeadStatus) => void;
  since: Date | null;
  onMarkIrrelevant: (id: string) => void;
  onCardMenu: (s: MenuState) => void;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  // עכבר: גרירה אחרי 5px. מגע (אייפון/אנדרואיד): לחיצה ארוכה של רבע שנייה — כך שגלילה רגילה
  // של הלוח והעמודות לא "תופסת" כרטיס בטעות.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } })
  );

  const byStatus = useMemo(() => {
    const map = new Map<LeadStatus, LeadDTO[]>();
    for (const s of LEAD_STATUSES) map.set(s, []);
    for (const l of leads) map.get(l.status)?.push(l);
    return map;
  }, [leads]);

  const active = activeId ? leads.find((l) => l.id === activeId) : null;

  const handleStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const handleEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;
    const from = active.data.current?.status as LeadStatus | undefined;
    const to = over.id as LeadStatus;
    if (from !== to) onStatusChange(String(active.id), to);
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleStart}
      onDragEnd={handleEnd}
    >
      <p className="px-4 pt-3 text-xs text-white/40">
        <span className="[@media(pointer:coarse)]:hidden">גררו כרטיס בין העמודות כדי לשנות סטטוס.</span>
        <span className="hidden [@media(pointer:coarse)]:inline">
          לחיצה ארוכה על כרטיס וגרירה לעמודה אחרת משנה סטטוס. החליקו הצידה לעמודות נוספות.
        </span>{" "}
        אפשר גם לשנות סטטוס מתוך פרטי הליד.
      </p>
      <div className="flex h-full snap-x gap-3 overflow-x-auto overscroll-x-contain p-4">
        {LEAD_STATUSES.map((s) => (
          <Column
            key={s}
            status={s}
            leads={byStatus.get(s) ?? []}
            onSelect={onSelect}
            since={since}
            onMarkIrrelevant={onMarkIrrelevant}
            onCardMenu={onCardMenu}
          />
        ))}
      </div>
      <DragOverlay>{active ? <Card lead={active} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}

/** memo: לא מרנדר מחדש כשרק חלקים אחרים באפליקציה משתנים (כותרת, תג סטטוס וכו'). */
export const KanbanBoard = memo(KanbanBoardImpl);

// קיבוץ נכסים חוצה-מקורות — הלוגיקה הטהורה (בלי DB), לבדיקות. ראו dedup.ts לכללים.
import { haversineMeters } from "@/lib/geo";
import type { Source } from "@/lib/domain";

const PROXIMITY_METERS = 60;
// גודל תא ברשת המרחבית (מעלות). 0.001° ≈ 111מ' צפון-דרום, ≈ 94מ' מזרח-מערב בישראל — גדול מ-60מ'.
const CELL = 0.001;

// בשוויון דחיפות: בקשת הריסה היא האות הכי ספציפי ועדכני לנכס.
const SOURCE_PRIORITY: Record<Source, number> = {
  DEMOLITION_PERMIT: 0,
  JERUSALEM_PERMIT: 0,
  DANGEROUS_BUILDING: 1,
  URBAN_RENEWAL: 2,
  IPLAN_PLAN: 3,
};

export interface DedupResult {
  groups: number;
  grouped: number;
  changed: number;
}

export interface Row {
  id: string;
  source: string;
  block: string | null;
  parcel: string | null;
  lat: number | null;
  lng: number | null;
  score: number;
  status: string;
  firstSeenAt: Date;
  missingSince: Date | null;
  dupeOfId: string | null;
  _count: { notes: number };
}

export interface Group {
  anchor: Row;
  sources: Set<string>;
  size: number;
}

const cellKey = (lat: number, lng: number) =>
  `${Math.floor(lat / CELL)}:${Math.floor(lng / CELL)}`;

const isWorked = (l: Row) => l.status !== "NEW" || l._count.notes > 0;

function compareLeads(a: Row, b: Row): number {
  const w = Number(isWorked(b)) - Number(isWorked(a));
  if (w) return w;
  const m = Number(!!a.missingSince) - Number(!!b.missingSince);
  if (m) return m;
  if (a.score !== b.score) return b.score - a.score;
  const p =
    (SOURCE_PRIORITY[a.source as Source] ?? 9) -
    (SOURCE_PRIORITY[b.source as Source] ?? 9);
  if (p) return p;
  const t = a.firstSeenAt.getTime() - b.firstSeenAt.getTime();
  if (t) return t;
  return a.id < b.id ? -1 : 1;
}

/**
 * מחשב את השיוך הרצוי לכל ליד: leadId → anchorId (או null = ליד ראשי).
 * ממיין את המערך במקום (לפי compareLeads).
 */
export function computeGroups(leads: Row[]): {
  target: Map<string, string | null>;
  groups: Group[];
} {
  leads.sort(compareLeads);

  const grid = new Map<string, Group[]>();
  const byParcel = new Map<string, Group[]>();
  const groups: Group[] = [];
  const target = new Map<string, string | null>(); // leadId → anchorId | null

  const addAnchor = (l: Row) => {
    const g: Group = { anchor: l, sources: new Set([l.source]), size: 1 };
    groups.push(g);
    target.set(l.id, null);
    if (l.lat != null && l.lng != null) {
      const k = cellKey(l.lat, l.lng);
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(g);
    }
    if (l.block && l.parcel) {
      const k = `${l.block.trim()}/${l.parcel.trim()}`;
      (byParcel.get(k) ?? byParcel.set(k, []).get(k)!).push(g);
    }
  };

  for (const l of leads) {
    if (isWorked(l)) {
      addAnchor(l); // כלל 1
      continue;
    }

    let best: Group | null = null;
    let bestDist = Infinity;

    if (l.block && l.parcel) {
      for (const g of byParcel.get(`${l.block.trim()}/${l.parcel.trim()}`) ?? []) {
        if (!g.sources.has(l.source)) {
          best = g;
          bestDist = 0;
          break;
        }
      }
    }

    if (!best && l.lat != null && l.lng != null) {
      const cy = Math.floor(l.lat / CELL);
      const cx = Math.floor(l.lng / CELL);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          for (const g of grid.get(`${cy + dy}:${cx + dx}`) ?? []) {
            if (g.sources.has(l.source)) continue; // כלל 3
            const d = haversineMeters(
              { lat: l.lat, lng: l.lng },
              { lat: g.anchor.lat!, lng: g.anchor.lng! }
            );
            if (d <= PROXIMITY_METERS && d < bestDist) {
              best = g;
              bestDist = d;
            }
          }
        }
      }
    }

    if (best) {
      best.sources.add(l.source);
      best.size++;
      target.set(l.id, best.anchor.id);
    } else {
      addAnchor(l);
    }
  }

  return { target, groups };
}

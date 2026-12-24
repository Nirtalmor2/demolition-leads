// צבעי דחיפות ומקור — רק דרך טוקנים סמנטיים מ-globals.css (אין hex ברכיבים).

export interface UrgencyStyle {
  /** צבע ה-dot (CSS var) */
  color: string;
  badge: string;
  label: string;
}

export function urgencyOf(score: number): UrgencyStyle {
  if (score >= 85)
    return { color: "var(--urgency-critical)", badge: "bg-urgency-critical/15 text-urgency-critical ring-urgency-critical/30", label: "דחוף מאוד" };
  if (score >= 70)
    return { color: "var(--urgency-high)", badge: "bg-urgency-high/15 text-urgency-high ring-urgency-high/30", label: "דחוף" };
  if (score >= 55)
    return { color: "var(--urgency-medium)", badge: "bg-urgency-medium/15 text-urgency-medium ring-urgency-medium/30", label: "בינוני" };
  if (score >= 40)
    return { color: "var(--urgency-low)", badge: "bg-urgency-low/15 text-urgency-low ring-urgency-low/30", label: "נמוך" };
  return { color: "var(--urgency-none)", badge: "bg-urgency-none/15 text-urgency-none ring-urgency-none/30", label: "ארוך טווח" };
}

export const NEUTRAL_BADGE = "bg-neutral-tag/10 text-neutral-tag ring-neutral-tag/25";

export const SOURCE_BADGE: Record<string, string> = {
  URBAN_RENEWAL: "bg-source-renewal/12 text-source-renewal ring-source-renewal/30",
  DANGEROUS_BUILDING: "bg-source-dangerous/12 text-source-dangerous ring-source-dangerous/30",
  IPLAN_PLAN: "bg-source-iplan/12 text-source-iplan ring-source-iplan/30",
  DEMOLITION_PERMIT: "bg-source-permit/12 text-source-permit ring-source-permit/30",
  JERUSALEM_PERMIT: "bg-source-permit/12 text-source-permit ring-source-permit/30",
};

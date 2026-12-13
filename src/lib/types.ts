// טיפוס ליד כפי שמגיע מ-/api/leads (לצד הלקוח).
import type { Source, Stage, LeadStatus } from "./domain";

/** ליד נוסף לאותו נכס (ממקור אחר), כפי שמוצג על הליד הראשי. */
export interface RelatedLeadDTO {
  id: string;
  source: Source;
  stage: Stage;
  title: string;
  sourceStatus: string | null;
  firstSeenAt: string;
  lastChangedAt: string | null;
  missingSince: string | null;
}

export type LeadEventType =
  | "CREATED"
  | "STAGE_CHANGED"
  | "STATUS_CHANGED"
  | "REMOVED"
  | "RETURNED"
  | "USER_STATUS_CHANGED"
  | "USER_ASSIGNED";

export interface LeadEventDTO {
  id: string;
  leadId: string;
  type: LeadEventType;
  fromValue: string | null;
  toValue: string | null;
  actor?: string | null;
  createdAt: string;
}

export interface LeadDTO {
  id: string;
  source: Source;
  externalId: string;
  title: string;
  url: string | null;
  address: string | null;
  city: string | null;
  block: string | null;
  parcel: string | null;
  lat: number | null;
  lng: number | null;
  stage: Stage;
  expectedMonths: number | null;
  units: number | null;
  score: number;
  status: LeadStatus;
  assignee: string | null;
  developer: string | null;
  developerUrl: string | null;
  developerSource: "madlan" | "web" | null;
  sourceStatus: string | null;
  sourceDate: string | null; // תאריך היתר / הגשה במקור
  sourceDateKind: "היתר" | "הגשה" | null;
  firstSeenAt: string;
  lastSeenAt: string;
  lastChangedAt: string | null;
  missingSince: string | null;
  lastViewedAt: string | null;
  rawData?: string; // JSON גולמי מהמקור — מוחזר רק בכרטיס ליד בודד
  _count?: { notes: number };
  related?: RelatedLeadDTO[]; // ברשימה: לידים נוספים לאותו נכס
  dupes?: RelatedLeadDTO[]; // בכרטיס: לידים נוספים לאותו נכס
  dupeOf?: RelatedLeadDTO | null; // בכרטיס: הליד הראשי, אם הליד הזה מקובץ
  events?: LeadEventDTO[];
}

export interface NoteDTO {
  id: string;
  leadId: string;
  body: string;
  author: string | null;
  createdAt: string;
}

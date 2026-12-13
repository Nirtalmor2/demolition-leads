// חוזה אחיד לכל connector (סעיף 6 בתוכנית).
import type { NormalizedLead, Source } from "@/lib/domain";

// רשומה גולמית כפי שחזרה מהמקור (attributes + אולי geometry).
export type RawRecord = Record<string, unknown>;

/** הקשר ריצה: אזהרות שנרשמות ב-IngestRun.message (כשל חלקי — רשות/שאילתה שנכשלה). */
export interface FetchContext {
  warn(message: string): void;
}

export interface Connector {
  source: Source;
  /** שם תצוגה לוג/UI */
  label: string;
  /** משיכת כל הרשומות עם pagination פנימי */
  fetchRaw(ctx?: FetchContext): Promise<RawRecord[]>;
  /** נירמול רשומה גולמית לליד. מחזיר null אם הרשומה לא רלוונטית/לא תקינה. */
  toLead(raw: RawRecord): NormalizedLead | null;
  /**
   * אופציונלי: בדיקה על ה-rawData השמור של ליד קיים — האם הוא עדיין עונה על כללי הסינון.
   * ליד שלא חזר מהמקור ונכשל בבדיקה "סונן" (הכללים השתנו), ולא "הוסר מהמקור":
   * אם לא עבדו עליו — נמחק; אם עבדו עליו — נשאר כמו שהוא.
   */
  isStillRelevant?(storedRaw: RawRecord): boolean;
}

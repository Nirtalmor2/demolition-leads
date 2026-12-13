// Connector 3 — תכניות iplan / מבא"ת (IPLAN_PLAN). עומק ארצי (סעיף 6.3).
// מקור: שכבת "קווים כחולים — תכניות מקוונות" של מנהל התכנון (ArcGIS REST, ללא token).
//
// סינון (גרסה 2): רק תכניות שעוסקות בהריסה/התחדשות — תמ"א 38, פינוי-בינוי, התחדשות עירונית,
// הריסה, חיזוק מבנים — שעודכנו מ-2022, ובשלב הפקדה/אישור.
//   • ה-WAF של iplan חוסם שאילתות ארוכות (404), לכן כל מילת מפתח היא שאילתה קצרה נפרדת.
//   • LIKE של השרת גס; הסינון המדויק נעשה בקוד (isRelevantText) על שם + מטרות התכנית.
//   • בעבר: LIKE '%38%' תפס "חלקה 38", "גוש 10138", "טב/3835" — כ-80% רעש.
import { arcgisQueryAll, featureToRaw } from "./arcgis";
import { geometryToLatLng } from "@/lib/geo";
import type { Connector, FetchContext, RawRecord } from "./types";
import type { NormalizedLead, Stage } from "@/lib/domain";

const LAYER_URL =
  "https://ags.iplan.gov.il/arcgisiplan/rest/services/PlanningPublic/Xplan/MapServer/1";

const OUT_FIELDS = [
  "pl_number",
  "pl_name",
  "station_desc",
  "internet_short_status",
  "plan_county_name",
  "entity_subtype_desc",
  "pl_objectives",
  "pq_authorised_quantity_120",
  "pl_url",
  "last_update_date",
].join(",");

/** תכניות שעודכנו לפני כן לא נמשכות (רובן ישנות ולא רלוונטיות). */
export const MIN_UPDATE_DATE = "2022-01-01";
const MIN_UPDATE_MS = Date.parse(`${MIN_UPDATE_DATE}T00:00:00Z`);

const KEYWORDS = [
  'תמ"א 38',
  "תמא 38",
  "38/2",
  "פינוי",
  "התחדשות עירונית",
  "הריס",
  "חיזוק",
];

const WHERE_CLAUSES = KEYWORDS.map(
  (k) =>
    `(pl_name LIKE '%${k}%' OR pl_objectives LIKE '%${k}%') AND ` +
    `last_update_date >= timestamp '${MIN_UPDATE_DATE} 00:00:00'`
);

/** הסינון המדויק: נושאי התחדשות — על שם התכנית + מטרותיה. */
export const RENEWAL_RE =
  /תמ["'״׳]{0,2}א\s*38|38\s*\/\s*2|פינוי[\s-]*ו?\s*בינוי|התחדשות\s+עירונית|חיזוק\s+(?:ה?מבנ|בני|מפני)/;

/**
 * הריסה: "הריס" לבד במטרות הוא לרוב נוסח סטנדרטי ("קביעת הוראות הריסה לבנייה חורגת") — רעש.
 * לכן הריסה נחשבת רק בשם התכנית, או כ"הריסת מבנה/בניין קיים" במטרות.
 */
const DEMOLITION_NAME_RE = /הריס/;
const DEMOLITION_OBJ_RE = /הריסת\s+(?:ה)?(?:מבנ\S*|בני\S*|בנין\S*|בינוי)\s+(?:ה)?קיימ/;

export function isRelevantText(name: string, objectives: string): boolean {
  return (
    RENEWAL_RE.test(`${name} ${objectives}`) ||
    DEMOLITION_NAME_RE.test(name) ||
    DEMOLITION_OBJ_RE.test(objectives)
  );
}

const APPROVED = new Set(["פרסום אישור", "התכנית אושרה"]);
const DEPOSITED = new Set(["פרסום הפקדה", "בתהליך הפקדה", "בתהליך אישור"]);

// מחזיר Stage רק עבור הפקדה/אישור; אחרת null (מסונן החוצה).
// "בתהליך אישור" = עוד לא אושרה → DEPOSITED.
export function mapStage(status: unknown): Stage | null {
  const s = String(status ?? "").trim();
  if (APPROVED.has(s)) return "APPROVED";
  if (DEPOSITED.has(s)) return "DEPOSITED";
  return null;
}

function toInt(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/** האם הרשומה עונה על כללי הסינון הנוכחיים (משמש גם לניקוי לידים ישנים שנכנסו בכללים קודמים). */
export function isRelevantPlan(raw: RawRecord): boolean {
  if (!mapStage(raw.internet_short_status)) return false;
  const updated = Number(raw.last_update_date);
  if (!Number.isFinite(updated) || updated < MIN_UPDATE_MS) return false;
  return isRelevantText(String(raw.pl_name ?? ""), String(raw.pl_objectives ?? ""));
}

export const iplanConnector: Connector = {
  source: "IPLAN_PLAN",
  label: "תכניות מנהל התכנון (iplan)",

  async fetchRaw(ctx?: FetchContext): Promise<RawRecord[]> {
    const byPlan = new Map<string, RawRecord>();
    let failed = 0;
    for (const where of WHERE_CLAUSES) {
      try {
        const features = await arcgisQueryAll({
          layerUrl: LAYER_URL,
          where,
          outFields: OUT_FIELDS,
          returnGeometry: true,
          outSR: 2039,
          pageSize: 1000,
          maxPages: 20,
          orderByFields: "pl_number",
        });
        for (const f of features) {
          const raw = featureToRaw(f);
          const key = String(raw.pl_number ?? "").trim();
          if (key) byPlan.set(key, raw); // מהדורה אחרונה גוברת
        }
      } catch (err) {
        failed++;
        ctx?.warn(`שאילתת iplan נכשלה (${where.slice(0, 40)}…): ${String(err).slice(0, 120)}`);
      }
    }
    // כל השאילתות נכשלו → משיכה ריקה; זריקה מונעת סימון כל הלידים כ"הוסרו".
    if (failed === WHERE_CLAUSES.length) throw new Error("כל שאילתות iplan נכשלו");
    return [...byPlan.values()];
  },

  isStillRelevant: isRelevantPlan,

  toLead(raw: RawRecord): NormalizedLead | null {
    const planNumber = String(raw.pl_number ?? "").trim();
    if (!planNumber) return null;
    if (!isRelevantPlan(raw)) return null;

    const stage = mapStage(raw.internet_short_status)!;
    const ll = geometryToLatLng(raw.__geometry);

    return {
      source: "IPLAN_PLAN",
      externalId: planNumber,
      title: (raw.pl_name as string) || `תכנית ${planNumber}`,
      url: (raw.pl_url as string) || null,
      address: null,
      city: (raw.plan_county_name as string) || null,
      block: null,
      parcel: null,
      lat: ll?.lat ?? null,
      lng: ll?.lng ?? null,
      stage,
      units: toInt(raw.pq_authorised_quantity_120),
      // station_desc מפורט יותר מ-internet_short_status (למשל "הפקדה להתנגדויות/השגות")
      sourceStatus:
        (raw.station_desc as string) ||
        (raw.internet_short_status as string) ||
        null,
      rawData: raw,
    };
  },
};

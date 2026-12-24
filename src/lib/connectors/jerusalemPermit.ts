// Connector — תיקי היתר עם הריסה ובנייה מחדש, ירושלים (JERUSALEM_PERMIT).
// מקור: שכבת "התחדשות עירונית תמ"א 38" בשרת ה-GIS הציבורי של עיריית ירושלים. נקודות ITM (2039).
// מקור נפרד מת"א ולא עוד עיר באותו Source: ingest מסמן "הוסר" כל ליד של ה-Source שלא חזר במשיכה.
import { arcgisQueryAll, featureToRaw } from "./arcgis";
import { geometryToLatLng } from "@/lib/geo";
import { parseDmy } from "@/lib/domain";
import type { Connector, RawRecord } from "./types";
import type { NormalizedLead } from "@/lib/domain";

const LAYER_URL =
  "https://gisviewer.jerusalem.muni.il/arcgis/rest/services/BaseLayers/MapServer/63";
const CITY = "ירושלים";
/** תיקים והיתרים ישנים יותר לא מעניינים. */
const MIN_YEAR = 2025;

const OUT_FIELDS =
  "tik,address,neighborhood,units_exists,units_tosefet,open_,status,date,status_1,comment,harisaa";

const text = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

function toInt(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/** תיק היתר (לא תכנון מוקדם) עם הריסה, מ-2025 ואילך, שהבנייה בו עוד לא התחילה. */
export function isRelevantJerusalem(raw: RawRecord): boolean {
  const status = text(raw.status);
  if (!status || status.startsWith("תכנון")) return false;
  if (/בביצוע|בבני|הסתיימה/.test(text(raw.status_1))) return false;
  if (!text(raw.harisaa).startsWith("כן") && !/הריס/.test(text(raw.comment))) return false;
  const date = parseDmy(raw.date) ?? parseDmy(raw.open_);
  return date !== null && date.getUTCFullYear() >= MIN_YEAR;
}

export const jerusalemPermitConnector: Connector = {
  source: "JERUSALEM_PERMIT",
  label: "בקשות הריסה — ירושלים",

  async fetchRaw(): Promise<RawRecord[]> {
    const features = await arcgisQueryAll({
      layerUrl: LAYER_URL,
      outFields: OUT_FIELDS,
      outSR: 2039,
      pageSize: 1000,
      orderByFields: "OBJECTID",
    });
    return features.map(featureToRaw);
  },

  isStillRelevant: isRelevantJerusalem,

  toLead(raw: RawRecord): NormalizedLead | null {
    const tik = text(raw.tik);
    if (!tik || !isRelevantJerusalem(raw)) return null;

    const address = text(raw.address) || null;
    const status = text(raw.status);
    const ll = geometryToLatLng(raw.__geometry);

    return {
      source: "JERUSALEM_PERMIT",
      externalId: `${CITY}:${tik}`,
      title: `${address ?? "בקשת הריסה"} (${status})`,
      url: null,
      address,
      city: CITY,
      block: null,
      parcel: null,
      lat: ll?.lat ?? null,
      lng: ll?.lng ?? null,
      stage: "DEMOLITION_PERMIT",
      // סה"כ יח"ד בבניין החדש: קיימות + תוספת
      units: toInt(Number(raw.units_exists ?? 0) + Number(raw.units_tosefet ?? 0)),
      sourceStatus: status,
      rawData: raw,
    };
  },
};

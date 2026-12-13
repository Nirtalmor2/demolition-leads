import { describe, expect, it } from "vitest";
import { contentHashOf, storedRaw } from "@/lib/leadHash";
import { scoreFor, scoreLead } from "@/lib/domain";
import type { NormalizedLead } from "@/lib/domain";

const base: NormalizedLead = {
  source: "DANGEROUS_BUILDING",
  externalId: "תל אביב-יפו:1",
  title: "מבנה מסוכן — הרצל 1",
  url: null,
  address: "הרצל 1",
  city: "תל אביב-יפו",
  block: null,
  parcel: null,
  lat: 32.06,
  lng: 34.77,
  stage: "DANGEROUS_DECLARED",
  units: null,
  sourceStatus: "צו הריסה",
  rawData: {
    UniqueId: 1,
    t_ktovet: "הרצל 1",
    date_import: 1700000000000,
    __geometry: { x: 1, y: 2 },
    __fields: { id: "UniqueId" },
    Shape__Area: 12.5,
  },
};

const withRaw = (patch: Record<string, unknown>): NormalizedLead => ({
  ...base,
  rawData: { ...(base.rawData as object), ...patch },
});

describe("storedRaw", () => {
  it("drops geometry, internal and shape fields", () => {
    const raw = storedRaw(base);
    expect(raw).not.toHaveProperty("__geometry");
    expect(raw).not.toHaveProperty("__fields");
    expect(raw).not.toHaveProperty("Shape__Area");
    expect(raw).toHaveProperty("t_ktovet", "הרצל 1");
  });
});

describe("contentHashOf", () => {
  it("is stable for identical content", () => {
    expect(contentHashOf(base)).toBe(contentHashOf({ ...base }));
  });

  it("ignores volatile and dropped fields", () => {
    const h = contentHashOf(base);
    expect(contentHashOf(withRaw({ date_import: 1800000000000 }))).toBe(h);
    expect(contentHashOf(withRaw({ __geometry: { x: 9, y: 9 } }))).toBe(h);
    expect(contentHashOf(withRaw({ Shape__Area: 99 }))).toBe(h);
  });

  it("ignores floating-point noise in coordinates", () => {
    expect(contentHashOf({ ...base, lat: 32.06 + 1e-9 })).toBe(contentHashOf(base));
  });

  it("changes when meaningful fields change", () => {
    const h = contentHashOf(base);
    expect(contentHashOf({ ...base, sourceStatus: "צו חיזוק" })).not.toBe(h);
    expect(contentHashOf(withRaw({ t_ktovet: "הרצל 3" }))).not.toBe(h);
  });
});

describe("scoreLead", () => {
  it("uses the stage base and a units bonus, capped at 100", () => {
    expect(scoreLead("PLANNING")).toBe(20);
    expect(scoreLead("APPROVED", 150)).toBe(65);
    expect(scoreLead("DANGEROUS_DECLARED", 1000)).toBe(100);
  });
});

describe("scoreFor (status-aware urgency)", () => {
  const d = (sourceStatus: string) =>
    scoreFor({ source: "DANGEROUS_BUILDING", stage: "DANGEROUS_DECLARED", sourceStatus });
  const p = (sourceStatus: string) =>
    scoreFor({ source: "DEMOLITION_PERMIT", stage: "DEMOLITION_PERMIT", sourceStatus, units: 30 });

  it("ranks dangerous-building orders by how close they are to demolition", () => {
    expect(d("צו 7 - הריסה מיידית")).toBe(95);
    expect(d("הודעה לפי סעיף 4 - הריסה")).toBe(95);
    expect(d("צו 7 - פינוי מיידי")).toBe(85);
    expect(d("צו 3 - בדיקת מהנדס פרטי")).toBe(70);
    expect(d("הודעה לפי 3 קירות תומכים")).toBe(55);
    expect(d("הודעה לפי סעיף 4 - אטימה")).toBe(55);
  });

  it("drops permits whose building is already under construction or finished", () => {
    expect(p("בבניה · היתר 20240334")).toBe(10);
    expect(p("קיימת לפחות תעודת גמר אחת · היתר 1")).toBe(10);
    expect(p("קיים היתר · היתר 1")).toBeGreaterThan(p("בתהליך היתר"));
  });

  it("leaves other sources on the stage-based score", () => {
    expect(scoreFor({ source: "IPLAN_PLAN", stage: "APPROVED", units: 150 })).toBe(scoreLead("APPROVED", 150));
  });
});

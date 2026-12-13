import { describe, expect, it } from "vitest";
import { contentHashOf, storedRaw } from "@/lib/leadHash";
import { scoreLead } from "@/lib/domain";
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

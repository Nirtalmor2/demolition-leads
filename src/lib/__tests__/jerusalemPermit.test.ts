import { describe, expect, it } from "vitest";
import { jerusalemPermitConnector as c } from "@/lib/connectors/jerusalemPermit";
import { NormalizedLeadSchema, parseDmy, scoreFor, sourceDateOf } from "@/lib/domain";

const rec = (patch: Record<string, unknown> = {}) => ({
  tik: "15834",
  address: "רייכמן 44 ",
  neighborhood: "בית ישראל",
  units_exists: null,
  units_tosefet: null,
  open_: "12/11/2026",
  status: "נפתח תיק היתר",
  date: "12/11/2026",
  status_1: null,
  comment: null,
  harisaa: "כן",
  __geometry: { x: 221250.16, y: 633070.49 },
  ...patch,
});

describe("jerusalem permits", () => {
  it("maps a record to a valid lead inside Jerusalem", () => {
    const lead = c.toLead(rec({ units_exists: 4, units_tosefet: 7 }))!;
    expect(NormalizedLeadSchema.safeParse(lead).success).toBe(true);
    expect(lead).toMatchObject({
      externalId: "ירושלים:15834",
      title: "רייכמן 44 (נפתח תיק היתר)",
      address: "רייכמן 44",
      city: "ירושלים",
      units: 11,
    });
    expect(lead.lat).toBeCloseTo(31.79, 1);
    expect(lead.lng).toBeCloseTo(35.22, 1);
  });

  it.each([
    ["before 2025", { date: "31/12/2024", open_: "31/12/2024" }],
    ["no readable date", { date: null, open_: " " }],
    ["planning only", { status: "תכנון - טרם כניסה לרישוי" }],
    ["no demolition", { harisaa: "לא" }],
    ["construction started", { status_1: "בביצוע" }],
    ["no file number", { tik: " " }],
  ])("drops: %s", (_name, patch) => {
    expect(c.toLead(rec(patch))).toBeNull();
  });

  it("uses the status date: a permit issued in 2025 on an older file is kept", () => {
    const raw = rec({ open_: "01/02/2021", date: "05/03/2025", status: "הופק הוצא היתר" });
    expect(c.toLead(raw)).not.toBeNull();
    expect(c.isStillRelevant!(raw)).toBe(true);
    const sd = sourceDateOf("JERUSALEM_PERMIT", raw);
    expect(sd.kind).toBe("היתר");
    expect(sd.date?.toISOString().slice(0, 10)).toBe("2025-03-05");
  });

  it("scores an issued permit above an open file", () => {
    const base = { source: "JERUSALEM_PERMIT", stage: "DEMOLITION_PERMIT" as const };
    expect(scoreFor({ ...base, sourceStatus: "הופק הוצא היתר" })).toBeGreaterThan(
      scoreFor({ ...base, sourceStatus: "נפתח תיק היתר" })
    );
  });

  it("parseDmy rejects impossible and free-text dates", () => {
    expect(parseDmy("31/02/2025")).toBeNull();
    expect(parseDmy("נפתח תיק רישוי")).toBeNull();
    expect(parseDmy("7.7.13")?.toISOString().slice(0, 10)).toBe("2013-07-07");
  });
});

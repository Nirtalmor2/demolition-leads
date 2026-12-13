import { describe, expect, it } from "vitest";
import { computeGroups, type Row } from "@/lib/dedupCore";

let n = 0;
const row = (patch: Partial<Row>): Row => ({
  id: `id${++n}`,
  source: "URBAN_RENEWAL",
  block: null,
  parcel: null,
  lat: 32.08,
  lng: 34.78,
  score: 50,
  status: "NEW",
  firstSeenAt: new Date("2026-06-01"),
  missingSince: null,
  dupeOfId: null,
  _count: { notes: 0 },
  ...patch,
});

// ~0.0003° ≈ 33 מ'; ~0.002° ≈ 220 מ'
describe("computeGroups", () => {
  it("groups nearby leads from different sources under the most urgent one", () => {
    const a = row({ source: "URBAN_RENEWAL", score: 60 });
    const b = row({ source: "DEMOLITION_PERMIT", score: 88, lat: 32.0803 });
    const { target } = computeGroups([a, b]);
    expect(target.get(b.id)).toBeNull(); // ראשי
    expect(target.get(a.id)).toBe(b.id);
  });

  it("does not group leads from the same source", () => {
    const a = row({ source: "IPLAN_PLAN" });
    const b = row({ source: "IPLAN_PLAN", lat: 32.0801 });
    const { target } = computeGroups([a, b]);
    expect(target.get(a.id)).toBeNull();
    expect(target.get(b.id)).toBeNull();
  });

  it("does not group distant leads", () => {
    const a = row({ source: "URBAN_RENEWAL" });
    const b = row({ source: "IPLAN_PLAN", lat: 32.082 });
    const { target } = computeGroups([a, b]);
    expect(target.get(b.id)).toBeNull();
  });

  it("never hides a lead someone worked on", () => {
    const worked = row({ source: "URBAN_RENEWAL", score: 30, status: "CONTACTED" });
    const hot = row({ source: "DEMOLITION_PERMIT", score: 88 });
    const noted = row({ source: "IPLAN_PLAN", score: 50, _count: { notes: 2 } });
    const { target } = computeGroups([worked, hot, noted]);
    expect(target.get(worked.id)).toBeNull();
    expect(target.get(noted.id)).toBeNull();
  });

  it("groups by block/parcel even without coordinates", () => {
    const a = row({ source: "URBAN_RENEWAL", lat: null, lng: null, block: "6106", parcel: "12" });
    const b = row({ source: "IPLAN_PLAN", lat: null, lng: null, block: "6106 ", parcel: "12", score: 40 });
    const { target } = computeGroups([a, b]);
    expect(target.get(b.id)).toBe(a.id);
  });
});

import { describe, expect, it } from "vitest";
import { sourceDateOf } from "@/lib/domain";

describe("sourceDateOf", () => {
  it("ת\"א: תאריך ההיתר גובר על תאריך פתיחת הבקשה", () => {
    const r = sourceDateOf("DEMOLITION_PERMIT", {
      permission_date: Date.UTC(2023, 2, 28),
      open_request: Date.UTC(2022, 5, 2),
    });
    expect(r.kind).toBe("היתר");
    expect(r.date?.toISOString().slice(0, 10)).toBe("2023-03-28");
  });

  it("ת\"א: בלי היתר — תאריך פתיחת הבקשה", () => {
    const r = sourceDateOf("DEMOLITION_PERMIT", { permission_date: null, open_request: Date.UTC(2025, 0, 15) });
    expect(r.kind).toBe("הגשה");
    expect(r.date?.toISOString().slice(0, 10)).toBe("2025-01-15");
  });

  it("ערי המרכז: תאריך הגשה בפורמט dd/mm/yyyy", () => {
    const r = sourceDateOf("CITY_PERMIT", { submitted: "07/03/2025" });
    expect(r.kind).toBe("הגשה");
    expect(r.date?.toISOString().slice(0, 10)).toBe("2025-03-07");
  });

  it("מבנה מסוכן / נתון חסר — אין תאריך", () => {
    expect(sourceDateOf("DANGEROUS_BUILDING", { date_import: "06/12/2026" })).toEqual({ date: null, kind: null });
    expect(sourceDateOf("DEMOLITION_PERMIT", {})).toEqual({ date: null, kind: null });
    expect(sourceDateOf("CITY_PERMIT", { submitted: "" })).toEqual({ date: null, kind: null });
  });
});

import { describe, expect, it } from "vitest";
import {
  isCandidateType,
  isDemolitionRequest,
  isDemolitionText,
  parseRequestPage,
  requestStatus,
  toRaw,
} from "@/lib/connectors/complotParse";
import { complotConnector } from "@/lib/connectors/complot";
import { NormalizedLeadSchema, scoreFor } from "@/lib/domain";

// דף בקשה מקוצר במבנה של Complot (נתונים בדויים)
const PAGE = `
<div class="navbar-title"><h5 class="result-title" translatable-text>מספר הבקשה:</h5>
<h5>202600038</h5></div>
<div class="navbar-title"><h5 class="result-title" translatable-text>כתובת:</h5>
<h5>הדוגמה 13 רמת-גן</h5></div>
<div class="row" id="info-main" tabindex="-1"><table><tbody>
<tr><td class="title">מספר תיק בניין</td><td><a href="javascript:getBuilding(1)">17547000</a></td></tr>
<tr><td class="title">סוג הבקשה</td><td>בקשה להיתר</td></tr>
<tr><td class="title">תיאור הבקשה</td><td>מגורים צמוד קרקע חדשה+הריסה</td></tr>
<tr><td class="title">מספר היתר</td><td></td></tr>
<tr><td class="title">סך מספר יחידות דיור המבוקשות</td><td>2</td></tr>
</tbody></table></div>
<div class="row" id="mahut" tabindex="-1"><table><tbody>
<tr><td>&#8207;הריסת בית קיים והקמת בית חדש דו קומתי ,כולל ממ&quot;ד</td></tr>
</tbody></table></div>
<div class="row" id="baaley-inyan" tabindex="-1"><table><tbody>
<tr><td class="title">מבקש</td><td>ישראל ישראלי</td></tr>
<tr><td class="title">עורך</td><td>אדריכל לדוגמה</td></tr>
</tbody></table></div>
<div class="row" id="gushim-helkot" tabindex="-1"><table><tbody>
<tr><td><a href="#"></a></td><td>6179</td><td>168</td><td></td><td>מגורים</td></tr>
</tbody></table></div>
<div class="row" id="events" tabindex="-1"><table><tbody>
<tr><td>נוכחי</td><td>שליחת החלטה למבקש</td><td>07/06/2026</td><td></td></tr>
<tr><td>סגור</td><td>מאשרים בתנאים</td><td>02/06/2026</td><td>07/06/2026</td></tr>
<tr><td>סגור</td><td>פתיחת בקשה להיתר</td><td>11/01/2026</td><td>19/01/2026</td></tr>
</tbody></table></div>
<div class="row" id="vaada" tabindex="-1"></div>`;

describe("complot page parsing", () => {
  it("parses sections", () => {
    const p = parseRequestPage(PAGE)!;
    expect(p.requestNum).toBe("202600038");
    expect(p.address).toBe("הדוגמה 13 רמת-גן");
    expect(p.info["תיאור הבקשה"]).toBe("מגורים צמוד קרקע חדשה+הריסה");
    expect(p.mahut).toContain('הריסת בית קיים והקמת בית חדש דו קומתי ,כולל ממ"ד');
    expect(p.parties).toEqual([
      { role: "מבקש", name: "ישראל ישראלי" },
      { role: "עורך", name: "אדריכל לדוגמה" },
    ]);
    expect([p.gush, p.helka]).toEqual(["6179", "168"]);
    expect(p.events).toHaveLength(3);
  });

  it("returns null for a page that is not a request", () => {
    expect(parseRequestPage("<html>שגיאה</html>")).toBeNull();
  });

  it("builds a schema-valid lead", () => {
    const raw = toRaw(parseRequestPage(PAGE)!, { siteId: 3, city: "רמת גן" }, "בקשה להיתר");
    expect(raw.applicant).toBe("ישראל ישראלי");
    expect(raw.submitted).toBe("11/01/2026");
    expect(raw.status).toBe("אושרה בוועדה");
    const lead = complotConnector.toLead(raw);
    expect(NormalizedLeadSchema.safeParse(lead).success).toBe(true);
    expect(lead?.externalId).toBe("3:202600038");
    expect([lead?.block, lead?.parcel, lead?.units]).toEqual(["6179", "168", 2]);
    expect(scoreFor(lead!)).toBeGreaterThanOrEqual(85);
  });
});

describe("complot demolition detection", () => {
  it.each([
    "הריסת בית קיים והקמת בית חדש",
    "מגורים צמוד קרקע חדשה+הריסה",
    "הריסת מבנה קיים ובניית בניין מגורים בן 8 קומות",
    'תמ"א 38/2 הריסה ובנייה מחדש',
    "הריסת הבניין הקיים",
  ])("demolition: %s", (t) => expect(isDemolitionText(t)).toBe(true));

  it.each([
    "הריסת קיר פנימי ופתיחת חלון",
    "הריסת פרגולה קיימת",
    "הריסת מדרגות חיצוניות",
    "תוספת בנייה על הגג",
    "שינויים פנימיים בדירה",
  ])("not demolition: %s", (t) => expect(isDemolitionText(t)).toBe(false));

  it("falls back to the request type only when there is no description", () => {
    expect(isDemolitionRequest({ request_type: 'בקשה לתמ"א 38 - הריסה ובנייה' })).toBe(true);
    expect(
      isDemolitionRequest({ request_type: 'בקשה לתמ"א 38 - הריסה ובנייה', mahut: "שינוי להיתר: הזזת עמודים" })
    ).toBe(false);
  });

  it("skips request types that cannot include demolition", () => {
    expect(isCandidateType("בקשה להיתר - רישוי מלא")).toBe(true);
    expect(isCandidateType('בקשה לתמ"א 38 - הריסה ובנייה')).toBe(true);
    expect(isCandidateType("בקשה למידע")).toBe(false);
    expect(isCandidateType("בקשה להיתר - רישוי מקוצר")).toBe(false);
    expect(isCandidateType("בקשה לתשריט בית משותף")).toBe(false);
  });
});

describe("complot status", () => {
  const ev = (...d: string[]) => d.map((desc) => ({ state: "סגור", desc, date: "01/01/2026" }));
  it.each([
    [{}, [], "בתהליך היתר"],
    [{}, ev("מאשרים בתנאים"), "אושרה בוועדה"],
    [{ "מספר היתר": "20260012" }, ev("מאשרים בתנאים"), "קיים היתר · היתר 20260012"],
    [{ "מספר היתר": "20260012" }, ev("תחילת עבודות"), "בבניה · היתר 20260012"],
    [{}, ev("ביטול בקשה"), "בוטלה"],
  ])("%j %j → %s", (info, events, expected) => {
    expect(requestStatus({ info: info as Record<string, string>, events })).toBe(expected);
  });

  it("finished and cancelled requests score low", () => {
    for (const st of ["בבניה · היתר 1", "בוטלה"]) {
      expect(scoreFor({ source: "CITY_PERMIT", stage: "DEMOLITION_PERMIT", sourceStatus: st })).toBeLessThan(40);
    }
  });
});

import { describe, expect, it } from "vitest";
import { iplanConnector, isRelevantText, mapStage } from "@/lib/connectors/iplan";
import { urbanRenewalConnector } from "@/lib/connectors/urbanRenewal";
import { dangerousBuildingsConnector } from "@/lib/connectors/dangerousBuildings";
import { demolitionPermitConnector } from "@/lib/connectors/demolitionPermit";
import { NormalizedLeadSchema } from "@/lib/domain";

const RECENT = Date.parse("2025-03-01T00:00:00Z");
const OLD = Date.parse("2019-03-01T00:00:00Z");

const plan = (patch: Record<string, unknown>) => ({
  pl_number: "507-1234567",
  pl_name: "תכנית",
  pl_objectives: "",
  internet_short_status: "פרסום אישור",
  station_desc: "אישור",
  plan_county_name: "רמת גן",
  last_update_date: RECENT,
  pq_authorised_quantity_120: 120,
  __geometry: null,
  ...patch,
});

describe("iplan relevance", () => {
  it.each([
    ['תוספת בנייה לפי תמ"א 38 ברח\' ביאליק', ""],
    ["פינוי בינוי שכונת נווה עוז", ""],
    ["מתחם הרצל", "התחדשות עירונית במתחם"],
    ["הריסה ובניה ברחוב עין צורים 18", ""],
    ["מגורים ברח' קק\"ל 26", "הריסת מבנים קיימים לטובת הקמת מבנה מגורים"],
  ])("accepts: %s", (name, obj) => {
    expect(isRelevantText(name, obj)).toBe(true);
  });

  it.each([
    ["שינוי קווי בניין גוש 17470 חלקה 38", "קביעת הוראות הריסה לבנייה חורגת"],
    ["גן לאומי חורשת טל ג/ 24386", ""],
    ["טב/3835 הקטנת קוי בנין", ""],
    ["מגרש 70 שכ' 38, רהט", "הוראות בעניין הריסת מבנים"],
  ])("rejects: %s", (name, obj) => {
    expect(isRelevantText(name, obj)).toBe(false);
  });

  it("maps statuses; 'in approval' is not yet approved", () => {
    expect(mapStage("פרסום אישור")).toBe("APPROVED");
    expect(mapStage("בתהליך אישור")).toBe("DEPOSITED");
    expect(mapStage("פרסום הפקדה")).toBe("DEPOSITED");
    expect(mapStage("בבדיקה תכנונית")).toBeNull();
  });

  it("toLead filters by stage, date and topic", () => {
    expect(iplanConnector.toLead(plan({ pl_name: "פינוי בינוי גורדון" }))).not.toBeNull();
    expect(iplanConnector.toLead(plan({ pl_name: "פינוי בינוי גורדון", last_update_date: OLD }))).toBeNull();
    expect(iplanConnector.toLead(plan({ pl_name: "פינוי בינוי גורדון", internet_short_status: "בבדיקה תכנונית" }))).toBeNull();
    expect(iplanConnector.toLead(plan({ pl_name: "שינוי קו בניין" }))).toBeNull();
  });

  it("isStillRelevant works on stored raw (no geometry)", () => {
    const stored = plan({ pl_name: "פינוי בינוי גורדון" });
    delete (stored as Record<string, unknown>).__geometry;
    expect(iplanConnector.isStillRelevant?.(stored)).toBe(true);
    expect(iplanConnector.isStillRelevant?.(plan({ pl_name: "גוש 38" }))).toBe(false);
  });
});

describe("connector toLead output is schema-valid", () => {
  it("urban renewal", () => {
    const lead = urbanRenewalConnector.toLead({
      MisparProject: 77,
      ShemMitcham: "מתחם הנביאים",
      Yeshuv: "חולון",
      TeurMaslul: "רשויות",
      codeStatusHarashut: 3,
      yachadMutzaRashut: 480,
      __geometry: null,
    });
    expect(NormalizedLeadSchema.safeParse(lead).success).toBe(true);
    expect(lead?.stage).toBe("APPROVED");
    expect(lead?.units).toBe(480);
    expect(lead?.sourceStatus).toBe("מאושרת לפני מימוש");
  });

  it("dangerous buildings", () => {
    const lead = dangerousBuildingsConnector.toLead({
      UniqueId: "A-1",
      t_ktovet: "הרצל 10",
      t_tzav: "צו הריסה",
      __city: "תל אביב-יפו",
      __fields: { id: "UniqueId", address: "t_ktovet", orderType: "t_tzav" },
      __geometry: null,
    });
    expect(NormalizedLeadSchema.safeParse(lead).success).toBe(true);
    expect(lead?.externalId).toBe("תל אביב-יפו:A-1");
    expect(lead?.title).toContain("הרצל 10");
  });

  it("demolition permit extracts floors/area from free text", () => {
    const raw: Record<string, unknown> = {
      request_num: "2024-555",
      addresses: "דיזנגוף 100",
      building_stage: "בתהליך היתר",
      tochen_bakasha: "הריסת מבנה. קומות להריסה: 3. שטח הריסה: 412.6 מ\"ר",
      yechidot_diyur: 24,
      __geometry: null,
    };
    const lead = demolitionPermitConnector.toLead(raw);
    expect(NormalizedLeadSchema.safeParse(lead).success).toBe(true);
    expect(raw.demolition_floors).toBe(3);
    expect(raw.demolition_area).toBe(413);
    expect(lead?.sourceStatus).toBe("בתהליך היתר");
  });

  it("returns null without an id", () => {
    expect(urbanRenewalConnector.toLead({})).toBeNull();
    expect(demolitionPermitConnector.toLead({ addresses: "x" })).toBeNull();
  });
});

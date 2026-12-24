import { describe, expect, it } from "vitest";
import { normalizeName } from "@/lib/session";
import { isUntracked } from "@/lib/untracked";

describe("isUntracked", () => {
  it("skips ניר and נירו, also with surrounding spaces", () => {
    for (const raw of ["ניר", "נירו", " ניר "]) {
      expect(isUntracked(normalizeName(raw)!)).toBe(true);
    }
  });
  it("keeps tracking every other name", () => {
    for (const name of ["דנה", "ניר כהן", "נירית", "שניר"]) {
      expect(isUntracked(name)).toBe(false);
    }
  });
});

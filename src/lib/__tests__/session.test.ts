import { beforeAll, describe, expect, it } from "vitest";
import {
  SESSION_MAX_AGE_SEC,
  createSessionToken,
  normalizeName,
  verifySessionToken,
} from "@/lib/session";

beforeAll(() => {
  process.env.SESSION_SECRET = "test-secret-0123456789-abcdefghij";
  process.env.APP_PASSWORD = "old-password";
});

describe("session token", () => {
  it("round-trips a Hebrew name", async () => {
    const t = await createSessionToken("ניר טלמור");
    const s = await verifySessionToken(t);
    expect(s?.name).toBe("ניר טלמור");
  });

  it("rejects a tampered payload", async () => {
    const t = await createSessionToken("alice");
    const [, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ n: "mallory", iat: Date.now() }))
      .toString("base64url");
    expect(await verifySessionToken(`${forged}.${sig}`)).toBeNull();
  });

  it("rejects a token signed with another secret", async () => {
    const t = await createSessionToken("alice");
    process.env.SESSION_SECRET = "a-different-secret-0123456789xyz";
    expect(await verifySessionToken(t)).toBeNull();
    process.env.SESSION_SECRET = "test-secret-0123456789-abcdefghij";
  });

  it("rejects existing tokens once the shared password changes", async () => {
    const t = await createSessionToken("alice");
    process.env.APP_PASSWORD = "new-password";
    expect(await verifySessionToken(t)).toBeNull();
    process.env.APP_PASSWORD = "old-password";
    expect((await verifySessionToken(t))?.name).toBe("alice");
  });

  it("expires after the max age", async () => {
    const issued = Date.now() - (SESSION_MAX_AGE_SEC + 60) * 1000;
    const t = await createSessionToken("alice", issued);
    expect(await verifySessionToken(t)).toBeNull();
  });

  it("rejects garbage", async () => {
    for (const v of [undefined, null, "", "abc", "a.", ".b", "x.y.z"]) {
      expect(await verifySessionToken(v)).toBeNull();
    }
  });
});

describe("normalizeName", () => {
  it("trims and collapses whitespace", () => {
    expect(normalizeName("  דנה   כהן ")).toBe("דנה כהן");
  });
  it("rejects too short / too long / non-strings", () => {
    expect(normalizeName(" א ")).toBeNull();
    expect(normalizeName("x".repeat(41))).toBeNull();
    expect(normalizeName(42)).toBeNull();
  });
});

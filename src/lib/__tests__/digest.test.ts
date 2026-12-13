import { describe, expect, it } from "vitest";

// digest.ts מייבא את ה-DB client; כתובת דמה מספיקה כי הבדיקה לא ניגשת ל-DB.
process.env.DATABASE_URL ||= "postgresql://u:p@localhost/db";

describe("renderDigestHtml", () => {
  it("escapes content and links each lead to its deep link", async () => {
    const { renderDigestHtml } = await import("@/lib/digest");
    const html = renderDigestHtml(
      [
        {
          id: "abc 1",
          title: 'בקשת הריסה — <script>"x"</script>',
          city: "תל אביב-יפו",
          source: "DEMOLITION_PERMIT",
          score: 88,
          what: "ליד חדש",
        },
      ],
      "https://example.test",
      3
    );
    expect(html).toContain('href="https://example.test/?lead=abc%201"');
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("ועוד 2 באפליקציה");
    expect(html).toContain('dir="rtl"');
  });
});

describe("sendDailyDigest", () => {
  it("does nothing when not configured", async () => {
    delete process.env.RESEND_API_KEY;
    const { sendDailyDigest } = await import("@/lib/digest");
    expect(await sendDailyDigest(new Date(), "https://x.test")).toEqual({
      sent: false,
      reason: "not-configured",
    });
  });
});

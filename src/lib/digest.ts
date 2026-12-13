// מייל יומי: לידים חמים שנוספו או השתנו בריצת ה-ingest האחרונה.
// פעיל רק אם הוגדרו RESEND_API_KEY ו-DIGEST_TO (נמענים מופרדים בפסיק). אין שינויים → אין מייל.
import { prisma } from "@/lib/db";
import { SOURCE_LABELS, STAGE_LABELS, type Source, type Stage } from "@/lib/domain";
import { relevantWhere } from "@/lib/leadQuery";

const MAX_ITEMS = 15;
const EVENT_TYPES = ["CREATED", "STAGE_CHANGED", "STATUS_CHANGED", "RETURNED"];

export interface DigestResult {
  sent: boolean;
  reason?: "not-configured" | "nothing-new" | "send-failed";
  items?: number;
  error?: string;
}

interface DigestItem {
  id: string; // הליד שיוצג (הראשי בקבוצה)
  title: string;
  city: string | null;
  source: string;
  score: number;
  what: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function describe(type: string, from: string | null, to: string | null): string {
  switch (type) {
    case "CREATED":
      return "ליד חדש";
    case "STAGE_CHANGED":
      return `שינוי שלב: ${STAGE_LABELS[from as Stage] ?? from ?? "—"} ← ${STAGE_LABELS[to as Stage] ?? to ?? "—"}`;
    case "STATUS_CHANGED":
      return `שינוי במקור: ${from ?? "—"} ← ${to ?? "—"}`;
    case "RETURNED":
      return "חזר להופיע במקור";
    default:
      return type;
  }
}

/** אוסף את הלידים החמים שהשתנו מאז `since`. */
export async function collectDigest(since: Date): Promise<DigestItem[]> {
  const events = await prisma.leadEvent.findMany({
    where: {
      createdAt: { gte: since },
      type: { in: EVENT_TYPES },
      // רק לידים רלוונטיים בדחיפות 70+ (לא בנייה שהסתיימה, לא תכנון ראשוני)
      lead: { AND: [relevantWhere(), { score: { gte: 70 } }] },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: {
      type: true,
      fromValue: true,
      toValue: true,
      lead: {
        select: { id: true, title: true, city: true, source: true, score: true, dupeOfId: true },
      },
    },
  });

  const byLead = new Map<string, DigestItem>();
  for (const e of events) {
    const id = e.lead.dupeOfId ?? e.lead.id; // קישור לליד הגלוי ברשימה
    if (byLead.has(id)) continue;
    byLead.set(id, {
      id,
      title: e.lead.title,
      city: e.lead.city,
      source: e.lead.source,
      score: e.lead.score,
      what: describe(e.type, e.fromValue, e.toValue),
    });
  }
  return [...byLead.values()].sort((a, b) => b.score - a.score).slice(0, MAX_ITEMS);
}

export function renderDigestHtml(items: DigestItem[], baseUrl: string, total: number): string {
  const rows = items
    .map(
      (i) => `<tr>
  <td style="padding:8px;border-bottom:1px solid #eee"><a href="${esc(`${baseUrl}/?lead=${encodeURIComponent(i.id)}`)}" style="color:#5b3fd1;font-weight:600;text-decoration:none">${esc(i.title)}</a><br>
  <span style="color:#666;font-size:12px">${esc(SOURCE_LABELS[i.source as Source] ?? i.source)}${i.city ? ` · ${esc(i.city)}` : ""}</span></td>
  <td style="padding:8px;border-bottom:1px solid #eee;font-size:13px">${esc(i.what)}</td>
  <td style="padding:8px;border-bottom:1px solid #eee;text-align:center;font-weight:700">${i.score}</td>
</tr>`
    )
    .join("");
  const more = total > items.length ? `<p style="color:#666">ועוד ${total - items.length} באפליקציה.</p>` : "";
  return `<div dir="rtl" style="font-family:Arial,sans-serif;max-width:640px">
<h2 style="margin:0 0 12px">לידים להריסות — עדכון יומי</h2>
<table style="border-collapse:collapse;width:100%">
<thead><tr style="text-align:right;color:#888;font-size:12px"><th style="padding:8px">ליד</th><th style="padding:8px">מה השתנה</th><th style="padding:8px">דחיפות</th></tr></thead>
<tbody>${rows}</tbody></table>${more}
<p><a href="${esc(baseUrl)}" style="color:#5b3fd1">פתיחת המערכת</a></p></div>`;
}

export async function sendDailyDigest(since: Date, baseUrl: string): Promise<DigestResult> {
  const key = process.env.RESEND_API_KEY;
  const to = (process.env.DIGEST_TO ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!key || to.length === 0) return { sent: false, reason: "not-configured" };

  const all = await collectDigest(since);
  if (all.length === 0) return { sent: false, reason: "nothing-new" };

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.DIGEST_FROM || "Leads <onboarding@resend.dev>",
      to,
      subject: `לידים להריסות: ${all.length} חמים חדשים/שהשתנו`,
      html: renderDigestHtml(all, baseUrl.replace(/\/$/, ""), all.length),
    }),
  });
  if (!res.ok) {
    return { sent: false, reason: "send-failed", error: `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}` };
  }
  return { sent: true, items: all.length };
}

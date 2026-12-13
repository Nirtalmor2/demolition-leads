// Connector — בקשות היתר עם הריסה בערי המרכז (CITY_PERMIT), ממערכת המידע ההנדסי Complot.
// זה הממשק הציבורי שאתרי "איתור בקשות" של העיריות משתמשים בו (ללא התחברות). לא API רשמי,
// והשרת חוסם (429) עומס — לכן משיכה עדינה: קריאה אחת בכל פעם עם הפסקה, ו-60 שניות המתנה בחסימה.
//
// משיכה הדרגתית עם מצב שמור (טבלת SourceCheck — ראו schema.prisma):
//   1. רשימה: לכל ועדה וסוג בקשה — מספרי הבקשות של השנה הנוכחית והקודמת (autocomplete לפי תחילית;
//      השרת מחזיר עד 10 תוצאות, לכן מפצלים לפי ספרה). בפעם הראשונה — הכל; אחר כך רק מעל המספר
//      האחרון שנמצא. בקשות חדשות נשמרות "ממתינות".
//   2. בדיקה: דף הבקשה של כל ממתינה (החדשות קודם) → הריסה? ליד. לא? לא נבדקת שוב.
//   3. רענון: לידים קיימים נבדקים שוב אחרי שבוע (סטטוס, היתר).
//   הכל בתוך תקציב זמן; מה שלא הספיק — בריצה הבאה (טעינה ראשונה: מקומית עם תקציב גדול).
//   לידים קיימים שלא רועננו מוחזרים מה-DB כמו שהם, כדי ש-ingest לא יסמן אותם "הוסרו".
// ה-DB נטען רק בזמן משיכה (dynamic import) — כך הפענוח וה-toLead נבדקים בלי DB.
import type { Connector, FetchContext, RawRecord } from "./types";
import type { NormalizedLead } from "@/lib/domain";
import {
  COMPLOT_SITES,
  isCandidateType,
  isDemolitionRequest,
  parseRequestPage,
  requestUrl,
  toRaw,
} from "./complotParse";

const SOURCE = "CITY_PERMIT";
const API = "https://handasi.complot.co.il/wsComplotPublicData/ComplotPublicData.asmx/";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

/** תקציב זמן לריצה (ms). ב-cron כל המקורות חולקים 300 שניות. לטעינה ראשונה מקומית — להגדיל. */
const TIME_BUDGET_MS = Number(process.env.COMPLOT_TIME_BUDGET_MS) || 150_000;
/** הפסקה מינימלית בין קריאות (ms): רשימות קלות, דפי בקשה כבדים. */
const LIST_GAP_MS = 300;
const PAGE_GAP_MS = 1_000;
/** ליד מתרענן מהמקור אחרי כמה ימים. */
const REFRESH_AFTER_DAYS = 7;
/** בקשה בלי תיאור (עוד לא נקלטה) נשארת ממתינה עד גיל כזה בימים. */
const EMPTY_RETRY_DAYS = 60;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class RateLimited extends Error {}

/** לקוח HTTP עדין: קריאה אחת בכל פעם, הפסקה ביניהן, המתנה של דקה בחסימה (429). */
class Gentle {
  private last = 0;
  calls = 0;
  async fetch(url: string, init: RequestInit, gap: number): Promise<Response> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const wait = this.last + gap - Date.now();
      if (wait > 0) await sleep(wait);
      this.last = Date.now();
      this.calls++;
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 30_000);
      try {
        const res = await fetch(url, {
          ...init,
          headers: { "User-Agent": UA, ...(init.headers ?? {}) },
          signal: ctl.signal,
          cache: "no-store",
        });
        if (res.status === 429) {
          if (attempt === 2) throw new RateLimited("429");
          await sleep(60_000);
          continue;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res;
      } catch (err) {
        if (err instanceof RateLimited || attempt === 2) throw err;
        await sleep(2_000 * (attempt + 1));
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error("unreachable");
  }
  async api<T>(endpoint: string, body: string): Promise<T> {
    const res = await this.fetch(
      API + endpoint,
      { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body },
      LIST_GAP_MS
    );
    return ((await res.json()) as { d: T }).d;
  }
}

type Item = { label: string; v: string };
type Site = (typeof COMPLOT_SITES)[number];

const keyOf = (siteId: number, num: string) => `${siteId}:${num}`;
const big = (s: string) => (/^\d+$/.test(s) ? BigInt(s) : BigInt(-1));

/** כל המספרים מסוג נתון שמתחילים בתחילית (השרת מחזיר עד 10 — מפצלים לפי ספרה). */
async function listPrefix(http: Gentle, site: number, type: string, prefix: string, deadline: number, out: Set<string>, depth = 0): Promise<boolean> {
  if (Date.now() > deadline) return false;
  const items = await http.api<Item[]>("GetBakashot", `{'site_id':'${site}','key':'${type}','prefix':'${prefix}'}`);
  if (items.length < 10 || depth >= 8) {
    for (const i of items) out.add(i.label);
    return true;
  }
  for (const i of items) if (i.label === prefix) out.add(i.label);
  for (const d of "0123456789") {
    if (!(await listPrefix(http, site, type, prefix + d, deadline, out, depth + 1))) return false;
  }
  return true;
}

/**
 * מספרים חדשים מעל `max`: התחילית של max בלי הספרה האחרונה, ואז התחיליות העוקבות עד שאחת ריקה.
 * מחזיר null אם נגמר הזמן באמצע.
 */
async function listAbove(http: Gentle, site: number, type: string, max: string, deadline: number): Promise<Set<string> | null> {
  const out = new Set<string>();
  let prefix = max.slice(0, -1);
  for (let step = 0; step < 50; step++) {
    const found = new Set<string>();
    if (!(await listPrefix(http, site, type, prefix, deadline, found))) return null;
    for (const n of found) if (big(n) > big(max)) out.add(n);
    if (found.size === 0 && step > 0) break;
    prefix = String(big(prefix) + BigInt(1)).padStart(prefix.length, "0");
  }
  return out;
}

/** תאריך dd/mm/yyyy → Date (או null). */
function parseDate(s: unknown): Date | null {
  const m = String(s ?? "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
}

export const complotConnector: Connector = {
  source: SOURCE,
  label: "בקשות הריסה — ערי המרכז",

  async fetchRaw(ctx?: FetchContext): Promise<RawRecord[]> {
    const { prisma } = await import("@/lib/db");
    const started = Date.now();
    const deadline = started + TIME_BUDGET_MS;
    const http = new Gentle();
    const now = () => new Date();
    let rateLimited = false;

    // SourceCheck דרך SQL (בלי תלות ב-client המחולל)
    const upsert = (key: string, relevant: boolean | null, value: string | null, checkedAt: Date | null) =>
      prisma.$executeRaw`
        INSERT INTO "SourceCheck" ("source","key","relevant","value","checkedAt")
        VALUES (${SOURCE}, ${key}, ${relevant}, ${value}, ${checkedAt})
        ON CONFLICT ("source","key") DO UPDATE SET "relevant"=EXCLUDED."relevant", "value"=EXCLUDED."value", "checkedAt"=EXCLUDED."checkedAt"`;
    const addPending = (keys: string[], type: string) =>
      keys.length
        ? prisma.$executeRaw`
            INSERT INTO "SourceCheck" ("source","key","relevant","value","checkedAt")
            SELECT ${SOURCE}, k, NULL, ${type}, NULL FROM unnest(${keys}::text[]) AS t(k)
            ON CONFLICT ("source","key") DO NOTHING`
        : Promise.resolve(0);

    // 1. רשימה
    const year = new Date().getFullYear();
    const years = [String(year - 1), String(year)];
    const state = new Map(
      (
        await prisma.$queryRaw<{ key: string; value: string | null }[]>`
          SELECT "key","value" FROM "SourceCheck" WHERE "source"=${SOURCE} AND "key" LIKE 'list:%'`
      ).map((r) => [r.key, r.value ?? ""])
    );
    let listed = 0;
    let listsDone = 0;
    let listsTotal = 0;
    for (const site of COMPLOT_SITES) {
      if (rateLimited || Date.now() > deadline) break;
      try {
        const types = (await http.api<Item[]>("GetBakashotTypes", JSON.stringify({ site_id: String(site.siteId) })))
          .filter((t) => isCandidateType(t.label));
        for (const t of types) {
          for (const y of years) {
            listsTotal++;
            const stateKey = `list:${site.siteId}:${t.v}:${y}`;
            const max = state.get(stateKey) ?? "";
            let nums: Set<string> | null;
            if (max) {
              nums = await listAbove(http, site.siteId, t.v, max, deadline);
            } else {
              nums = new Set();
              if (!(await listPrefix(http, site.siteId, t.v, y, deadline, nums))) nums = null;
            }
            if (!nums) break; // נגמר הזמן — הרשימה תושלם בריצה הבאה
            await addPending([...nums].map((n) => keyOf(site.siteId, n)), t.label);
            const newMax = [...nums, max].filter(Boolean).sort((a, b) => (big(a) < big(b) ? -1 : 1)).pop() ?? "";
            await upsert(stateKey, null, newMax, now());
            listed += nums.size;
            listsDone++;
          }
        }
      } catch (err) {
        if (err instanceof RateLimited) rateLimited = true;
        ctx?.warn(`${site.city}: כשל ברשימת הבקשות — ${String(err).slice(0, 100)}`);
      }
    }

    // 2+3. בדיקת ממתינות (החדשות קודם) ורענון לידים ותיקים
    const refreshBefore = new Date(Date.now() - REFRESH_AFTER_DAYS * 86_400_000);
    const todo = await prisma.$queryRaw<{ key: string; value: string | null; relevant: boolean | null }[]>`
      SELECT "key","value","relevant" FROM "SourceCheck"
      WHERE "source"=${SOURCE} AND "key" NOT LIKE 'list:%'
        AND ("relevant" IS NULL OR ("relevant" = true AND "checkedAt" < ${refreshBefore}))
      ORDER BY ("relevant" IS NULL) DESC, "key" DESC`;
    const sites = new Map(COMPLOT_SITES.map((s) => [s.siteId, s]));
    const out = new Map<string, RawRecord>();
    let checkedNew = 0;
    let refreshed = 0;
    let pageErrors = 0;
    for (const row of todo) {
      if (rateLimited || Date.now() > deadline) break;
      const [siteStr, num] = row.key.split(":");
      const site: Site | undefined = sites.get(Number(siteStr));
      if (!site) continue;
      try {
        const res = await http.fetch(requestUrl(site.siteId, num), {}, PAGE_GAP_MS);
        const page = parseRequestPage(await res.text());
        if (!page) throw new Error("דף לא תקין");
        const raw = toRaw(page, site, row.value ?? "");
        const relevant = isDemolitionRequest(raw);
        // בקשה טרייה בלי תיאור — אולי עוד לא נקלטה: נשארת ממתינה
        const empty = !raw.description && !raw.mahut;
        const submitted = parseDate(raw.submitted);
        const young = !submitted || Date.now() - submitted.getTime() < EMPTY_RETRY_DAYS * 86_400_000;
        if (row.relevant === null && empty && young) continue;
        await upsert(row.key, relevant, row.value, now());
        if (relevant) out.set(row.key, raw);
        if (row.relevant === null) checkedNew++;
        else refreshed++;
      } catch (err) {
        if (err instanceof RateLimited) rateLimited = true;
        pageErrors++;
      }
    }

    // לידים קיימים שלא רועננו בריצה הזו — נשארים כמו שהם
    const existing = await prisma.lead.findMany({ where: { source: SOURCE }, select: { externalId: true, rawData: true } });
    for (const l of existing) {
      if (out.has(l.externalId)) continue;
      const raw = JSON.parse(l.rawData) as RawRecord;
      if (isDemolitionRequest(raw)) out.set(l.externalId, raw);
    }

    const pending = todo.filter((r) => r.relevant === null).length - checkedNew;
    ctx?.warn(
      `רשימות: ${listsDone}/${listsTotal} · בקשות חדשות ברשימה: ${listed} · נבדקו: ${checkedNew}` +
        (pending > 0 ? ` (ממתינות ${pending})` : "") +
        ` · רוענו: ${refreshed} · שגיאות דף: ${pageErrors} · קריאות: ${http.calls}` +
        (rateLimited ? " · נחסם (429) — ימשיך בריצה הבאה" : "") +
        ` · ${Math.round((Date.now() - started) / 1000)} שניות`
    );
    return [...out.values()];
  },

  isStillRelevant: isDemolitionRequest,

  toLead(raw: RawRecord): NormalizedLead | null {
    const siteId = Number(raw.site_id);
    const num = String(raw.request_num ?? "").trim();
    if (!siteId || !num) return null;
    if (!isDemolitionRequest(raw)) return null;

    const address = (raw.address as string) || null;
    const status = (raw.status as string) || "בתהליך היתר";
    const units = Number(raw.units);

    return {
      source: SOURCE,
      externalId: keyOf(siteId, num),
      title: `בקשת הריסה — ${address ?? raw.city} (${status.split(" · ")[0]})`,
      url: requestUrl(siteId, num),
      address,
      city: (raw.city as string) || null,
      block: (raw.gush as string) || null,
      parcel: (raw.helka as string) || null,
      lat: null,
      lng: null,
      stage: "DEMOLITION_PERMIT",
      units: Number.isFinite(units) && units > 0 ? Math.round(units) : null,
      sourceStatus: status,
      rawData: raw,
    };
  },
};

// פענוח דף בקשה של מערכת המידע ההנדסי Complot (handasi.complot.co.il) — פונקציות טהורות, לבדיקות.
// הדף בנוי מאזורים עם id קבוע: info-main (מידע כללי), mahut (מהות), baaley-inyan (בעלי עניין),
// gushim-helkot (גוש וחלקה), events (אירועים).

/** ועדות מקומיות במרכז שמפרסמות בקשות ב-Complot (נבדק 13.12.2026: יש בקשות מ-2026). */
export const COMPLOT_SITES: { siteId: number; city: string }[] = [
  { siteId: 3, city: "רמת גן" },
  { siteId: 98, city: "גבעתיים" },
  { siteId: 75, city: "בני ברק" },
  { siteId: 81, city: "בת ים" },
  { siteId: 84, city: "פתח תקווה" },
  { siteId: 108, city: "ראשון לציון" },
  { siteId: 121, city: "הרצליה" },
  { siteId: 118, city: "רמת השרון" },
  { siteId: 13, city: "כפר סבא" },
  { siteId: 15, city: "רעננה" },
  { siteId: 33, city: "הוד השרון" },
  { siteId: 22, city: "רחובות" },
  { siteId: 87, city: "יבנה" },
  { siteId: 73, city: "אור יהודה" },
  { siteId: 104, city: "גני תקווה" },
  { siteId: 82, city: "מודיעין" },
  { siteId: 78, city: "אשדוד" },
];

/**
 * סוגי בקשות שלא יכולים לכלול הריסת מבנה (מידע, תשריטים, מסלול מקוצר, שינויים בהיתר קיים...).
 * כל השאר נבדקים — ההחלטה הסופית לפי תיאור הבקשה.
 */
const SKIP_TYPE_RE =
  /מידע|תשריט|טאבו|מעון|סוכך|שילוט|פטור|ממ"ד|פקדון|פיקדון|חניות|הנחיות|דיווח|סמכות|שינוי|עסק|הרשאה|כללי|מסמכים|שימור|מצומצמת|מקוצר|עקרונית|מקדמית|מקדים|תיאום|פרטנית|שולחן עגול|תהליך ציבורי|דרכים/;

export function isCandidateType(label: string): boolean {
  return !SKIP_TYPE_RE.test(label);
}

/** הריסה של אלמנט קטן (קיר, פרגולה, מדרגות...) — לא עבודה לקבלן הריסה. */
const SMALL_OBJECT_RE =
  /^(?:של\s+)?ה?(?:קיר|קירות|מחיצ|פרגול|מצלל|גדר|מדרג|חלון|חלונות|דלת|ריצוף|מעקה|מרפס|סגיר|תוספת|חלק|ארוב|מחסן\s+בחצר|גג\s+רעפים|תקר)/;

/**
 * האם הטקסט מתאר הריסת מבנה: "הריסת בית קיים", "הריסת מבנה", "חדשה+הריסה"...
 * לא: "הריסת קיר", "הריסת פרגולה", "הריסת מדרגות".
 */
export function isDemolitionText(text: string): boolean {
  const re = /הריס[הת]?(?:\s+|$|[^\s֐-׿])([^\s,.;:)]*(?:\s+[^\s,.;:)]+)?)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const obj = (m[1] ?? "").trim();
    if (!obj || !SMALL_OBJECT_RE.test(obj)) return true;
  }
  return false;
}

export interface ComplotEvent {
  state: string;
  desc: string;
  date: string;
}

export interface ComplotRequest {
  requestNum: string;
  address: string | null;
  info: Record<string, string>;
  mahut: string;
  parties: { role: string; name: string }[];
  gush: string | null;
  helka: string | null;
  events: ComplotEvent[];
}

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/[‎‏]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** האזור שמתחיל ב-id הנתון ועד האזור הבא. */
function section(html: string, id: string): string {
  const start = html.indexOf(`id="${id}"`);
  if (start < 0) return "";
  const next = html.indexOf('<div class="row" id="', start + 10);
  return html.slice(start, next < 0 ? undefined : next);
}

/** שורות הטבלה כמערכי תאים (טקסט נקי). */
function rows(html: string): string[][] {
  const out: string[][] = [];
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
    const cells = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => decode(c[1]));
    if (cells.length) out.push(cells);
  }
  return out;
}

export function parseRequestPage(html: string): ComplotRequest | null {
  const clean = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, "");
  if (!clean.includes('id="info-main"')) return null;

  const info: Record<string, string> = {};
  for (const r of rows(section(clean, "info-main"))) {
    if (r.length >= 2 && r[0]) info[r[0]] = r[1];
  }

  const title = (label: string) => {
    const m = clean.match(new RegExp(`${label}</h5>\\s*<h5>([\\s\\S]*?)</h5>`));
    return m ? decode(m[1]) || null : null;
  };

  const gushRow = rows(section(clean, "gushim-helkot")).find((r) => r.length >= 3);
  return {
    requestNum: title("מספר הבקשה:") ?? "",
    address: title("כתובת:"),
    info,
    mahut: rows(section(clean, "mahut"))
      .map((r) => r.join(" "))
      .join(" ")
      .trim(),
    parties: rows(section(clean, "baaley-inyan"))
      .filter((r) => r.length >= 2)
      .map((r) => ({ role: r[0], name: r[1] })),
    gush: gushRow?.[1] || null,
    helka: gushRow?.[2] || null,
    events: rows(section(clean, "events"))
      .filter((r) => r.length >= 3)
      .map((r) => ({ state: r[0], desc: r[1], date: r[2] })),
  };
}

// סטטוסים — באותו נוסח של מקור ת"א, כדי שהסינון והניקוד המשותפים יעבדו (DONE_PERMIT_RE, relevantWhere).
const DONE_EVENT_RE = /תעודת גמר|טופס 4|אכלוס/;
const BUILDING_EVENT_RE = /תחילת עבודות|התחלת עבודות|היתר תחילת|פתיחת אתר/;
const CANCELLED_EVENT_RE = /ביטול בקשה|בקשה בוטלה|סגירת תיק|הבקשה נסגרה|נגנזה|גניזה/;
const APPROVED_EVENT_RE = /החלטה לאשר|מאשרים|אושרה בוועדה|אישור בתנאים/;

/** מצב הבקשה מתוך מספר ההיתר והאירועים. */
export function requestStatus(req: Pick<ComplotRequest, "info" | "events">): string {
  const permit = (req.info["מספר היתר"] ?? "").trim();
  const descs = req.events.map((e) => e.desc);
  let status: string;
  if (descs.some((d) => DONE_EVENT_RE.test(d))) status = "קיימת לפחות תעודת גמר אחת";
  else if (descs.some((d) => BUILDING_EVENT_RE.test(d))) status = "בבניה";
  else if (permit) status = "קיים היתר";
  else if (descs.some((d) => CANCELLED_EVENT_RE.test(d))) status = "בוטלה";
  else if (descs.some((d) => APPROVED_EVENT_RE.test(d))) status = "אושרה בוועדה";
  else status = "בתהליך היתר";
  return permit ? `${status} · היתר ${permit}` : status;
}

/** רשומה גולמית שטוחה לשמירה ב-rawData (בלי שדות "__" — נשמרת כמו שהיא ב-DB). */
export function toRaw(
  req: ComplotRequest,
  site: { siteId: number; city: string },
  requestType: string
): Record<string, unknown> {
  const names = (role: RegExp) =>
    [...new Set(req.parties.filter((p) => role.test(p.role)).map((p) => p.name))].join(", ") || null;
  const current = req.events.find((e) => e.state === "נוכחי") ?? req.events[0];
  const submitted = req.events.length ? req.events[req.events.length - 1].date : null;
  return {
    site_id: site.siteId,
    city: site.city,
    request_num: req.requestNum,
    request_type: requestType || req.info["סוג הבקשה"] || null,
    rishui_zamin_num: req.info["מספר הבקשה ברישוי זמין"] || null,
    building_file: req.info["מספר תיק בניין"] || null,
    main_use: req.info["שימוש עיקרי"] || null,
    description: req.info["תיאור הבקשה"] || null,
    mahut: req.mahut || null,
    applicant: names(/מבקש/),
    architect: names(/עורך/),
    address: req.address,
    gush: req.gush,
    helka: req.helka,
    units: req.info["סך מספר יחידות דיור המבוקשות"] || null,
    main_area: req.info["שטח עיקרי"] || null,
    permit_num: req.info["מספר היתר"] || null,
    permit_date: req.info["תאריך הפקת היתר"] || null,
    submitted,
    current_event: current ? `${current.desc} (${current.date})` : null,
    status: requestStatus(req),
  };
}

/** האם הבקשה (כרשומה שמורה) עוסקת בהריסת מבנה. */
export function isDemolitionRequest(raw: Record<string, unknown>): boolean {
  const text = [raw.description, raw.mahut].filter(Boolean).join(" ");
  if (text.trim()) return isDemolitionText(text);
  // אין תיאור בכלל — מסתמכים על סוג הבקשה (למשל בת ים: 'תמ"א 38 - הריסה ובנייה')
  return /הריס/.test(String(raw.request_type ?? ""));
}

export function requestUrl(siteId: number, requestNum: string): string {
  return (
    "https://handasi.complot.co.il/magicscripts/mgrqispi.dll?appname=cixpa&prgname=GetBakashaFile" +
    `&siteid=${siteId}&b=${encodeURIComponent(requestNum)}&arguments=siteId,b`
  );
}

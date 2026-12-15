/**
 * The latest notices from the two Metro Manila rail operators whose sites a
 * browser may read (their WordPress APIs answer any origin): LRT-1 (LRMC)
 * and LRT-2 (LRTA). Asked only when the visitor asks, at most once per page
 * life every half hour, without cookies or referrer, never stored. Titles
 * are shown as plain text with a link to the notice itself; nothing in them
 * is read as a date, a closure or a day off.
 */

export interface Notice {
  line: "LRT-1" | "LRT-2";
  title: string;
  /** "2026-12-12" as the operator dated the post. */
  date: string;
  url: string;
}

const SOURCES: { line: Notice["line"]; origin: string; query: string }[] = [
  { line: "LRT-1", origin: "https://lrmc.ph", query: "/wp-json/wp/v2/posts?per_page=3&_fields=date,link,title" },
  // LRT-2's feed is mostly daily operations reports; advisories are what matter
  { line: "LRT-2", origin: "https://www.lrta.gov.ph", query: "/wp-json/wp/v2/posts?per_page=3&search=advisory&_fields=date,link,title" },
];

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };

/** WordPress titles arrive HTML-escaped: decoded to text, any markup dropped. */
export function plainTitle(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
      if (code[0] === "#") {
        const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
      }
      return NAMED[code.toLowerCase()] ?? all;
    })
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

/** One operator's answer, strictly: anything unexpected is dropped, never shown. */
export function parseNotices(raw: unknown, line: Notice["line"], origin: string): Notice[] {
  if (!Array.isArray(raw)) throw new Error("malformed");
  const out: Notice[] = [];
  for (const post of raw.slice(0, 5)) {
    if (!post || typeof post !== "object") continue;
    const { date, link, title } = post as { date?: unknown; link?: unknown; title?: { rendered?: unknown } };
    if (typeof date !== "string" || !/^\d{4}-\d\d-\d\d/.test(date)) continue;
    if (typeof link !== "string" || !link.startsWith(`${origin}/`)) continue;
    if (!title || typeof title.rendered !== "string") continue;
    const text = plainTitle(title.rendered);
    if (text) out.push({ line, title: text, date: date.slice(0, 10), url: link });
  }
  return out;
}

let cached: { at: number; result: Promise<{ notices: Notice[]; failed: Notice["line"][] }> } | null = null;

export function railNotices(now = Date.now()): Promise<{ notices: Notice[]; failed: Notice["line"][] }> {
  if (cached && now - cached.at < 30 * 60_000) return cached.result;
  const result = Promise.all(
    SOURCES.map(async ({ line, origin, query }) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(origin + query, { credentials: "omit", referrerPolicy: "no-referrer", signal: controller.signal });
        if (!response.ok) throw new Error(String(response.status));
        return { line, notices: parseNotices(await response.json(), line, origin) };
      } catch {
        return { line, notices: null };
      } finally {
        clearTimeout(timer);
      }
    }),
  ).then((all) => ({
    notices: all.flatMap((a) => a.notices ?? []).sort((a, b) => b.date.localeCompare(a.date)),
    failed: all.filter((a) => a.notices === null).map((a) => a.line),
  }));
  cached = { at: now, result };
  // a failure is worth asking again next time, not in half an hour
  result.then((r) => {
    if (r.failed.length === SOURCES.length) cached = null;
  });
  return result;
}

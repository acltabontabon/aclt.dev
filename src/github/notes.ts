/**
 * Release notes, read as text. GitHub release bodies are Markdown with HTML
 * mixed in (banners, tables, <picture>). This turns them into a few plain
 * block types that the page renders as React text nodes, so nothing in a
 * release body can run, style the page or load anything: images and HTML are
 * dropped (their text kept), and only https links survive.
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "strong"; c: Inline[] }
  | { t: "em"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "link"; href: string; c: Inline[] };

export type NoteBlock =
  | { t: "heading"; level: number; c: Inline[] }
  | { t: "p"; c: Inline[] }
  | { t: "list"; ordered: boolean; items: Inline[][] }
  | { t: "quote"; label?: string; c: Inline[] }
  | { t: "code"; v: string };

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", middot: "·", mdash: "—", ndash: "–", hellip: "…", rarr: "→", larr: "←", times: "×", copy: "©" };

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return n > 31 && n < 0x110000 && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** Only absolute https links are kept as links. */
export function safeHref(raw: string): string | undefined {
  try {
    const url = new URL(decode(raw.trim()));
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** HTML inside the Markdown becomes Markdown or plain text. */
function flattenHtml(source: string): string {
  return (
    source
      // things that are only pictures, or never text
      .replace(/<(script|style|picture|svg|video|audio|iframe|object|template)\b[\s\S]*?<\/\1\s*>/gi, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(img|source|video|iframe|embed|input|meta|link)\b[^>]*>/gi, "")
      // markup that has a Markdown equivalent
      .replace(/<a\b[^>]*\bhref\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a\s*>/gi, (_, href: string, body: string) => `[${body}](${href})`)
      .replace(/<\/?(b|strong)\s*>/gi, "**")
      .replace(/<\/?(i|em)\s*>/gi, "*")
      .replace(/<\/?code\s*>/gi, "`")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<h([1-6])\b[^>]*>/gi, (_, n: string) => `\n\n${"#".repeat(Number(n))} `)
      .replace(/<li\b[^>]*>/gi, "\n- ")
      // anything that ends a block ends a paragraph
      .replace(/<\/(p|div|td|th|tr|li|h[1-6]|table|ul|ol|details|summary|blockquote)\s*>/gi, "\n\n")
      // and every other tag goes, its text stays
      .replace(/<\/?[a-z][^>]*>/gi, "")
  );
}

// Underscores inside a word are part of the word (snake_case, max_retry_count), and a closing mark
// never follows a space ("*.js and *.ts" is a glob, not emphasis): the same rules Markdown itself has.
// A link's address may hold one level of parentheses ("…/Foo_(bar)").
const INLINE =
  /(`[^`\n]+`)|(\*\*[^*\n]+?\*\*|(?<![A-Za-z0-9])__[^_\n]+?__(?![A-Za-z0-9]))|(\*[^*\s](?:[^*\n]*?[^*\s])?\*|(?<![A-Za-z0-9])_[^_\s](?:[^_\n]*?[^_\s])?_(?![A-Za-z0-9]))|(\[[^\]\n]*\]\((?:[^()\s]|\([^()\s]*\))*\))|(https:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/;

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let rest = source;
  const push = (v: string) => {
    if (!v) return;
    const last = out[out.length - 1];
    if (last?.t === "text") last.v += v;
    else out.push({ t: "text", v });
  };
  for (let guard = 0; rest && guard < 500; guard++) {
    const match = INLINE.exec(rest);
    if (!match) break;
    push(decode(rest.slice(0, match.index)));
    const [whole, code, strong, em, link, bare] = match;
    if (code) out.push({ t: "code", v: decode(code.slice(1, -1)) });
    else if (strong) out.push({ t: "strong", c: parseInline(strong.slice(2, -2)) });
    else if (em) out.push({ t: "em", c: parseInline(em.slice(1, -1)) });
    else if (link) {
      const split = link.lastIndexOf("](");
      const label = parseInline(link.slice(1, split));
      const href = safeHref(link.slice(split + 2, -1));
      if (href) out.push({ t: "link", href, c: label.length ? label : [{ t: "text", v: href }] });
      else label.forEach((part) => (part.t === "text" ? push(part.v) : out.push(part)));
    } else if (bare) {
      const href = safeHref(bare);
      if (href) out.push({ t: "link", href, c: [{ t: "text", v: bare.replace(/^https:\/\//, "") }] });
      else push(bare);
    }
    rest = rest.slice(match.index + whole.length);
  }
  push(decode(rest));
  return out;
}

const isBlank = (line: string) => line.trim() === "";

export function parseNotes(markdown: string, limit = 400): NoteBlock[] {
  // code is text: keep it away from the HTML flattening, put it back after
  const fenced: string[] = [];
  const source = markdown
    .replace(/\r\n?/g, "\n")
    .replace(/\ue000/g, "")
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, (block) => `\ue000${fenced.push(block) - 1}\ue000`);
  const lines = flattenHtml(source)
    .replace(/\ue000(\d+)\ue000/g, (_, n: string) => fenced[Number(n)] ?? "")
    // Markdown images, and links that only wrap an image
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .split("\n")
    .slice(0, 2000);
  const blocks: NoteBlock[] = [];
  let i = 0;
  while (i < lines.length && blocks.length < limit) {
    const line = lines[i];
    const trimmed = line.trim();
    if (isBlank(line) || /^([-*_])\s*(\1\s*){2,}$/.test(trimmed) || /^\|?\s*:?-{3,}/.test(trimmed)) {
      i++;
      continue;
    }
    const fence = /^(```|~~~)/.exec(trimmed);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++]);
      i++;
      blocks.push({ t: "code", v: body.join("\n").slice(0, 2000) });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(trimmed);
    if (heading) {
      const c = parseInline(heading[2]);
      if (c.length) blocks.push({ t: "heading", level: heading[1].length, c });
      i++;
      continue;
    }
    if (trimmed.startsWith(">")) {
      const body: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) body.push(lines[i++].trim().replace(/^>\s?/, ""));
      const alert = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i.exec(body[0] ?? "");
      const text = (alert ? body.slice(1) : body).join(" ").trim();
      if (text) blocks.push({ t: "quote", label: alert?.[1].toLowerCase(), c: parseInline(text) });
      continue;
    }
    const item = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/.exec(line);
    if (item) {
      const ordered = /\d/.test(item[2]);
      const items: Inline[][] = [];
      while (i < lines.length) {
        const next = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/.exec(lines[i]);
        if (next) {
          items.push(parseInline(next[3]));
          i++;
        } else if (!isBlank(lines[i]) && /^\s{2,}/.test(lines[i]) && items.length) {
          items[items.length - 1].push({ t: "text", v: " " }, ...parseInline(lines[i].trim()));
          i++;
        } else break;
      }
      blocks.push({ t: "list", ordered, items: items.filter((parts) => parts.length > 0) });
      continue;
    }
    const body: string[] = [];
    while (i < lines.length && !isBlank(lines[i]) && !/^(#{1,6}\s|>|```|~~~|\s*([-*+]|\d{1,3}[.)])\s)/.test(lines[i].trim())) {
      body.push(lines[i++].trim());
    }
    if (body.length === 0) {
      i++;
      continue;
    }
    // table rows read as text
    const text = body.join(" ").replace(/\s*\|\s*/g, "  ").trim();
    const c = parseInline(text);
    if (c.some((part) => part.t !== "text" || part.v.trim())) blocks.push({ t: "p", c });
  }
  return blocks;
}

const inlineText = (parts: Inline[]): string => parts.map((part) => ("v" in part ? part.v : inlineText(part.c))).join("");

/** Roughly how many lines a block takes, for cutting an excerpt. */
function weight(block: NoteBlock): number {
  if (block.t === "list") return block.items.reduce((sum, item) => sum + Math.ceil(inlineText(item).length / 90), 0);
  if (block.t === "code") return block.v.split("\n").length;
  if (block.t === "heading") return 1.5;
  return Math.ceil(inlineText(block.c).length / 90) + 0.5;
}

/** The first few lines' worth of blocks, and whether anything was left out. */
export function excerpt(blocks: NoteBlock[], lines: number): { blocks: NoteBlock[]; more: boolean } {
  const out: NoteBlock[] = [];
  let used = 0;
  for (const block of blocks) {
    const w = weight(block);
    if (used + w > lines && out.length > 0) {
      // a list can be cut part-way
      if (block.t === "list" && used < lines - 1) {
        const items: Inline[][] = [];
        for (const item of block.items) {
          used += Math.ceil(inlineText(item).length / 90);
          if (used > lines) break;
          items.push(item);
        }
        if (items.length) out.push({ ...block, items });
      }
      // a heading with nothing under it is noise
      while (out.length && out[out.length - 1].t === "heading") out.pop();
      return { blocks: out, more: true };
    }
    out.push(block);
    used += w;
  }
  return { blocks: out, more: false };
}

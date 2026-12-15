// Just enough of .xlsx to read a statistics table: the zip container, the
// shared strings and one sheet's cells, as rows of strings and numbers.
// No formulas, styles or dates (a statistical table's cells are what they
// say). Node only, no dependencies; a malformed file throws rather than
// returning something half-read.
import zlib from "node:zlib";

/** The files inside a zip archive, by name, decompressed on demand. */
export function unzip(buffer) {
  const buf = Buffer.from(buffer);
  // the end of central directory record: the last 0x06054b50 in the file
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip file");
  const entries = buf.readUInt16LE(eocd + 10);
  let at = buf.readUInt32LE(eocd + 16);
  const files = new Map();
  for (let n = 0; n < entries; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error("broken zip directory");
    const method = buf.readUInt16LE(at + 10);
    const compressed = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const extra = buf.readUInt16LE(at + 30);
    const comment = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLength);
    files.set(name, () => {
      if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error(`broken zip entry ${name}`);
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + compressed);
      if (method === 0) return data;
      if (method === 8) return zlib.inflateRawSync(data);
      throw new Error(`zip method ${method} not supported (${name})`);
    });
    at += 46 + nameLength + extra + comment;
  }
  return files;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
    e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e] ?? m),
  );

/** Text of every <t> inside a fragment (rich text runs are several), without phonetic guides (<rPh>, Japanese furigana). */
const textOf = (xml) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join("");

/** Column letters to a 0-based index: A → 0, AA → 26. */
function column(ref) {
  let n = 0;
  for (const ch of /^[A-Z]+/.exec(ref)[0]) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

/** The workbook's sheets, by name, each read into rows on demand. */
export function workbook(buffer) {
  const files = unzip(buffer);
  const read = (name) => {
    const f = files.get(name);
    if (!f) throw new Error(`missing ${name}`);
    return f().toString("utf8");
  };
  const strings = files.has("xl/sharedStrings.xml") ? [...read("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1])) : [];
  const rels = new Map(
    [...read("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)].map((m) => [/Id="([^"]+)"/.exec(m[0])[1], /Target="([^"]+)"/.exec(m[0])[1]]),
  );
  const sheets = new Map();
  for (const m of read("xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)) {
    const name = decode(/name="([^"]*)"/.exec(m[0])[1]);
    const rid = /r:id="([^"]+)"/.exec(m[0])[1];
    const target = rels.get(rid).replace(/^\/?xl\//, "").replace(/^\//, "");
    sheets.set(name, () => rows(read(`xl/${target}`), strings));
  }
  return sheets;
}

/** A sheet as rows of cells: strings, numbers, or null where empty. */
function rows(xml, strings) {
  const out = [];
  for (const r of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const index = Number(/\br="(\d+)"/.exec(r[1])?.[1] ?? out.length + 1) - 1;
    const row = [];
    for (const c of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const ref = /\br="([A-Z]+)\d+"/.exec(attrs)?.[1];
      const col = ref ? column(ref) : row.length;
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1];
      const body = c[2] ?? "";
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value = null;
      if (type === "s") value = strings[Number(v)] ?? null;
      else if (type === "inlineStr") value = textOf(body);
      else if (type === "str" || type === "e") value = v === undefined ? null : decode(v);
      else if (type === "b") value = v === "1";
      else if (v !== undefined) value = Number(v);
      row[col] = value;
    }
    out[index] = Array.from(row, (x) => x ?? null);
  }
  return Array.from(out, (x) => x ?? []);
}

/** A whole CSV file as rows of strings (RFC 4180 quoting). */
export function csv(text) {
  const out = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") row.push(cell), (cell = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) row.push(cell), out.push(row);
  return out;
}

/** Fetches a public file with an honest, anonymous user agent. Throws on anything but 200. */
export async function download(url, { as = "buffer" } = {}) {
  const response = await fetch(url, {
    headers: { "user-agent": "aclt.dev salary dataset refresh (static site; scripts/salaries.mjs)" },
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return as === "text" ? response.text() : as === "json" ? response.json() : Buffer.from(await response.arrayBuffer());
}

/**
 * JSON Rehabilitation Center: a strict RFC 8259 parser that keeps every
 * number and string exactly as written. JSON.parse would turn
 * 12345678901234567890 into 12345678901234567000; this never evaluates a
 * number at all, so formatting can't change one. Errors carry the line,
 * column and a reason a person can act on. Nothing is ever "fixed" silently.
 */

export type JsonNode =
  | { kind: "object"; start: number; end: number; members: Member[] }
  | { kind: "array"; start: number; end: number; items: JsonNode[] }
  | { kind: "string"; start: number; end: number; raw: string; value: string }
  | { kind: "number"; start: number; end: number; raw: string }
  | { kind: "true" | "false" | "null"; start: number; end: number };

export interface Member {
  key: string;
  keyRaw: string;
  value: JsonNode;
}

export interface Position {
  offset: number;
  line: number;
  column: number;
}

export interface JsonError extends Position {
  message: string;
  /** A hint for the usual cause, when there is one. */
  hint?: string;
}

export interface Warning {
  message: string;
  path: string;
}

export type ParseResult = { ok: true; value: JsonNode; warnings: Warning[] } | { ok: false; error: JsonError };

export const MAX_DEPTH = 1000;

export function position(text: string, offset: number): Position {
  let line = 1;
  let last = -1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      last = i;
    }
  }
  return { offset, line, column: offset - last };
}

class Fail extends Error {
  constructor(
    readonly at: number,
    message: string,
    readonly hint?: string,
  ) {
    super(message);
  }
}

function describe(text: string, at: number): string {
  if (at >= text.length) return "the end of the document";
  const ch = text[at];
  if (ch === "\n") return "a line break";
  if (ch === "\t") return "a tab";
  if (/\s/.test(ch)) return "a space";
  if (ch === '"') return "the start of another string";
  const word = /^[A-Za-z_$][\w$]*/.exec(text.slice(at, at + 24));
  if (word) return `"${word[0]}"`;
  return `"${ch}"`;
}

const SAFE = 2 ** 53;

export function parse(text: string, maxDepth = MAX_DEPTH): ParseResult {
  let i = 0;
  const warnings: Warning[] = [];
  const n = text.length;

  const ws = () => {
    for (;;) {
      const c = text.charCodeAt(i);
      if (c === 32 || c === 10 || c === 13 || c === 9) i++;
      else if (c === 47 && (text[i + 1] === "/" || text[i + 1] === "*")) throw new Fail(i, "JSON doesn't allow comments.", "Remove the comment, or keep it in a separate field.");
      else return;
    }
  };

  const string = (): { raw: string; value: string; start: number; end: number } => {
    const start = i;
    if (text[i] === "'") throw new Fail(i, "Strings must use double quotes, not single quotes.");
    i++; // the opening quote
    let value = "";
    for (;;) {
      if (i >= n) throw new Fail(start, "This string is never closed.", "Add the closing double quote.");
      const c = text.charCodeAt(i);
      if (c === 34) {
        i++;
        return { raw: text.slice(start, i), value, start, end: i };
      }
      if (c < 32) {
        throw new Fail(i, c === 10 ? "A string can't contain a raw line break." : "A string can't contain a raw control character.", "Write it as an escape, like \\n or \\t.");
      }
      if (c === 92) {
        const e = text[i + 1];
        const map: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
        if (e in map) {
          value += map[e];
          i += 2;
        } else if (e === "u") {
          const hex = text.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Fail(i, "\\u must be followed by four hexadecimal digits.");
          value += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else {
          throw new Fail(i, `"\\${e ?? ""}" isn't a valid escape.`, 'Valid escapes are \\" \\\\ \\/ \\b \\f \\n \\r \\t and \\uXXXX.');
        }
        continue;
      }
      value += text[i];
      i++;
    }
  };

  const number = (): JsonNode => {
    const start = i;
    const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i, i + 4096));
    if (!m || m[0] === "-") {
      if (/^-?(Infinity|NaN)/.test(text.slice(i, i + 9))) throw new Fail(i, "Infinity and NaN aren't valid JSON numbers.", "Use null, or a string.");
      throw new Fail(i, `Expected a value, found ${describe(text, i)}.`);
    }
    if (/^-?0\d/.test(text.slice(i, i + 3))) throw new Fail(i, "Numbers can't have leading zeros.", "Write 7, not 07. If it's an identifier, make it a string.");
    const raw = m[0];
    i += raw.length;
    if (text[i] === "." || (/\d/.test(text[i] ?? "") === false && /^[A-Za-z_]/.test(text[i] ?? ""))) {
      throw new Fail(i, `Unexpected ${describe(text, i)} in a number.`);
    }
    return { kind: "number", start, end: i, raw };
  };

  const value = (depth: number, path: string): JsonNode => {
    ws();
    if (depth > maxDepth) throw new Fail(i, `Nesting is deeper than ${maxDepth} levels.`, "That is either generated by a bug or a cry for help.");
    const c = text[i];
    if (c === "{") return object(depth, path);
    if (c === "[") return array(depth, path);
    if (c === '"' || c === "'") {
      const s = string();
      return { kind: "string", ...s };
    }
    if (c === "-" || (c >= "0" && c <= "9")) {
      const num = number();
      if (num.kind === "number" && /^-?\d+$/.test(num.raw) && Math.abs(Number(num.raw)) >= SAFE) {
        warnings.push({ path, message: `${num.raw} is larger than JavaScript can hold exactly. It is kept exactly as written here; JSON.parse elsewhere would round it.` });
      }
      return num;
    }
    for (const word of ["true", "false", "null"] as const) {
      if (text.startsWith(word, i)) {
        const start = i;
        i += word.length;
        return { kind: word, start, end: i };
      }
    }
    if (i >= n) throw new Fail(i, "The document ends where a value was expected.");
    const found = describe(text, i);
    if (/^"(True|False|None|undefined|NULL|Null)"$/.test(found)) {
      throw new Fail(i, `${found} isn't a JSON value.`, "JSON spells them true, false and null, in lower case.");
    }
    throw new Fail(i, `Expected a value, found ${found}.`);
  };

  const object = (depth: number, path: string): JsonNode => {
    const start = i;
    i++;
    const members: Member[] = [];
    const seen = new Set<string>();
    ws();
    if (text[i] === "}") {
      i++;
      return { kind: "object", start, end: i, members };
    }
    for (;;) {
      ws();
      if (text[i] !== '"') {
        if (text[i] === "}" && members.length > 0) throw new Fail(i, "Trailing comma before }.", "JSON doesn't allow a comma after the last property. Remove it.");
        if (text[i] === "'") throw new Fail(i, "Keys must use double quotes, not single quotes.");
        if (i >= n) throw new Fail(start, "This object is never closed.", `Add a } to close the object opened at line ${position(text, start).line}.`);
        throw new Fail(i, `Expected a key in double quotes, found ${describe(text, i)}.`, /^[A-Za-z_$]/.test(text[i] ?? "") ? "Object keys must be quoted: {\"name\": …}." : undefined);
      }
      const key = string();
      const childPath = pathKey(path, key.value);
      if (seen.has(key.value)) warnings.push({ path: childPath, message: `Duplicate key "${key.value}". Most parsers keep the last one; this one keeps both so you can see them.` });
      seen.add(key.value);
      ws();
      if (text[i] !== ":") throw new Fail(i, `Expected : after the key "${key.value}", found ${describe(text, i)}.`);
      i++;
      const v = value(depth + 1, childPath);
      members.push({ key: key.value, keyRaw: key.raw, value: v });
      ws();
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === "}") {
        i++;
        return { kind: "object", start, end: i, members };
      }
      if (i >= n) throw new Fail(start, "This object is never closed.", `Add a } to close the object opened at line ${position(text, start).line}.`);
      throw new Fail(i, `Expected a comma or } after the value of "${key.value}", found ${describe(text, i)}.`, text[i] === '"' ? "Probably a missing comma." : undefined);
    }
  };

  const array = (depth: number, path: string): JsonNode => {
    const start = i;
    i++;
    const items: JsonNode[] = [];
    ws();
    if (text[i] === "]") {
      i++;
      return { kind: "array", start, end: i, items };
    }
    for (;;) {
      ws();
      if (text[i] === "]" && items.length > 0) throw new Fail(i, "Trailing comma before ].", "JSON doesn't allow a comma after the last item. Remove it.");
      if (text[i] === ",") throw new Fail(i, "Two commas in a row, or a missing item.");
      if (i >= n) throw new Fail(start, "This array is never closed.", `Add a ] to close the array opened at line ${position(text, start).line}.`);
      items.push(value(depth + 1, `${path}[${items.length}]`));
      ws();
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === "]") {
        i++;
        return { kind: "array", start, end: i, items };
      }
      if (i >= n) throw new Fail(start, "This array is never closed.", `Add a ] to close the array opened at line ${position(text, start).line}.`);
      throw new Fail(i, `Expected a comma or ] after item ${items.length - 1}, found ${describe(text, i)}.`, "Probably a missing comma.");
    }
  };

  try {
    if (text.charCodeAt(0) === 0xfeff) {
      i = 1;
      warnings.push({ path: "$", message: "The document starts with a byte-order mark. It is ignored here; some parsers reject it." });
    }
    ws();
    if (i >= n) throw new Fail(i, "There is nothing here to parse.");
    const root = value(0, "$");
    ws();
    if (i < n) throw new Fail(i, `Unexpected ${describe(text, i)} after the end of the document.`, "There may be two documents pasted together, or a stray character.");
    return { ok: true, value: root, warnings };
  } catch (error) {
    if (error instanceof Fail) return { ok: false, error: { ...position(text, error.at), message: error.message, hint: error.hint } };
    if (error instanceof RangeError) return { ok: false, error: { ...position(text, i), message: "Nesting is too deep to parse." } };
    throw error;
  }
}

/** Writes a node back out. Numbers and strings come out exactly as they went in. */
export function format(node: JsonNode, indent: string): string {
  const out: string[] = [];
  const nl = indent ? "\n" : "";
  const colon = indent ? ": " : ":";
  const walk = (x: JsonNode, level: number) => {
    switch (x.kind) {
      case "object": {
        if (x.members.length === 0) return void out.push("{}");
        out.push("{", nl);
        x.members.forEach((m, index) => {
          out.push(indent.repeat(level + 1), m.keyRaw, colon);
          walk(m.value, level + 1);
          if (index < x.members.length - 1) out.push(",");
          out.push(nl);
        });
        out.push(indent.repeat(level), "}");
        return;
      }
      case "array": {
        if (x.items.length === 0) return void out.push("[]");
        out.push("[", nl);
        x.items.forEach((item, index) => {
          out.push(indent.repeat(level + 1));
          walk(item, level + 1);
          if (index < x.items.length - 1) out.push(",");
          out.push(nl);
        });
        out.push(indent.repeat(level), "]");
        return;
      }
      case "string":
      case "number":
        return void out.push(x.raw);
      default:
        out.push(x.kind);
    }
  };
  walk(node, 0);
  return out.join("");
}

export interface Summary {
  nodes: number;
  depth: number;
  keys: number;
  arrays: number;
  objects: number;
}

export function summarize(node: JsonNode): Summary {
  const summary: Summary = { nodes: 0, depth: 0, keys: 0, arrays: 0, objects: 0 };
  const stack: [JsonNode, number][] = [[node, 1]];
  while (stack.length > 0) {
    const [x, depth] = stack.pop()!;
    summary.nodes++;
    summary.depth = Math.max(summary.depth, depth);
    if (x.kind === "object") {
      summary.objects++;
      summary.keys += x.members.length;
      for (const m of x.members) stack.push([m.value, depth + 1]);
    } else if (x.kind === "array") {
      summary.arrays++;
      for (const item of x.items) stack.push([item, depth + 1]);
    }
  }
  return summary;
}

/** `$.users[0].name`, or `$["odd key"]` when a key isn't an identifier. */
export function pathKey(parent: string, key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`;
}

export function preview(node: JsonNode, max = 60): string {
  switch (node.kind) {
    case "object":
      return `{${node.members.length} key${node.members.length === 1 ? "" : "s"}}`;
    case "array":
      return `[${node.items.length} item${node.items.length === 1 ? "" : "s"}]`;
    case "string":
    case "number":
      return node.raw.length > max ? `${node.raw.slice(0, max - 1)}…` : node.raw;
    default:
      return node.kind;
  }
}

export interface Difference {
  op: "added" | "removed" | "changed" | "retyped" | "rewritten";
  path: string;
  before?: string;
  after?: string;
}

/**
 * What changed between two documents: object members by key, array items by
 * position. A number written differently but equal in value ("1.0" vs "1")
 * is reported as rewritten, not changed.
 */
export function compare(a: JsonNode, b: JsonNode, limit = 1000): Difference[] {
  const out: Difference[] = [];
  const walk = (x: JsonNode, y: JsonNode, path: string) => {
    if (out.length >= limit) return;
    if (x.kind !== y.kind) {
      const numberish = (k: string) => k === "number";
      if (!(numberish(x.kind) && numberish(y.kind))) {
        out.push({ op: "retyped", path, before: preview(x), after: preview(y) });
        return;
      }
    }
    if (x.kind === "object" && y.kind === "object") {
      const right = new Map(y.members.map((m) => [m.key, m.value]));
      const left = new Map(x.members.map((m) => [m.key, m.value]));
      for (const m of x.members) {
        const other = right.get(m.key);
        if (other === undefined) out.push({ op: "removed", path: pathKey(path, m.key), before: preview(m.value) });
        else walk(m.value, other, pathKey(path, m.key));
      }
      for (const m of y.members) if (!left.has(m.key)) out.push({ op: "added", path: pathKey(path, m.key), after: preview(m.value) });
      return;
    }
    if (x.kind === "array" && y.kind === "array") {
      const len = Math.max(x.items.length, y.items.length);
      for (let i = 0; i < len; i++) {
        const p = `${path}[${i}]`;
        if (i >= y.items.length) out.push({ op: "removed", path: p, before: preview(x.items[i]) });
        else if (i >= x.items.length) out.push({ op: "added", path: p, after: preview(y.items[i]) });
        else walk(x.items[i], y.items[i], p);
      }
      return;
    }
    if (x.kind === "string" && y.kind === "string") {
      if (x.value !== y.value) out.push({ op: "changed", path, before: preview(x), after: preview(y) });
      else if (x.raw !== y.raw) out.push({ op: "rewritten", path, before: x.raw, after: y.raw });
      return;
    }
    if (x.kind === "number" && y.kind === "number") {
      if (x.raw === y.raw) return;
      const same = numericEqual(x.raw, y.raw);
      out.push({ op: same ? "rewritten" : "changed", path, before: x.raw, after: y.raw });
      return;
    }
    if (x.kind !== y.kind) out.push({ op: "changed", path, before: preview(x), after: preview(y) });
  };
  walk(a, b, "$");
  return out;
}

/** Exact equality of two JSON number literals, without floating point. */
export function numericEqual(a: string, b: string): boolean {
  const norm = (raw: string) => {
    const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw)!;
    const digits = (m[2] + (m[3] ?? "")).replace(/^0+/, "");
    const exp = Number(m[4] ?? 0) - (m[3]?.length ?? 0);
    if (digits === "") return "0";
    const trimmed = digits.replace(/0+$/, "");
    const shift = digits.length - trimmed.length;
    return `${m[1]}${trimmed}e${exp + shift}`;
  };
  return norm(a) === norm(b);
}

/** A two-line excerpt around an error, with a caret under the column. */
export function excerpt(text: string, error: JsonError): { lines: { number: number; text: string }[]; caret: number } {
  const all = text.split("\n");
  const from = Math.max(0, error.line - 2);
  const lines = all.slice(from, error.line).map((line, index) => ({ number: from + index + 1, text: line.length > 160 ? line.slice(Math.max(0, error.column - 80), error.column + 80) : line }));
  const lineText = all[error.line - 1] ?? "";
  const caret = lineText.length > 160 ? Math.min(80, error.column - 1) : error.column - 1;
  return { lines, caret };
}

export function bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function size(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

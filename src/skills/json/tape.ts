/**
 * The payload, read without ever being evaluated. A strict RFC 8259 parser
 * that writes the document onto a tape: one row per value, in document
 * order, as typed arrays (kind, where it starts and ends in the source, its
 * key, its parent, how far its subtree reaches). Numbers and strings are
 * never converted, only located, so nothing downstream can round
 * 12345678901234567890 or rewrite "caf\u00e9". The tape is cheap to walk,
 * cheap to send from a worker and big enough for documents of many
 * megabytes; it has no depth limit worth mentioning (65,535 levels), because
 * the parser keeps its own stack instead of recursing.
 *
 * When the document is not valid, the parser stops at the first problem and
 * says what it is in words, where it is, and, when there is a repair that a
 * person can check, what that repair would be. It never applies one itself.
 */

export const OBJECT = 0;
export const ARRAY = 1;
export const STRING = 2;
export const NUMBER = 3;
export const TRUE = 4;
export const FALSE = 5;
export const NULL = 6;
type Kind = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** The type names people use. */
export const TYPE: readonly string[] = ["object", "array", "string", "number", "boolean", "boolean", "null"];

export interface Tape {
  count: number;
  kind: Uint8Array;
  /** Where the value starts and ends (exclusive) in the source. */
  start: Uint32Array;
  end: Uint32Array;
  /** Where its key's opening quote is, or -1 for array items and the root. */
  key: Int32Array;
  keyEnd: Uint32Array;
  parent: Int32Array;
  /** The index just past this value's subtree: children are i+1 … skip[i]-1. */
  skip: Uint32Array;
  depth: Uint16Array;
  /** Items or members, for arrays and objects. */
  size: Uint32Array;
  /** Position among its parent's children. */
  ord: Uint32Array;
  maxDepth: number;
  /** Parsing stopped at an error: containers still open end where it stopped. */
  partial: boolean;
}

export interface Edit {
  from: number;
  to: number;
  insert: string;
}

export interface Fix {
  /** What it does, in a few words: "insert a comma". */
  label: string;
  edits: Edit[];
  /** True when the repair assumes an intent the text doesn't prove. */
  guess: boolean;
}

export interface Diagnostic {
  code: string;
  /** The span to mark in the source. */
  at: number;
  to: number;
  message: string;
  hint?: string;
  /** Another place that matters: the bracket that was never closed. */
  related?: number;
  fix?: Fix;
}

export type ParseResult = { ok: true; tape: Tape; bom: boolean } | { ok: false; error: Diagnostic; tape: Tape; bom: boolean };

const MAX_DEPTH = 65_535;

class Builder {
  cap: number;
  count = 0;
  maxDepth = 0;
  kind: Uint8Array;
  start: Uint32Array;
  end: Uint32Array;
  key: Int32Array;
  keyEnd: Uint32Array;
  parent: Int32Array;
  skip: Uint32Array;
  depth: Uint16Array;
  size: Uint32Array;
  ord: Uint32Array;

  constructor(cap: number) {
    this.cap = cap;
    this.kind = new Uint8Array(cap);
    this.start = new Uint32Array(cap);
    this.end = new Uint32Array(cap);
    this.key = new Int32Array(cap);
    this.keyEnd = new Uint32Array(cap);
    this.parent = new Int32Array(cap);
    this.skip = new Uint32Array(cap);
    this.depth = new Uint16Array(cap);
    this.size = new Uint32Array(cap);
    this.ord = new Uint32Array(cap);
  }

  private grow() {
    const cap = this.cap * 2;
    const more = <T extends Uint8Array | Uint16Array | Uint32Array | Int32Array>(a: T, make: (n: number) => T): T => {
      const b = make(cap);
      b.set(a);
      return b;
    };
    this.kind = more(this.kind, (n) => new Uint8Array(n));
    this.start = more(this.start, (n) => new Uint32Array(n));
    this.end = more(this.end, (n) => new Uint32Array(n));
    this.key = more(this.key, (n) => new Int32Array(n));
    this.keyEnd = more(this.keyEnd, (n) => new Uint32Array(n));
    this.parent = more(this.parent, (n) => new Int32Array(n));
    this.skip = more(this.skip, (n) => new Uint32Array(n));
    this.depth = more(this.depth, (n) => new Uint16Array(n));
    this.size = more(this.size, (n) => new Uint32Array(n));
    this.ord = more(this.ord, (n) => new Uint32Array(n));
    this.cap = cap;
  }

  add(kind: Kind, start: number, end: number, parent: number, depth: number, key: number, keyEnd: number): number {
    if (this.count === this.cap) this.grow();
    const i = this.count++;
    this.kind[i] = kind;
    this.start[i] = start;
    this.end[i] = end;
    this.key[i] = key;
    this.keyEnd[i] = keyEnd;
    this.parent[i] = parent;
    this.skip[i] = i + 1;
    this.depth[i] = depth;
    this.size[i] = 0;
    this.ord[i] = parent >= 0 ? this.size[parent]++ : 0;
    if (depth > this.maxDepth) this.maxDepth = depth;
    return i;
  }

  finish(partial: boolean): Tape {
    const n = this.count;
    return {
      count: n,
      kind: this.kind.slice(0, n),
      start: this.start.slice(0, n),
      end: this.end.slice(0, n),
      key: this.key.slice(0, n),
      keyEnd: this.keyEnd.slice(0, n),
      parent: this.parent.slice(0, n),
      skip: this.skip.slice(0, n),
      depth: this.depth.slice(0, n),
      size: this.size.slice(0, n),
      ord: this.ord.slice(0, n),
      maxDepth: this.maxDepth,
      partial,
    };
  }
}

class Stop {
  readonly diagnostic: Diagnostic;
  constructor(diagnostic: Diagnostic) {
    this.diagnostic = diagnostic;
  }
}

const isDigit = (c: number) => c >= 48 && c <= 57;
const isIdentStart = (c: number) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 36;
const isIdent = (c: number) => isIdentStart(c) || isDigit(c);
/** Characters that look like whitespace but JSON doesn't accept: no-break and zero-width spaces, mostly pasted from web pages. */
const isStrangeSpace = (c: number) => c === 0xa0 || c === 0xfeff || (c >= 0x2000 && c <= 0x200b) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000;
/** “ ” „ « » and ‘ ’: what opens one kind is closed by the same kind, or by its straight cousin. */
const CURLY_DOUBLE = new Set([0x201c, 0x201d, 0x201e, 0x00ab, 0x00bb]);
const CURLY_SINGLE = new Set([0x2018, 0x2019]);
const CURLY = new Set([...CURLY_DOUBLE, ...CURLY_SINGLE]);

/** How to name the character at `at` in a message. */
function describe(text: string, at: number): string {
  if (at >= text.length) return "the end of the document";
  const c = text.charCodeAt(at);
  if (c === 10 || c === 13) return "a line break";
  if (c === 9) return "a tab";
  if (c === 32) return "a space";
  if (c === 34) return "a double quote";
  if (c === 0xa0) return "a no-break space";
  if (c === 0x200b) return "a zero-width space";
  if (c === 0xfeff) return "a byte-order mark";
  if (c < 32) return `a control character (U+${c.toString(16).toUpperCase().padStart(4, "0")})`;
  if (isIdentStart(c)) {
    let j = at;
    while (j < text.length && j - at < 24 && isIdent(text.charCodeAt(j))) j++;
    return `“${text.slice(at, j)}”`;
  }
  const cp = text.codePointAt(at)!;
  return `“${String.fromCodePoint(cp)}”`;
}

/** Reads one JSON value from `from`. With `whole`, anything after it is an error. */
function read(text: string, from: number, whole: boolean): { result: ParseResult; end: number } {
  const n = text.length;
  const b = new Builder(whole ? Math.max(64, Math.min(1 << 20, (n >> 3) + 16)) : 64);
  const stack: number[] = [];
  let i = from;
  let pendingKey = -1;
  let pendingKeyEnd = 0;
  let lastEnd = from;
  const bom = from === 0 && text.charCodeAt(0) === 0xfeff;
  if (bom) i = 1;

  const fail: (d: Diagnostic) => never = (d) => {
    throw new Stop(d);
  };
  const lineOf = (at: number) => {
    let line = 1;
    for (let k = 0; k < at; k++) if (text.charCodeAt(k) === 10) line++;
    return line;
  };
  /** The last character before `at` that isn't whitespace, and where it is. */
  const before = (at: number): number => {
    let k = at - 1;
    while (k >= 0) {
      const c = text.charCodeAt(k);
      if (c !== 32 && c !== 10 && c !== 13 && c !== 9) return k;
      k--;
    }
    return -1;
  };
  const closers = () => {
    let s = "";
    for (let k = stack.length - 1; k >= 0; k--) s += b.kind[stack[k]] === OBJECT ? "}" : "]";
    return s;
  };
  /** A repair for a document that stops early: close what is open. */
  const completion = (state: "value" | "after" | "key"): Fix => {
    const edits: Edit[] = [];
    const prev = before(n);
    const p = prev >= 0 ? text.charCodeAt(prev) : -1;
    let insert = "";
    if (state === "value" || state === "key") {
      if (p === 44) edits.push({ from: prev, to: prev + 1, insert: "" });
      else if (p === 58) insert = "null";
    }
    insert += closers();
    edits.push({ from: n, to: n, insert });
    return { label: insert === "null" + closers() ? `fill in null and close it with ${closers()}` : `close it with ${closers()}`, edits, guess: true };
  };
  const unclosed = (top: number, state: "value" | "after" | "key"): Diagnostic => {
    const obj = b.kind[top] === OBJECT;
    return {
      code: "unclosed",
      at: b.start[top],
      to: b.start[top] + 1,
      related: n,
      message: `The ${obj ? "object" : "array"} opened on line ${lineOf(b.start[top])} is never closed.`,
      hint: `The document ends before its ${obj ? "}" : "]"}. It may have been cut off.`,
      fix: completion(state),
    };
  };

  const ws = () => {
    for (;;) {
      const c = text.charCodeAt(i);
      if (c === 32 || c === 10 || c === 13 || c === 9) i++;
      else if (c === 47 && (text.charCodeAt(i + 1) === 47 || text.charCodeAt(i + 1) === 42)) {
        const block = text.charCodeAt(i + 1) === 42;
        let to: number;
        let closed = true;
        if (block) {
          const close = text.indexOf("*/", i + 2);
          closed = close >= 0;
          to = closed ? close + 2 : n;
        } else {
          const nl = text.indexOf("\n", i);
          to = nl < 0 ? n : text.charCodeAt(nl - 1) === 13 ? nl - 1 : nl;
        }
        fail({
          code: "comment",
          at: i,
          to,
          message: "JSON doesn't allow comments.",
          hint: "Comments are a JSONC or JSON5 feature. Strict parsers reject the whole document.",
          fix: { label: "remove the comment", edits: [{ from: i, to, insert: "" }], guess: !closed },
        });
      } else if (isStrangeSpace(c)) {
        fail({
          code: "strange-space",
          at: i,
          to: i + 1,
          message: `${describe(text, i)[0].toUpperCase()}${describe(text, i).slice(1)} isn't whitespace in JSON.`,
          hint: "It looks like a space, but only spaces, tabs and line breaks are allowed between values. Usually pasted from a web page.",
          fix: { label: "replace it with a space", edits: [{ from: i, to: i + 1, insert: " " }], guess: false },
        });
      } else return;
    }
  };

  /** A string from `i`, which is on its opening quote. */
  const scanString = (isKey: boolean) => {
    const start = i;
    i++;
    for (;;) {
      if (i >= n) {
        fail({
          code: "unterminated-string",
          at: start,
          to: n,
          message: "This string is never closed.",
          hint: "The document ends inside it. It may have been cut off.",
          fix: { label: `close the string${stack.length ? " and what's open" : ""}`, edits: [{ from: n, to: n, insert: `"${isKey ? ": null" : ""}${closers()}` }], guess: true },
        });
      }
      const c = text.charCodeAt(i);
      if (c === 34) {
        i++;
        return;
      }
      if (c === 92) {
        const e = text.charCodeAt(i + 1);
        if (e === 34 || e === 92 || e === 47 || e === 98 || e === 102 || e === 110 || e === 114 || e === 116) {
          i += 2;
          continue;
        }
        if (e === 117) {
          let ok = true;
          for (let k = 2; k < 6; k++) {
            const h = text.charCodeAt(i + k);
            if (!((h >= 48 && h <= 57) || (h >= 65 && h <= 70) || (h >= 97 && h <= 102))) ok = false;
          }
          if (ok) {
            i += 6;
            continue;
          }
          fail({
            code: "bad-unicode-escape",
            at: i,
            to: Math.min(n, i + 6),
            message: "\\u must be followed by exactly four hexadecimal digits.",
            hint: "Like \\u00e9. If the backslash is meant literally, it has to be written \\\\.",
            fix: { label: "escape the backslash", edits: [{ from: i, to: i + 1, insert: "\\\\" }], guess: true },
          });
        }
        if (i + 1 >= n) {
          i = n; // the end of the document: reported as an unclosed string
          continue;
        }
        if (e === 39) {
          fail({
            code: "bad-escape",
            at: i,
            to: i + 2,
            message: "\\' isn't a JSON escape.",
            hint: "A single quote needs no escaping inside a double-quoted string.",
            fix: { label: "drop the backslash", edits: [{ from: i, to: i + 1, insert: "" }], guess: false },
          });
        }
        const shown = String.fromCodePoint(text.codePointAt(i + 1)!);
        fail({
          code: "bad-escape",
          at: i,
          to: i + 1 + shown.length,
          message: `\\${shown} isn't a valid escape.`,
          hint: 'JSON knows \\" \\\\ \\/ \\b \\f \\n \\r \\t and \\uXXXX. A literal backslash, as in a Windows path, is written \\\\.',
          fix: { label: "escape the backslash", edits: [{ from: i, to: i + 1, insert: "\\\\" }], guess: true },
        });
      }
      if (c === 10 || c === 13) {
        // the string runs into the end of its line: most often a missing closing quote
        let k = i;
        while (k < n && (text.charCodeAt(k) === 10 || text.charCodeAt(k) === 13 || text.charCodeAt(k) === 32 || text.charCodeAt(k) === 9)) k++;
        const next = text.charCodeAt(k);
        const looksStructural = next === 34 || next === 125 || next === 93;
        let content = i;
        while (content > start + 1 && (text.charCodeAt(content - 1) === 32 || text.charCodeAt(content - 1) === 9)) content--;
        const endsWithComma = text.charCodeAt(content - 1) === 44;
        const fix: Fix = looksStructural
          ? endsWithComma
            ? { label: "close the string before the comma", edits: [{ from: content - 1, to: content - 1, insert: '"' }], guess: true }
            : { label: "close the string at the end of the line", edits: [{ from: content, to: content, insert: '"' }], guess: true }
          : { label: "write the line break as \\n", edits: [{ from: i, to: text.charCodeAt(i) === 13 && text.charCodeAt(i + 1) === 10 ? i + 2 : i + 1, insert: "\\n" }], guess: true };
        fail({
          code: "string-line-break",
          at: start,
          to: content,
          related: i,
          message: looksStructural ? "This string isn't closed before the line ends." : "A string can't contain a raw line break.",
          hint: looksStructural ? "Probably a missing closing quote." : "Write a line break inside a string as \\n.",
          fix,
        });
      }
      if (c < 32) {
        const escape = c === 9 ? "\\t" : `\\u${c.toString(16).padStart(4, "0")}`;
        fail({
          code: "control-character",
          at: i,
          to: i + 1,
          message: c === 9 ? "A string can't contain a raw tab." : `A string can't contain a raw control character (U+${c.toString(16).toUpperCase().padStart(4, "0")}).`,
          hint: `Write it as ${escape}.`,
          fix: { label: `write it as ${escape}`, edits: [{ from: i, to: i + 1, insert: escape }], guess: false },
        });
      }
      i++;
    }
  };

  /**
   * A quoted run in the wrong quotes, from `at` to its closing quote on the
   * same line: the first one with something after it that a string ends
   * before (a comma, a colon, a bracket, the end of the line), so the
   * apostrophe in “Don’t panic” stays an apostrophe. With none like that, the
   * first there is. Passing one over makes it a guess.
   */
  const requote = (at: number, closeWith: (c: number) => boolean): { edits: Edit[]; guess: boolean } | null => {
    let k = at + 1;
    let body = "";
    let first: Edit[] | null = null;
    const endsHere = (from: number) => {
      let p = from;
      while (text.charCodeAt(p) === 32 || text.charCodeAt(p) === 9) p++;
      return p >= n || [10, 13, 44, 58, 93, 125].includes(text.charCodeAt(p));
    };
    while (k < n) {
      const c = text.charCodeAt(k);
      if (c === 10 || c === 13) break;
      if (c === 92 && text.charCodeAt(k + 1) === 39) {
        body += "'";
        k += 2;
        continue;
      }
      if (c === 92) {
        body += text.slice(k, k + 2);
        k += 2;
        continue;
      }
      if (closeWith(c)) {
        const edits = [{ from: at, to: k + 1, insert: `"${body}"` }];
        if (endsHere(k + 1)) return { edits, guess: first !== null };
        first ??= edits;
      }
      body += c === 34 ? '\\"' : text[k];
      k++;
    }
    return first && { edits: first, guess: true };
  };

  const quoteProblem = (at: number, what: "string" | "property name"): Diagnostic | null => {
    const c = text.charCodeAt(at);
    if (c === 39) {
      const quoted = requote(at, (x) => x === 39);
      return {
        code: "single-quotes",
        at,
        to: quoted ? quoted.edits[0].to : at + 1,
        message: `A ${what} must use double quotes, not single quotes.`,
        fix: quoted ? { label: "switch to double quotes", ...quoted } : undefined,
      };
    }
    if (CURLY.has(c)) {
      const [kind, straight] = CURLY_SINGLE.has(c) ? [CURLY_SINGLE, 39] : [CURLY_DOUBLE, 34];
      const quoted = requote(at, (x) => kind.has(x) || x === straight);
      return {
        code: "curly-quotes",
        at,
        to: quoted ? quoted.edits[0].to : at + 1,
        message: `This ${what} uses typographic quotes (“ ”), not straight double quotes.`,
        hint: "Usually from a word processor or a chat app that “helpfully” curled them.",
        fix: quoted ? { label: "straighten the quotes", ...quoted } : undefined,
      };
    }
    return null;
  };

  const LITERAL_FIXES: Record<string, string> = { True: "true", TRUE: "true", False: "false", FALSE: "false", None: "null", NULL: "null", Null: "null", nil: "null" };

  const valueProblem = (at: number, state: "value"): never => {
    if (at >= n) {
      if (stack.length) fail({ ...unclosed(stack[stack.length - 1], state), code: "unexpected-end", at: Math.max(from, before(n)), to: n, message: "The document ends where a value was expected." });
      fail({ code: "unexpected-end", at, to: at, message: "The document ends where a value was expected." });
    }
    const c = text.charCodeAt(at);
    const quoted = quoteProblem(at, "string");
    if (quoted) fail(quoted);
    if (c === 43 && (isDigit(text.charCodeAt(at + 1)) || text.charCodeAt(at + 1) === 46)) {
      fail({ code: "number-plus", at, to: at + 1, message: "A JSON number can't start with +.", fix: { label: "remove the +", edits: [{ from: at, to: at + 1, insert: "" }], guess: false } });
    }
    if (c === 46 && isDigit(text.charCodeAt(at + 1))) {
      fail({ code: "number-leading-point", at, to: at + 1, message: "A JSON number can't start with a decimal point.", fix: { label: "write a 0 before it", edits: [{ from: at, to: at, insert: "0" }], guess: false } });
    }
    if (isIdentStart(c)) {
      let k = at;
      while (k < n && isIdent(text.charCodeAt(k))) k++;
      const word = text.slice(at, k);
      if (Object.hasOwn(LITERAL_FIXES, word)) {
        fail({
          code: "literal-spelling",
          at,
          to: k,
          message: `${word} isn't a JSON value.`,
          hint: "JSON spells them true, false and null, in lower case.",
          fix: { label: `write ${LITERAL_FIXES[word]}`, edits: [{ from: at, to: k, insert: LITERAL_FIXES[word] }], guess: word === "nil" },
        });
      }
      if (word === "undefined" || word === "NaN" || word === "Infinity") {
        fail({
          code: "not-a-json-value",
          at,
          to: k,
          message: `${word} isn't a JSON value.`,
          hint: word === "undefined" ? "JSON has no undefined: leave the property out, or use null." : "JSON numbers can't be NaN or Infinity. JSON.stringify writes them as null.",
          fix: { label: "use null instead", edits: [{ from: at, to: k, insert: "null" }], guess: true },
        });
      }
      if (/^(true|false|null)/.test(word)) {
        fail({ code: "unexpected", at: at + word.match(/^(true|false|null)/)![0].length, to: k, message: `Unexpected ${describe(text, at + word.match(/^(true|false|null)/)![0].length)} after ${word.match(/^(true|false|null)/)![0]}.` });
      }
      fail({
        code: "bare-word",
        at,
        to: k,
        message: `Expected a value, found the bare word ${describe(text, at)}.`,
        hint: "Text values must be in double quotes.",
        fix: { label: "put it in quotes", edits: [{ from: at, to: k, insert: `"${word}"` }], guess: true },
      });
    }
    if (c === 44 && stack.length && b.kind[stack[stack.length - 1]] === ARRAY) {
      fail({ code: "double-comma", at, to: at + 1, message: "Two commas in a row: an item is missing here.", hint: "JSON arrays can't have holes.", fix: { label: "remove the extra comma", edits: [{ from: at, to: at + 1, insert: "" }], guess: true } });
    }
    if ((c === 125 || c === 93) && stack.length) {
      const p = before(at);
      if (p >= 0 && text.charCodeAt(p) === 58) {
        fail({ code: "missing-value", at: p, to: at, message: "A property has a colon but no value.", fix: { label: "fill in null", edits: [{ from: p + 1, to: p + 1, insert: " null" }], guess: true } });
      }
    }
    fail({ code: "unexpected", at, to: at + 1, message: `Expected a value, found ${describe(text, at)}.` });
  };

  const scanNumber = () => {
    const start = i;
    if (text.charCodeAt(i) === 45) {
      i++;
      if (text.startsWith("Infinity", i)) {
        fail({ code: "not-a-json-value", at: start, to: i + 8, message: "-Infinity isn't a JSON value.", hint: "JSON numbers can't be infinite. JSON.stringify writes them as null.", fix: { label: "use null instead", edits: [{ from: start, to: i + 8, insert: "null" }], guess: true } });
      }
      if (text.charCodeAt(i) === 46 && isDigit(text.charCodeAt(i + 1))) {
        fail({ code: "number-leading-point", at: i, to: i + 1, message: "A JSON number can't start with a decimal point.", fix: { label: "write a 0 before it", edits: [{ from: i, to: i, insert: "0" }], guess: false } });
      }
      if (!isDigit(text.charCodeAt(i))) fail({ code: "number-sign", at: start, to: Math.min(n, i + 1), message: "A minus sign must be followed by digits." });
    }
    if (text.charCodeAt(i) === 48) {
      i++;
      const next = text.charCodeAt(i);
      if (next === 120 || next === 88) {
        let k = i + 1;
        while (k < n && /[0-9a-fA-F]/.test(text[k])) k++;
        if (k > i + 1) {
          const negative = text.charCodeAt(start) === 45;
          const decimal = (negative ? "-" : "") + BigInt(text.slice(start + (negative ? 1 : 0), k)).toString();
          fail({ code: "number-hex", at: start, to: k, message: "JSON numbers are decimal: hexadecimal isn't allowed.", fix: { label: `write it as ${decimal}`, edits: [{ from: start, to: k, insert: decimal }], guess: false } });
        }
      }
      if (isDigit(next)) {
        let k = i;
        while (k < n && (isDigit(text.charCodeAt(k)) || text.charCodeAt(k) === 46)) k++;
        const token = text.slice(start, k);
        fail({
          code: "number-leading-zero",
          at: start,
          to: k,
          message: `${token} has a leading zero, which JSON numbers can't have.`,
          hint: "If it's a code or an identifier (a ZIP code, an account number), it belongs in a string, where the zero survives.",
          fix: { label: "keep the digits as a string", edits: [{ from: start, to: k, insert: `"${token}"` }], guess: true },
        });
      }
    } else {
      while (isDigit(text.charCodeAt(i))) i++;
    }
    if (text.charCodeAt(i) === 95 && isDigit(text.charCodeAt(i + 1))) {
      let k = i;
      while (k < n && (isDigit(text.charCodeAt(k)) || text.charCodeAt(k) === 95 || text.charCodeAt(k) === 46)) k++;
      fail({ code: "number-separator", at: start, to: k, message: "JSON numbers can't have _ separators.", fix: { label: "remove the separators", edits: [{ from: start, to: k, insert: text.slice(start, k).replace(/_/g, "") }], guess: false } });
    }
    if (text.charCodeAt(i) === 46) {
      if (!isDigit(text.charCodeAt(i + 1))) {
        fail({ code: "number-point", at: i, to: i + 1, message: "A decimal point must be followed by digits.", fix: { label: "remove the point", edits: [{ from: i, to: i + 1, insert: "" }], guess: false } });
      }
      i++;
      while (isDigit(text.charCodeAt(i))) i++;
    }
    const e = text.charCodeAt(i);
    if (e === 101 || e === 69) {
      const mark = i;
      i++;
      if (text.charCodeAt(i) === 43 || text.charCodeAt(i) === 45) i++;
      if (!isDigit(text.charCodeAt(i))) {
        fail({ code: "number-exponent", at: mark, to: i, message: "An exponent needs digits after the e.", fix: { label: "remove the exponent", edits: [{ from: mark, to: i, insert: "" }], guess: true } });
      }
      while (isDigit(text.charCodeAt(i))) i++;
    }
    const after = text.charCodeAt(i);
    if (isIdentStart(after) || after === 46 || after === 37) {
      let k = i;
      while (k < n && /[\w.$%-]/.test(text[k])) k++;
      const token = text.slice(start, k);
      fail({
        code: "number-tail",
        at: i,
        to: k,
        message: `Unexpected ${describe(text, i)} after the number ${text.slice(start, i)}.`,
        hint: /^\d+(\.\d+){2,}$/.test(token) ? "A version number like this one is a string." : "A number with a unit or suffix is a string.",
        fix: { label: "make it a string", edits: [{ from: start, to: k, insert: `"${token}"` }], guess: true },
      });
    }
  };

  const keyProblem = (at: number, comma: number): never => {
    if (at >= n) fail(unclosed(stack[stack.length - 1], comma >= 0 ? "key" : "after"));
    const quoted = quoteProblem(at, "property name");
    if (quoted) fail(quoted);
    const c = text.charCodeAt(at);
    if (isIdentStart(c) || isDigit(c)) {
      let k = at;
      while (k < n && (isIdent(text.charCodeAt(k)) || text.charCodeAt(k) === 45)) k++;
      let m = k;
      while (m < n && (text.charCodeAt(m) === 32 || text.charCodeAt(m) === 9)) m++;
      if (text.charCodeAt(m) === 58) {
        fail({
          code: "unquoted-key",
          at,
          to: k,
          message: `Property names need double quotes: ${text.slice(at, k)} should be "${text.slice(at, k)}".`,
          hint: "JavaScript allows bare names in object literals; JSON doesn't.",
          fix: { label: "put it in quotes", edits: [{ from: at, to: k, insert: `"${text.slice(at, k)}"` }], guess: false },
        });
      }
    }
    if (c === 93) fail(mismatched(stack[stack.length - 1], at));
    fail({ code: "expected-key", at, to: at + 1, message: `Expected a property name in double quotes, found ${describe(text, at)}.` });
  };

  const mismatched = (top: number, at: number): Diagnostic => {
    const obj = b.kind[top] === OBJECT;
    const want = obj ? "}" : "]";
    return {
      code: "mismatched",
      at,
      to: at + 1,
      related: b.start[top],
      message: `The ${obj ? "object" : "array"} opened on line ${lineOf(b.start[top])} is closed with ${text[at]}.`,
      hint: `An ${obj ? "object" : "array"} closes with ${want}.`,
      fix: { label: `close it with ${want}`, edits: [{ from: at, to: at + 1, insert: want }], guess: true },
    };
  };

  /** After a property name: the colon, then the value. */
  const colon = (keyEnd: number) => {
    ws();
    const c = text.charCodeAt(i);
    if (c === 58) {
      i++;
      ws();
      return;
    }
    if (c === 61) {
      fail({ code: "equals", at: i, to: i + (text.charCodeAt(i + 1) === 62 ? 2 : 1), message: "Properties are separated from their values with :, not =.", fix: { label: "write : instead", edits: [{ from: i, to: i + (text.charCodeAt(i + 1) === 62 ? 2 : 1), insert: ":" }], guess: false } });
    }
    if (i < n && (c === 34 || c === 123 || c === 91 || c === 45 || isDigit(c) || c === 116 || c === 102 || c === 110)) {
      fail({ code: "missing-colon", at: keyEnd, to: i, message: "A colon is missing between the property name and its value.", fix: { label: "insert a colon", edits: [{ from: keyEnd, to: keyEnd, insert: ":" }], guess: false } });
    }
    if (i >= n) fail(unclosed(stack[stack.length - 1], "value"));
    fail({ code: "expected-colon", at: i, to: i + 1, message: `Expected : after the property name, found ${describe(text, i)}.` });
  };

  /** A property name (at `i`), its colon, and the whitespace before its value. */
  const property = (comma: number) => {
    if (text.charCodeAt(i) !== 34) keyProblem(i, comma);
    const k = i;
    scanString(true);
    pendingKey = k;
    pendingKeyEnd = i;
    colon(i);
  };

  const close = (node: number) => {
    b.end[node] = i;
    b.skip[node] = b.count;
    stack.pop();
    lastEnd = i;
  };

  try {
    ws();
    if (i >= n) fail({ code: "empty", at: i, to: i, message: "There is nothing here to parse." });
    for (;;) {
      // a value starts at i
      const c = text.charCodeAt(i);
      const parent = stack.length ? stack[stack.length - 1] : -1;
      const depth = stack.length;
      let closedEmpty = false;
      if (c === 123 || c === 91) {
        if (depth >= MAX_DEPTH) fail({ code: "too-deep", at: i, to: i + 1, message: `This is nested more than ${MAX_DEPTH.toLocaleString("en-US")} levels deep, which is past what this tab will follow.` });
        const node = b.add(c === 123 ? OBJECT : ARRAY, i, i, parent, depth, pendingKey, pendingKeyEnd);
        pendingKey = -1;
        stack.push(node);
        i++;
        ws();
        const next = text.charCodeAt(i);
        if (c === 123) {
          if (next === 125) {
            i++;
            close(node);
            closedEmpty = true;
          } else {
            if (i >= n) fail(unclosed(node, "after"));
            property(-1);
            if (i >= n) valueProblem(i, "value");
            continue;
          }
        } else if (next === 93) {
          i++;
          close(node);
          closedEmpty = true;
        } else {
          if (next === 44) fail({ code: "double-comma", at: i, to: i + 1, message: "An array can't start with a comma: an item is missing here.", fix: { label: "remove the comma", edits: [{ from: i, to: i + 1, insert: "" }], guess: true } });
          if (i >= n) fail(unclosed(node, "value"));
          continue;
        }
      }
      if (!closedEmpty) {
        const start = i;
        if (c === 34) {
          scanString(false);
          b.add(STRING, start, i, parent, depth, pendingKey, pendingKeyEnd);
        } else if (c === 45 || isDigit(c)) {
          scanNumber();
          b.add(NUMBER, start, i, parent, depth, pendingKey, pendingKeyEnd);
        } else if (c === 116 && text.startsWith("true", i) && !isIdent(text.charCodeAt(i + 4))) {
          i += 4;
          b.add(TRUE, start, i, parent, depth, pendingKey, pendingKeyEnd);
        } else if (c === 102 && text.startsWith("false", i) && !isIdent(text.charCodeAt(i + 5))) {
          i += 5;
          b.add(FALSE, start, i, parent, depth, pendingKey, pendingKeyEnd);
        } else if (c === 110 && text.startsWith("null", i) && !isIdent(text.charCodeAt(i + 4))) {
          i += 4;
          b.add(NULL, start, i, parent, depth, pendingKey, pendingKeyEnd);
        } else valueProblem(i, "value");
        pendingKey = -1;
        lastEnd = i;
      }
      // after a value: a comma, a closing bracket, or the end
      let next = false;
      while (!next) {
        ws();
        if (stack.length === 0) {
          if (!whole) return { result: { ok: true, tape: b.finish(false), bom }, end: lastEnd };
          if (i < n) fail(trailing(text, i, lastEnd, from));
          return { result: { ok: true, tape: b.finish(false), bom }, end: i };
        }
        const top = stack[stack.length - 1];
        const obj = b.kind[top] === OBJECT;
        const ch = text.charCodeAt(i);
        if (ch === 44) {
          const comma = i;
          i++;
          ws();
          const nx = text.charCodeAt(i);
          if (nx === (obj ? 125 : 93)) {
            fail({
              code: "trailing-comma",
              at: comma,
              to: comma + 1,
              message: `Trailing comma before ${obj ? "}" : "]"}.`,
              hint: `JSON doesn't allow a comma after the last ${obj ? "property" : "item"}.`,
              fix: { label: "remove the comma", edits: [{ from: comma, to: comma + 1, insert: "" }], guess: false },
            });
          }
          if (obj) {
            property(comma);
            if (i >= n) valueProblem(i, "value");
          } else if (i >= n) valueProblem(i, "value");
          next = true;
        } else if (ch === (obj ? 125 : 93)) {
          i++;
          close(top);
        } else if (i >= n) {
          fail(unclosed(top, "after"));
        } else if (ch === (obj ? 93 : 125)) {
          fail(mismatched(top, i));
        } else if (ch === 59) {
          fail({ code: "semicolon", at: i, to: i + 1, message: "Values are separated with commas, not semicolons.", fix: { label: "write a comma", edits: [{ from: i, to: i + 1, insert: "," }], guess: false } });
        } else if (ch === 34 || ch === 123 || ch === 91 || ch === 45 || isDigit(ch) || isIdentStart(ch) || ch === 39 || CURLY.has(ch)) {
          const word = obj ? "property" : "item";
          fail({
            code: "missing-comma",
            at: lastEnd,
            to: i + 1,
            message: `A comma is missing between this ${word} and the one before it.`,
            hint: `Each ${word} but the last is followed by a comma.`,
            fix: { label: "insert a comma", edits: [{ from: lastEnd, to: lastEnd, insert: "," }], guess: false },
          });
        } else {
          fail({ code: "unexpected", at: i, to: i + 1, message: `Expected a comma or ${obj ? "}" : "]"}, found ${describe(text, i)}.` });
        }
      }
    }
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    const stop = Math.min(i, n);
    for (const node of stack) {
      b.end[node] = stop;
      b.skip[node] = b.count;
    }
    return { result: { ok: false, error: error.diagnostic, tape: b.finish(true), bom }, end: stop };
  }
}

/** What to say about text after the end of the document, including JSON Lines. */
function trailing(text: string, at: number, rootEnd: number, from: number): Diagnostic {
  const n = text.length;
  const rest = text.slice(at);
  if (/^[\s}\]]+$/.test(rest)) {
    return {
      code: "extra-closer",
      at,
      to: at + 1,
      message: `An extra ${text[at]} after the end of the document.`,
      hint: "Every bracket here is already closed.",
      fix: { label: "remove it", edits: [{ from: at, to: n, insert: "" }], guess: true },
    };
  }
  // several documents one after another: JSON Lines, or a log pasted whole
  if (n <= 8 * 1024 * 1024) {
    const starts: [number, number][] = [[from, rootEnd]];
    let k = at;
    while (k < n && starts.length <= 100_000) {
      const next = read(text, k, false);
      if (!next.result.ok) break;
      starts.push([k, next.end]);
      k = next.end;
      while (k < n && /\s|,/.test(text[k])) k++;
    }
    if (k >= n && starts.length > 1) {
      const lines = starts.every(([s], index) => index === 0 || /\n\s*$/.test(text.slice(starts[index - 1][1], s)));
      return {
        code: "several-documents",
        at,
        to: Math.min(n, starts[1][1]),
        message: lines ? `This is JSON Lines: ${starts.length.toLocaleString("en-US")} documents, one per line.` : `Another document starts here: ${starts.length.toLocaleString("en-US")} documents in a row.`,
        hint: "A JSON document has exactly one value at the top.",
        fix: {
          label: `wrap the ${starts.length.toLocaleString("en-US")} documents in an array`,
          edits: [{ from: 0, to: n, insert: `[\n${starts.map(([s, e]) => text.slice(s, e)).join(",\n")}\n]` }],
          guess: false,
        },
      };
    }
  }
  return {
    code: "trailing",
    at,
    to: n,
    message: `Unexpected ${describe(text, at)} after the end of the document.`,
    hint: "The document is complete before this. Two documents pasted together, or a stray character?",
    fix: { label: `remove everything after it (${(n - at).toLocaleString("en-US")} character${n - at === 1 ? "" : "s"})`, edits: [{ from: rootEnd, to: n, insert: "" }], guess: true },
  };
}

export function parse(text: string): ParseResult {
  return read(text, 0, true).result;
}

/* ───────── reading the tape ───────── */

/** The decoded value of a string token (start on its opening quote, end after its closing one). */
export function decode(text: string, start: number, end: number): string {
  const body = text.slice(start + 1, end - 1);
  if (body.indexOf("\\") < 0) return body;
  let out = "";
  for (let k = 0; k < body.length; k++) {
    const c = body[k];
    if (c !== "\\") {
      out += c;
      continue;
    }
    const e = body[++k];
    if (e === "u") {
      out += String.fromCharCode(parseInt(body.slice(k + 1, k + 5), 16));
      k += 4;
    } else out += e === "b" ? "\b" : e === "f" ? "\f" : e === "n" ? "\n" : e === "r" ? "\r" : e === "t" ? "\t" : e;
  }
  return out;
}

export const keyOf = (tape: Tape, text: string, node: number): string | null => (tape.key[node] < 0 ? null : decode(text, tape.key[node], tape.keyEnd[node]));

/** The path segments from the root: keys for object members, indices for array items. */
export function segments(tape: Tape, text: string, node: number): (string | number)[] {
  const out: (string | number)[] = [];
  for (let k = node; tape.parent[k] >= 0; k = tape.parent[k]) out.push(tape.kind[tape.parent[k]] === OBJECT ? keyOf(tape, text, k)! : tape.ord[k]);
  return out.reverse();
}

/** RFC 6901: /users/0/name, with ~ and / escaped. */
export function pointer(segs: readonly (string | number)[]): string {
  return segs.map((s) => "/" + String(s).replace(/~/g, "~0").replace(/\//g, "~1")).join("");
}

/** RFC 9535's member-name-shorthand: no $, which is only valid inside brackets. */
const IDENT = /^[A-Za-z_]\w*$/;
// eslint-disable-next-line no-control-regex -- control characters are exactly what it escapes
const CONTROL = /[\u0000-\u001f]/g;

/** A JSONPath (RFC 9535) that selects exactly this value: $.users[0].name, $['odd key']. */
export function jsonPath(segs: readonly (string | number)[]): string {
  return (
    "$" +
    segs
      .map((s) =>
        typeof s === "number"
          ? `[${s}]`
          : IDENT.test(s)
            ? `.${s}`
            : `['${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(CONTROL, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)}']`,
      )
      .join("")
  );
}

/** The value a pointer names, or -1. With duplicate keys, the first one. */
export function resolvePointer(tape: Tape, text: string, ptr: string): number {
  if (tape.count === 0) return -1;
  if (ptr === "") return 0;
  if (!ptr.startsWith("/")) return -1;
  const parts = ptr
    .slice(1)
    .split("/")
    .map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
  let node = 0;
  for (const part of parts) {
    let found = -1;
    if (tape.kind[node] === OBJECT) {
      for (let c = node + 1; c < tape.skip[node]; c = tape.skip[c]) {
        if (keyOf(tape, text, c) === part) {
          found = c;
          break;
        }
      }
    } else if (tape.kind[node] === ARRAY && /^(0|[1-9]\d*)$/.test(part)) {
      const index = Number(part);
      for (let c = node + 1; c < tape.skip[node]; c = tape.skip[c]) {
        if (tape.ord[c] === index) {
          found = c;
          break;
        }
      }
    }
    if (found < 0) return -1;
    node = found;
  }
  return node;
}

/** The deepest value whose source span contains `offset` (its key counts as part of it). */
export function nodeAt(tape: Tape, offset: number): number {
  if (tape.count === 0) return -1;
  let node = 0;
  if (offset < tape.start[0] || offset > tape.end[0]) return 0;
  for (;;) {
    if (tape.kind[node] > ARRAY) return node;
    let next = -1;
    for (let c = node + 1; c < tape.skip[node]; c = tape.skip[c]) {
      const from = tape.key[c] >= 0 ? tape.key[c] : tape.start[c];
      if (from > offset) break;
      if (offset <= tape.end[c] && offset >= from) {
        next = c;
        if (offset < tape.end[c]) break;
      }
    }
    if (next < 0) return node;
    node = next;
  }
}

/** Line starts, for turning offsets into lines quickly. */
export function lineStarts(text: string): Uint32Array {
  let count = 1;
  for (let k = text.indexOf("\n"); k >= 0; k = text.indexOf("\n", k + 1)) count++;
  const starts = new Uint32Array(count);
  let line = 1;
  for (let k = text.indexOf("\n"); k >= 0; k = text.indexOf("\n", k + 1)) starts[line++] = k + 1;
  return starts;
}

/** 0-based line of an offset. */
export function lineAt(starts: Uint32Array, offset: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** 1-based line and column, for people. */
export function place(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let last = -1;
  for (let k = text.indexOf("\n"); k >= 0 && k < offset; k = text.indexOf("\n", k + 1)) {
    line++;
    last = k;
  }
  return { line, column: offset - last };
}

/** Applies non-overlapping edits. */
export function applyEdits(text: string, edits: readonly Edit[]): string {
  const sorted = [...edits].sort((a, b) => b.from - a.from);
  let out = text;
  for (const e of sorted) out = out.slice(0, e.from) + e.insert + out.slice(e.to);
  return out;
}

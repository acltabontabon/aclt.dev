/**
 * The pure half of the regex tester: reading `/pattern/flags`, collecting
 * matches (this runs inside a Web Worker, so a runaway pattern can be
 * killed) and a plain-English reading of the common tokens.
 */

export const FLAGS = ["g", "i", "m", "s", "u", "y", "d"] as const;

export const FLAG_INFO: Record<string, string> = {
  g: "global: find every match, not just the first",
  i: "ignore case",
  m: "multiline: ^ and $ match at every line",
  s: "dotAll: . also matches newlines",
  u: "unicode: code points, \\u{…} and \\p{…}",
  y: "sticky: match only at lastIndex",
  d: "indices: report where each group matched",
  v: "unicodeSets: u plus set operations in classes",
};

export interface Literal {
  pattern: string;
  flags: string;
  /** Text after the literal: used as the test string. */
  rest: string;
}

/**
 * Reads `/pattern/flags rest` the way a JavaScript literal is read: the
 * pattern ends at the first unescaped / outside a character class. Without
 * a leading slash, the whole input is the pattern.
 */
export function parseLiteral(input: string): Literal {
  const raw = input.replace(/^\s+/, "");
  if (!raw.startsWith("/") || raw.length < 2) return { pattern: raw.trim(), flags: "", rest: "" };
  let inClass = false;
  for (let i = 1; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "]") inClass = false;
    else if (ch === "/" && !inClass) {
      const flags = /^[a-z]*/i.exec(raw.slice(i + 1))![0];
      return { pattern: raw.slice(1, i), flags, rest: raw.slice(i + 1 + flags.length).replace(/^\s/, "") };
    }
  }
  // no closing slash: treat it all as the pattern, minus the opening one
  return { pattern: raw.slice(1), flags: "", rest: "" };
}

/**
 * The pattern written as a JavaScript literal: every / outside a character
 * class escaped, whatever came before it (`a//b` needs both, `\\/` is an escaped
 * backslash and then a slash that still needs one).
 */
export function toLiteral(pattern: string, flags: string): string {
  let out = "";
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "\\") {
      out += ch + (pattern[i + 1] ?? "");
      i++;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "]") inClass = false;
    out += ch === "/" && !inClass ? "\\/" : ch;
  }
  return `/${out || "(?:)"}/${flags}`;
}

/** Problems with a flags string, in words, or null when it's fine. */
export function flagProblem(flags: string): string | null {
  const seen = new Set<string>();
  for (const f of flags) {
    if (!(f in FLAG_INFO)) return `"${f}" isn't a JavaScript regex flag. The flags are ${Object.keys(FLAG_INFO).join(" ")}.`;
    if (seen.has(f)) return `"${f}" appears twice.`;
    seen.add(f);
  }
  if (seen.has("u") && seen.has("v")) return "u and v can't be used together; v already includes u.";
  return null;
}

/** Builds the RegExp or explains why it can't be built. Compiling is safe; matching is what can hang. */
export function compile(pattern: string, flags: string): { ok: true; re: RegExp } | { ok: false; error: string } {
  if (pattern.length > 8192) return { ok: false, error: "Use a pattern of at most 8,192 characters." };
  const problem = flagProblem(flags);
  if (problem) return { ok: false, error: problem };
  try {
    return { ok: true, re: new RegExp(pattern, flags) };
  } catch (e) {
    const message = (e as Error).message.replace(/^Invalid regular expression: /, "");
    return { ok: false, error: message };
  }
}

export interface Match {
  index: number;
  end: number;
  text: string;
  /** Numbered groups, 1-based in the UI; undefined when a group didn't take part. */
  groups: (string | undefined)[];
  named?: Record<string, string | undefined>;
  /** With the d flag: [start, end] for each group. */
  indices?: ([number, number] | undefined)[];
}

export interface MatchResult {
  matches: Match[];
  /** Stopped at the limit; there may be more. */
  truncated: boolean;
  /** Names of the capture groups, in order (undefined for unnamed). */
  groupNames: (string | undefined)[];
}

const MATCH_LIMIT = 1000;
// A match count alone cannot bound the worker message or the table it renders.
// Captures inside lookaheads can repeat the entire input at each position.
const MAX_CAPTURE_CELLS = 20_000;
const MAX_CAPTURE_CHARS = 1_000_000;

export function collect(pattern: string, flags: string, text: string, limit = MATCH_LIMIT): MatchResult {
  const re = new RegExp(pattern, flags);
  const all = re.global;
  const unicode = re.unicode || flags.includes("v");
  const matches: Match[] = [];
  let truncated = false;
  let remainingChars = MAX_CAPTURE_CHARS;
  let remainingCells = MAX_CAPTURE_CELLS;
  re.lastIndex = 0;
  for (;;) {
    const m = re.exec(text);
    if (!m) break;
    remainingCells -= m.length - 1;
    for (let i = 1; i < m.length; i++) remainingChars -= m[i]?.length ?? 0;
    if (remainingCells < 0 || remainingChars < 0) {
      if (!matches.length) throw new RangeError("Too much captured text. Use fewer groups or a shorter test string.");
      truncated = true;
      break;
    }
    const match: Match = { index: m.index, end: m.index + m[0].length, text: m[0], groups: m.slice(1) };
    if (m.groups) match.named = { ...m.groups };
    const withIndices = m as RegExpExecArray & { indices?: ([number, number] | undefined)[] };
    if (withIndices.indices) match.indices = withIndices.indices.slice(1).map((p) => (p ? [p[0], p[1]] : undefined));
    matches.push(match);
    if (!all) break;
    if (m[0] === "") {
      // an empty match would match again in the same place forever
      const cp = unicode ? text.codePointAt(re.lastIndex) : undefined;
      re.lastIndex += cp !== undefined && cp > 0xffff ? 2 : 1;
      if (re.lastIndex > text.length) break;
    }
    if (matches.length >= limit) {
      truncated = re.exec(text) !== null;
      break;
    }
  }
  return { matches, truncated, groupNames: groupNames(pattern) };
}

/** Capture group names in order, undefined for unnamed groups. Skips escapes and classes. */
export function groupNames(pattern: string): (string | undefined)[] {
  const out: (string | undefined)[] = [];
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (inClass) {
      if (ch === "]") inClass = false;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "(") {
      if (pattern[i + 1] !== "?") out.push(undefined);
      else if (pattern[i + 2] === "<" && pattern[i + 3] !== "=" && pattern[i + 3] !== "!") {
        const end = pattern.indexOf(">", i);
        out.push(pattern.slice(i + 3, end));
      }
    }
  }
  return out;
}

/* ───────── explanation ───────── */

export interface Token {
  token: string;
  meaning: string;
  /** Nesting depth, for indentation. */
  depth: number;
}

const ESCAPES: Record<string, string> = {
  d: "a digit 0–9",
  D: "anything but a digit",
  w: "a word character: letter, digit or _",
  W: "anything but a word character",
  s: "whitespace: space, tab, newline…",
  S: "anything but whitespace",
  b: "a word boundary",
  B: "not a word boundary",
  n: "a newline",
  r: "a carriage return",
  t: "a tab",
  f: "a form feed",
  v: "a vertical tab",
  "0": "the NUL character",
};

function quantifier(q: string): string {
  const lazy = q.length > 1 && q.endsWith("?") && q !== "?";
  const base = lazy ? q.slice(0, -1) : q;
  let text: string;
  if (base === "*") text = "zero or more times";
  else if (base === "+") text = "one or more times";
  else if (base === "?") text = "optional (zero or one time)";
  else {
    const m = /^\{(\d+)(,(\d*))?\}$/.exec(base)!;
    if (!m[2]) text = `exactly ${m[1]} time${m[1] === "1" ? "" : "s"}`;
    else if (m[3] === "") text = `${m[1]} or more times`;
    else text = `between ${m[1]} and ${m[3]} times`;
  }
  return `…repeated ${text}${lazy ? ", as few as possible (lazy)" : base === "?" ? "" : ", as many as possible"}`;
}

function describeClass(body: string): string {
  const negated = body.startsWith("^");
  const inner = negated ? body.slice(1) : body;
  const parts: string[] = [];
  for (let i = 0; i < inner.length; i++) {
    let ch = inner[i];
    if (ch === "\\" && i + 1 < inner.length) {
      const e = inner[++i];
      // inside a class \b is a backspace, not a word boundary
      if (e === "b") {
        parts.push("backspace");
        continue;
      }
      if (ESCAPES[e]) {
        parts.push(ESCAPES[e].replace(/^an? /, ""));
        continue;
      }
      ch = e;
    }
    if (inner[i + 1] === "-" && i + 2 < inner.length && inner[i + 2] !== "]") {
      let to = inner[i + 2];
      i += 2;
      if (to === "\\" && i + 1 < inner.length) to = inner[++i];
      parts.push(`${ch}–${to}`);
    } else parts.push(ch === " " ? "space" : ch);
  }
  const list = parts.length ? parts.join(", ") : "nothing";
  return negated ? `any character except: ${list}` : `one of: ${list}`;
}

/**
 * Splits a pattern into tokens with a short meaning each. Covers the
 * common syntax; anything unusual is labelled as such rather than guessed.
 */
export function explain(pattern: string, flags = ""): Token[] {
  const out: Token[] = [];
  let depth = 0;
  let captures = 0;
  let i = 0;
  const push = (token: string, meaning: string, d = depth) => out.push({ token, meaning, depth: d });
  while (i < pattern.length) {
    const ch = pattern[i];
    // quantifiers attach to the previous token
    const q = /^(?:[*+?]|\{\d+(?:,\d*)?\})\??/.exec(pattern.slice(i));
    if (q && out.length > 0 && !/^[|(]/.test(out[out.length - 1].token)) {
      push(q[0], quantifier(q[0]));
      i += q[0].length;
      continue;
    }
    if (ch === "\\") {
      const rest = pattern.slice(i);
      const named = /^\\k<([^>]+)>/.exec(rest);
      const back = /^\\([1-9]\d*)/.exec(rest);
      const prop = /^\\([pP])\{([^}]+)\}/.exec(rest);
      const hex = /^\\x([0-9a-fA-F]{2})/.exec(rest);
      const uni = /^\\u(\{[0-9a-fA-F]+\}|[0-9a-fA-F]{4})/.exec(rest);
      const ctrl = /^\\c([A-Za-z])/.exec(rest);
      if (named) push(named[0], `the same text group "${named[1]}" matched`);
      else if (back) push(back[0], `the same text group ${back[1]} matched`);
      else if (prop) push(prop[0], `${prop[1] === "P" ? "not " : ""}a character with Unicode property ${prop[2]}`);
      else if (hex) push(hex[0], `the character ${JSON.stringify(String.fromCharCode(parseInt(hex[1], 16)))}`);
      else if (uni) push(uni[0], `the character U+${uni[1].replace(/[{}]/g, "").toUpperCase()}`);
      else if (ctrl) push(ctrl[0], `the control character Ctrl-${ctrl[1].toUpperCase()}`);
      else if (i + 1 < pattern.length) {
        const e = pattern[i + 1];
        push(`\\${e}`, ESCAPES[e] ?? `a literal ${e === " " ? "space" : `"${e}"`}`);
      } else push("\\", "a trailing backslash (an error)");
      const len = (named ?? back ?? prop ?? hex ?? uni ?? ctrl)?.[0].length ?? 2;
      i += len;
      continue;
    }
    if (ch === "[") {
      let j = i + 1;
      if (pattern[j] === "^") j++;
      for (; j < pattern.length && pattern[j] !== "]"; j++) if (pattern[j] === "\\") j++;
      const body = pattern.slice(i + 1, j);
      push(pattern.slice(i, j + 1), describeClass(body));
      i = j + 1;
      continue;
    }
    if (ch === "(") {
      const rest = pattern.slice(i);
      if (pattern[i + 1] !== "?" || (pattern[i + 2] === "<" && !["=", "!"].includes(pattern[i + 3]))) captures++;
      const kinds: [RegExp, (m: RegExpExecArray) => string][] = [
        [/^\(\?<([A-Za-z_$][\w$]*)>/, (m) => `start of capture group "${m[1]}"`],
        [/^\(\?:/, () => "start of a group that doesn't capture"],
        [/^\(\?=/, () => "lookahead: followed by…"],
        [/^\(\?!/, () => "negative lookahead: not followed by…"],
        [/^\(\?<=/, () => "lookbehind: preceded by…"],
        [/^\(\?<!/, () => "negative lookbehind: not preceded by…"],
        [/^\(\?[ims-]+:/, () => "a group with its own flags"],
        [/^\(/, () => `start of capture group ${captures}`],
      ];
      for (const [re, say] of kinds) {
        const m = re.exec(rest);
        if (m) {
          push(m[0], say(m));
          i += m[0].length;
          break;
        }
      }
      depth++;
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      push(")", "end of group");
      i++;
      continue;
    }
    if (ch === "|") {
      push("|", "or");
      i++;
      continue;
    }
    if (ch === ".") {
      push(".", flags.includes("s") ? "any character, newlines included" : "any character except a newline");
      i++;
      continue;
    }
    if (ch === "^") {
      push("^", flags.includes("m") ? "start of a line" : "start of the text");
      i++;
      continue;
    }
    if (ch === "$") {
      push("$", flags.includes("m") ? "end of a line" : "end of the text");
      i++;
      continue;
    }
    // a run of literal characters; the last one stays separate if a quantifier follows it
    let j = i;
    while (j < pattern.length && !/[\\[\]().|^$*+?{]/.test(pattern[j])) j++;
    if (j === i) {
      push(ch, `a literal "${ch}"`);
      i++;
      continue;
    }
    if (j < pattern.length && /[*+?{]/.test(pattern[j]) && j - i > 1 && /^(?:[*+?]|\{\d+(?:,\d*)?\})/.test(pattern.slice(j))) j--;
    const run = pattern.slice(i, j);
    push(run, run.length === 1 ? `the character ${JSON.stringify(run)}` : `the text ${JSON.stringify(run)}`);
    i = j;
  }
  return out;
}

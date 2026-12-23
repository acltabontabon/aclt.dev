import { DRIFT, KINDS, PROMPT, PROMPTS, type Kind, type Path, type Prompt } from "./prompts";

/**
 * One thinking session, in memory only: what was written, which questions
 * were asked, how it ended. A reducer, so every step is plain data and the
 * same steps always give the same session. Nothing here reads what was
 * written except to lay it out, to label it with the visitor's own label,
 * and to notice a few literal words (`suspect`).
 */

export type Ending = "solved" | "next" | "enough";

export interface Entry {
  id: number;
  text: string;
  kind: Kind;
  /** The question it answered, if it answered one. */
  prompt?: string;
}

export interface Thinking {
  entries: Entry[];
  /** Questions shown so far, in order. */
  asked: string[];
  /** The question on the page now. */
  prompt: string | null;
  /** The kind of thinking the visitor asked for, if they chose one. */
  path: Path | null;
  ending: Ending | null;
  /** The last line, written at the end. */
  conclusion: string;
  next: number;
}

export const EMPTY: Thinking = { entries: [], asked: [], prompt: null, path: null, ending: null, conclusion: "", next: 1 };

/** As long as one note can be: a long stack trace, not a log file. */
export const MAX_TEXT = 40_000;

export type Action =
  | { type: "write"; text: string }
  | { type: "edit"; id: number; text: string }
  | { type: "kind"; id: number; kind: Kind }
  | { type: "ask"; path?: Path }
  | { type: "another" }
  | { type: "dismiss" }
  | { type: "end"; ending: Ending }
  | { type: "conclude"; text: string }
  | { type: "resume" }
  | { type: "forget" };

const clean = (text: string) => text.replace(/\r\n?/g, "\n").replace(/\s+$/, "").replace(/^\s*\n/, "").slice(0, MAX_TEXT);

/**
 * The kind of thinking the next question comes from: the visitor's choice
 * while it has questions left, otherwise the duck's own drift, which moves
 * on every couple of questions (understand, doubt, shrink, move forward).
 */
export function pathFor(state: Thinking, chosen: Path | null = state.path): Path {
  if (chosen && unasked(state, chosen)) return chosen;
  const drift = Math.min(DRIFT.length - 1, Math.floor(state.asked.length / 2));
  // a path that ran out hands over to the one after it; decisions hand over to moving forward
  const from = chosen ? (chosen === "decide" ? DRIFT.length - 1 : DRIFT.indexOf(chosen) + 1) : drift;
  for (let k = 0; k < DRIFT.length; k++) {
    const path = DRIFT[(from + k) % DRIFT.length];
    if (unasked(state, path)) return path;
  }
  return chosen ?? DRIFT[drift];
}

function unasked(state: Thinking, path: Path): Prompt | undefined {
  return PROMPTS.find((p) => p.path === path && !state.asked.includes(p.id));
}

/** The next question, or null once the duck has asked everything it knows. */
export function nextPrompt(state: Thinking, chosen: Path | null = state.path): Prompt | null {
  const path = pathFor(state, chosen);
  return unasked(state, path) ?? PROMPTS.find((p) => !state.asked.includes(p.id)) ?? null;
}

export function reduce(state: Thinking, action: Action): Thinking {
  switch (action.type) {
    case "write": {
      const text = clean(action.text);
      if (!text.trim()) return state;
      const prompt = state.prompt ? PROMPT[state.prompt] : undefined;
      const kind: Kind = prompt?.kind ?? (state.entries.some((e) => e.kind === "problem") ? "note" : "problem");
      const entry: Entry = { id: state.next, text, kind, ...(prompt ? { prompt: prompt.id } : {}) };
      return { ...state, entries: [...state.entries, entry], prompt: null, next: state.next + 1 };
    }
    case "edit": {
      const text = clean(action.text);
      if (!text.trim()) return { ...state, entries: state.entries.filter((e) => e.id !== action.id) };
      return { ...state, entries: state.entries.map((e) => (e.id === action.id ? { ...e, text } : e)) };
    }
    case "kind":
      return { ...state, entries: state.entries.map((e) => (e.id === action.id ? { ...e, kind: action.kind } : e)) };
    case "ask": {
      const path = action.path ?? state.path;
      const prompt = nextPrompt(state, path ?? null);
      if (!prompt) return { ...state, prompt: null, path: action.path ?? state.path };
      return { ...state, prompt: prompt.id, asked: [...state.asked, prompt.id], path: action.path ?? state.path };
    }
    case "another": {
      // skipping keeps to the path of the question being skipped
      const current = state.prompt ? PROMPT[state.prompt].path : state.path;
      const prompt = nextPrompt(state, current);
      if (!prompt) return { ...state, prompt: null };
      return { ...state, prompt: prompt.id, asked: [...state.asked, prompt.id] };
    }
    case "dismiss":
      return { ...state, prompt: null };
    case "end":
      return { ...state, ending: action.ending, prompt: null };
    case "conclude":
      return { ...state, conclusion: action.text.slice(0, MAX_TEXT) };
    case "resume": {
      // the last line was an answer to that ending's question: going on, it's a note like any other
      const text = clean(state.conclusion);
      if (!text.trim()) return { ...state, ending: null, conclusion: "" };
      const entry: Entry = { id: state.next, text, kind: state.ending === "next" ? "next" : "note" };
      return { ...state, ending: null, conclusion: "", entries: [...state.entries, entry], next: state.next + 1 };
    }
    case "forget":
      return { ...EMPTY, next: state.next };
  }
}

/** The kind after this one, for the label in the margin. */
export function cycleKind(kind: Kind): Kind {
  const i = KINDS.findIndex((k) => k.id === kind);
  return KINDS[(i + 1) % KINDS.length].id;
}

// ───────── laying text out ─────────

export type Piece = { type: "text"; text: string } | { type: "code"; text: string; lang?: string };

/**
 * A note as paragraphs and code: fenced blocks, and runs of two or more
 * indented lines (stack traces, pasted snippets). Nothing is interpreted;
 * it only decides which lines are set as code.
 */
export function piecesOf(text: string): Piece[] {
  const lines = text.split("\n");
  const out: Piece[] = [];
  let prose: string[] = [];
  const flush = () => {
    const t = prose.join("\n").replace(/^\n+|\n+$/g, "");
    if (t) out.push({ type: "text", text: t });
    prose = [];
  };
  let i = 0;
  while (i < lines.length) {
    const fence = /^\s*(```|~~~)\s*([\w+#.-]*)\s*$/.exec(lines[i]);
    if (fence) {
      flush();
      const body: string[] = [];
      i++;
      while (i < lines.length && !new RegExp(`^\\s*${fence[1]}\\s*$`).test(lines[i])) body.push(lines[i++]);
      i++;
      out.push({ type: "code", text: body.join("\n"), ...(fence[2] ? { lang: fence[2] } : {}) });
      continue;
    }
    const indented = (l: string | undefined) => l !== undefined && /^( {2,}|\t)\S/.test(l);
    if (indented(lines[i]) && indented(lines[i + 1])) {
      flush();
      const body: string[] = [];
      while (i < lines.length && (indented(lines[i]) || (lines[i].trim() === "" && indented(lines[i + 1])))) body.push(lines[i++]);
      const pad = Math.min(...body.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)![0].length));
      out.push({ type: "code", text: body.map((l) => l.slice(pad)).join("\n") });
      continue;
    }
    prose.push(lines[i++]);
  }
  flush();
  return out;
}

/** `inline code` inside a paragraph, as alternating text and code. */
export function inlineCode(text: string): { code: boolean; text: string }[] {
  const out: { code: boolean; text: string }[] = [];
  const re = /`([^`\n]+)`/g;
  let at = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) out.push({ code: false, text: text.slice(at, m.index) });
    out.push({ code: true, text: m[1] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ code: false, text: text.slice(at) });
  return out;
}

// ───────── a few words the duck notices ─────────

/** Words that often carry an unchecked assumption. Matched literally, quoted back as written. */
const CERTAIN = /\b(obviously|clearly|of course|definitely|certainly|surely|always|never|nothing changed|should (?:just )?work|can'?t (?:possibly )?be|impossible|it'?s fine|just works)\b/i;

/** The first such phrase in a note, as written, or null. Code is not read. */
export function suspect(text: string): string | null {
  const prose = piecesOf(text)
    .filter((p) => p.type === "text")
    .map((p) => p.text.replace(/`[^`\n]*`/g, " "))
    .join("\n");
  const m = CERTAIN.exec(prose);
  return m ? m[1] : null;
}

// ───────── the notes, handed over ─────────

export interface Section {
  heading: string;
  items: string[];
  /** Set as a list; otherwise as paragraphs. */
  list: boolean;
}

/**
 * The notes grouped by the labels in the margin, in the order written, with
 * how it ended. Made only of what was written; empty groups are left out.
 */
export function sections(state: Thinking): Section[] {
  const by = (kind: Kind) => state.entries.filter((e) => e.kind === kind).map((e) => e.text.trim());
  const conclusion = state.conclusion.trim();
  const out: Section[] = [
    { heading: "The problem", items: by("problem"), list: false },
    { heading: "Observations", items: by("note"), list: true },
    { heading: "Assumptions to verify", items: by("assumption"), list: true },
    { heading: "Next experiment", items: state.ending === "next" && conclusion ? [conclusion, ...by("next")] : by("next"), list: true },
  ];
  if (state.ending === "solved") out.push({ heading: "Conclusion", items: [conclusion || "Figured it out."], list: false });
  if (state.ending === "enough") out.push({ heading: "Where I left it", items: [conclusion || "Stopped here for now."], list: false });
  return out.filter((section) => section.items.length > 0);
}

function bullet(text: string): string {
  const [first, ...rest] = text.split("\n");
  return [`- ${first}`, ...rest.map((l) => (l ? `  ${l}` : ""))].join("\n");
}

/** The notes as Markdown, to copy or keep. */
export function summary(state: Thinking): string {
  const out: string[] = ["# Rubber duck notes", ""];
  for (const section of sections(state)) {
    out.push(`## ${section.heading}`, "");
    out.push(...(section.list ? section.items.map(bullet) : [section.items.join("\n\n")]), "");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

/** Whether there is anything worth handing over. */
export function hasNotes(state: Thinking): boolean {
  return state.entries.length > 0 || state.conclusion.trim() !== "";
}

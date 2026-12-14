import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { copyText } from "../hooks";
import { count, size, type Note } from "./notes";
import { INDENTS, print, type Indent } from "./print";
import { weights } from "./strata-core";
import { ARRAY, NUMBER, OBJECT, STRING, TYPE, decode, jsonPath, parse, place, pointer, segments, type Tape } from "./tape";
import { shown } from "./shown";
import j from "./json.module.css";

/**
 * The specimen label under the lens: where the selected value is (every
 * step of the path is a way back up), what it is, and what can be done with
 * it. A handoff to another instrument appears only when the value looks
 * like that instrument's business, and only runs when chosen: nothing is
 * opened or sent anywhere on its own, and it never leaves this tab.
 */

interface Props {
  tape: Tape;
  text: string;
  node: number;
  indent: Indent;
  note?: Note;
  onSelect: (node: number) => void;
  onSource: (node: number) => void;
  run: (input: string) => void;
}

const JWT = /^(?:bearer\s+)?(eyJ[\w-]*\.[\w-]+\.[\w-]*)$/i;
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const REGEXISH = /^\^|[^\\]\$$|\\[dwsbDWSB]|\(\?[:=!<]|\[\^?[^\]]+\][*+?{]/;

interface Handoff {
  label: string;
  title: string;
  act: () => void;
}

function handoffs(tape: Tape, text: string, node: number, run: (input: string) => void, indent: string, copy: (label: string, value: string) => void): Handoff[] {
  const out: Handoff[] = [];
  const kind = tape.kind[node];
  if (kind === STRING) {
    const value = decode(text, tape.start[node], tape.end[node]);
    const jwt = JWT.exec(value.trim());
    if (jwt) out.push({ label: "decode in /codec", title: "Open this token in Trust Issues, below. Decoding isn't verifying.", act: () => run(`/codec jwt ${jwt[1]}`) });
    else if (value.length >= 20 && value.length <= 20_000 && BASE64.test(value) && /\d/.test(value) && /[a-z]/.test(value) && /[A-Z]/.test(value)) {
      out.push({ label: "decode Base64 in /codec", title: "Open this value in Trust Issues, below.", act: () => run(`/codec decode ${value}`) });
    }
    if (/^\d{10}(\d{3})?$/.test(value)) out.push({ label: "read as a time", title: "Open this timestamp in Meanwhile, Elsewhere.", act: () => run(`/epoch ${value}`) });
    if (value.length <= 400 && !value.includes("/") && !value.includes("\n") && REGEXISH.test(value)) out.push({ label: "try in /regex", title: "Open this pattern in /regex, below.", act: () => run(`/regex /${value}/`) });
    const trimmed = value.trim();
    if ((trimmed.startsWith("{") || trimmed.startsWith("[")) && trimmed.length <= 4 * 1024 * 1024) {
      const inner = parse(trimmed);
      if (inner.ok) out.push({ label: "copy the JSON inside", title: "This string holds a JSON document of its own. Copies it, formatted.", act: () => copy("copy the JSON inside", print(inner.tape, trimmed, indent)) });
    }
  } else if (kind === NUMBER) {
    const raw = text.slice(tape.start[node], tape.end[node]);
    const n = Number(raw);
    if (/^\d{10}(\d{3})?$/.test(raw) && n >= 946684800 && (raw.length === 10 || n >= 946684800000)) out.push({ label: "read as a time", title: "Open this timestamp in Meanwhile, Elsewhere.", act: () => run(`/epoch ${raw}`) });
  }
  return out;
}

export const Inspector = memo(function Inspector({ tape, text, node, indent, note, onSelect, onSource, run }: Props) {
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);
  useEffect(() => setCopied(null), [node]);
  const sizes = useMemo(() => weights(tape), [tape]);

  if (node < 0 || node >= tape.count) return null;
  const segs = segments(tape, text, node);
  const kind = tape.kind[node];
  const copy = async (label: string, value: string) => {
    if (await copyText(value)) setCopied(label);
  };
  const value = () => (kind === STRING ? decode(text, tape.start[node], tape.end[node]) : kind <= ARRAY ? print(tape, text, INDENTS[indent], node) : text.slice(tape.start[node], tape.end[node]));

  // the path, each step a way back up; long paths keep their ends
  const chain: number[] = [];
  for (let k = node; k >= 0; k = tape.parent[k]) chain.unshift(k);
  const crumbs: ReactNode[] = [];
  const shownSteps = chain.length > 7 ? [...chain.slice(0, 2), -1, ...chain.slice(-4)] : chain;
  shownSteps.forEach((k, index) => {
    if (index > 0) crumbs.push(<span key={`s${index}`} className={j.crumbSep} aria-hidden="true">›</span>);
    if (k === -1) {
      crumbs.push(<span key="gap" className={j.dim}>…</span>);
      return;
    }
    const seg = k === 0 ? "$" : tape.kind[tape.parent[k]] === OBJECT ? (segs[chain.indexOf(k) - 1] as string) : `[${tape.ord[k]}]`;
    crumbs.push(
      <button key={k} type="button" className={j.crumb} data-current={k === node || undefined} onClick={() => onSelect(k)}>
        {shown(String(seg).length > 32 ? String(seg).slice(0, 31) + "…" : String(seg))}
      </button>,
    );
  });

  const facts: string[] = [TYPE[kind]];
  if (kind === OBJECT) facts.push(count(tape.size[node], "key"));
  if (kind === ARRAY) facts.push(count(tape.size[node], "item"));
  if (kind === STRING) facts.push(count(decode(text, tape.start[node], tape.end[node]).length, "character"));
  if (kind <= ARRAY) facts.push(size(sizes[node]));
  if (tape.depth[node] > 0) facts.push(`depth ${tape.depth[node]}`);
  const at = place(text, tape.key[node] >= 0 ? tape.key[node] : tape.start[node]);
  const indentText = INDENTS[indent];

  const actions: { label: string; title: string; act: () => void }[] = [
    { label: "copy value", title: kind === STRING ? "The string's text, unquoted and unescaped" : "The value as JSON", act: () => copy("copy value", value()) },
    { label: "copy pointer", title: `JSON Pointer: ${pointer(segs) || "(the whole document)"}`, act: () => copy("copy pointer", pointer(segs)) },
    { label: "copy path", title: `JSONPath: ${jsonPath(segs)}`, act: () => copy("copy path", jsonPath(segs)) },
    ...handoffs(tape, text, node, run, indentText, copy),
  ];

  return (
    <div className={j.inspector} aria-label="Selected value">
      <nav className={j.crumbs} aria-label="Path">
        {crumbs}
      </nav>
      <p className={j.facts}>
        {facts.join(" · ")}
        <button type="button" className={j.at} onClick={() => onSource(node)} title="Show it in the source">
          line {at.line}:{at.column}
        </button>
        {note && <span className={j.noteText}>{note.message}</span>}
      </p>
      <p className={j.actions}>
        {actions.map((a) => (
          <button key={a.label} type="button" className={j.act} title={a.title} onClick={a.act} data-done={copied === a.label || undefined}>
            {copied === a.label ? "copied" : a.label}
          </button>
        ))}
      </p>
    </div>
  );
});

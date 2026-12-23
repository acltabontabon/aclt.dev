import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { useBlock, useTerminal } from "@/terminal/context";
import { modeOf, type SkillViewProps } from "../catalog";
import { copyText, download, useMounted } from "../hooks";
import { useStored } from "../lib/storage";
import { Word } from "../greet/Word";
import { analyze, PLAN_LIMIT, type Analysis } from "./analyze";
import { Compare } from "./Compare";
import { Diagnosis } from "./Diagnosis";
import { Editor, type EditorHandle, type Mark } from "./Editor";
import { Inspector } from "./Inspector";
import { count, size, utf8Length, type Note } from "./notes";
import { INDENTS, detectIndent, print, type Indent } from "./print";
import type { Plan } from "./repair";
import { AFTER, BEFORE, BROKEN, RESPONSE } from "./samples";
import { StrataView, type Marked } from "./Strata";
import { Structure, type StructureHandle } from "./Structure";
import { ARRAY, STRING, TYPE, decode, jsonPath, keyOf, nodeAt, pointer, resolvePointer, segments, type Fix, type Tape } from "./tape";
import { remark, type Event } from "./words";
import { Specimen } from "./Specimen";
import j from "./json.module.css";

/**
 * JSON Rehabilitation Center: one payload, seen several ways. The source
 * (what was pasted, editable, never rewritten without being asked), its
 * structure (formatted, foldable, explorable), its anatomy (a cross-section
 * drawn from the document itself) and, when there is a second payload,
 * what changed. Paste and it is read at once; nothing has to be chosen
 * first. Every number stays exactly as written, and the payload never
 * leaves this tab: no network, no storage, nothing in the address bar.
 */

type Lens = "source" | "structure" | "compare";

/** Above this the payload is read in a worker, so typing never waits. */
const WORKER_LIMIT = 192 * 1024;
/** Above this the source isn't coloured: plain text is what keeps it responsive. */
const COLOR_LIMIT = 1.5 * 1024 * 1024;
const FILE_LIMIT = 64 * 1024 * 1024;

const WORDS = ["format", "pretty", "beautify", "validate", "minify", "compare", "diff", "explore", "tree", "structure", "source", "edit"];

function readArgs(args: readonly string[]): { lens: Lens | null; text: string; minify: boolean } {
  const { mode, rest } = modeOf(args, WORDS);
  const text = rest.trim();
  if (mode === "compare" || mode === "diff") return { lens: "compare", text, minify: false };
  if (mode === "validate" || mode === "source" || mode === "edit") return { lens: "source", text, minify: false };
  if (mode === "minify") return { lens: "source", text, minify: true };
  if (mode === "explore" || mode === "tree" || mode === "structure") return { lens: "structure", text, minify: false };
  return { lens: null, text, minify: false };
}

interface Read {
  text: string;
  analysis: Analysis;
}

/** A file's text as a text field would hold it: Windows line endings would put every position in it off by one per line. */
const asTyped = (content: string) => content.replace(/\r\n?/g, "\n");

/** Reads a payload: at once when it's small, in a worker when it's big, always the latest text. */
function useAnalysis(text: string): { read: Read | null; busy: boolean; askPlan: () => void } {
  const [read, setRead] = useState<Read | null>(null);
  const worker = useRef<Worker | null>(null);
  const counter = useRef(0);
  const previous = useRef(text.length);
  const [planned, setPlanned] = useState<string | null>(null);

  useEffect(() => {
    const jump = Math.abs(text.length - previous.current);
    previous.current = text.length;
    if (!text.trim()) {
      counter.current++;
      setRead(null);
      return;
    }
    const withPlan = text.length <= PLAN_LIMIT || planned === text;
    const go = () => {
      // whichever way this text is read, a worker's answer for an earlier text must no longer land
      const id = ++counter.current;
      if (text.length <= WORKER_LIMIT) {
        setRead({ text, analysis: analyze(text, withPlan) });
        return;
      }
      if (!worker.current) worker.current = new Worker(new URL("./json.worker.ts", import.meta.url), { type: "module" });
      const w = worker.current;
      const onMessage = (event: MessageEvent<{ id: number; analysis: Analysis }>) => {
        if (event.data.id !== id) return;
        w.removeEventListener("message", onMessage);
        w.removeEventListener("error", onError);
        if (id === counter.current) setRead({ text, analysis: event.data.analysis });
      };
      // the worker itself couldn't be downloaded (offline, a flaky signal): read it here, a little less smoothly
      const onError = () => {
        w.terminate();
        if (worker.current === w) worker.current = null;
        if (id === counter.current) setRead({ text, analysis: analyze(text, withPlan) });
      };
      w.addEventListener("message", onMessage);
      w.addEventListener("error", onError);
      w.postMessage({ id, text, plan: withPlan });
    };
    // a paste is read immediately; typing, once it pauses
    const timer = window.setTimeout(go, jump > 64 ? 0 : text.length > WORKER_LIMIT ? 320 : 110);
    return () => window.clearTimeout(timer);
  }, [text, planned]);

  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );
  const askPlan = useCallback(() => setPlanned(text), [text]);
  return { read: text.trim() ? read : null, busy: !!text.trim() && read?.text !== text, askPlan };
}

const cleanPrefs = (raw: unknown): { indent: Indent } | undefined => {
  const indent = (raw as { indent?: unknown })?.indent;
  return indent === "2" || indent === "4" || indent === "tab" ? { indent } : undefined;
};

function searchNodes(tape: Tape, text: string, query: string, limit = 2000): number[] {
  const q = query.toLowerCase();
  const out: number[] = [];
  for (let k = 0; k < tape.count && out.length < limit; k++) {
    const key = keyOf(tape, text, k);
    if (key !== null && key.toLowerCase().includes(q)) {
      out.push(k);
      continue;
    }
    const kind = tape.kind[k];
    if (kind <= ARRAY) continue;
    const value = kind === STRING ? decode(text, tape.start[k], tape.end[k]) : text.slice(tape.start[k], tape.end[k]);
    if (value.toLowerCase().includes(q)) out.push(k);
  }
  return out;
}

export default function JsonView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const { run } = useTerminal();
  const start = useMemo(() => readArgs(args), [args]);
  const [prefs, setPrefs] = useStored<{ indent: Indent }>("act.json", { indent: "2" }, cleanPrefs);
  const indent = prefs.indent;
  const [text, setText] = useState(start.text);
  const [other, setOther] = useState("");
  const [lens, setLens] = useState<Lens>(start.lens ?? "source");
  // whether the lens has changed since the page arrived: only a change crossfades, never the first paint
  const [shownLens, setShownLens] = useState(lens);
  const [lensMoved, setLensMoved] = useState(false);
  if (shownLens !== lens) {
    setShownLens(lens);
    setLensMoved(true);
  }
  const [epoch, setEpoch] = useState(0);
  const [selection, setSelection] = useState<string>("");
  // the very value that was picked, while this reading of the document lasts: a repeated key's pointer names them all
  const [picked, setPicked] = useState<{ tape: Tape; node: number } | null>(null);
  const [hovered, setHovered] = useState(-1);
  const [query, setQuery] = useState("");
  const [hitIndex, setHitIndex] = useState(-1);
  const [view, setView] = useState<[number, number] | null>(null);
  // the last thing done to the text for the visitor: what it became, and what it was
  const [event, setEvent] = useState<{ kind: Event; text: string; before: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const autoLens = useRef(start.lens === null && !!start.text);
  const pendingMinify = useRef(start.minify);

  const mounted = useMounted();
  // the empty workspace shows a real anatomy: the specimen's, labelled as such
  const specimen = useMemo(() => (mounted ? analyze(RESPONSE) : null), [mounted]);
  const editor = useRef<EditorHandle>(null);
  const structure = useRef<StructureHandle>(null);
  const finder = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const pending = useRef<(() => void) | null>(null);

  const A = useAnalysis(text);
  const B = useAnalysis(lens === "compare" ? other : "");
  const read = A.read;
  const analysis = read?.analysis ?? null;
  const tape = analysis?.tape ?? null;
  const atext = read?.text ?? "";
  const current = !!read && read.text === text;

  // the selected value, kept by its JSON Pointer so it survives edits
  const selected = useMemo(() => {
    if (!tape || !tape.count) return -1;
    return picked?.tape === tape ? picked.node : Math.max(0, resolvePointer(tape, atext, selection));
  }, [tape, atext, selection, picked]);
  const select = useCallback(
    (node: number) => {
      if (!tape || node < 0) return;
      setSelection(pointer(segments(tape, atext, node)));
      setPicked({ tape, node });
    },
    [tape, atext],
  );

  // a document pasted into an empty workspace opens in the structure lens
  useEffect(() => {
    if (!analysis || !current) return;
    if (pendingMinify.current && analysis.ok) {
      pendingMinify.current = false;
      autoLens.current = false;
      const minified = print(analysis.tape, atext, "");
      if (minified !== atext) {
        setText(minified);
        setEvent({ kind: "minified", text: minified, before: atext });
      }
      return;
    }
    if (autoLens.current) {
      autoLens.current = false;
      if (analysis.ok && lens === "source") setLens("structure");
    }
  }, [analysis, current, atext, lens]);

  // run what was waiting for the source editor to be on screen
  useEffect(() => {
    if (lens === "source" && pending.current && editor.current) {
      const task = pending.current;
      pending.current = null;
      task();
    }
  });
  const inSource = (task: () => void) => {
    if (lens === "source" && editor.current) task();
    else {
      pending.current = task;
      setLens("source");
    }
  };

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 2200);
    return () => window.clearTimeout(timer);
  }, [message]);

  /* ───────── operations ───────── */

  const transform = (kind: "formatted" | "minified") => {
    if (!analysis?.ok || !current) return;
    const next = print(analysis.tape, atext, kind === "formatted" ? INDENTS[indent] : "");
    if (next === text) {
      setMessage(kind === "formatted" ? "Already formatted that way." : "Already minified.");
      return;
    }
    inSource(() => {
      editor.current?.replace(next);
      setEvent({ kind, text: next, before: text });
    });
  };

  /** What's on the page: the source as it stands, or the structure, which is always formatted. */
  const shownText = () => (lens === "structure" && analysis?.ok && current ? print(analysis.tape, atext, INDENTS[indent]) : text);

  const copy = async (minified: boolean) => {
    if (!text.trim() || (minified && (!analysis?.ok || !current))) return;
    const out = minified ? print(analysis!.tape, atext, "") : shownText();
    if (await copyText(out)) setMessage(`Copied${minified ? ", minified" : ""}: ${size(utf8Length(out))}.`);
    else setMessage("The clipboard said no. Select the text and copy it instead.");
  };

  const clear = () => {
    setText("");
    setOther("");
    setSelection("");
    setQuery("");
    setHovered(-1);
    setView(null);
    setPicked(null);
    setEpoch((e) => e + 1); // a fresh editor: the old one's undo history goes with it
    setEvent({ kind: "cleared", text: "", before: "" });
    if (lens === "structure") setLens("source");
  };

  const fix = (f: Fix) => inSource(() => {
    editor.current?.edit(f.edits);
    setEvent({ kind: "fixed", text: editor.current?.element()?.value ?? "", before: text });
  });
  const treat = (p: Plan) => {
    if (!p.text) return;
    const repaired = p.text;
    inSource(() => {
      editor.current?.replace(repaired);
      setEvent({ kind: p.steps.some((s) => s.guess) ? "repaired-guessing" : "repaired", text: repaired, before: text });
    });
  };
  // written back rather than undone: the editor's own history doesn't outlive a look at another lens
  const undo = () => inSource(() => {
    if (event) editor.current?.replace(event.before);
    setEvent(null);
  });
  const showSource = (from: number, to: number) => inSource(() => editor.current?.select(from, to));
  const showNode = (node: number) => {
    if (!tape) return;
    select(node);
    if (lens === "structure") structure.current?.reveal(node);
    else showSource(tape.key[node] >= 0 ? tape.key[node] : tape.start[node], tape.end[node]);
  };
  const showNote = (note: Note) => {
    select(note.node);
    if (lens === "structure") structure.current?.reveal(note.node);
    else if (tape) showSource(tape.start[note.node], tape.end[note.node]);
  };

  const load = (payload: string, then?: Lens) => {
    autoLens.current = then === undefined;
    setText(asTyped(payload));
    setSelection("");
    setEvent(null);
    if (then) setLens(then);
  };

  /* ───────── search ───────── */

  const [found, setFound] = useState<{ query: string; tape: Tape | null; nodes: number[] }>({ query: "", tape: null, nodes: [] });
  const hits = found.nodes;
  useEffect(() => {
    if (!tape || !query.trim() || lens !== "structure") {
      setFound({ query: "", tape: null, nodes: [] });
      return;
    }
    const q = query.trim();
    const timer = window.setTimeout(() => setFound({ query: q, tape, nodes: searchNodes(tape, atext, q) }), tape.count > 50_000 ? 200 : 60);
    return () => window.clearTimeout(timer);
  }, [tape, atext, query, lens]);
  useEffect(() => setHitIndex(-1), [hits]);
  const hitSet = useMemo(() => (hits.length ? new Set(hits) : null), [hits]);

  const step = (forward: boolean) => {
    const q = query.trim();
    if (!q) return;
    if (lens === "structure") {
      if (!tape) return;
      // Enter before the search has caught up: search now
      const fresh = found.query === q && found.tape === tape;
      const nodes = fresh ? hits : searchNodes(tape, atext, q);
      if (!fresh) setFound({ query: q, tape, nodes });
      if (!nodes.length) return;
      const k = fresh ? (((hitIndex + (forward ? 1 : -1)) % nodes.length) + nodes.length) % nodes.length : forward ? 0 : nodes.length - 1;
      window.setTimeout(() => setHitIndex(k));
      select(nodes[k]);
      structure.current?.reveal(nodes[k]);
    } else if (lens === "source") {
      const el = editor.current?.element();
      if (!el) return;
      const lower = text.toLowerCase();
      const needle = q.toLowerCase();
      const at = forward ? lower.indexOf(needle, el.selectionEnd) : lower.lastIndexOf(needle, Math.max(0, el.selectionStart - 1));
      const found = at >= 0 ? at : forward ? lower.indexOf(needle) : lower.lastIndexOf(needle);
      if (found >= 0) editor.current?.select(found, found + q.length, false);
    }
  };

  /* ───────── keys ───────── */

  const lensKeys: Record<string, Lens> = { Digit1: "source", Digit2: "structure", Digit3: "compare" };
  const onKeyDown = (e: KeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key === "Enter") {
      e.preventDefault();
      transform(e.shiftKey ? "minified" : "formatted");
    } else if (e.altKey && !mod && e.code === "KeyC") {
      e.preventDefault();
      void copy(e.shiftKey);
    } else if (e.altKey && !mod && lensKeys[e.code]) {
      e.preventDefault();
      setLens(lensKeys[e.code]);
    } else if (mod && !e.shiftKey && e.key.toLowerCase() === "f" && lens !== "compare") {
      e.preventDefault();
      finder.current?.focus();
      finder.current?.select();
    }
  };
  const onStructureKey = (e: KeyboardEvent) => {
    if (e.key === "/" && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      finder.current?.focus();
      return true;
    }
    if (!e.metaKey && !e.ctrlKey && !e.altKey && selected >= 0 && tape && (e.key === "c" || e.key === "p")) {
      e.preventDefault();
      const segs = segments(tape, atext, selected);
      const kind = tape.kind[selected];
      const value = e.key === "p" ? pointer(segs) : kind === STRING ? decode(atext, tape.start[selected], tape.end[selected]) : kind <= ARRAY ? print(tape, atext, INDENTS[indent], selected) : atext.slice(tape.start[selected], tape.end[selected]);
      void copyText(value).then((ok) => ok && setMessage(e.key === "p" ? `Copied ${pointer(segs) || "the root's pointer (empty)"}.` : "Copied the value."));
      return true;
    }
    return false;
  };

  /* ───────── paste and drop ───────── */

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!e.currentTarget.value.trim() || e.currentTarget.selectionStart === 0 && e.currentTarget.selectionEnd === e.currentTarget.value.length) {
      autoLens.current = true;
      setSelection("");
    }
  };
  const onDrop = async (e: DragEvent) => {
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    e.preventDefault();
    if (file.size > FILE_LIMIT) {
      setMessage(`That file is ${size(file.size)}. This tab takes up to ${size(FILE_LIMIT)}.`);
      return;
    }
    const content = await file.text();
    if (lens === "compare" && (e.target as HTMLElement).closest("[data-side='b']")) setOther(asTyped(content));
    else load(content, lens === "compare" ? "compare" : undefined);
  };

  /* ───────── what to draw ───────── */

  const notes = useMemo(() => new Map((analysis?.notes ?? []).map((n) => [n.node, n])), [analysis]);
  const marks = useMemo<Mark[]>(() => {
    if (!analysis || !current) return [];
    const out: Mark[] = [];
    if (analysis.error && analysis.error.code !== "empty") {
      const e = analysis.error;
      out.push({ from: e.at, to: Math.max(e.to, e.at + 1), className: j.markError, message: e.message, tone: "error" });
      if (e.related !== undefined && e.related < text.length) out.push({ from: e.related, to: e.related + 1, className: j.markRelated });
      // what the treatment plan found further on, quieter: it assumes the earlier repairs
      for (const s of analysis.plan?.steps.slice(1, 60) ?? []) out.push({ from: s.at, to: Math.max(s.to, s.at + 1), className: j.markLater, message: s.message, tone: "quiet" });
      if (analysis.plan?.stuck && analysis.plan.steps.length) out.push({ from: analysis.plan.stuck.at, to: Math.max(analysis.plan.stuck.to, analysis.plan.stuck.at + 1), className: j.markLater, message: analysis.plan.stuck.message, tone: "quiet" });
    }
    for (const n of analysis.notes.slice(0, 400)) {
      const k = n.node;
      const from = n.code === "duplicate-key" ? analysis.tape.key[k] : analysis.tape.start[k];
      const to = n.code === "duplicate-key" ? analysis.tape.keyEnd[k] : analysis.tape.end[k];
      out.push({ from, to, className: j.markNote, message: n.code === "duplicate-key" ? "repeated key" : `JSON.parse → ${n.js}`, tone: "note" });
    }
    // the value at the caret: its brackets
    if (selected >= 0 && analysis.tape.kind[selected] <= ARRAY) {
      out.push({ from: analysis.tape.start[selected], to: analysis.tape.start[selected] + 1, className: j.markPair });
      if (analysis.tape.end[selected] > analysis.tape.start[selected] + 1) out.push({ from: analysis.tape.end[selected] - 1, to: analysis.tape.end[selected], className: j.markPair });
    }
    return out;
  }, [analysis, current, selected, text.length]);

  const scope = analysis && current && selected > 0 ? { from: analysis.tape.key[selected] >= 0 ? analysis.tape.key[selected] : analysis.tape.start[selected], to: analysis.tape.end[selected] } : null;

  const onCaret = useCallback(
    (offset: number) => {
      if (!tape || !current) return;
      select(nodeAt(tape, offset));
    },
    [tape, current, select],
  );

  const onSourceView = useCallback(
    (from: number, to: number) => {
      if (!tape || !tape.count || !analysis) return;
      const total = atext.length || 1;
      if (from <= 0 && to >= atext.length) return setView(null);
      const a = nodeAt(tape, from);
      const b = nodeAt(tape, to);
      const s = analysis.strata;
      setView([a >= 0 ? s.kx[a] : (from / total) * s.extent, b >= 0 ? s.x1[b] : (to / total) * s.extent]);
    },
    [tape, atext, analysis],
  );
  const onStructureView = useCallback(
    (first: number, last: number) => {
      if (!analysis) return;
      const s = analysis.strata;
      setView(first <= 0 && last >= analysis.tape.count - 1 ? null : [s.kx[first], s.x1[last]]);
    },
    [analysis],
  );
  useEffect(() => setView(null), [lens, tape]);

  const strataMarks = useMemo<Marked[]>(() => hits.slice(0, 2000).map((node) => ({ node, op: "hit" as const })), [hits]);
  const remarkText = depth >= 1 ? remark(current ? analysis : null, event && event.text === text ? event.kind : null) : null;

  const hover = hovered >= 0 && tape && hovered < tape.count ? hovered : -1;
  const f = analysis?.fingerprint;

  const empty: ReactNode = (
    <div className={j.emptyState}>
      <p>Paste a payload, drop a .json file, or start typing.</p>
      <p className={j.dim}>
        Or admit a specimen:{" "}
        <button type="button" className={j.act} onClick={() => load(RESPONSE)}>
          an API response
        </button>
        <span aria-hidden="true"> · </span>
        <button type="button" className={j.act} onClick={() => load(BROKEN, "source")}>
          something broken
        </button>
        <span aria-hidden="true"> · </span>
        <button
          type="button"
          className={j.act}
          onClick={() => {
            load(BEFORE, "compare");
            setOther(AFTER);
          }}
        >
          two versions of an order
        </button>
      </p>
    </div>
  );

  const valid = !!analysis?.ok && current;

  return (
    <div
      ref={root}
      className={j.workbench}
      data-keys
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={onDrop}
      data-dragging={dragging || undefined}
    >
      <header className={j.head}>
        <p className={j.banner}>JSON Rehabilitation Center</p>
        <p className={j.privacy}>Your payload never leaves this tab.</p>
      </header>

      {lens !== "compare" && (
        <Diagnosis
          analysis={current ? analysis : null}
          text={atext}
          busy={A.busy}
          bytes={text.length}
          remark={remarkText}
          canUndo={!!event && event.kind !== "cleared" && event.text === text}
          onUndo={undo}
          onFix={fix}
          onPlan={treat}
          onShow={showSource}
          onNote={showNote}
          onPlanAsked={A.askPlan}
        />
      )}

      {lens !== "compare" && (
        <figure className={j.anatomy}>
          {analysis && tape && tape.count > 0 ? (
            <StrataView
              tape={tape}
              layout={analysis.strata}
              height={Math.min(88, Math.max(30, (tape.maxDepth + 1) * 13))}
              selected={selected}
              view={view}
              marks={strataMarks}
              fracture={!analysis.ok}
              onPick={showNode}
              onHover={setHovered}
              label={`The anatomy of the payload: ${count(tape.count, "value")} by depth, each as wide as its size${analysis.ok ? "" : `, up to where it stops being valid`}.`}
            />
          ) : specimen && !text ? (
            <div className={j.specimen} onClick={() => load(RESPONSE)} title="Admit the specimen">
              <StrataView tape={specimen.tape} layout={specimen.strata} height={Math.min(88, (specimen.tape.maxDepth + 1) * 13)} label="The anatomy of a specimen API response" />
            </div>
          ) : (
            <div className={j.strataEmpty} aria-hidden="true">
              <span />
            </div>
          )}
          <figcaption className={j.caption}>
            {hover >= 0 && tape ? (
              <span className={j.reading}>
                <span className={j.path}>{jsonPath(segments(tape, atext, hover))}</span>
                <span className={j.dim}>
                  {" "}
                  {TYPE[tape.kind[hover]]}
                  {tape.kind[hover] <= ARRAY ? ` · ${count(tape.size[hover], tape.kind[hover] === 0 ? "key" : "item")}` : ""}
                </span>
              </span>
            ) : f && valid ? (
              <span className={j.legend}>
                <Specimen f={f} />
                <span className={j.dim}>
                  {count(f.objects, "object")} · {count(f.arrays, "array")} · {count(f.properties, "property", "properties")} · depth {f.depth}
                </span>
              </span>
            ) : analysis && !analysis.ok && current ? (
              <span className={j.dim}>Read up to the fracture; everything after it is unexamined.</span>
            ) : (
              <span className={j.dim}>
                The anatomy of a specimen API response: every value by depth, as wide as its bytes. Yours appears here.
              </span>
            )}
          </figcaption>
        </figure>
      )}

      <div className={j.toolbar}>
        <div className={j.lenses} role="tablist" aria-label="Lenses">
          {(["source", "structure", "compare"] as const).map((l, k) => (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={lens === l}
              className={j.lensTab}
              disabled={l === "structure" && !valid && lens !== "structure"}
              title={l === "structure" && !valid ? "Opens once the payload is valid" : undefined}
              onClick={() => setLens(l)}
              aria-keyshortcuts={`Alt+${k + 1}`}
            >
              {l}
            </button>
          ))}
        </div>
        {lens !== "compare" && (
          <div className={j.tools}>
            <label className={j.find}>
              <span className="visually-hidden">Find</span>
              <input
                ref={finder}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    step(!e.shiftKey);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setQuery("");
                    if (lens === "structure") structure.current?.focus();
                    else editor.current?.focus();
                  }
                }}
                placeholder={lens === "structure" ? "find a key or value" : "find"}
                spellCheck={false}
                aria-label={lens === "structure" ? "Find a key or value" : "Find in the source"}
              />
              {query && lens === "structure" && <span className={j.dim}>{hits.length ? `${hitIndex >= 0 ? `${hitIndex + 1}/` : ""}${hits.length}${hits.length >= 2000 ? "+" : ""}` : "none"}</span>}
            </label>
            <span className={j.ops}>
              <button type="button" className={j.act} disabled={!valid} onClick={() => transform("formatted")} title="Rewrite the source, formatted (⌘/Ctrl+Enter). Undoable.">
                format
              </button>
              <span className={j.dim}>with</span>
              <Word
                value={indent}
                shown={indent === "tab" ? "tabs" : `${indent} spaces`}
                label="Indentation"
                options={[
                  { id: "2", label: "2 spaces" },
                  { id: "4", label: "4 spaces" },
                  { id: "tab", label: "tabs" },
                ]}
                onChoose={(id) => setPrefs({ indent: id })}
              />
              <button type="button" className={j.act} disabled={!valid} onClick={() => transform("minified")} title="Rewrite the source, minified (⌘/Ctrl+Shift+Enter). Undoable.">
                minify
              </button>
              <span className={j.sep} aria-hidden="true" />
              <button type="button" className={j.act} disabled={!text.trim()} onClick={() => void copy(false)} title="Copy it as it is here (Alt+C). Minified, whatever it looks like here: Alt+Shift+C">
                copy
              </button>
              <button type="button" className={j.act} disabled={!text.trim()} onClick={() => download(valid ? "rehabilitated.json" : "payload.json", shownText(), "application/json")} title="Save it as it is here, as a file">
                save
              </button>
              <span className={j.sep} aria-hidden="true" />
              <button type="button" className={j.act} disabled={!text && !other} onClick={clear} title="Clear the workspace, its history and every view of it">
                clear
              </button>
            </span>
          </div>
        )}
        {lens === "compare" && (
          <div className={j.tools}>
            <button type="button" className={j.act} disabled={!text && !other} onClick={clear}>
              clear both
            </button>
          </div>
        )}
      </div>

      {message && (
        <p className={j.toast} role="status">
          {message}
        </p>
      )}

      <div className={j.stage} key={lens} data-moved={lensMoved || undefined}>
        {lens === "source" && (
          <Editor
            key={epoch}
            ref={editor}
            value={text}
            onChange={setText}
            label="The payload"
            marks={marks}
            scope={scope}
            find={query.trim()}
            indentUnit={INDENTS[(tape && detectIndent(atext)) || indent]}
            plain={text.length > COLOR_LIMIT}
            onCaret={onCaret}
            onView={onSourceView}
            onPaste={onPaste}
            onEscape={() => root.current?.focus()}
            empty={empty}
          />
        )}
        {lens === "structure" && !(tape && analysis?.ok && current) && (
          <p className={j.waiting}>{A.busy ? "Reading…" : "The structure lens opens once the payload is valid."}</p>
        )}
        {lens === "structure" && tape && analysis?.ok && current && (
          <Structure
            ref={structure}
            tape={tape}
            text={atext}
            indent={indent}
            notes={notes}
            selected={selected}
            onSelect={select}
            onEdit={(node) => {
              select(node);
              showSource(tape.key[node] >= 0 ? tape.key[node] : tape.start[node], tape.end[node]);
            }}
            hits={hitSet}
            onView={onStructureView}
            onKey={onStructureKey}
          />
        )}
        {lens === "compare" && (
          <div>
            <Compare
              key={epoch}
              a={{ text, analysis: A.read?.analysis ?? null, current: A.read?.text === text }}
              b={{ text: other, analysis: B.read?.analysis ?? null, current: B.read?.text === other }}
              indent={indent}
              depth={depth}
              editorA={editor}
              onA={setText}
              onB={setOther}
              onSwap={() => {
                setText(other);
                setOther(text);
              }}
              onEscape={() => root.current?.focus()}
              emptyB={
                <div className={j.emptyState}>
                  <p>Paste the other version here.</p>
                  <p className={j.dim}>Or drop a file on this side.</p>
                </div>
              }
            />
          </div>
        )}
      </div>

      {lens !== "compare" && tape && selected >= 0 && current && analysis?.ok && (
        <Inspector tape={tape} text={atext} node={selected} indent={indent} note={notes.get(selected)} onSelect={showNode} onSource={(node) => showSource(tape.key[node] >= 0 ? tape.key[node] : tape.start[node], tape.end[node])} run={run} />
      )}

      {depth >= 2 && (
        <p className={j.keys}>
          <kbd>⌘/Ctrl ⏎</kbd> format <kbd>⇧</kbd> minify · <kbd>Alt C</kbd> copy <kbd>⇧</kbd> minified · <kbd>Alt 1 2 3</kbd> lenses · <kbd>⌘/Ctrl F</kbd> find · in the structure: <kbd>↑↓←→</kbd> move and fold, <kbd>0–9</kbd> open to a depth, <kbd>c</kbd> copy value, <kbd>p</kbd> pointer, <kbd>e</kbd> edit
        </p>
      )}
    </div>
  );
}

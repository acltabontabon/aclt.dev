import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useLayoutEffectInBrowser } from "../hooks";
import { Word } from "../greet/Word";
import { collapse, diffText } from "./text-diff";
import type { Analysis } from "./analyze";
import { compare, COMPARE_DEPTH, diffRows, suggestKey, tooDeep, type ArrayMode, type DiffNode, type DiffRow, type Doc } from "./compare-core";
import { Editor, type EditorHandle, type Mark } from "./Editor";
import { count } from "./notes";
import { INDENTS, print, type Indent } from "./print";
import { StrataView, type Marked } from "./Strata";
import { ARRAY, NUMBER, OBJECT, STRING, TYPE } from "./tape";
import { shown } from "./shown";
import { compareRemark } from "./words";
import { Strokes } from "./Marks";
import j from "./json.module.css";

/**
 * Two payloads and what changed between them. The comparison is
 * structural by default (keys matched by name, formatting and property order
 * ignored, arrays in order) and textual only on request, labelled as such.
 * Above it, the two documents' anatomies meet at a seam: before above,
 * after below, each change marked where it happened. Every change leads to
 * its place in both editors.
 */

interface Side {
  text: string;
  analysis: Analysis | null;
  current: boolean;
}

interface Props {
  a: Side;
  b: Side;
  indent: Indent;
  depth: number;
  editorA: React.RefObject<EditorHandle | null>;
  onA: (text: string) => void;
  onB: (text: string) => void;
  onSwap: () => void;
  /** Escape in either editor: the way out of a field that keeps Tab for indenting. */
  onEscape: () => void;
  emptyB: ReactNode;
}

const SIGN: Record<string, string> = { added: "+", removed: "−", changed: "~", retyped: "≠", rewritten: "=", same: " ", inner: " " };
const ROW_LIMIT = 50_000;

function errorMarks(side: Side): Mark[] {
  const e = side.analysis?.error;
  if (!e || !side.current || e.code === "empty") return [];
  return [{ from: e.at, to: Math.max(e.to, e.at + 1), className: j.markError, message: e.message, tone: "error" }];
}

export const Compare = memo(function Compare({ a, b, indent, depth, editorA, onA, onB, onSwap, onEscape, emptyB }: Props) {
  const editorB = useRef<EditorHandle>(null);
  const list = useRef<HTMLDivElement>(null);
  const [arrays, setArrays] = useState<ArrayMode>("order");
  const [textual, setTextual] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [active, setActive] = useState(-1);
  const [lh, setLh] = useState(22);
  const [scroll, setScroll] = useState({ top: 0, height: 600 });

  const ready = a.analysis?.ok && b.analysis?.ok && a.current && b.current;
  const A: Doc | null = ready ? { tape: a.analysis!.tape, text: a.text } : null;
  const B: Doc | null = ready ? { tape: b.analysis!.tape, text: b.text } : null;
  const key = useMemo(() => (A && B ? suggestKey(A, B) : null), [A?.tape, B?.tape]); // eslint-disable-line react-hooks/exhaustive-deps
  const mode = arrays === "key" && !key ? "order" : arrays;
  const deep = !!A && !!B && tooDeep(A, B);
  const result = useMemo(() => (A && B && !deep ? compare(A, B, { arrays: mode, key }) : null), [A?.tape, B?.tape, mode, key, deep]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => (result && A && B && !textual ? diffRows(result, A, B, INDENTS[indent], open).slice(0, ROW_LIMIT) : []), [result, textual, indent, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = useMemo(() => {
    if (!A || !B || !textual || deep) return null;
    const r = diffText(print(A.tape, A.text, INDENTS[indent]), print(B.tape, B.text, INDENTS[indent]));
    if (!r.ok) return r;
    return { ...r, pieces: collapse(r.rows, (row) => row.type === "equal", 3) };
  }, [A?.tape, B?.tape, textual, indent, deep]); // eslint-disable-line react-hooks/exhaustive-deps

  // the rows a change starts on, for stepping between them
  const stops = useMemo(() => {
    const out: number[] = [];
    let last: DiffNode | null = null;
    rows.forEach((r, k) => {
      if (r.type === "gap" || r.type === "close") return;
      if (r.node.op === "same" || r.node.op === "inner") return;
      if (r.node === last) return;
      last = r.node;
      out.push(k);
    });
    return out;
  }, [rows]);

  useEffect(() => setActive(-1), [result]);

  const go = useCallback(
    (index: number) => {
      if (!stops.length) return;
      const k = ((index % stops.length) + stops.length) % stops.length;
      setActive(k);
      const row = rows[stops[k]];
      const el = list.current;
      if (el) el.scrollTop = Math.max(0, stops[k] * lh - el.clientHeight / 3);
      if (row.type !== "gap") show(row.node);
    },
    [stops, rows, lh], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const show = (node: DiffNode) => {
    if (!A || !B) return;
    if (node.a >= 0) editorA.current?.select(A.tape.key[node.a] >= 0 ? A.tape.key[node.a] : A.tape.start[node.a], A.tape.end[node.a], false);
    if (node.b >= 0) editorB.current?.select(B.tape.key[node.b] >= 0 ? B.tape.key[node.b] : B.tape.start[node.b], B.tape.end[node.b], false);
  };

  useLayoutEffectInBrowser(() => {
    const probe = list.current?.querySelector<HTMLElement>("[data-row]");
    if (probe) setLh(probe.getBoundingClientRect().height || 22);
  }, [rows.length > 0]);

  const activeNode = active >= 0 && rows[stops[active]] && rows[stops[active]].type !== "gap" ? (rows[stops[active]] as Exclude<DiffRow, { type: "gap" }>).node : null;
  const marksA: Marked[] = useMemo(() => (result ? result.changes.filter((c) => c.a >= 0 && c.op !== "added").map((c) => ({ node: c.a, op: c.op })) : []), [result]);
  const marksB: Marked[] = useMemo(() => (result ? result.changes.filter((c) => c.b >= 0 && c.op !== "removed").map((c) => ({ node: c.b, op: c.op })) : []), [result]);
  const focusMarks = (side: "a" | "b"): Mark[] => {
    if (!activeNode || !A || !B) return [];
    const doc = side === "a" ? A : B;
    const n = side === "a" ? activeNode.a : activeNode.b;
    if (n < 0) return [];
    return [{ from: doc.tape.key[n] >= 0 ? doc.tape.key[n] : doc.tape.start[n], to: doc.tape.end[n], className: j.markFocus }];
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "n" || event.key === "j" || event.key === "ArrowDown") {
      event.preventDefault();
      go(active + 1);
    } else if (event.key === "p" || event.key === "k" || event.key === "ArrowUp") {
      event.preventDefault();
      go(active - 1);
    }
  };

  const c = result?.counts;
  const changed = c ? c.added + c.removed + c.changed + c.retyped : 0;
  const identical = !!result && result.root.op === "same";

  const first = Math.max(0, Math.floor(scroll.top / lh) - 30);
  const last = Math.min(rows.length, Math.ceil((scroll.top + scroll.height) / lh) + 30);

  const label = (node: DiffNode) => {
    if (node.label === null) return null;
    if (typeof node.label === "number")
      return (
        <span className={j.index}>
          [{node.label}
          {node.was !== undefined && <span className={j.dim}> ← {node.was}</span>}]{" "}
        </span>
      );
    return (
      <>
        <span className={j.key}>{shown(JSON.stringify(node.label))}</span>
        <span className={j.punct}>: </span>
      </>
    );
  };
  const raw = (doc: Doc, n: number) => {
    // a whole object or array on one line, whatever its source looked like
    const s = doc.tape.kind[n] <= ARRAY ? print(doc.tape, doc.text, "", n).slice(0, 400) : doc.text.slice(doc.tape.start[n], doc.tape.end[n]);
    const kind = doc.tape.kind[n];
    const cls = kind === STRING ? j.string : kind <= ARRAY ? j.punct : TYPE[kind] === "number" ? j.number : j.literal;
    return <span className={cls}>{shown(s.length > 200 ? s.slice(0, 199) + "…" : s)}</span>;
  };

  const renderRow = (r: DiffRow, k: number): ReactNode => {
    const guides = Array.from({ length: r.depth }, (_, g) => <span key={g} className={j.guide} />);
    const isActive = activeNode && r.type !== "gap" && r.node === activeNode;
    if (r.type === "gap") {
      return (
        <div key={k} data-row className={j.diffRow} data-op="gap" style={{ top: k * lh }}>
          <span className={j.sign} />
          <span className={j.rowText}>
            {guides}
            <button type="button" className={j.gap} onClick={() => setOpen((s) => new Set(s).add(r.id))}>
              … {count(r.count, "unchanged value")}
            </button>
          </span>
        </div>
      );
    }
    const op = r.type === "line" ? (r.side === "a" ? "removed" : "added") : r.node.op;
    const comma = r.type === "line" ? (r.end && !r.last ? "," : "") : r.last ? "" : ",";
    let body: ReactNode;
    if (r.type === "open" || r.type === "close") {
      const doc = r.node.b >= 0 ? B! : A!;
      const n = r.node.b >= 0 ? r.node.b : r.node.a;
      const obj = doc.tape.kind[n] === OBJECT;
      body =
        r.type === "open" ? (
          <>
            {label(r.node)}
            <span className={j.punct}>{obj ? "{" : "["}</span>
            {r.node.reordered && <span className={j.aside}>properties in a different order (not a change)</span>}
            {r.node.duplicates && <span className={j.noteTag}>repeated keys, compared in order</span>}
          </>
        ) : (
          <span className={j.punct}>
            {obj ? "}" : "]"}
            {comma}
          </span>
        );
    } else if (r.type === "line") {
      body = (
        <>
          {r.first && label(r.node)}
          <span className={j.lineText}>{shown(r.text)}</span>
          <span className={j.punct}>{comma}</span>
          {r.node.op === "retyped" && r.first && r.side === "b" && <span className={j.aside}>{`${TYPE[A!.tape.kind[r.node.a]]} → ${TYPE[B!.tape.kind[r.node.b]]}`}</span>}
        </>
      );
    } else {
      const node = r.node;
      body = (
        <>
          {label(node)}
          {node.op === "same" ? (
            raw(B!, node.b)
          ) : (
            <>
              <span className={j.was}>{raw(A!, node.a)}</span>
              <span className={j.dim}> → </span>
              <span className={j.now}>{raw(B!, node.b)}</span>
            </>
          )}
          <span className={j.punct}>{comma}</span>
          {node.op === "rewritten" && <span className={j.aside}>same value, written differently</span>}
          {node.op === "changed" && A!.tape.kind[node.a] === NUMBER && Number(A!.text.slice(A!.tape.start[node.a], A!.tape.end[node.a])) === Number(B!.text.slice(B!.tape.start[node.b], B!.tape.end[node.b])) && (
            <span className={j.noteTag}>JSON.parse reads both as {String(Number(B!.text.slice(B!.tape.start[node.b], B!.tape.end[node.b])))}</span>
          )}
          {node.op === "retyped" && <span className={j.aside}>{`${TYPE[A!.tape.kind[node.a]]} → ${TYPE[B!.tape.kind[node.b]]}`}</span>}
        </>
      );
    }
    return (
      <div
        key={k}
        data-row
        className={j.diffRow}
        data-op={op}
        data-active={isActive || undefined}
        style={{ top: k * lh }}
        onClick={() => {
          const index = stops.indexOf(k);
          if (index >= 0) setActive(index);
          show(r.node);
        }}
      >
        <span className={j.sign} aria-hidden="true">
          {SIGN[op]}
        </span>
        {op !== "same" && op !== "inner" && <span className="visually-hidden">{op}: </span>}
        <span className={j.rowText}>
          {guides}
          {body}
        </span>
      </div>
    );
  };

  const words = [
    c && c.added > 0 && <span key="a" data-op="added"><Strokes n={c.added} />{count(c.added, "added", "added")}</span>,
    c && c.removed > 0 && <span key="r" data-op="removed"><Strokes n={c.removed} />{count(c.removed, "removed", "removed")}</span>,
    c && c.changed > 0 && <span key="c" data-op="changed"><Strokes n={c.changed} />{count(c.changed, "changed", "changed")}</span>,
    c && c.retyped > 0 && <span key="t" data-op="retyped"><Strokes n={c.retyped} />{count(c.retyped, "retyped", "retyped")}</span>,
    c && c.rewritten > 0 && <span key="w" data-op="rewritten"><Strokes n={c.rewritten} />{count(c.rewritten, "rewritten", "rewritten")}</span>,
  ].filter(Boolean);

  return (
    <div className={j.compare}>
      <div className={j.pair}>
        {/* data-side says which payload a file dropped here belongs to */}
        <div className={j.side} data-side="a">
          <p className={j.sideHead}>
            <span>before</span>
            <span className={j.dim}>{sideState(a)}</span>
          </p>
          <Editor ref={editorA} value={a.text} onChange={onA} label="The payload before" marks={[...errorMarks(a), ...focusMarks("a")]} indentUnit={INDENTS[indent]} compact plain={a.text.length > 1_000_000} onEscape={onEscape} />
        </div>
        <div className={j.side} data-side="b">
          <p className={j.sideHead}>
            <span>after</span>
            <span className={j.dim}>{sideState(b)}</span>
          </p>
          <Editor ref={editorB} value={b.text} onChange={onB} label="The payload after" marks={[...errorMarks(b), ...focusMarks("b")]} indentUnit={INDENTS[indent]} compact plain={b.text.length > 1_000_000} empty={emptyB} onEscape={onEscape} />
        </div>
      </div>

      {A && B && (
        <div className={j.seam} role="group" aria-label="Where the changes are: the document before above the line, after below it">
          <StrataView tape={A.tape} layout={a.analysis!.strata} height={44} flip marks={marksA} selected={activeNode?.a ?? -1} label="The document before, with what was removed or changed" onPick={(n) => editorA.current?.select(A.tape.start[n], A.tape.end[n], false)} />
          <div className={j.seamLine} />
          <StrataView tape={B.tape} layout={b.analysis!.strata} height={44} marks={marksB} selected={activeNode?.b ?? -1} label="The document after, with what was added or changed" onPick={(n) => editorB.current?.select(B.tape.start[n], B.tape.end[n], false)} />
        </div>
      )}

      {A && B && deep && (
        <p className={j.dim}>
          One of these nests {COMPARE_DEPTH.toLocaleString("en-US")} levels deep or more. Comparing by structure follows every level with the browser's own call stack, and that is not safe this far down, so it is declined here.
        </p>
      )}

      {A && B && result && (
        <>
          <div className={j.diffHead}>
            <p className={j.diffSummary}>
              {depth >= 1 && !textual && <span className={j.remark}>{compareRemark(identical, c?.rewritten ?? 0, changed)}</span>}
              {textual && text?.ok ? (
                <span className={j.tally}>
                  <span data-op="added">{count(text.added, "line")} added</span>
                  <span data-op="removed">{count(text.removed, "line")} removed</span>
                </span>
              ) : identical ? (
                <span className={j.dim}>No differences.</span>
              ) : result.truncated ? (
                <span className={j.dim}>More than {result.changes.length.toLocaleString("en-US")} differences. The first {result.changes.length.toLocaleString("en-US")} are below.</span>
              ) : !words.length ? (
                <span className={j.dim}>Every value is the same; only the order of properties differs.</span>
              ) : (
                <span className={j.tally}>{words}</span>
              )}
            </p>
            <p className={j.diffControls}>
              <span className={j.sentence}>
                compare{" "}
                <Word
                  value={textual ? "text" : "structure"}
                  shown={textual ? "as text" : "by structure"}
                  label="How to compare"
                  options={[
                    { id: "structure", label: "by structure: keys by name, order and formatting ignored" },
                    { id: "text", label: "as text: the formatted documents, line by line" },
                  ]}
                  onChoose={(id) => setTextual(id === "text")}
                />
                {!textual && (
                  <>
                    , arrays{" "}
                    <Word
                      value={mode}
                      shown={mode === "order" ? "in order" : mode === "set" ? "ignoring order" : `matched by ${key}`}
                      label="How to match array items"
                      options={[
                        { id: "order", label: "in order: position matters (aligned around insertions)" },
                        { id: "set", label: "ignoring order: the same items, anywhere" },
                        ...(key ? [{ id: "key" as const, label: `matched by “${key}”: records with the same ${key}` }] : []),
                      ]}
                      onChoose={setArrays}
                    />
                  </>
                )}
              </span>
              {!textual && stops.length > 0 && (
                <>
                  <button type="button" className={j.act} onClick={() => go(active - 1)} title="Previous change (p)">
                    ↑ previous
                  </button>
                  <button type="button" className={j.act} onClick={() => go(active + 1)} title="Next change (n)">
                    ↓ next
                  </button>
                </>
              )}
              <button type="button" className={j.act} onClick={onSwap} title="Swap before and after">
                swap
              </button>
            </p>
            {!textual && (result.reordered > 0 || result.duplicates > 0 || result.positional > 0) && (
              <p className={j.dim}>
                {[
                  result.reordered > 0 && `${count(result.reordered, "object")} list${result.reordered === 1 ? "s" : ""} properties in another order; that isn't counted as a change.`,
                  result.duplicates > 0 && `${count(result.duplicates, "object")} repeat${result.duplicates === 1 ? "s" : ""} a key; repeats are compared in the order they appear.`,
                  result.positional > 0 && `${count(result.positional, "array")} too different to align ${result.positional === 1 ? "was" : "were"} compared position by position.`,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            )}
            {textual && <p className={j.dim}>Both documents formatted the same way, then compared line by line: property order counts here, formatting doesn't.</p>}
          </div>

          {!textual && !identical && (
            <div
              ref={list}
              className={j.diffList}
              tabIndex={0}
              data-keys
              aria-label="Changes"
              onKeyDown={onKeyDown}
              onScroll={(event) => setScroll({ top: event.currentTarget.scrollTop, height: event.currentTarget.clientHeight })}
            >
              <div className={j.structureInner} style={{ height: rows.length * lh }}>
                {rows.slice(first, last).map((r, k) => renderRow(r, first + k))}
              </div>
            </div>
          )}
          {textual && text && (
            <div className={j.textDiff}>
              {!text.ok ? (
                <p className={j.dim}>{text.message}</p>
              ) : text.identical ? (
                <p className={j.dim}>Line for line, the same.</p>
              ) : (
                text.pieces.map((piece, k) =>
                  piece.kind === "gap" ? (
                    <div key={k} className={j.textGap}>
                      … {count(piece.count, "unchanged line")}
                    </div>
                  ) : (
                    piece.items.map((row, i) => (
                      <div key={`${k}-${i}`} className={j.textRow} data-op={row.type === "insert" ? "added" : row.type === "delete" ? "removed" : "same"}>
                        <span className={j.lineNo}>{row.aLine ?? ""}</span>
                        <span className={j.lineNo}>{row.bLine ?? ""}</span>
                        <span className={j.sign}>{row.type === "insert" ? "+" : row.type === "delete" ? "−" : " "}</span>
                        <span className={j.lineText}>{shown(row.text)}</span>
                      </div>
                    ))
                  ),
                )
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
});

function sideState(side: Side): string {
  if (!side.text.trim()) return "empty";
  if (!side.analysis || !side.current) return "reading…";
  if (!side.analysis.ok) {
    const e = side.analysis.error!;
    return `not valid: ${e.message.replace(/\.$/, "")}`;
  }
  return "valid";
}

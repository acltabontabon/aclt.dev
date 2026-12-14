import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useLayoutEffectInBrowser } from "../hooks";
import { shown } from "./shown";
import { count, size, type Note } from "./notes";
import type { Indent } from "./print";
import { ancestors, buildRows, defaultOpen, formattedLines } from "./rows";
import { weights } from "./strata-core";
import { ARRAY, NUMBER, OBJECT, STRING, type Tape } from "./tape";
import j from "./json.module.css";

/**
 * The structure lens: the document as it reads once formatted, drawn from
 * the tape rather than from a formatted copy, so folding, selecting and
 * revealing are instant at any size. Line numbers are the lines of the
 * fully formatted document, which is what "copy formatted" copies.
 */

export interface StructureHandle {
  reveal(node: number): void;
  focus(): void;
  /** Opens everything to this depth (0: everything). */
  foldTo(depth: number): void;
}

interface Props {
  tape: Tape;
  text: string;
  indent: Indent;
  notes: ReadonlyMap<number, Note>;
  selected: number;
  onSelect: (node: number) => void;
  onEdit: (node: number) => void;
  hits: ReadonlySet<number> | null;
  /** The first and last value on screen. */
  onView?: (first: number, last: number) => void;
  onKey?: (event: KeyboardEvent) => boolean;
}

const BUFFER = 30;
const STRING_LIMIT = 240;

export const Structure = memo(
  forwardRef<StructureHandle, Props>(function Structure({ tape, text, indent, notes, selected, onSelect, onEdit, hits, onView, onKey }, ref) {
    const scroller = useRef<HTMLDivElement>(null);
    const [lh, setLh] = useState(22);
    const [range, setRange] = useState({ first: 0, last: 80 });
    const [folds, setFolds] = useState<{ tape: Tape; depth: number | null; open: Map<number, boolean> }>({ tape, depth: null, open: new Map() });
    // folds belong to one tape; a new document starts from the default view
    const current = useMemo(() => (folds.tape === tape ? folds : { tape, depth: null, open: new Map<number, boolean>() }), [folds, tape]);

    const isOpen = useCallback(
      (node: number) => current.open.get(node) ?? (current.depth !== null ? current.depth === 0 || tape.depth[node] < current.depth : defaultOpen(tape, node)),
      [current, tape],
    );
    const rows = useMemo(() => buildRows(tape, isOpen), [tape, isOpen]);
    const lines = useMemo(() => formattedLines(tape), [tape]);
    const sizes = useMemo(() => weights(tape), [tape]);
    const width = indent === "4" || indent === "tab" ? 4 : 2;

    const setOpen = useCallback(
      (changes: [number, boolean][]) => {
        setFolds((f) => {
          const base = f.tape === tape ? f : { tape, depth: null, open: new Map<number, boolean>() };
          const open = new Map(base.open);
          for (const [node, value] of changes) open.set(node, value);
          return { ...base, open };
        });
      },
      [tape],
    );

    const scrollToRow = useCallback(
      (row: number, center = false) => {
        const el = scroller.current;
        if (!el || row < 0) return;
        const y = row * lh;
        if (center || y < el.scrollTop || y > el.scrollTop + el.clientHeight - lh * 2) el.scrollTop = Math.max(0, y - (center ? el.clientHeight / 3 : el.clientHeight / 2));
      },
      [lh],
    );

    const pending = useRef<number>(-1);
    useImperativeHandle(
      ref,
      () => ({
        reveal(node) {
          const closed = ancestors(tape, node).filter((a) => !isOpen(a));
          pending.current = node;
          if (closed.length) setOpen(closed.map((a) => [a, true]));
          else {
            scrollToRow(rows.rowOf[node], true);
            pending.current = -1;
          }
        },
        focus: () => scroller.current?.focus({ preventScroll: true }),
        foldTo(depth) {
          setFolds({ tape, depth, open: new Map() });
        },
      }),
      [isOpen, rows, scrollToRow, setOpen, tape],
    );

    // a node revealed through a fold scrolls into view once its rows exist
    useLayoutEffectInBrowser(() => {
      if (pending.current >= 0 && rows.rowOf[pending.current] >= 0) {
        scrollToRow(rows.rowOf[pending.current], true);
        pending.current = -1;
      }
    }, [rows, scrollToRow]);

    const sync = useCallback(() => {
      const el = scroller.current;
      if (!el) return;
      const first = Math.max(0, Math.floor(el.scrollTop / lh) - BUFFER);
      const last = Math.ceil((el.scrollTop + el.clientHeight) / lh) + BUFFER;
      setRange((r) => (Math.abs(r.first - first) >= BUFFER / 2 || Math.abs(r.last - last) >= BUFFER / 2 || (first === 0 && r.first !== 0) ? { first, last } : r));
      if (onView && rows.length) {
        const a = Math.min(rows.length - 1, Math.floor(el.scrollTop / lh));
        const b = Math.min(rows.length - 1, Math.floor((el.scrollTop + el.clientHeight) / lh));
        onView(rows.node[a], rows.node[b]);
      }
    }, [lh, onView, rows]);

    useLayoutEffectInBrowser(() => {
      const el = scroller.current;
      if (el) {
        const probe = el.querySelector<HTMLElement>("[data-row]");
        if (probe) setLh(probe.getBoundingClientRect().height || 22);
      }
    }, []);
    useLayoutEffectInBrowser(sync, [sync]);
    useEffect(() => {
      const el = scroller.current;
      if (!el || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(sync);
      observer.observe(el);
      return () => observer.disconnect();
    }, [sync]);

    const toggle = (node: number) => setOpen([[node, !isOpen(node)]]);

    const selectedRow = rows.rowOf[selected] ?? -1;
    const move = (row: number) => {
      const r = Math.max(0, Math.min(rows.length - 1, row));
      let k = r;
      if (rows.close[k]) k = row > selectedRow ? Math.min(rows.length - 1, k + 1) : k;
      while (k > 0 && rows.close[k]) k--;
      onSelect(rows.node[k]);
      scrollToRow(k);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      if (onKey?.(event)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const node = selected >= 0 ? selected : 0;
      const container = tape.kind[node] <= ARRAY && tape.size[node] > 0;
      const page = Math.max(1, Math.floor((scroller.current?.clientHeight ?? 400) / lh) - 2);
      const handled = (() => {
        switch (event.key) {
          case "ArrowDown":
            move((selectedRow < 0 ? -1 : selectedRow) + 1);
            return true;
          case "ArrowUp":
            move(selectedRow - 1);
            return true;
          case "PageDown":
            move(selectedRow + page);
            return true;
          case "PageUp":
            move(selectedRow - page);
            return true;
          case "Home":
            move(0);
            return true;
          case "End":
            move(rows.length - 1);
            return true;
          case "ArrowLeft":
            if (container && isOpen(node)) toggle(node);
            else if (tape.parent[node] >= 0) {
              onSelect(tape.parent[node]);
              scrollToRow(rows.rowOf[tape.parent[node]]);
            }
            return true;
          case "ArrowRight":
            if (container && !isOpen(node)) toggle(node);
            else if (container) move(selectedRow + 1);
            return true;
          case "Enter":
          case " ":
            if (container) toggle(node);
            return true;
          case "e":
            onEdit(node);
            return true;
          case "*":
            setOpen([node, ...collectContainers(tape, node)].map((n) => [n, true]));
            return true;
          default:
            if (/^[0-9]$/.test(event.key)) {
              setFolds({ tape, depth: Number(event.key), open: new Map() });
              return true;
            }
            return false;
        }
      })();
      if (handled) event.preventDefault();
    };

    const items: ReactNode[] = [];
    const first = Math.max(0, range.first);
    const last = Math.min(rows.length, range.last);
    for (let r = first; r < last; r++) {
      const node = rows.node[r];
      const closing = rows.close[r] === 1;
      const kind = tape.kind[node];
      const depth = tape.depth[node];
      const parent = tape.parent[node];
      const comma = parent >= 0 && tape.skip[node] < tape.skip[parent] ? "," : "";
      const container = kind <= ARRAY;
      const open = container && tape.size[node] > 0 && isOpen(node);
      const note = closing ? undefined : notes.get(node);
      const guides: ReactNode[] = [];
      for (let g = 0; g < depth; g++) guides.push(<span key={g} className={j.guide} />);
      let body: ReactNode;
      if (closing) {
        body = (
          <span className={j.punct}>
            {kind === OBJECT ? "}" : "]"}
            {comma}
          </span>
        );
      } else {
        const key =
          tape.key[node] >= 0 ? (
            <>
              <span className={j.key}>{shown(text.slice(tape.key[node], tape.keyEnd[node]))}</span>
              <span className={j.punct}>: </span>
            </>
          ) : null;
        let value: ReactNode;
        let aside: ReactNode = null;
        if (container) {
          const n = tape.size[node];
          const brackets = kind === OBJECT ? ["{", "}"] : ["[", "]"];
          if (n === 0) value = <span className={j.punct}>{brackets.join("")}{comma}</span>;
          else if (open) {
            value = <span className={j.punct}>{brackets[0]}</span>;
            if (kind === ARRAY) aside = count(n, "item");
          } else {
            value = (
              <>
                <span className={j.punct}>{brackets[0]}</span>
                <span className={j.folded}>…</span>
                <span className={j.punct}>
                  {brackets[1]}
                  {comma}
                </span>
              </>
            );
            aside = `${kind === OBJECT ? count(n, "key") : count(n, "item")} · ${size(sizes[node])}`;
          }
        } else {
          const raw = text.slice(tape.start[node], tape.end[node]);
          const long = kind === STRING && raw.length > STRING_LIMIT;
          value = (
            <span className={j[kind === STRING ? "string" : kind === NUMBER ? "number" : "literal"]}>
              {shown(long ? raw.slice(0, STRING_LIMIT) : raw)}
              {long && <span className={j.folded}>…</span>}
              <span className={j.punct}>{comma}</span>
            </span>
          );
          if (long) aside = `${(raw.length - 2).toLocaleString("en-US")} characters`;
        }
        body = (
          <>
            {key}
            {value}
            {aside && <span className={j.aside}>{aside}</span>}
            {note && (
              <span className={j.noteTag} title={note.message}>
                {note.code === "duplicate-key" ? "duplicate key" : note.js !== undefined ? `JSON.parse → ${note.js}` : note.code}
              </span>
            )}
          </>
        );
      }
      const line = closing ? lines.close[node] : lines.open[node];
      items.push(
        <div
          key={`${node}${closing ? "c" : ""}`}
          id={closing ? undefined : `jn-${node}`}
          data-row
          role={closing ? "none" : "treeitem"}
          aria-level={closing ? undefined : depth + 1}
          aria-expanded={!closing && container && tape.size[node] > 0 ? open : undefined}
          aria-selected={closing ? undefined : node === selected}
          className={j.row}
          data-selected={(!closing && node === selected) || undefined}
          data-hit={(!closing && hits?.has(node)) || undefined}
          data-closing={closing || undefined}
          style={{ top: r * lh }}
          onClick={() => onSelect(node)}
          onDoubleClick={() => onEdit(node)}
        >
          <span className={j.rowGutter}>
            <span className={j.lineNo}>{line + 1}</span>
            {!closing && container && tape.size[node] > 0 ? (
              <button
                type="button"
                tabIndex={-1}
                className={j.twist}
                aria-label={open ? "Fold" : "Unfold"}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelect(node);
                  toggle(node);
                }}
              >
                {open ? "▾" : "▸"}
              </button>
            ) : (
              <span className={j.twist} />
            )}
          </span>
          <span className={j.rowText}>
            {guides}
            {body}
          </span>
        </div>,
      );
    }

    return (
      <div
        ref={scroller}
        className={j.structure}
        tabIndex={0}
        role="tree"
        aria-label="Document structure"
        aria-activedescendant={selected >= 0 && rows.rowOf[selected] >= first && rows.rowOf[selected] < last ? `jn-${selected}` : undefined}
        data-keys
        onScroll={sync}
        onKeyDown={onKeyDown}
        style={{ "--guide": `${width}ch`, "--digits": `${String(lines.total).length}ch`, "--content": `${rows.length * lh + 4}px` } as CSSProperties}
      >
        <div className={j.structureInner} style={{ height: rows.length * lh }}>
          {items}
        </div>
      </div>
    );
  }),
);

function collectContainers(tape: Tape, node: number): number[] {
  const out: number[] = [];
  for (let k = node + 1; k < tape.skip[node]; k++) if (tape.kind[k] <= ARRAY && tape.size[k] > 0) out.push(k);
  return out;
}

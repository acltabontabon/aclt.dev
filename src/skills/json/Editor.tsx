import { forwardRef, memo, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useLayoutEffectInBrowser } from "../hooks";
import { paint, tokenize, type Decoration } from "./highlight";
import { lineAt, lineStarts } from "./tape";
import j from "./json.module.css";

/**
 * The payload editor: a real textarea (so typing, selection, IME, undo and
 * paste are the browser's own) under a painted layer that draws only the
 * lines on screen, with their colours, marks and the occasional note at the
 * end of a line. The textarea's own text is transparent; the caret and the
 * selection are not. Big documents stay quick because nothing off screen is
 * ever drawn, and very long lines are drawn plain.
 */

export interface Mark {
  from: number;
  to: number;
  className: string;
  /** Said at the end of the line where it starts. */
  message?: string;
  tone?: "error" | "note" | "quiet";
}

export interface EditorHandle {
  focus(): void;
  /** Selects a range and scrolls it into view. */
  select(from: number, to: number, focus?: boolean): void;
  /** Replaces the whole text as one undoable step. */
  replace(text: string): void;
  /** Applies edits as one undoable step. */
  edit(edits: { from: number; to: number; insert: string }[]): void;
  element(): HTMLTextAreaElement | null;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
  marks?: readonly Mark[];
  /** The value at the caret: its lines get a bar in the gutter. */
  scope?: { from: number; to: number } | null;
  /** Highlighted wherever it appears on screen. */
  find?: string;
  indentUnit: string;
  plain?: boolean;
  onCaret?: (offset: number) => void;
  /** The offsets at the top and bottom of what is on screen. */
  onView?: (from: number, to: number) => void;
  onPaste?: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
  onEscape?: () => void;
  empty?: ReactNode;
  compact?: boolean;
}

const BUFFER = 24;
const LONG_LINE = 20_000;

function insertText(ta: HTMLTextAreaElement, text: string, from: number, to: number): void {
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(from, to);
  // execCommand keeps the browser's undo history; setRangeText is the fallback where it is gone
  let ok: boolean;
  try {
    ok = document.execCommand("insertText", false, text);
  } catch {
    ok = false;
  }
  if (!ok || ta.value.slice(from, from + text.length) !== text) {
    ta.setRangeText(text, from, to, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

export const Editor = memo(
  forwardRef<EditorHandle, Props>(function Editor({ value, onChange, label, marks = [], scope, find, indentUnit, plain = false, onCaret, onView, onPaste, onEscape, empty, compact }, ref) {
    const ta = useRef<HTMLTextAreaElement>(null);
    const hint = useId();
    const layer = useRef<HTMLDivElement>(null);
    const gutter = useRef<HTMLDivElement>(null);
    const metrics = useRef({ lh: 22, ch: 8.4, padTop: 12, padLeft: 16 });
    const [range, setRange] = useState({ first: 0, last: 60 });
    const starts = useMemo(() => lineStarts(value), [value]);
    const lines = starts.length;
    // a line of many thousands of characters is more than a painted layer can keep up with:
    // the textarea shows its own text instead, uncoloured
    const raw = useMemo(() => {
      if (plain) return true;
      for (let k = 0; k < starts.length; k++) if ((k + 1 < starts.length ? starts[k + 1] : value.length) - starts[k] > LONG_LINE) return true;
      return false;
    }, [plain, starts, value.length]);

    const measure = useCallback(() => {
      const el = ta.current;
      if (!el) return;
      const style = getComputedStyle(el);
      const lh = parseFloat(style.lineHeight) || 22;
      const probe = document.createElement("span");
      probe.textContent = "0".repeat(40);
      probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${style.font};letter-spacing:${style.letterSpacing}`;
      document.body.appendChild(probe);
      const ch = probe.getBoundingClientRect().width / 40 || 8.4;
      probe.remove();
      metrics.current = { lh, ch, padTop: parseFloat(style.paddingTop) || 0, padLeft: parseFloat(style.paddingLeft) || 0 };
    }, []);

    const sync = useCallback(() => {
      const el = ta.current;
      if (!el) return;
      const { lh } = metrics.current;
      const top = el.scrollTop;
      const left = el.scrollLeft;
      if (layer.current) layer.current.style.transform = `translate(${-left}px, ${-top}px)`;
      if (gutter.current) gutter.current.style.transform = `translateY(${-top}px)`;
      const first = Math.max(0, Math.floor(top / lh) - BUFFER);
      const last = Math.ceil((top + el.clientHeight) / lh) + BUFFER;
      setRange((r) => (Math.abs(r.first - first) >= BUFFER / 2 || Math.abs(r.last - last) >= BUFFER / 2 || (first === 0 && r.first !== 0) ? { first, last } : r));
      if (onView) {
        const a = Math.max(0, Math.floor(top / lh));
        const b = Math.min(lines - 1, Math.floor((top + el.clientHeight) / lh));
        onView(starts[a] ?? 0, b + 1 < lines ? starts[b + 1] : value.length);
      }
    }, [lines, onView, starts, value.length]);

    useLayoutEffectInBrowser(measure, [measure]);
    useLayoutEffectInBrowser(sync, [sync]);

    useEffect(() => {
      const el = ta.current;
      if (!el || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => {
        measure();
        sync();
      });
      observer.observe(el);
      return () => observer.disconnect();
    }, [measure, sync]);

    const reveal = useCallback(
      (from: number) => {
        const el = ta.current;
        if (!el) return;
        const { lh, ch, padLeft } = metrics.current;
        const line = lineAt(starts, from);
        const y = line * lh;
        if (y < el.scrollTop || y > el.scrollTop + el.clientHeight - lh * 2) el.scrollTop = Math.max(0, y - el.clientHeight / 3);
        const x = (from - starts[line]) * ch + padLeft;
        if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - ch * 4) el.scrollLeft = Math.max(0, x - el.clientWidth / 3);
        sync();
      },
      [starts, sync],
    );

    useImperativeHandle(
      ref,
      () => ({
        focus: () => ta.current?.focus(),
        select(from, to, focus = true) {
          const el = ta.current;
          if (!el) return;
          if (focus) el.focus({ preventScroll: true });
          el.setSelectionRange(from, to);
          reveal(from);
        },
        replace(text) {
          const el = ta.current;
          if (el) insertText(el, text, 0, el.value.length);
        },
        edit(edits) {
          const el = ta.current;
          if (!el || edits.length === 0) return;
          const from = Math.min(...edits.map((e) => e.from));
          const to = Math.max(...edits.map((e) => e.to));
          let middle = el.value.slice(from, to);
          for (const e of [...edits].sort((a, b) => b.from - a.from)) middle = middle.slice(0, e.from - from) + e.insert + middle.slice(e.to - from);
          insertText(el, middle, from, to);
        },
        element: () => ta.current,
      }),
      [reveal],
    );

    const lineIndent = (text: string, at: number) => {
      const s = text.lastIndexOf("\n", at - 1) + 1;
      return /^[ \t]*/.exec(text.slice(s, at))![0];
    };

    const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
      const el = event.currentTarget;
      const { selectionStart: from, selectionEnd: to, value: text } = el;
      if (event.key === "Escape") {
        event.preventDefault();
        onEscape?.();
        return;
      }
      if (event.key === "Tab" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        const s = text.lastIndexOf("\n", from - 1) + 1;
        const multi = text.slice(from, to).includes("\n");
        if (!event.shiftKey && !multi) return insertText(el, indentUnit, from, to);
        const e = to > from && text[to - 1] === "\n" ? to - 1 : to;
        const block = text.slice(s, e);
        const next = block
          .split("\n")
          .map((line) => (event.shiftKey ? line.replace(new RegExp(`^(\\t|${" ".repeat(indentUnit === "\t" ? 4 : indentUnit.length)}| {1,${indentUnit === "\t" ? 4 : indentUnit.length}})`), "") : indentUnit + line))
          .join("\n");
        insertText(el, next, s, e);
        el.setSelectionRange(s, s + next.length);
        return;
      }
      if (event.key === "Enter" && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.nativeEvent.isComposing) {
        event.preventDefault();
        const indent = lineIndent(text, from);
        let p = from - 1;
        while (p >= 0 && (text[p] === " " || text[p] === "\t")) p--;
        const opens = text[p] === "{" || text[p] === "[";
        let q = to;
        while (q < text.length && (text[q] === " " || text[q] === "\t")) q++;
        const closes = text[q] === "}" || text[q] === "]";
        if (opens && closes) {
          insertText(el, `\n${indent}${indentUnit}\n${indent}`, from, q);
          const caret = from + 1 + indent.length + indentUnit.length;
          el.setSelectionRange(caret, caret);
        } else insertText(el, `\n${indent}${opens ? indentUnit : ""}`, from, to);
      }
    };

    const caretFrame = useRef(0);
    useEffect(() => () => cancelAnimationFrame(caretFrame.current), []);
    const onSelect = () => {
      if (!onCaret) return;
      cancelAnimationFrame(caretFrame.current);
      caretFrame.current = requestAnimationFrame(() => {
        const el = ta.current;
        if (el) onCaret(el.selectionStart);
      });
    };

    // what to draw: the lines on screen, their marks, and the find highlights
    const first = Math.max(0, range.first);
    const last = Math.min(lines, range.last);
    const sorted = useMemo(() => [...marks].sort((a, b) => a.from - b.from), [marks]);
    const needle = find && find.length >= 1 ? find.toLowerCase() : "";

    const rows: ReactNode[] = [];
    const numbers: ReactNode[] = [];
    const { lh } = metrics.current;
    for (let line = first; line < (raw ? first : last); line++) {
      const s = starts[line];
      const e = line + 1 < lines ? starts[line + 1] - 1 : value.length;
      const text = value.slice(s, e).replace(/\r$/, "");
      const decorations: Decoration[] = [];
      let message: Mark | null = null;
      for (const m of sorted) {
        if (m.from > e) break;
        if (m.to < s || (m.to === s && m.from < s)) continue;
        decorations.push({ from: m.from - s, to: Math.min(text.length, m.to - s), className: m.className });
        if (m.message && !message && m.from >= s && m.from <= e) message = m;
      }
      if (needle && text.length <= 20_000) {
        const lower = text.toLowerCase();
        for (let k = lower.indexOf(needle); k >= 0; k = lower.indexOf(needle, k + needle.length)) decorations.push({ from: k, to: k + needle.length, className: j.found });
      }
      const spans = plain ? [{ from: 0, to: text.length, token: "plain" as const }] : tokenize(text);
      const pieces = paint(text, spans, decorations);
      rows.push(
        <div key={line} className={j.paintLine} style={{ top: line * lh }}>
          {pieces.map((p, k) => (
            <span key={k} className={[j[p.token], ...p.classes].join(" ")}>
              {p.text}
            </span>
          ))}
          {message && (
            <span className={j.lens} data-tone={message.tone ?? "error"}>
              {message.message}
            </span>
          )}
        </div>,
      );
      numbers.push(
        <div key={line} className={j.lineNumber} style={{ top: line * lh }}>
          {line + 1}
        </div>,
      );
    }

    let bar: ReactNode = null;
    if (scope && value) {
      const a = lineAt(starts, scope.from);
      const b = lineAt(starts, Math.max(scope.from, scope.to - 1));
      bar = <div className={j.scope} style={{ top: a * lh, height: (b - a + 1) * lh }} />;
    }

    return (
      <div className={j.editor} data-compact={compact || undefined} data-raw={raw || undefined} style={{ "--lines": Math.min(lines, 400), "--gutter": `${Math.max(compact ? 3 : 4, String(lines).length) + (compact ? 1.5 : 2)}ch` } as CSSProperties}>
        <div className={j.gutter} aria-hidden="true">
          <div ref={gutter} className={j.gutterInner} style={{ height: lines * lh }}>
            {raw &&
              Array.from({ length: Math.max(0, Math.min(lines, last) - first) }, (_, k) => (
                <div key={first + k} className={j.lineNumber} style={{ top: (first + k) * lh }}>
                  {first + k + 1}
                </div>
              ))}
            {bar}
            {numbers}
          </div>
        </div>
        <div className={j.surface}>
          <div className={j.paint} aria-hidden="true">
            <div ref={layer} className={j.paintInner}>
              {rows}
            </div>
          </div>
          <textarea
            ref={ta}
            className={j.input}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onScroll={sync}
            onKeyDown={onKeyDown}
            onSelect={onSelect}
            onPaste={onPaste}
            aria-label={label}
            aria-describedby={onEscape && hint}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap="off"
            translate="no"
            data-gramm="false"
            data-enable-grammarly="false"
          />
          {!value && empty && <div className={j.empty}>{empty}</div>}
          {onEscape && (
            <p id={hint} className={j.wayOut}>
              Tab indents, Esc leaves
            </p>
          )}
        </div>
      </div>
    );
  }),
);

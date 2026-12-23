import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { completion, kinds, labels, listItems, parse, type Kind } from "./journal";
import s from "./journal.module.css";

const SIGN: Record<Kind, string> = { done: "+ ", next: "> ", blocked: "! " };

/**
 * The next empty line of today's page. Write and press Enter; it is done
 * unless it says otherwise ("> " for later, "! " for blocked), and the three
 * choices over it always show which one Enter will keep. Nothing has to be
 * chosen up front.
 */
export function Writer({ draft, setDraft, chosen, time, ready, known, placeholder, focus, onKeep }: {
  draft: string;
  setDraft: (text: string, kind?: Kind) => void;
  chosen: Kind | null;
  time: string;
  ready: boolean;
  known: string[];
  placeholder: string;
  /** Take the cursor when the page opens (never on touch: no keyboard ambush). */
  focus: boolean;
  onKeep: (items: { kind: Kind; text: string }[]) => void;
}) {
  // ⌘ on a Mac, Ctrl elsewhere: both work, but the hint names the one under your hand (known only in the browser)
  const [mod, setMod] = useState("⌘");
  useEffect(() => setMod(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+"), []);
  const field = useRef<HTMLTextAreaElement>(null);
  const parsed = parse(draft);
  const kind: Kind = parsed.kind ?? chosen ?? "done";
  const list = listItems(draft);
  const ghost = completion(draft, known);

  useEffect(() => {
    if (!focus || !field.current) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const el = field.current;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
    const r = el.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 24) el.scrollIntoView({ block: "center" });
  }, [focus]);

  const keep = (split: boolean) => {
    if (!ready || !parsed.text) return;
    const items = split && list ? list.map(i => ({ kind: i.kind ?? chosen ?? "done", text: i.text }))
      : [{ kind, text: parsed.text }];
    onKeep(items);
    field.current?.focus();
  };

  const choose = (next: Kind) => {
    // Keep a typed prefix in sync without stripping indentation or trailing spaces.
    const text = parsed.kind && parsed.kind !== next
      ? SIGN[next] + (parsed.text ? draft.slice(draft.lastIndexOf(parsed.text)) : "")
      : draft;
    setDraft(text, next);
    field.current?.focus();
  };

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) keep(Boolean(list) && (event.metaKey || event.ctrlKey));
    } else if (event.key === "Tab" && ghost && !event.shiftKey) {
      const el = event.currentTarget;
      if (el.selectionStart !== draft.length) return;
      event.preventDefault();
      setDraft(draft + ghost + " ");
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.currentTarget.blur();
    }
  };

  const hint = kind === "blocked" ? "What’s in the way?" : kind === "next" ? "What’s next?" : placeholder;
  return (
    <div className={s.writer} data-state={kind}>
      <div className={s.kinds} role="group" aria-label="Entry type">
        {kinds.map(k => <button key={k} type="button" data-state={k} aria-label={labels[k]} aria-pressed={kind === k}
          onClick={() => choose(k)} title={`Start a line with ${SIGN[k].trim()} and a space`}>
          <span aria-hidden="true">{SIGN[k].trim()}</span>{labels[k]}
        </button>)}
        <time className={s.time}>{time}</time>
      </div>
      <div className={s.grow} data-writing="">
        <textarea ref={field} rows={1} value={draft} placeholder={hint} aria-label="New journal entry"
          spellCheck={false} autoComplete="off" autoCapitalize="sentences" enterKeyHint="done"
          onChange={e => setDraft(e.target.value)} onKeyDown={onKey} />
        <span aria-hidden="true">{draft}{ghost && <em className={s.ghost}>{ghost}</em>}{" "}</span>
      </div>
      <div className={s.under}>
        {list ? <button type="button" onClick={() => keep(true)} disabled={!ready}>
          keep as {list.length} entries <kbd>{mod}↵</kbd>
        </button> : <span className={s.keys}>
          {ghost ? <span><kbd>tab</kbd> {(draft.split(/\s/).pop() ?? "").toUpperCase()}{ghost}</span>
            : <span><kbd>⇧↵</kbd> new line</span>}
        </span>}
        <button type="button" className={s.keep} aria-label={list ? "Keep as one" : "Log entry"} disabled={!ready || !parsed.text} onClick={() => keep(false)}>
          {list ? "Keep as one" : "Log entry"} <kbd>↵</kbd>
        </button>
      </div>
    </div>
  );
}

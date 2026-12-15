import { useEffect, useRef, type KeyboardEvent } from "react";
import { completion, kinds, listItems, marks, parse, type Kind } from "./journal";
import { said, SHORTHAND_HINT } from "./words";
import s from "./journal.module.css";

const SIGN: Record<Kind, string> = { done: "+ ", next: "> ", blocked: "! " };

/**
 * The next empty line of today's page. Write and press Enter; it is done
 * unless it says otherwise ("> " for later, "! " for blocked), and the mark
 * beside it always shows what Enter will keep. Nothing is chosen up front.
 */
export function Writer({ draft, setDraft, chosen, setChosen, time, ready, known, placeholder, focus, onKeep, onEscape }: {
  draft: string;
  setDraft: (text: string) => void;
  /** The kind picked with the mark, when the words don't say. */
  chosen: Kind | null;
  setChosen: (kind: Kind | null) => void;
  time: string;
  ready: boolean;
  known: string[];
  placeholder: string;
  /** Take the cursor when the page opens (never on touch: no keyboard ambush). */
  focus: boolean;
  onKeep: (items: { kind: Kind; text: string }[]) => void;
  onEscape?: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const said_ = parse(draft);
  const kind: Kind = said_.kind ?? chosen ?? "done";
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
    if (!ready || !said_.text) return;
    const items = split && list ? list.map(i => ({ kind: i.kind ?? "done", text: i.text })).filter(i => i.text)
      : [{ kind, text: said_.text }];
    onKeep(items);
    field.current?.focus();
  };

  const cycle = () => {
    const next = kinds[(kinds.indexOf(kind) + 1) % kinds.length];
    // the words said it: say the new kind in the words instead, so the two never disagree
    if (said_.kind) setDraft(SIGN[next] + said_.text);
    else setChosen(next === "done" ? null : next);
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
      onEscape?.();
    }
  };

  const hasText = Boolean(draft.trim());
  return (
    <div className={s.writer} data-state={kind} data-empty={!hasText || undefined}>
      <time className={s.time} aria-hidden="true">{time}</time>
      <span className={s.mark}>
        <button type="button" className={s.kind} onClick={cycle}
          aria-label={`Keeps it as ${said[kind]}. Change`} title={`Keeps it as ${said[kind]}`}>{marks[kind]}</button>
      </span>
      <div className={s.body}>
        <div className={s.grow} data-writing="">
          <textarea ref={field} rows={1} value={draft} placeholder={placeholder} aria-label="New journal entry"
            spellCheck={false} autoComplete="off" autoCapitalize="sentences" enterKeyHint="done"
            onChange={e => setDraft(e.target.value)} onKeyDown={onKey} />
          <span aria-hidden="true">{draft}{ghost && <em className={s.ghost}>{ghost}</em>}{" "}</span>
        </div>
        <p className={s.under}>
          {list ? <>
            <span>A list of {list.length}.</span>
            <button type="button" onClick={() => keep(true)} disabled={!ready}>keep as {list.length} entries <kbd>⌘↵</kbd></button>
            <span>or <kbd>↵</kbd> as one.</span>
          </> : hasText ? <>
            <span className={s.keys}>
              <span><kbd>↵</kbd> keep it as {said[kind]}</span>
              {ghost && <span><kbd>tab</kbd> {(draft.split(/\s/).pop() ?? "").toUpperCase()}{ghost}</span>}
              <span><kbd>⇧↵</kbd> new line</span>
            </span>
          </> : <span className={s.signs}>
            {SHORTHAND_HINT.map(([sign, what]) => <span key={sign}><kbd>{sign}</kbd> {what}</span>)}
            <span>or just write.</span>
          </span>}
        </p>
      </div>
      <span className={s.acts} data-keep="">
        <button type="button" className={s.primary} disabled={!ready || !hasText} onClick={() => keep(false)}>keep</button>
      </span>
    </div>
  );
}

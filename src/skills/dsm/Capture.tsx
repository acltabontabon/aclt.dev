import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { kinds, labels, record, type Entry, type Kind } from "./journal";
import type { Change } from "./store";
import s from "./journal.module.css";

const prompts = { done: "What did you do?", next: "What’s next?", blocked: "What’s in the way?" };
const glyph = { done: "✓", next: "○", blocked: "!" };

export default function Capture({ active, ready, save, tickets, draft, update }: {
  active: boolean;
  ready: boolean;
  save: (change: Change) => Promise<boolean>;
  tickets: string[];
  draft: { text: string; kind: Kind };
  update: (draft: { text: string; kind: Kind }) => void;
}) {
  const { text, kind } = draft;
  const input = useRef<HTMLTextAreaElement>(null);
  const [failed, setFailed] = useState<Entry[]>([]);
  const [saved, setSaved] = useState(0);
  const id = useId();

  useEffect(() => {
    if (input.current?.closest("[data-last]") && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      input.current.focus({ preventScroll: true });
    }
  }, []);
  useEffect(() => {
    if (!active) return;
    const el = input.current!;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [text, active]);
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(0), 1800);
    return () => clearTimeout(timer);
  }, [saved]);

  const submit = async (entry: Entry) => {
    if (await save({ add: entry })) setSaved(n => n + 1);
    else setFailed(items => [...items, entry]);
  };
  const capture = () => {
    if (!ready || !text.trim()) return;
    const entry = { id: crypto.randomUUID(), history: [record(kind, text)] };
    update({ text: "", kind });
    input.current?.focus();
    void submit(entry);
  };
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) capture();
    } else if (event.key === "Escape") {
      input.current?.blur();
    }
  };
  const insert = (ticket: string) => {
    const el = input.current!;
    const left = text.slice(0, el.selectionStart);
    const prefix = left + (/\S$/.test(left) ? " " : "") + ticket + " ";
    update({ kind, text: prefix + text.slice(el.selectionEnd) });
    el.focus();
    requestAnimationFrame(() => el.setSelectionRange(prefix.length, prefix.length));
  };

  return (
    <div className={s.capture}>
      <div className={s.bar}>
        <div className={s.choices} role="group" aria-label="Entry type">
          {kinds.map(k => <button key={k} data-kind={k} aria-pressed={k === kind} onClick={() => {
            update({ text, kind: k });
            input.current?.focus();
          }}><span aria-hidden="true">{glyph[k]}</span> {labels[k]}</button>)}
        </div>
        <span role="status" className={s.saved}>{saved > 0 && <span key={saved}>✓ Saved</span>}</span>
      </div>
      <div className={s.write}>
        <span aria-hidden="true">›</span>
        <textarea ref={input} rows={1} value={text} autoComplete="off" spellCheck={false}
          aria-label={prompts[kind]} aria-describedby={id} placeholder={prompts[kind]}
          onChange={e => update({ text: e.target.value, kind })} onKeyDown={onKey} />
        <button className={s.primary} disabled={!ready || !text.trim()} onClick={capture}>Save ↵</button>
      </div>
      <div className={s.bar}>
        <span id={id} className={s.hint}>Enter saves · Shift+Enter newline · Esc exits</span>
        {tickets.length > 0 && <div className={s.tickets}>{tickets.filter(t => !text.toUpperCase().includes(t)).slice(0, 3)
          .map(t => <button key={t} onClick={() => insert(t)}>+ {t}</button>)}</div>}
      </div>
      {failed.map(entry => <div className={s.warning} key={entry.id}>
        Unsaved · {labels[entry.history[0].state]} — {entry.history[0].text}{" "}
        <button disabled={!ready} onClick={() => {
          setFailed(items => items.filter(item => item !== entry));
          void submit(entry);
        }}>Retry</button>
      </div>)}
    </div>
  );
}

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useLayoutEffectInBrowser } from "../hooks";
import { MARKET_WORDS, OFFERED } from "./args";
import { MARKETS, marketInfo, type MarketId } from "./data";
import { search, type Found } from "./search";
import u from "./underpaid.module.css";

interface Option<T> {
  id: string;
  name: string;
  hint?: string;
  value: T;
}

function Picker<T>({ label, shown, options, choose }: { label: string; shown: string; options: (query: string) => Option<T>[]; choose: (value: T) => void }) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLSpanElement>(null);
  const open = text !== null;
  const rows = open ? options(text) : [];
  const close = () => {
    setText(null);
    setActive(0);
  };
  const select = (row: Option<T>) => {
    choose(row.value);
    close();
    input.current?.select();
  };
  useLayoutEffectInBrowser(() => {
    if (!open || !list.current) return;
    const el = list.current;
    el.style.left = "0px";
    const rect = el.getBoundingClientRect();
    el.style.left = Math.min(0, document.documentElement.clientWidth - rect.right - 12) + "px";
    const option = el.children[active] as HTMLElement | undefined;
    if (option && option.offsetTop < el.scrollTop) el.scrollTop = option.offsetTop;
    if (option && option.offsetTop + option.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = option.offsetTop + option.offsetHeight - el.clientHeight;
  }, [open, active, text]);
  function key(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setText("");
      else if (rows.length) setActive((active + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length);
    } else if (open && e.key === "Enter") {
      e.preventDefault();
      if (rows[active]) select(rows[active]);
    } else if (open && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      input.current?.select();
    }
  }
  return (
    <span className={u.picker}>
      <span aria-hidden="true">{shown}</span>
      <input
        ref={input}
        className={u.pickerInput}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-autocomplete="list"
        aria-activedescendant={rows[active] ? id + active : undefined}
        autoComplete="off"
        spellCheck={false}
        autoCorrect="off"
        maxLength={60}
        enterKeyHint="search"
        placeholder={shown}
        value={text ?? shown}
        onFocus={() => setText("")}
        onClick={() => {
          if (!open) setText("");
        }}
        onBlur={close}
        onKeyDown={key}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
        }}
      />
      {open && (
        <span ref={list} className={u.options} id={id} role="listbox" aria-label={label}>
          {!rows.length && (
            <span className={u.option} role="option" aria-disabled="true" aria-selected="false">
              No published pay under that name. Try a broader one.
            </span>
          )}
          {rows.map((r, i) => (
            <span
              key={r.id}
              role="option"
              id={id + i}
              aria-selected={i === active}
              className={u.option}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => setActive(i)}
              onClick={() => select(r)}
            >
              {r.name}
              {r.hint && <small>{r.hint}</small>}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

export function Job({ name, coverage, choose }: { name: string; coverage: (id: string) => { rank: number; hint: string }; choose: (f: Found) => void }) {
  return (
    <Picker
      label="Occupation"
      shown={name}
      choose={choose}
      options={(q) => {
        const matches = search(OFFERED, q);
        if (!q.trim()) matches.sort((a, b) => coverage(b.occupation.id).rank - coverage(a.occupation.id).rank);
        return matches.map((f) => ({
          id: f.occupation.id,
          name: f.occupation.name,
          value: f,
          hint: [
            f.approximate ? `closest to “${f.via}” · all levels` : f.via && f.via !== f.occupation.name.toLowerCase() ? `“${f.via}”` : "",
            coverage(f.occupation.id).hint,
          ]
            .filter(Boolean)
            .join(" · "),
        }));
      }}
    />
  );
}

export function Country({ market, choose }: { market: MarketId; choose: (m: MarketId) => void }) {
  return (
    <Picker
      label="Country"
      shown={marketInfo(market).inName}
      choose={choose}
      options={(text) => {
        const q = text.trim().toLowerCase();
        return MARKETS.filter(
          (m) => [m.inName, m.currency, m.id].some((x) => x.toLowerCase().includes(q)) || MARKET_WORDS.some(([re, id]) => id === m.id && re.test(q)),
        ).map((m) => ({ id: m.id, name: m.name, hint: m.currency, value: m.id }));
      }}
    />
  );
}

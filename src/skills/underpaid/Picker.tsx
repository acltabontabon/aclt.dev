import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { Occupation } from "./occupations";
import { search, type Found } from "./search";
import u from "./underpaid.module.css";

/**
 * The occupation, typed straight into the sentence: a combobox that is
 * also the word. Only occupations some market publishes are offered; the
 * ones the chosen market has come first, the rest say where they can be
 * seen. A narrower name that finds a broader occupation says so.
 */
export function Picker({
  list,
  value,
  has,
  onChoose,
  autoFocus,
}: {
  list: readonly Occupation[];
  value: Occupation | null;
  /** Whether the current market publishes an occupation. */
  has: (id: string) => boolean;
  onChoose: (occupation: Occupation, via: Found | null) => void;
  autoFocus?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const open = text !== null;

  const found = useMemo(() => {
    if (!open) return [];
    const all = search(list, text);
    // what this market has first, keeping the search's order within each
    return [...all.filter((f) => has(f.occupation.id)), ...all.filter((f) => !has(f.occupation.id))].slice(0, 60);
  }, [open, list, text, has]);

  const close = () => {
    setText(null);
    setActive(0);
  };

  const choose = (f: Found) => {
    onChoose(f.occupation, f.via ? f : null);
    close();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setText("");
        return;
      }
      const n = found.length;
      if (n) setActive((a) => (a + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (found[active]) choose(found[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      close();
    }
  };

  const shown = open ? text : (value?.name ?? "");
  const placeholder = "your occupation";
  return (
    <span className={u.picker} data-open={open || undefined} data-empty={value ? undefined : true}>
      <input
        ref={input}
        className={u.pickerInput}
        style={{ "--n": Math.max(4, (shown || placeholder).length) } as CSSProperties}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && found[active] ? `${id}-${found[active].occupation.id}` : undefined}
        aria-label="Occupation"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        data-1p-ignore=""
        data-lpignore="true"
        enterKeyHint="search"
        maxLength={60}
        placeholder={placeholder}
        value={shown}
        autoFocus={autoFocus}
        onFocus={(e) => {
          setText("");
          setActive(0);
          // the current name stays visible as the starting point, selected so typing replaces it
          requestAnimationFrame(() => e.target.select());
        }}
        onBlur={close}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <span className={u.options} id={`${id}-list`} role="listbox" aria-label="Occupations">
          {found.length === 0 ? (
            <span className={u.optionNone}>Nothing by that name in the published data. Try a broader word.</span>
          ) : (
            found.map((f, i) => (
              <span
                key={f.occupation.id}
                id={`${id}-${f.occupation.id}`}
                role="option"
                aria-selected={i === active}
                className={u.option}
                data-active={i === active || undefined}
                data-elsewhere={has(f.occupation.id) ? undefined : true}
                // keep focus in the field: a click shouldn't blur it before it lands
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => setActive(i)}
                onClick={() => choose(f)}
              >
                <span className={u.optionName}>{f.occupation.name}</span>
                {f.via && <span className={u.optionVia}>{f.approximate ? `for “${f.via}”: not published separately` : `“${f.via}”`}</span>}
                {!has(f.occupation.id) && <span className={u.optionVia}>other markets only</span>}
              </span>
            ))
          )}
        </span>
      )}
    </span>
  );
}

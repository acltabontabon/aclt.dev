import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { normalize, PLACE_NAMES, findPlace } from "../timezone/cities";
import { DAY } from "../timezone/zones";
import { Ledger } from "./threads";
import type { Clockwork, Spot } from "./moment";
import { skyArc } from "./dials-core";
import c from "./meanwhile.module.css";

/** Measured before paint in the browser; nothing to measure while prerendering. */
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The places, one row each, hanging under the map: the name and its date to
 * the left of the spine, its time and a line about it to the right, and its
 * thread beneath. The threads are drawn by threads.ts on one canvas behind
 * the rows; dragging them moves the moment, as the map does.
 */

export interface RowView {
  key: string;
  name: string;
  /** "MON 15" */
  date: string;
  /** "+7 h" from the first place. */
  offset: string;
  time: string;
  caption: string;
  facts: string;
  /** Today's sunrise, sunset and now, in local hours, for the little horizon. */
  sky?: { rise?: number; set?: number; now: number; polar?: "night" | "day" };
  here: boolean;
}

interface Props {
  spots: Spot[];
  rows: RowView[];
  instant: number | null;
  clock: Clockwork;
  depth: number;
  pointed: number | null;
  onPoint: (index: number | null) => void;
  onScrub: (delta: number, phase: "start" | "move" | "end") => void;
  onRemove: (key: string) => void;
  onLead: (key: string) => void;
  onAdd: (text: string) => string | null;
  onTime: (index: number, text: string) => string | null;
  /** The last row: everyone together, and the verdict. */
  together: ReactNode;
}

export function Rows({ spots, rows, instant, clock, depth, pointed, onPoint, onScrub, onRemove, onLead, onAdd, onTime, together }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ledger = useRef<Ledger | null>(null);
  const drag = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  // the × goes away with its row: the keyboard moves on to the next one, or to adding another
  const removed = useRef<number | null>(null);
  useEffect(() => {
    if (removed.current === null) return;
    const left = root.current?.querySelectorAll<HTMLElement>("[data-remove]");
    const next = left?.[Math.min(removed.current, left.length - 1)] ?? root.current?.querySelector<HTMLElement>("[data-adder] input");
    removed.current = null;
    next?.focus({ preventScroll: true });
  });

  // the places the page opened with are simply there; one added later fades in
  const [opened] = useState(() => new Set(rows.map((r) => r.key)));

  useEffect(() => {
    if (!root.current || !canvas.current || typeof ResizeObserver === "undefined") return;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return;
    const l = new Ledger(root.current, canvas.current, ctx);
    ledger.current = l;
    return () => {
      l.destroy();
      ledger.current = null;
    };
  }, []);

  const zones = spots.map((s) => s.place.zone).join();
  useEffect(() => {
    if (instant !== null) ledger.current?.set({ instant, clock, zones: zones.split(",") });
  }, [instant, clock, zones]);
  // the rows' heights change with what they say: the threads follow
  useClientLayoutEffect(() => {
    ledger.current?.remeasure();
  });

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || instant === null) return;
    // the rows' own controls keep their clicks
    if ((event.target as HTMLElement).closest("button, input, select, a")) return;
    drag.current = { id: event.pointerId, x: event.clientX, moved: false };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(dx) < 5) return;
      d.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      onScrub(0, "start");
    }
    d.x = event.clientX;
    // the threads follow the hand: pulling them right brings the past to the spine
    onScrub((-dx / root.current!.getBoundingClientRect().width) * DAY, "move");
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) onScrub(0, "end");
  };

  return (
    <div ref={root} className={c.ledger} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <canvas ref={canvas} className={c.threads} aria-hidden="true" />
      <ul className={c.rows} aria-label="Places">
        {rows.map((row, i) => {
          const spot = spots[i];
          return (
            <li
              key={row.key}
              className={c.row}
              data-first={i === 0 || undefined}
              data-pointed={pointed === i || undefined}
              data-added={!opened.has(row.key) || undefined}
              onPointerEnter={() => onPoint(i)}
              onPointerLeave={() => onPoint(null)}
            >
              <div className={c.left}>
                <span className={c.tools}>
                  {/* where the visitor is is always here: there is nothing to remove it from */}
                  {spots.length > 1 && !row.here && (
                    <button
                      type="button"
                      className={c.tool}
                      data-remove
                      onClick={(e) => {
                        const all = [...(root.current?.querySelectorAll("[data-remove]") ?? [])];
                        removed.current = all.indexOf(e.currentTarget);
                        onRemove(row.key);
                      }}
                      aria-label={`Remove ${row.name}`}
                      title="remove"
                    >
                      ×
                    </button>
                  )}
                </span>
                {i === 0 ? (
                  <span className={c.name}>{row.name}</span>
                ) : (
                  <button type="button" className={c.nameButton} onClick={() => onLead(row.key)} title={`look from ${row.name}`}>
                    {row.name}
                  </button>
                )}
                {row.here && <span className={c.here}>you</span>}
                <span className={c.date}>{row.date}</span>
                {depth >= 1 && i > 0 && <span className={c.offset}>{row.offset}</span>}
              </div>
              <div className={c.right}>
                <TimeField value={row.time} name={row.name} disabled={instant === null} onSubmit={(text) => onTime(i, text)} />
                <span className={c.caption}>{row.caption}</span>
                {depth >= 1 && row.facts && (
                  <span className={c.facts}>
                    {row.sky && <Sky sky={row.sky} />}
                    {row.facts.split(" · ").map((fact) => (
                      <span key={fact}>{fact}</span>
                    ))}
                  </span>
                )}
              </div>
              <div className={c.strand} data-strand={spot.place.zone} data-zone={spot.place.zone} data-lat={spot.at?.[0]} data-lon={spot.at?.[1]} aria-hidden="true" />
            </li>
          );
        })}
        <li className={c.row} data-adder>
          <div className={c.left}>
            <PlaceAdder onAdd={onAdd} taken={spots.map((s) => s.place.key)} />
          </div>
        </li>
        {spots.length > 1 && (
          <li className={c.row} data-together data-added={opened.size < 2 || undefined}>
            {together}
            <div className={c.strand} data-strand="together" aria-hidden="true" />
          </li>
        )}
      </ul>
    </div>
  );
}

/** A place's time, which becomes a field when clicked: type 9am, tomorrow 14:30, a date, a timestamp. */
function TimeField({ value, name, disabled, onSubmit }: { value: string; name: string; disabled: boolean; onSubmit: (text: string) => string | null }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  // finishing from the keyboard puts focus back on the time, which is a new element by then
  const back = useRef(false);
  useEffect(() => {
    if (editing) {
      // select() alone doesn't move focus everywhere (Safari): without it the field would sit there unfocused and never close
      input.current?.focus();
      input.current?.select();
    } else if (back.current) {
      back.current = false;
      button.current?.focus();
    }
  }, [editing]);

  if (!editing) {
    return (
      <button
        ref={button}
        type="button"
        className={c.time}
        disabled={disabled}
        onClick={() => {
          setText(value);
          setError(null);
          setEditing(true);
        }}
        aria-label={`${value} in ${name}. Change the time`}
      >
        {value}
      </button>
    );
  }
  const submit = () => {
    const problem = onSubmit(text);
    if (problem) setError(problem);
    else {
      back.current = true;
      setEditing(false);
    }
  };
  return (
    <span className={c.timeEdit}>
      <input
        ref={input}
        className={c.timeInput}
        value={text}
        size={Math.max(5, Math.min(22, text.length + 1))}
        aria-label={`A time in ${name}: 9am, tomorrow 14:30, a date or a timestamp`}
        aria-invalid={error ? true : undefined}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          setError(null);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          // Enter that picks a candidate in an input method is not "done"
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            // the time takes the focus back at once: the rest of this key press would open it again
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") {
            back.current = true;
            setEditing(false);
          }
        }}
        onBlur={() => {
          // a phone's keyboard has no Enter in sight: tapping away means "that's it", unless it can't be read
          if (text.trim() && text.trim() !== value) onSubmit(text);
          setEditing(false);
        }}
      />
      {error && (
        <span className={c.timeError} role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

/** "+ somewhere else": a city, an IANA zone or UTC±n, with suggestions as you type. */
function PlaceAdder({ onAdd, taken }: { onAdd: (text: string) => string | null; taken: string[] }) {
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // the suggestions float over the threads: only while the field is being typed in
  const [focused, setFocused] = useState(false);
  const id = useId();
  const query = normalize(text);
  const matches = query.length === 0 || !focused ? [] : PLACE_NAMES.filter((n) => !taken.includes(n) && normalize(n).startsWith(query)).slice(0, 6);
  const contains = query.length < 2 || !focused ? [] : PLACE_NAMES.filter((n) => !taken.includes(n) && !matches.includes(n) && normalize(n).includes(query)).slice(0, 6 - matches.length);
  const options = [...matches, ...contains];

  const add = (value: string) => {
    const problem = onAdd(value);
    if (problem) setError(problem);
    else {
      setText("");
      setError(null);
      setActive(0);
    }
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === "ArrowDown" && options.length) {
      e.preventDefault();
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === "ArrowUp" && options.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + options.length) % options.length);
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const exact = findPlace(text);
      if (exact) add(text);
      else if (options[active]) add(options[active]);
      else if (text.trim()) setError(`"${text.trim()}" isn't a place this knows. Try a city, Europe/Paris or UTC+8.`);
    } else if (e.key === "Escape") {
      setText("");
      setError(null);
    }
  };

  return (
    <span className={c.adder}>
      <span className={c.plus} aria-hidden="true">
        +
      </span>
      <input
        className={c.adderInput}
        value={text}
        placeholder="somewhere else"
        aria-label="Add a place: a city, an IANA time zone or UTC±n"
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={options.length ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setError(null);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={onKeyDown}
      />
      {options.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className={c.options}>
          {options.map((name, i) => (
            <li
              key={name}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              className={c.option}
              onPointerDown={(e) => {
                e.preventDefault();
                add(name);
              }}
            >
              {name}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <span className={c.timeError} role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

/** Today's sky over a 24-hour horizon: the arc from sunrise to sunset and where the sun is now. */
function Sky({ sky }: { sky: NonNullable<RowView["sky"]> }) {
  const W = 48;
  const base = 11;
  const x = (hour: number) => (hour / 24) * W;
  return (
    <svg className={c.sky} viewBox={`0 0 ${W} 14`} aria-hidden="true">
      <line className={c.skyLine} x1="0" x2={W} y1={base} y2={base} />
      {sky.polar === "day" ? (
        <>
          <path className={c.skyArc} d={`M0 ${base - 6}H${W}`} />
          <circle className={c.skySun} cx={x(sky.now)} cy={base - 6} r="1.6" />
        </>
      ) : sky.polar === "night" || sky.rise === undefined || sky.set === undefined ? (
        <circle className={c.skyDown} cx={x(sky.now)} cy={base + 2.5} r="1.4" />
      ) : (
        (() => {
          const a = skyArc(sky.rise, sky.set, sky.now, W, 4.5, base);
          return (
            <>
              <path className={c.skyArc} d={a.d} />
              <circle className={a.up ? c.skySun : c.skyDown} cx={a.sun.x} cy={a.sun.y} r={a.up ? 1.6 : 1.4} />
            </>
          );
        })()
      )}
    </svg>
  );
}

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { searchWorkplaces, type LocalData, type LocalDay, type Workplace as Place } from "../holidays/local";
import { shortDate, toDay } from "../lib/days";
import s from "./escape.module.css";

/**
 * Where you work, for its local days off: a searchable list (type, arrows,
 * Enter), and the days it adds, each with its source and a way to leave it
 * out when an employer doesn't observe it. Never home, never a destination,
 * never a GPS fix: /sos's remembered place is only offered, with one click.
 */
export function Workplace({
  data,
  value,
  onChange,
  days,
  notCounted,
  excluded,
  onExclude,
  suggestion,
}: {
  data: LocalData;
  value: string | null;
  onChange: (id: string | null) => void;
  /** Local days in the plan's range, counted. */
  days: LocalDay[];
  /** Recorded but not counted (special working days, government offices or schools only). */
  notCounted: LocalDay[];
  /** Entries left out, as ids, and the days they would have been. */
  excluded: LocalDay[];
  onExclude: (id: string, out: boolean) => void;
  suggestion?: Place;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [listing, setListing] = useState(false);
  const place = data.places.find((p) => p.id === value);
  const matches = useMemo(() => searchWorkplaces(data.places, query).slice(0, 8), [data.places, query]);
  const choose = (p: Place | null) => {
    onChange(p?.id ?? null);
    setQuery("");
    setActive(0);
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const n = matches.length;
      if (n) setActive((a) => (a + (event.key === "ArrowDown" ? 1 : n - 1)) % n);
    } else if (event.key === "Enter" && query && matches[active]) {
      event.preventDefault();
      choose(matches[active]);
    } else if (event.key === "Escape" && query) {
      // the first Escape closes the list; only the next one closes the panel around it
      event.stopPropagation();
      setQuery("");
      setActive(0);
    }
  };
  const entries = [...new Map([...days, ...excluded].map((d) => [d.entry.supersedes ?? d.entry.id, d])).values()].sort((a, b) => a.day - b.day);
  const out = new Set(excluded.map((d) => d.entry.supersedes ?? d.entry.id));

  return (
    <div className={s.workplace}>
      <p className={s.workplaceIntro}>
        Where you work decides which local days off you get, not where you live or where you're going.
        {place ? (
          <>
            {" "}
            <button type="button" className={s.action} onClick={() => choose(null)}>
              national holidays only
            </button>
          </>
        ) : (
          suggestion && (
            <>
              {" "}
              <button type="button" className={s.action} onClick={() => choose(suggestion)}>
                {suggestion.name}?
              </button>
              <span className={s.dim}> (the place you chose in /sos)</span>
            </>
          )
        )}
      </p>
      <div className={s.combo}>
        <label className={s.settingLabel} htmlFor={`${id}-q`}>
          {place ? "Change workplace" : "Workplace"}
        </label>
        <input
          id={`${id}-q`}
          className={s.comboInput}
          type="text"
          role="combobox"
          aria-expanded={query.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={query && matches[active] ? `${id}-${matches[active].id}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder={place ? place.name : "Makati, Cebu City, Davao…"}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKey}
        />
        {query && (
          <ul id={`${id}-list`} role="listbox" className={s.comboList} aria-label="Workplaces">
            {matches.length === 0 ? (
              <li className={s.dim} role="presentation">
                Not covered yet. National holidays still apply; add your city's days under “Your company gives off” below.
              </li>
            ) : (
              matches.map((p, i) => (
                <li key={p.id} id={`${id}-${p.id}`} role="option" aria-selected={i === active} className={s.comboOption} onPointerDown={(event) => event.preventDefault()} onClick={() => choose(p)}>
                  {p.name} <span className={s.dim}>{p.area}</span>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      {place && (
        <div className={s.localDays} aria-live="polite">
          {place.note && <p className={s.footnote}>{place.note}</p>}
          {entries.length === 0 ? (
            <p className={s.footnote}>
              No local non-working day for {place.name} in this stretch that a statute or proclamation declares. Its celebrations still happen; they're just not days off by law.
            </p>
          ) : (
            <ul className={s.localList} aria-label={`Local days off in ${place.name}`}>
              {entries.map((d) => {
                const key = d.entry.supersedes ?? d.entry.id;
                const off = out.has(key);
                return (
                  <li key={`${key}-${d.day}`} data-out={off || undefined}>
                    <label className={s.localCheck}>
                      <input type="checkbox" checked={!off} onChange={(event) => onExclude(key, !event.target.checked)} />
                      <span className={s.localDate}>{shortDate(d.day, true)}</span> <span>{d.entry.name}</span>
                    </label>{" "}
                    <a href={d.entry.url} target="_blank" rel="noreferrer" className={s.localSource}>
                      {d.entry.authority}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
          {entries.length > 0 && <p className={s.footnote}>Some employers still open on a special non-working day (and pay a premium for it). If yours does, untick it.</p>}
          {notCounted.map((d) => (
            <p key={`${d.entry.id}-${d.day}`} className={s.footnote}>
              {shortDate(d.day, true)}, {d.entry.name}: {d.entry.kind === "special-working" ? "a special working day" : d.entry.kind === "government-only" ? "government offices only" : "classes only"}, so not counted.{" "}
              <a href={d.entry.url} target="_blank" rel="noreferrer">
                {d.entry.authority}
              </a>
            </p>
          ))}
        </div>
      )}

      <p className={s.footnote}>
        Local days are from statutes and proclamations I've read, checked {shortDate(toDay(data.version), true)}.{" "}
        <button type="button" className={s.action} aria-expanded={listing} onClick={() => setListing((v) => !v)}>
          {data.places.length} workplaces covered
        </button>
        {listing && <span className={s.dim}>: {data.places.map((p) => p.name).join(", ")}. Anywhere else gets national holidays only, never a guess.</span>}
      </p>
    </div>
  );
}

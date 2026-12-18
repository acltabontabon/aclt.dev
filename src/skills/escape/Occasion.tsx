import { useState } from "react";
import { EVENT_NAME_MAX, type Glyph, type Occasion } from "./occasions";
import s from "./escape.module.css";

/** A small drawing per occasion, in its own colour: a date's corner, the key, the inspector. */
export function OccasionGlyph({ glyph, className }: { glyph: Glyph; className?: string }) {
  return (
    <svg className={className ?? s.occasion} data-glyph={glyph} viewBox="0 0 12 12" aria-hidden="true">
      {glyph === "heart" ? (
        <path d="M6 10.4C2.2 7.8 1 6.1 1 4.3C1 2.8 2.1 1.7 3.5 1.7C4.6 1.7 5.5 2.4 6 3.3C6.5 2.4 7.4 1.7 8.5 1.7C9.9 1.7 11 2.8 11 4.3C11 6.1 9.8 7.8 6 10.4Z" />
      ) : glyph === "flower" ? (
        <>
          <circle cx="6" cy="3.2" r="1.9" />
          <circle cx="3.4" cy="5" r="1.9" />
          <circle cx="8.6" cy="5" r="1.9" />
          <circle cx="4.4" cy="7.6" r="1.9" />
          <circle cx="7.6" cy="7.6" r="1.9" />
          <circle cx="6" cy="5.6" r="1.3" className={s.occasionCore} />
        </>
      ) : glyph === "tie" ? (
        <path d="M4.6 1.2H7.4L6.9 3H5.1ZM5.1 3.2H6.9L8.2 8.6L6 11L3.8 8.6Z" />
      ) : glyph === "pumpkin" ? (
        <>
          <path d="M6 3.6C3.6 3.2 1.2 4.5 1.2 7C1.2 9.4 3.4 10.6 6 10.4C8.6 10.6 10.8 9.4 10.8 7C10.8 4.5 8.4 3.2 6 3.6Z" />
          <path d="M6 3.7C6 2.6 6.4 1.7 7.4 1.2" className={s.occasionStem} />
        </>
      ) : glyph === "cake" ? (
        <>
          <path d="M1.8 6.4H10.2V10.6H1.8Z" />
          <path d="M6 5.6V3.6" className={s.occasionStem} />
          <path d="M6 1.2C6.8 2.1 6.7 2.9 6 3.2C5.3 2.9 5.2 2.1 6 1.2Z" className={s.occasionFlame} />
        </>
      ) : (
        <path d="M6 0.9L7.5 4.3L11.1 4.6L8.4 7L9.2 10.6L6 8.7L2.8 10.6L3.6 7L0.9 4.6L4.5 4.3Z" />
      )}
    </svg>
  );
}

/**
 * The top of a date's inspector: the occasion on it, in one line, with a way
 * to stop celebrating it; or, on any other date, a way to mark one of yours.
 */
export function OccasionNote({ occasion, onSkip, onAdd, onTake }: { occasion?: Occasion; onSkip: (o: Occasion) => void; onAdd: (name: string) => void; onTake?: () => void }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  if (occasion)
    return (
      <p className={s.occasionNote}>
        <OccasionGlyph glyph={occasion.glyph} className={s.occasionBig} />
        <b>{occasion.name}.</b> <span className={s.dim}>{occasion.line}</span>{" "}
        {onTake && (
          <button type="button" className={s.occasionTake} onClick={onTake}>
            take it off
          </button>
        )}
        <button type="button" className={s.occasionLink} onClick={() => onSkip(occasion)}>
          {occasion.own ? "remove" : "not celebrating"}
        </button>
      </p>
    );
  if (!adding)
    return (
      <p className={s.occasionNote}>
        <button type="button" className={s.occasionLink} onClick={() => setAdding(true)}>
          + mark an occasion
        </button>
      </p>
    );
  return (
    <form
      className={s.occasionNote}
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        onAdd(name);
        setAdding(false);
        setName("");
      }}
    >
      <OccasionGlyph glyph="star" className={s.occasionBig} />
      <input
        className={s.occasionInput}
        value={name}
        maxLength={EVENT_NAME_MAX}
        placeholder="a concert, an anniversary…"
        aria-label="What is it?"
        autoFocus
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && (event.stopPropagation(), setAdding(false))}
      />
      <button type="submit" className={s.occasionLink} disabled={!name.trim()}>
        keep it
      </button>
    </form>
  );
}

import { forwardRef, type ReactNode } from "react";
import n from "./now.module.css";

/**
 * The one place the page answers: the recommended break, the date or trip
 * just tapped, or the saved break. A title that is the answer ("12–14
 * February 2027 · 3 days off"), a sentence or two, one primary action with a
 * literal label, and quiet alternatives. Everything that explains sits
 * behind "Why these dates?". It sits beside the month on a wide screen and
 * right under the month's name on a phone, and whatever replaces it appears
 * in the same place.
 */

export interface CardAction {
  label: string;
  onClick: () => void;
  /** For a screen reader, when the label leans on what is beside it. */
  name?: string;
}

export const Card = forwardRef<
  HTMLHeadingElement,
  {
    /** What kind of answer this is, in two or three words. */
    eyebrow?: ReactNode;
    title: ReactNode;
    children?: ReactNode;
    /** A forecast warning: always plain, always first. */
    warning?: ReactNode;
    primary?: CardAction;
    secondary?: CardAction[];
    /** Said once after saving, beside the stamp. */
    stamp?: string;
    /** What just happened, with a way back. */
    flash?: ReactNode;
    foot?: ReactNode;
    tone?: "idea" | "saved" | "date" | "none";
  }
>(function Card({ eyebrow, title, children, warning, primary, secondary = [], stamp, flash, foot, tone = "idea" }, ref) {
  return (
    <section className={n.card} data-tone={tone} aria-label="The answer">
      {flash && (
        <p className={n.flash} role="status">
          {flash}
        </p>
      )}
      <div aria-live="polite" aria-atomic="true">
        {warning && (
          <p className={n.warning} role="note">
            {warning}
          </p>
        )}
        {eyebrow && <p className={n.eyebrow}>{eyebrow}</p>}
        <h4 ref={ref} tabIndex={-1} className={n.cardTitle}>
          {title}
        </h4>
        {stamp && (
          <p className={n.stampLine}>
            <span className={n.stamp} aria-hidden="true">
              Out of office
            </span>
            <span>{stamp}</span>
          </p>
        )}
        <div className={n.cardBody}>{children}</div>
      </div>
      {(primary || secondary.length > 0 || foot) && (
        <div className={n.cardActions}>
          {primary && (
            <button type="button" className={n.primary} aria-label={primary.name} onClick={primary.onClick}>
              {primary.label}
            </button>
          )}
          {secondary.map((a) => (
            <button key={a.label} type="button" className={n.quiet} aria-label={a.name} onClick={a.onClick}>
              {a.label}
            </button>
          ))}
          {foot}
        </div>
      )}
    </section>
  );
});

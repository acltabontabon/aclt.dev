import { Fragment } from "react";
import { shortDate } from "../lib/days";
import { CATEGORY, type Category } from "./leave";
import type { Extension, Plan, ScenarioResult } from "./optimize";
import s from "./escape.module.css";

/**
 * What if things happen: conditional leave, kept apart from the plan. The
 * picked days are marked on the calendar (dotted); this says exactly what
 * they would change, compared with the plan as it stands. A re-plan around
 * them is a separate, labelled result, never mixed into the baseline.
 */

const list = (days: { day: number }[]) => days.map((d) => shortDate(d.day)).join(", ");
const delta = (a: number, b: number) => (b === a ? `${a} (no change)` : `${a} → ${b}`);

export function Scenario({
  kinds,
  kind,
  onKind,
  picking,
  onPicking,
  result,
  extension,
  replanned,
  onReplan,
  onReset,
  balance,
  shared,
}: {
  /** The conditional kinds the visitor has. */
  kinds: Category[];
  kind: Category;
  onKind: (kind: Category) => void;
  picking: boolean;
  onPicking: (on: boolean) => void;
  result: ScenarioResult | null;
  /** The automatic what-if: conditional days next to the plan's breaks. */
  extension: Extension | null;
  /** The plan made again around the picked days, if asked for. */
  replanned: Pick<Plan, "credits" | "days"> | null;
  onReplan: () => void;
  onReset: () => void;
  shared: Category[];
  balance: Partial<Record<Category, number>>;
}) {
  if (kinds.length === 0) {
    return (
      <section className={s.whatif} aria-label="What if things happen">
        <p className={s.sectionHead}>
          <span>conditional disappearance scenarios</span>
        </p>
        <p className={s.footnote}>Add sick or emergency leave to your arsenal to see what it could do. It will never be scheduled.</p>
      </section>
    );
  }
  const counted = result?.counted ?? [];
  return (
    <section className={s.whatif} aria-label="What if things happen">
      <p className={s.sectionHead}>
        <span>conditional disappearance scenarios</span>
        <span className={s.dim}>hypothetical: never planned, never exported</span>
      </p>
      {extension && extension.days > 0 && (
        <p className={s.whatLine}>
          Used next to the plan's breaks, {extension.leave.length} conditional day{extension.leave.length === 1 ? "" : "s"} would add <b>{extension.days}</b> more day{extension.days === 1 ? "" : "s"} away
          <span className={s.dim}> (dotted on the calendar). Only if it happens: nothing is scheduled.</span>
        </p>
      )}
      <p className={s.whatLine}>
        <button type="button" className={s.action} aria-pressed={picking} onClick={() => onPicking(!picking)}>
          {picking ? "done marking" : "mark days on the calendar"}
        </button>{" "}
        as{" "}
        {kinds.map((k, i) => (
          <Fragment key={k}>
            {i > 0 && " / "}
            <button type="button" className={s.rangeChoice} aria-pressed={k === kind} onClick={() => onKind(k)}>
              {CATEGORY[k].short}
            </button>
          </Fragment>
        ))}
        <span className={s.dim}> · {kinds.filter((k) => !shared.includes(k)).map((k) => `${balance[k] ?? 0} ${CATEGORY[k].short}`).concat(shared.length ? [`${balance[shared[0]] ?? 0} shared with vacation`] : []).join(", ")} available across the plan, subject to grant dates</span>
      </p>
      {result && (counted.length > 0 || result.alreadyOff.length > 0 || result.over.length > 0 || result.outside.length > 0) && (
        <div className={s.whatResult} aria-live="polite">
          {counted.length > 0 && (
            <p>
              If you were out ({counted.map((p) => `${shortDate(p.day)} ${CATEGORY[p.category].short}`).join(", ")}), compared with the plan as it stands: days away {delta(result.days.before, result.days.after)}
              {(Object.keys({ ...result.before, ...result.after }) as Category[]).map((k) => {
                const a = result.before[k] ?? 0;
                const b = result.after[k] ?? 0;
                return a === b ? null : (
                  <span key={k}>
                    , {CATEGORY[k].short} {a} → {b}
                  </span>
                );
              })}
              .
              {result.replaced.length > 0 && (
                <span className={s.dim}>
                  {" "}
                  {result.released > 0 && `${result.released} planned credit${result.released === 1 ? "" : "s"} freed up. `}
                  {result.replaced.length > result.released && "Switching a vacation day to shared leave still uses the same credit."}
                </span>
              )}
            </p>
          )}
          {result.alreadyOff.length > 0 && <p className={s.dim}>{list(result.alreadyOff)}: already a day off. No credit needed, and the break gets no longer.</p>}
          {result.over.length > 0 && <p className={s.dim}>{list(result.over)}: no credit available for that kind on that date.</p>}
          {result.outside.length > 0 && <p className={s.dim}>{list(result.outside)}: outside the plan's dates.</p>}
          <p className={s.actions}>
            {result.released > 0 && !replanned && (
              <button type="button" className={s.action} onClick={onReplan}>
                re-plan with the kept credits
              </button>
            )}
            <button type="button" className={s.action} onClick={onReset}>
              back to the original plan
            </button>
          </p>
          {replanned && (
            <p>
              <span className={s.dim}>Re-planned around those days, spending the kept credits elsewhere (a new plan, not the one above):</span> {replanned.days} days away, conditional days included, for {replanned.credits} planned credit{replanned.credits === 1 ? "" : "s"}. Without re-planning: {result.days.after}.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

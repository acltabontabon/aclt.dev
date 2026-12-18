import { useEffect, useRef, useState, type ReactNode } from "react";
import { TYPE_LABEL } from "../holidays/data";
import { reducedMotion } from "../hooks";
import { CATEGORY, type Category } from "./leave";
import type { LeaveDay } from "./optimize";
import type { DayInfo, Window } from "./plan";
import type { DayLook, Opportunity, RangeLook } from "./playground";
import type { Selection } from "./Year";
import { daySpan, dayTitle, plural, rangeName, takeLine } from "./words";
import p from "./play.module.css";

/**
 * The calendar's contextual editor: it opens right under the month of the
 * date (or range) that was chosen, so the dates being edited stay in view.
 * What it offers depends on the date: a working day can be taken with any
 * kind of leave that has credits; planned leave can change kind, be fixed or
 * let go; a holiday or a weekend shows what it is and the dates that would
 * lengthen it; a range is costed in full before anything is applied. Every
 * figure is the playground's, from the same plan as the rest of the page.
 */

export interface KindChoice {
  category: Category;
  /** Credits a date picked by hand may still use. */
  free: number;
  /** Not yet placed anywhere: taking one moves nothing else. */
  spare: number;
}

export interface InspectorActions {
  /** `capped`: the dates were the plan's own, so fixing them keeps them within what the preset lets the plan place. */
  assign: (leave: LeaveDay[], label: string, capped?: boolean | readonly number[]) => void;
  remove: (days: number[], label: string) => void;
  unlock: (days: number[], label: string) => void;
  allow: (days: number[], label: string) => void;
  select: (selection: Selection | null) => void;
  /** Make this date the first of a range: the next date chosen ends it (for touch, where there's no drag or Shift). */
  startRange: (day: number) => void;
}

const kindWord = (c: Category) => CATEGORY[c].name;

function Choose({ kinds, current, onPick, exclude }: { kinds: readonly KindChoice[]; current?: Category; onPick: (c: Category) => void; exclude?: Category }) {
  return (
    <div className={p.kinds} role="group" aria-label="Which leave to use">
      {kinds
        .filter((k) => k.category !== exclude)
        .map((k) => (
          <button key={k.category} type="button" className={p.kind} data-kind={k.category} aria-pressed={current === k.category} disabled={k.free <= 0} onClick={() => onPick(k.category)}>
            <span className={p.kindGlyph} aria-hidden="true">
              {CATEGORY[k.category].glyph}
            </span>
            <span className={p.kindName}>{kindWord(k.category)}</span>
            <span className={p.kindLeft}>{k.free <= 0 ? "none left" : k.spare > 0 ? `${k.spare} unscheduled` : "all scheduled: takes one from the plan"}</span>
          </button>
        ))}
    </div>
  );
}

function Shell({ title, kicker, onClose, children, lead }: { title: ReactNode; kicker?: ReactNode; onClose: () => void; children: ReactNode; lead?: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  // smooth, so a reveal from outside the calendar (which scrolls after this) takes over instead of jumping twice
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  }, []);
  // closed from the keyboard, focus goes back to the calendar (where the arrow keys carry on) instead of falling to the page
  const dismiss = (keyboard: boolean) => {
    if (keyboard) ref.current?.closest<HTMLElement>('[role="grid"]')?.focus({ preventScroll: true });
    onClose();
  };
  return (
    <section ref={ref} className={p.inspector} aria-label="Selected dates" onKeyDown={(event) => event.key === "Escape" && (event.stopPropagation(), dismiss(true))}>
      <header className={p.inspHead}>
        {/* the date, and what it is, on one line */}
        <div className={p.inspHeadline}>
          <h4 className={p.inspTitle}>{title}</h4>
          {kicker && <p className={p.inspKicker}>{kicker}</p>}
        </div>
        <button type="button" className={p.close} aria-label="Close" onClick={(event) => dismiss(event.detail === 0)}>
          ×
        </button>
      </header>
      {lead}
      {children}
    </section>
  );
}

export function DayInspector({
  look,
  info,
  today,
  category,
  pinned,
  inBreak,
  breakName,
  breakAuto,
  opportunity,
  kinds,
  restWord,
  protective,
  actions,
  lead,
  excuse,
}: {
  look: DayLook;
  info?: DayInfo;
  today: number;
  /** Leave planned on the day, if any. */
  category?: Category;
  pinned: boolean;
  /** The plan's break around the day. */
  inBreak?: Window;
  breakName?: string;
  /** The optimizer's own dates in that break, which "fix this break" would lock. */
  breakAuto: LeaveDay[];
  /** A cluster of dates worth taking together, this one among them. */
  opportunity?: Opportunity;
  kinds: readonly KindChoice[];
  restWord: string;
  /** Sick or emergency leave is among the choices: one discreet reminder. */
  protective: boolean;
  actions: InspectorActions;
  /** What the forecast says about this date, above everything else: a suggestion or a warning. */
  lead?: ReactNode;
  /** Sick leave: what it was, if anyone asks (the fabricated medical history). */
  excuse?: { name: string; note: string; cycle?: boolean };
}) {
  const day = look.day;
  const close = () => actions.select(null);
  const title = dayTitle(day, today);
  const go = (d: number) => actions.select({ start: d, end: d, anchor: d });

  if (look.state === "work") {
    const run = look.run!;
    const [line, sub] = takeLine(day, run.length, look.away);
    return (
      <Shell title={title} kicker="working day" onClose={close} lead={lead}>
        <p className={p.inspLead}>{line}</p>
        <p className={p.inspFacts}>
          {run.length > 1 && <span>{daySpan(run.start, run.end, today)}</span>}
          <span>{sub}</span>
          {look.joins === 2 && <span>Bridges two breaks into one.</span>}
        </p>
        {opportunity && opportunity.cost > 1 && (
          <p className={p.inspNote}>
            <span className={p.opp}>Opportunity:</span> take {plural(opportunity.cost, "date")} together ({daySpan(opportunity.days[0], opportunity.days[opportunity.days.length - 1], today)}) and they add {plural(opportunity.away, "day")} away.{" "}
            <button type="button" className={p.link} onClick={() => actions.select({ start: opportunity.days[0], end: opportunity.days[opportunity.days.length - 1], anchor: opportunity.days[0] })}>
              plan them together
            </button>
          </p>
        )}
        {look.better && !(opportunity && opportunity.cost > 1) && (
          <p className={p.inspNote}>
            Better nearby: {dayTitle(look.better.day, today)} would add {plural(look.better.away, "day")} away.{" "}
            <button type="button" className={p.link} onClick={() => go(look.better!.day)}>
              look there
            </button>
          </p>
        )}
        <Choose kinds={kinds} onPick={(c) => actions.assign([{ day, category: c }], `${dayTitle(day, today)} taken`)} />
        <p className={p.inspFoot}>
          <button type="button" className={p.secondary} onClick={() => actions.startRange(day)}>
            Start a range here
          </button>
          <button type="button" className={p.secondary} onClick={() => actions.remove([day], `${dayTitle(day, today)} kept free`)}>
            Keep working, apparently
          </button>
          <span className={p.hint}>{protective ? "Plan according to your workplace's leave policy." : "Taking it fixes the date; the optimizer plans around it."}</span>
        </p>
      </Shell>
    );
  }

  if (look.state === "leave" && category) {
    const lost = -look.away;
    return (
      <Shell title={title} kicker={`${kindWord(category).toLowerCase()} · ${pinned ? "fixed by you" : "placed by the optimizer"}`} onClose={close} lead={lead}>
        {inBreak && (
          <p className={p.inspLead}>
            Part of {breakName ?? "a break"}: {plural(inBreak.length, "day")} away.
          </p>
        )}
        <p className={p.inspFacts}>
          {inBreak && <span>{daySpan(inBreak.start, inBreak.end, today)}</span>}
          <span>{lost > 0 ? `Giving it back costs ${plural(lost, "day")} away.` : "Giving it back costs nothing but the credit."}</span>
        </p>
        {excuse && (
          <p className={p.inspNote}>
            <span className={p.excuse} data-cycle={excuse.cycle || undefined}>
              If anyone asks: <b>{excuse.name}</b>.
            </span>{" "}
            <span className={p.hint}>{excuse.note}</span>
          </p>
        )}
        <p className={p.inspLabel}>Change the kind of leave</p>
        <Choose kinds={kinds} current={category} onPick={(c) => c !== category && actions.assign([{ day, category: c }], `${dayTitle(day, today)}: now ${CATEGORY[c].short}`)} />
        <p className={p.inspFoot}>
          {pinned ? (
            <button type="button" className={p.secondary} onClick={() => actions.unlock([day], "Unfixed: the optimizer may move it")}>
              Unfix: let the optimizer decide
            </button>
          ) : (
            <button type="button" className={p.secondary} onClick={() => actions.assign([{ day, category }], "Fixed", true)}>
              Fix this date
            </button>
          )}
          {breakAuto.length > 0 && (
            <button type="button" className={p.secondary} onClick={() => actions.assign(breakAuto, "Break fixed", true)}>
              Fix the whole break
            </button>
          )}
          <button type="button" className={p.danger} onClick={() => actions.remove([day], `${dayTitle(day, today)} removed`)}>
            Remove{lost > 0 ? ` (−${plural(lost, "day")} away)` : ""}
          </button>
        </p>
      </Shell>
    );
  }

  if (look.state === "off" && info) {
    const name = info.holiday && info.holiday.type !== "special-working" ? info.holiday.name : info.kind === "company-off" ? "Company day off" : restWord === "weekend" ? "Weekend" : "Rest day";
    const kind = info.holiday && info.holiday.type !== "special-working" ? (info.holiday.local ? `local special non-working day, ${info.holiday.local}` : TYPE_LABEL[info.holiday.type]) : info.kind === "company-off" ? "your employer's own day off" : restWord === "weekend" ? "a weekend day" : "a rest day";
    const run = look.run!;
    return (
      <Shell title={title} kicker={kind} onClose={close} lead={lead}>
        {/* a holiday's own name is news; "Weekend." under "a weekend day" isn't */}
        {(info.holiday || info.kind === "company-off" || info.tentative) && (
          <p className={p.inspLead}>
            {name}
            {info.tentative ? ", expected but not proclaimed yet" : ""}.
          </p>
        )}
        <p className={p.inspFacts}>
          <span>{run.length >= 3 ? `Part of ${plural(run.length, "day")} off in a row: ${daySpan(run.start, run.end, today)}.` : run.length === 2 ? "Two days off in a row: not a long weekend yet." : "A day off on its own."}</span>
          {info.holiday?.url && info.holiday.type !== "special-working" && (
            <span>
              <a href={info.holiday.url} target="_blank" rel="noreferrer">
                {info.holiday.source}
              </a>
            </span>
          )}
        </p>
        {look.edges.length > 0 ? (
          <div className={p.edges}>
            <p className={p.inspLabel}>Stretch it</p>
            {look.edges.map((e) => (
              <button key={e.day} type="button" className={p.edge} onClick={() => go(e.day)}>
                <span>{dayTitle(e.day, today)}</span>
                <span className={p.edgeGain}>
                  +{plural(e.away, "day")} → {plural(e.run.length, "day")} off
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className={p.hint}>No leave needed here, and none would stretch it from this side.</p>
        )}
      </Shell>
    );
  }

  if (look.state === "guarded")
    return (
      <Shell title={title} kicker="working day · kept free by you" onClose={close} lead={lead}>
        <p className={p.inspLead}>The optimizer won't put leave here.</p>
        <p className={p.inspFoot}>
          <button type="button" className={p.secondary} onClick={() => actions.allow([day], "Leave allowed again")}>
            Allow leave here again
          </button>
        </p>
      </Shell>
    );

  const why =
    look.state === "past" ? "Already behind you. Even this page can't file leave retroactively." : look.state === "blocked" ? "Your employer's exceptions say no leave on this day." : "Outside the dates this plan covers. Change the range in the settings to plan it.";
  return (
    <Shell title={title} kicker={look.state === "blocked" ? "no leave allowed" : look.state} onClose={close} lead={lead}>
      <p className={p.inspLead}>{why}</p>
      {look.state === "past" && category && <p className={p.hint}>It was {kindWord(category).toLowerCase()}.</p>}
    </Shell>
  );
}

export function RangeInspector({
  range,
  today,
  back,
  split,
  kinds,
  plannedLeave,
  pinned,
  can,
  shorter,
  later,
  protective,
  restWord,
  actions,
}: {
  range: RangeLook;
  today: number;
  /** The first working day after the whole break. */
  back?: number;
  /** How "allocate automatically" would cover the working days. */
  split: { leave: LeaveDay[]; missing: number[] };
  kinds: readonly KindChoice[];
  /** The plan's leave already inside the range: fixed with the rest. */
  plannedLeave: LeaveDay[];
  /** Dates inside the range already fixed by hand. */
  pinned: number[];
  /** Whether these dates, with these kinds, can be covered. */
  can: (leave: LeaveDay[]) => boolean;
  shorter?: [number, number];
  later?: [number, number];
  protective: boolean;
  /** "weekend" for a Monday-to-Friday week, else "rest day". */
  restWord: string;
  actions: InspectorActions;
}) {
  const need = range.work.length;
  const [choosing, setChoosing] = useState(false);
  const usable = kinds.filter((k) => k.free > 0);
  const [mix, setMix] = useState<Partial<Record<Category, number>>>(() => {
    const out: Partial<Record<Category, number>> = {};
    for (const l of split.leave) out[l.category] = (out[l.category] ?? 0) + 1;
    return out;
  });
  const mixed = Object.values(mix).reduce((n, x) => n + (x ?? 0), 0);
  const close = () => actions.select(null);
  const label = `${daySpan(range.start, range.end, today)} planned`;
  const short = split.missing.length > 0;
  const byKind = (list: LeaveDay[]) => {
    const out: Partial<Record<Category, number>> = {};
    for (const l of list) out[l.category] = (out[l.category] ?? 0) + 1;
    return Object.entries(out)
      .map(([c, n]) => `${n} ${CATEGORY[c as Category].short}`)
      .join(" + ");
  };
  // the chosen mix, handed out over the dates in order: the kinds in the order they're listed
  const mixLeave = (): LeaveDay[] => {
    const order = usable.flatMap((k) => Array.from({ length: mix[k.category] ?? 0 }, () => k.category));
    return range.work.map((day, i) => ({ day, category: order[i] }));
  };
  const mixOk = mixed === need && can(mixLeave());
  // credits already scheduled elsewhere by the optimizer: those dates give way
  const displaced = (list: LeaveDay[]) =>
    kinds.reduce((n, k) => {
      const used = list.filter((l) => l.category === k.category).length;
      return n + Math.max(0, used - k.spare);
    }, 0);
  const moving = displaced(choosing ? mixLeave().filter((l) => l.category) : split.leave);
  return (
    <Shell title={rangeName(range.run.length)} kicker={daySpan(range.start, range.end, today)} onClose={close}>
      <p className={p.inspLead}>
        {plural(range.run.length, "consecutive day")} away
        {range.run.start < range.start || range.run.end > range.end ? <span className={p.dim}> (with the days off around it: {daySpan(range.run.start, range.run.end, today)})</span> : null}
      </p>
      <dl className={p.tally}>
        <div>
          <dt>leave needed</dt>
          <dd>{need}</dd>
        </div>
        {range.rest > 0 && (
          <div>
            <dt>{`${restWord === "weekend" ? "weekend" : "rest"} ${range.rest === 1 ? "day" : "days"}`}</dt>
            <dd>{range.rest}</dd>
          </div>
        )}
        {range.holidays.length > 0 && (
          <div>
            <dt>{range.holidays.length === 1 ? "holiday" : "holidays"}</dt>
            <dd title={range.holidays.map((h) => h.name).join(", ")}>{range.holidays.length}</dd>
          </div>
        )}
        {range.company > 0 && (
          <div>
            <dt>{range.company === 1 ? "company day off" : "company days off"}</dt>
            <dd>{range.company}</dd>
          </div>
        )}
        {range.planned.length > 0 && (
          <div>
            <dt>already planned</dt>
            <dd>{range.planned.length}</dd>
          </div>
        )}
        {range.away > 0 && (
          <div>
            <dt>days away gained</dt>
            <dd>+{range.away}</dd>
          </div>
        )}
        {back !== undefined && (
          <div>
            <dt>back at work</dt>
            <dd>{dayTitle(back, today)}</dd>
          </div>
        )}
      </dl>
      {range.closed.length > 0 && <p className={p.hint}>{plural(range.closed.length, "working day")} in it can't take leave (already past, or your employer says no). They stay working days.</p>}
      {need === 0 ? (
        <p className={p.inspFoot}>
          {plannedLeave.length > 0 ? (
            <button type="button" className={p.primary} onClick={() => actions.assign(plannedLeave, "Break fixed", true)}>
              Fix these dates
            </button>
          ) : pinned.length > 0 ? (
            <span className={p.hint}>{pinned.length === range.planned.length ? "Every leave day here is fixed by you." : `${pinned.length} of the leave days here ${pinned.length === 1 ? "is" : "are"} fixed by you.`}</span>
          ) : (
            <span className={p.hint}>Nothing to file: every working day here is already off.</span>
          )}
          {pinned.length > 0 && (
            <button type="button" className={p.secondary} onClick={() => actions.unlock(pinned, "Unfixed: the optimizer may move them")}>
              Unfix
            </button>
          )}
          {range.planned.length > 0 && (
            <button type="button" className={p.danger} onClick={() => actions.remove(range.planned, "Leave removed from these dates")}>
              Remove the leave
            </button>
          )}
          <button type="button" className={p.secondary} onClick={close}>
            Close
          </button>
        </p>
      ) : short ? (
        <>
          <p className={p.warn}>
            Needs {plural(need, "leave day")}; your credits cover {split.leave.length}
            {split.leave.length > 0 ? ` (${byKind(split.leave)})` : ""}. Short by {split.missing.length}.
          </p>
          <p className={p.inspFoot}>
            {shorter && (
              <button type="button" className={p.primary} onClick={() => actions.select({ start: shorter[0], end: shorter[1], anchor: shorter[0] })}>
                Shorten to {daySpan(shorter[0], shorter[1], today)}
              </button>
            )}
            {later && (
              <button type="button" className={p.secondary} onClick={() => actions.select({ start: later[0], end: later[1], anchor: later[0] })}>
                Start later: {daySpan(later[0], later[1], today)}
              </button>
            )}
            <button type="button" className={p.secondary} onClick={close}>
              Cancel
            </button>
          </p>
        </>
      ) : (
        <>
          {choosing ? (
            <div className={p.mix}>
              <p className={p.inspLabel}>
                Choose the leave: {mixed} of {need}
              </p>
              {usable.map((k) => (
                <span key={k.category} className={p.mixRow} data-kind={k.category}>
                  <span className={p.kindGlyph} aria-hidden="true">
                    {CATEGORY[k.category].glyph}
                  </span>
                  <span className={p.kindName}>{kindWord(k.category)}</span>
                  <span className={p.stepper}>
                    <button type="button" aria-label={`One less ${CATEGORY[k.category].short}`} disabled={(mix[k.category] ?? 0) <= 0} onClick={() => setMix({ ...mix, [k.category]: (mix[k.category] ?? 0) - 1 })}>
                      −
                    </button>
                    <output aria-label={`${kindWord(k.category)} days`}>{mix[k.category] ?? 0}</output>
                    <button type="button" aria-label={`One more ${CATEGORY[k.category].short}`} disabled={(mix[k.category] ?? 0) >= k.free || mixed >= need} onClick={() => setMix({ ...mix, [k.category]: (mix[k.category] ?? 0) + 1 })}>
                      +
                    </button>
                  </span>
                  <span className={p.kindLeft}>of {k.free}</span>
                </span>
              ))}
              {mixed === need && !mixOk && <p className={p.warn}>That mix doesn't fit these dates (a kind can only be used on some of them).</p>}
            </div>
          ) : (
            <p className={p.inspFacts}>
              <span>Automatically: {byKind(split.leave)}.</span>
              <span>Credits that expire or only work on some dates go first, sick and emergency leave last.</span>
            </p>
          )}
          <p className={p.inspFoot}>
            {choosing ? (
              <button type="button" className={p.primary} disabled={!mixOk} onClick={() => actions.assign([...mixLeave(), ...plannedLeave], label, plannedLeave.map((l) => l.day))}>
                Apply this mix
              </button>
            ) : (
              <button type="button" className={p.primary} onClick={() => actions.assign([...split.leave, ...plannedLeave], label, plannedLeave.map((l) => l.day))}>
                Allocate automatically
              </button>
            )}
            {usable.length > 1 && (
              <button type="button" className={p.secondary} aria-pressed={choosing} onClick={() => setChoosing(!choosing)}>
                {choosing ? "Back to automatic" : "Choose leave types"}
              </button>
            )}
            <button type="button" className={p.secondary} onClick={close}>
              Cancel
            </button>
          </p>
          {moving > 0 && <p className={p.hint}>{moving === 1 ? "One of the optimizer's dates elsewhere gives way" : `${moving} of the optimizer's dates elsewhere give way`} to pay for it. “Optimize the rest” re-plans around it afterwards.</p>}
          <p className={p.hint}>
            The dates become fixed: switching strategies or presets plans around them.{protective ? " Plan according to your workplace's leave policy." : ""}
          </p>
        </>
      )}
    </Shell>
  );
}

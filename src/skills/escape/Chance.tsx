import { weekday } from "../lib/days";
import { CATEGORY, type Category } from "./leave";
import type { Chance } from "./chances";
import { TIER_WORD } from "./weather/forecast";
import { LEVEL_WORD, PREFERENCES, type Activity } from "./weather/suitability";
import { plural, shortDay, shortSpan, skyWords } from "./words";
import p from "./play.module.css";

/**
 * A forecast suggestion, at the top of the date inspector: what it proposes,
 * why (the weather, day by day, with how sure the forecast is), what it does
 * to the plan in four separate numbers, how it is paid for, and one plain
 * action. Everything here is the suggestion's own data (chances.ts), checked
 * against the committed plan before it is shown.
 */

export interface ChanceActions {
  accept: (chance: Chance, label: string) => void;
  dismiss: (chance: Chance) => void;
  /** Look at the next suggestion, if there's more than one. */
  next?: () => void;
}

const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekdayName = (day: number) => WEEKDAY[weekday(day)];

const byKind = (list: readonly { category: Category }[]) => {
  const out = new Map<Category, number>();
  for (const l of list) out.set(l.category, (out.get(l.category) ?? 0) + 1);
  return [...out].map(([c, n]) => `${n} ${CATEGORY[c].short}`).join(" + ");
};

/** The button: what it does, plainly. */
function actionLabel(c: Chance): string {
  if (c.replan) return "Use the forecast-aware plan";
  if (c.kind === "rescue") return "Move the break";
  const days = c.take.map((t) => weekdayName(t.day));
  const names = days.length === 1 ? days[0] : `${days.slice(0, -1).join(", ")} and ${days.at(-1)}`;
  return c.release.length > 0 ? `Move my leave to ${names}` : `Take ${names} off`;
}

export function ChanceBlock({
  chance: c,
  name,
  line,
  dismiss,
  activity,
  today,
  index,
  count,
  place,
  fetched,
  actions,
}: {
  chance: Chance;
  name: string;
  line: string;
  dismiss?: string;
  activity: Activity;
  today: number;
  index: number;
  count: number;
  place: string;
  /** When the forecast was fetched, "09:40". */
  fetched?: string;
  actions: ChanceActions;
}) {
  const label = actionLabel(c);
  const pref = PREFERENCES.find((x) => x.id === activity)!.name;
  const takeDays = new Set(c.take.map((t) => t.day));
  const evidence = c.days.filter((v) => takeDays.has(v.day));
  const averaged = c.days.filter((v) => v.tier === "seasonal");
  const worst = c.days.find((v) => v.judgement.level === c.worst && c.worst !== c.level);
  const moved = c.release.length > 0;

  const proposal = (() => {
    if (c.replan) return <>The forecast arrived after this plan was made, and it would rather have {plural(c.take.length, "date")} elsewhere. Same credits{c.away !== 0 ? `, ${c.away > 0 ? "+" : "−"}${plural(Math.abs(c.away), "day")} away` : ""}.</>;
    if (c.kind === "rescue" && c.before)
      return (
        <>
          Your break {shortSpan(c.before.start, c.before.end, today)} looks {c.beforeHazard ? `risky (${c.beforeHazard})` : LEVEL_WORD[c.beforeLevel ?? "unknown"].toLowerCase()} for {pref}. Move it to {shortSpan(c.run.start, c.run.end, today)}: {c.credits === 0 ? "the same leave" : c.credits < 0 ? `${plural(-c.credits, "credit")} back` : `${plural(c.credits, "more credit")}`}, better weather.
        </>
      );
    return (
      <>
        {byKind(c.take)} leave → {c.run.length === 1 ? "one day off, on its own" : `${plural(c.run.length, "day")} off in a row`}
        {c.run.length > 1 && <>, {shortSpan(c.run.start, c.run.end, today)}</>}.
      </>
    );
  })();

  return (
    <div className={p.chance} data-kind={c.kind} role="group" aria-label={`Suggestion: ${name}`}>
      <p className={p.chanceHead}>
        <span className={p.chanceName}>{name}</span>
        {count > 1 && (
          <span className={p.chanceNav}>
            {index + 1} of {count}
            {actions.next && (
              <button type="button" className={p.link} onClick={actions.next}>
                next ›
              </button>
            )}
          </span>
        )}
      </p>
      <p className={p.inspLead}>{proposal}</p>

      <ul className={p.chanceSky} aria-label="The weather it rests on">
        {evidence.map((v) => (
          <li key={v.day}>
            <span className={p.chanceDay}>{shortDay(v.day, today)}</span>
            <span>{skyWords(v.weather, v.judgement.hazard) ?? "no figures"}</span>
            <span className={p.dim}>{TIER_WORD[v.tier]}</span>
            <span>
              {pref}: {LEVEL_WORD[v.judgement.level].toLowerCase()}
            </span>
          </li>
        ))}
        {c.days.length > evidence.length && (
          <li className={p.dim}>
            The {c.run.length === 1 ? "day" : `${plural(c.run.length, "day")}`} as a whole: {LEVEL_WORD[c.level].toLowerCase()}
            {worst ? `, worst ${shortDay(worst.day, today)} (${LEVEL_WORD[worst.judgement.level].toLowerCase()})` : ""}
            {averaged.length > 0 ? `; ${plural(averaged.length, "day")} beyond the forecast judged on historical averages` : ""}.
          </li>
        )}
      </ul>

      <dl className={p.tally}>
        <div>
          <dt>days off in a row</dt>
          <dd>{c.run.length}</dd>
        </div>
        <div>
          <dt>working days made days off</dt>
          <dd>{c.credits === 0 ? (moved ? "0 (moved)" : "0") : c.credits > 0 ? `+${c.credits}` : `−${-c.credits}`}</dd>
        </div>
        <div>
          <dt>days away, whole plan</dt>
          <dd>{c.away === 0 ? "±0" : c.away > 0 ? `+${c.away}` : `−${-c.away}`}</dd>
        </div>
        <div>
          <dt>credits</dt>
          <dd>{c.credits > 0 ? `${byKind(c.take)} used` : c.credits < 0 ? `${-c.credits} back` : moved ? `same: ${byKind(c.release)} moved` : "none"}</dd>
        </div>
      </dl>
      {c.away > 0 && c.away < c.run.length && c.kind !== "standalone" && (
        <p className={p.hint}>
          Days away grows by {c.away}, not {c.run.length}: the rest of those days were already counted (a long weekend, or leave you'd planned).
        </p>
      )}
      {moved && !c.replan && c.kind !== "rescue" && (
        <p className={p.inspNote}>
          Paid for by moving {c.release.map((r, i) => `your ${CATEGORY[r.category].short} leave on ${shortDay(r.day, today)}${c.losses[i] ? ` (that break loses ${plural(c.losses[i], "day")} away)` : " (it costs that break nothing)"}`).join(" and ")}.
          {c.tradeoff ? ` A trade: ${plural(c.tradeoff.lost, "day")} away for ${c.tradeoff.steps >= 2 ? "much " : ""}better weather. Your call.` : ""}
        </p>
      )}
      {c.kind === "rescue" && c.tradeoff && <p className={p.inspNote}>A trade: {plural(c.tradeoff.lost, "day")} away for better weather. Your call.</p>}
      {c.funding.includes("expiring") && <p className={p.hint}>Uses a credit that lapses before the plan ends, rather than one that keeps.</p>}
      {c.kind === "standalone" && c.context && (
        <p className={p.hint}>
          Interrupts {plural(c.context.since + c.context.until + 1, "working day")} without a break
          {c.context.sinceDays >= 14 ? `; ${Math.floor(c.context.sinceDays / 7)} weeks since the last one` : ""}.
        </p>
      )}
      <p className={p.remark}>“{line}”</p>
      <p className={p.inspFoot}>
        <button type="button" className={p.primary} onClick={() => actions.accept(c, label)}>
          <span>
            {label}
            {!c.replan && c.kind !== "rescue" && <span className={p.chanceCost}> · {moved ? "same credits" : byKind(c.take)}</span>}
          </span>
        </button>
        {dismiss && (
          <button type="button" className={p.quiet} onClick={() => actions.dismiss(c)}>
            {dismiss}
          </button>
        )}
        <span className={p.hint}>
          {place ? `${place} · ` : ""}
          {fetched ? `forecast fetched ${fetched}` : "forecast"} · not an official forecast or warning. Fixed once accepted; undo puts it back.
        </span>
      </p>
    </div>
  );
}

const PAGASA_URL = "https://www.pagasa.dost.gov.ph/";

/** A forecast hazard on a date: plain words, the official source, no jokes. */
export function HazardNote({ what, day, today, planned }: { what: string; day: number; today: number; planned: boolean }) {
  return (
    <p className={p.hazardNote} role="note">
      The forecast shows {what} on {shortDay(day, today)}.{planned ? " Your leave stays as it is; nothing has been moved." : ""} Check{" "}
      <a href={PAGASA_URL} target="_blank" rel="noreferrer">
        PAGASA's official forecasts and warnings
      </a>
      . This page doesn't read official warnings, and bad weather isn't a work suspension unless someone with the authority says so.
    </p>
  );
}

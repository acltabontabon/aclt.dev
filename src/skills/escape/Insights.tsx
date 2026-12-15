import { useState, type ReactNode } from "react";
import type { ModelId } from "@/terminal/types";
import { rangeLabel, shortDate } from "../lib/days";
import { CATEGORY } from "./leave";
import type { Insight } from "./intel";
import type { Disruption } from "./disruptions";
import { heading, INSIGHT_LINES, voice } from "./flavor";
import type { Plan } from "./optimize";
import type { Window } from "./plan";
import { plural } from "./words";
import s from "./escape.module.css";

/**
 * What the plan turned up that nobody asked about: one or two things worth
 * saying, said once, and the rest behind "Unsolicited intelligence". Facts
 * first, in plain words, with the remark set apart under them. Nothing is
 * shown when there is nothing to say.
 */

export type Said = Insight | Disruption;

const span = (w: Pick<Window, "start" | "end">) => rangeLabel(w.start, w.end);
const andList = (items: string[]) => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
/** The first three, and how many more: never a list that silently stops. */
const some = (items: string[]) => andList(items.length <= 3 ? items : [...items.slice(0, 3), `${items.length - 3} more`]);

export interface InsightActions {
  /** Show a break of the plan in the lens. */
  onBreak: (start: number) => void;
  /** Show any break the credits can buy. */
  onWindow: (w: Window) => void;
  /** Adopt a different plan, made of exactly these leave days. */
  onUse: (plan: Plan, around: number) => void;
}

function facts(i: Said, restWord: string, act: InsightActions): { text: ReactNode; action?: ReactNode } {
  switch (i.id) {
    case "local": {
      const onWork = i.holidays.filter((h) => !h.onRest && !h.shared);
      const onRest = i.holidays.filter((h) => h.onRest).length;
      const shared = i.holidays.filter((h) => !h.onRest && h.shared).length;
      const first = `${i.place} adds ${plural(onWork.length, "local working day")} off in this stretch (${andList(onWork.slice(0, 3).map((h) => `${h.name}, ${shortDate(h.day)}`))}${onWork.length > 3 ? ", …" : ""})`;
      const lost = [onRest > 0 ? `${plural(onRest, "more")} on a ${restWord}` : "", shared > 0 ? `${shared} on a national holiday anyway` : ""].filter(Boolean);
      const gain =
        i.days > 0 || i.credits > 0
          ? ` Same leave budget, same strategy: ${i.days > 0 ? `${plural(i.days, "more day")} away` : "the same days away"}${i.credits > 0 ? ` for ${plural(i.credits, "credit")} less` : ""}${i.touched > 0 ? `, across ${plural(i.touched, "break")}` : ""}.`
          : " Re-planned with them, this plan comes out the same.";
      return { text: `${onWork.length > 0 ? first : `${i.place}'s local days off all land on days you're already off`}${lost.length ? `; ${andList(lost)}` : ""}.${onWork.length > 0 ? gain : ""}` };
    }
    case "one-credit":
      return {
        text: `File ${shortDate(i.w.leave[0], true)} and one credit buys ${i.w.length} days away, ${span(i.w)}. ${i.inPlan ? "It's already in your plan." : "This strategy spends its credits elsewhere."}`,
        action: (
          <button type="button" className={s.action} onClick={() => (i.inPlan ? act.onBreak(i.w.start) : act.onWindow(i.w))}>
            show me
          </button>
        ),
      };
    case "rescue": {
      const kind = CATEGORY[i.category].short;
      const parts = [i.count > 0 ? `${plural(i.count, `${kind} credit`)} this plan leaves unused` : "", i.kept > 0 ? `${plural(i.kept, `${kind} credit`)} you're keeping back` : ""].filter(Boolean);
      return {
        text: (
          <>
            {andList(parts).replace(/^./, (c) => c.toUpperCase())} {i.count + i.kept === 1 ? "expires" : "expire"} after {shortDate(i.last, true)}, unless your employer converts them or lets them carry over.
            {i.suggestion && ` Filing ${plural(i.suggestion.w.leave.length, "day")} for ${span(i.suggestion.w)} turns ${i.suggestion.w.leave.length === 1 ? "it" : "them"} into ${i.suggestion.w.length} days away.`}
          </>
        ),
        action: i.suggestion && (
          <button type="button" className={s.action} onClick={() => act.onUse(i.suggestion!.plan, i.suggestion!.w.start)}>
            use this
          </button>
        ),
      };
    }
    case "sentence": {
      const b = i.better;
      const trade = b && [b.away === 0 ? "same days away" : `${plural(Math.abs(b.away), "day")} ${b.away > 0 ? "more" : "fewer"} away`, b.credits === 0 ? "same leave" : `${plural(Math.abs(b.credits), "credit")} ${b.credits > 0 ? "more" : "fewer"}`];
      return {
        text: (
          <>
            Your longest stretch without a break of three days or more is {i.days} days, {rangeLabel(i.from, i.to)}.
            {b && ` Moving ${plural(b.moved.leave.length, "credit")} from ${span(b.moved)} to ${span(b.into)} cuts it to ${b.days} days (${trade!.join(", ")}).`}
          </>
        ),
        action: b && (
          <button type="button" className={s.action} onClick={() => act.onUse(b.plan, b.into.start)}>
            use this
          </button>
        ),
      };
    }
    case "collision": {
      const onRest = i.days.filter((d) => d.why === "rest");
      const together = i.days.filter((d) => d.why === "together");
      return {
        text: [
          onRest.length > 0 ? `${plural(onRest.length, "holiday")} ${onRest.length === 1 ? "falls" : "fall"} on a ${restWord}: ${andList(onRest.map((d) => `${d.names[0]} (${shortDate(d.day)})`))}.` : "",
          together.length > 0 ? `${andList(together.map((d) => `${andList(d.names)} share ${shortDate(d.day)}`))}.` : "",
          "No proclamation moves them, so neither do I.",
        ]
          .filter(Boolean)
          .join(" "),
      };
    }
    case "reentry":
      return {
        text: `${i.breaks.length === 1 ? "One break ends" : `${i.breaks.length} breaks end`} with a short way back: ${some(i.breaks.map((b) => `back ${shortDate(b.back)}, ${plural(b.workdays, "working day")} before the next day off`))}.`,
      };
    case "payday":
      return {
        text: `${i.breaks.length === 1 ? "One break begins" : `${i.breaks.length} breaks begin`} within three days of payday: ${some(i.breaks.map((b) => `${span(b.w)}, ${b.gap === 0 ? "on" : `${plural(b.gap, "day")} after`} ${shortDate(b.payday.day)}`))}. Calculated dates, not deposits.`,
      };
    case "crowd":
      return { text: `${plural(i.breaks.length, "break")} ${i.breaks.length === 1 ? "overlaps" : "overlap"} a long weekend most Monday–Friday workers get too: ${some(i.breaks.map(span))}. No data on crowds; just the calendar.` };
    case "disruption":
      return {
        text: (
          <>
            {i.text.charAt(0).toUpperCase() + i.text.slice(1)}{" "}
            <a href={i.url} target="_blank" rel="noreferrer">
              {i.source}
            </a>
          </>
        ),
      };
  }
}

export function Insights({ lead, more, restWord, model, seed, actions }: { lead: Said[]; more: Said[]; restWord: string; model: ModelId; seed: number; actions: InsightActions }) {
  const [open, setOpen] = useState(false);
  if (lead.length === 0 && more.length === 0) return null;
  const item = (i: Said) => {
    const { text, action } = facts(i, restWord, actions);
    // serious advisories carry no jokes
    // a workplace that gains nothing is said plainly: no congratulations for nothing
    const flat = i.id === "local" && i.days <= 0 && i.credits <= 0;
    const remark = (i.id === "disruption" && i.serious) || flat ? null : voice(INSIGHT_LINES[i.id], model, seed + i.weight);
    return (
      <li key={`${i.id}-${"key" in i ? i.key : ""}`} className={s.insight} data-id={i.id}>
        <p className={s.insightHead}>{flat ? "Local calendar applied" : heading(i.id, seed)}</p>
        <p className={s.insightText}>
          {text} {action}
        </p>
        {remark && <p className={s.insightRemark}>{remark}</p>}
      </li>
    );
  };
  return (
    <section className={s.insights} aria-label="What else the plan turned up">
      {lead.length > 0 && <ul className={s.insightList}>{lead.map(item)}</ul>}
      {more.length > 0 && (
        <details className={s.unsolicited} open={open} onToggle={(event) => setOpen((event.target as HTMLDetailsElement).open)}>
          <summary>
            unsolicited intelligence <span className={s.dim}>({more.length})</span>
          </summary>
          <ul className={s.insightList} data-more>
            {more.map(item)}
          </ul>
        </details>
      )}
    </section>
  );
}

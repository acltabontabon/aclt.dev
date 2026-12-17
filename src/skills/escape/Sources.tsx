import { useState, type ReactNode } from "react";
import { DATASET } from "../holidays/data";
import { shortDate, toDay } from "../lib/days";
import type { AdvisoryLink } from "./disruptions";
import { railNotices, type Notice } from "./rail";
import s from "./escape.module.css";

/**
 * Where every fact on the page comes from, folded into one line: the
 * proclamations, the local days, the disruption radar (bundled, never live,
 * and the agencies that are), and what isn't covered.
 */
export function Sources({ local, radar, links, metro, children }: { local?: ReactNode; radar: string; links: AdvisoryLink[]; metro: boolean; children?: ReactNode }) {
  return (
    <details className={s.sources}>
      <summary>sources, coverage and limits</summary>
      <dl className={s.sourceList}>
        <div>
          <dt>National holidays</dt>
          <dd>
            {Object.entries(DATASET.years).map(([year, y], i) => (
              <span key={year}>
                {i > 0 && ", "}
                <a href={y.url} target="_blank" rel="noreferrer">
                  {y.proclamation}
                </a>
              </span>
            ))}
            . Regular holidays and special non-working days are days off; special working days aren't. A holiday on a rest day stays there.
          </dd>
        </div>
        <div>
          <dt>Local holidays</dt>
          <dd>{local ?? "Only when you name a workplace, and only from a statute or proclamation that declares the day for it."}</dd>
        </div>
        <div>
          <dt>Disruption radar</dt>
          <dd>
            A short list of dated, announced events, read by hand and checked {shortDate(toDay(radar), true)}: not live, and nothing in it is ever a day off. No entry doesn't mean a clear road.
            {links.length > 0 && (
              <>
                {" "}
                Live advisories:{" "}
                {links.map((l, i) => (
                  <span key={l.url}>
                    {i > 0 && ", "}
                    <a href={l.url} target="_blank" rel="noreferrer">
                      {l.name}
                    </a>
                  </span>
                ))}
                .
              </>
            )}
            {metro && <Rail />}
          </dd>
        </div>
        {children}
        <div>
          <dt>Yours, not the law's</dt>
          <dd>Birthday, wellness, sick and the rest are your employer's: they're only what you put in your arsenal. Paydays are calculated dates, never deposits.</dd>
        </div>
      </dl>
    </details>
  );
}

function Rail() {
  const [state, setState] = useState<{ status: "idle" | "loading" } | { status: "done"; notices: Notice[]; failed: string[] }>({ status: "idle" });
  if (state.status === "idle")
    return (
      <>
        {" "}
        <button
          type="button"
          className={s.action}
          onClick={() => {
            setState({ status: "loading" });
            railNotices().then((r) => setState({ status: "done", ...r }));
          }}
        >
          latest LRT-1 and LRT-2 notices
        </button>
        <span className={s.dim}> (asks lrmc.ph and lrta.gov.ph, only when pressed)</span>
      </>
    );
  if (state.status !== "done") return <span className={s.dim}> Asking the operators…</span>;
  return (
    <span aria-live="polite">
      {state.notices.length > 0 && (
        <ul className={s.notices}>
          {state.notices.map((n) => (
            <li key={n.url}>
              <span className={s.dim}>
                {n.line} · {shortDate(toDay(n.date))}
              </span>{" "}
              <a href={n.url} target="_blank" rel="noreferrer">
                {n.title}
              </a>
            </li>
          ))}
        </ul>
      )}
      {state.failed.length > 0 && <span className={s.dim}> {state.failed.join(" and ")} didn't answer; the links above still work.</span>}
      {state.notices.length === 0 && state.failed.length === 0 && <span className={s.dim}> Nothing readable came back from either operator; the links above still work.</span>}
    </span>
  );
}

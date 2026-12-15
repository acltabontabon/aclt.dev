import { useId, useState, type CSSProperties } from "react";
import { shift } from "./atlas";
import { among, amongMood, central, convertPer, delta, type Elsewhere, type Lens } from "./compare";
import { marketInfo, type MarketId } from "./data";
import { cash, money, pct, periodName, short, times } from "./format";
import type { Reference } from "./instrument";
import { useWidth } from "./useWidth";
import { stack } from "./ruler-core";
import type { Period } from "./state";
import { lensPhrase, MEASURE_WORD, WORLD, pick, scopeOf, titles } from "./words";
import u from "./underpaid.module.css";

const ORDINAL = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"];
const periodOf = (r: Reference) => (r.market === "CA" && r.located.source.period === "2025" ? "2024–25" : periodName(r.located.source.period));

/**
 * The same occupation in every market that publishes it, on one scale in the
 * home currency: converted at the survey year's exchange rate, or at
 * purchasing power. Switching moves the same markers, so what prices do to
 * the comparison can be seen; a sentence says what changed. A country opens
 * in place to its own published number and what it counts.
 */
export function World({
  fx,
  ppp,
  fxRaw,
  pppRaw,
  lens,
  setLens,
  market,
  occupation,
  per,
  amount,
  hypothetical,
  target,
  choose,
}: {
  fx: Reference[];
  ppp: Reference[];
  fxRaw: Elsewhere[];
  pppRaw: Elsewhere[];
  lens: Lens;
  setLens: (l: Lens) => void;
  market: MarketId;
  occupation: string;
  per: Period;
  amount: number | null;
  hypothetical: boolean;
  target: Reference | null;
  choose: (row: Reference) => void;
}) {
  const id = useId();
  const [ref, width] = useWidth();
  const [open, setOpen] = useState<MarketId | null>(null);
  const { currency } = marketInfo(market);
  const rows = lens === "fx" ? fx : ppp;
  const all = [...fx, ...ppp].map((r) => r.value);
  const max = Math.max(...all, amount ?? 0) * 1.06;
  const at = (n: number) => (n / max) * 100;
  const tags = stack(
    rows.map((r) => ({ id: r.market, at: (at(r.value) / 100) * width, width: 26, rank: r.market === market ? 0 : 1 })),
    width,
    3,
    4,
  );
  const story = shift(fxRaw, pppRaw, market);
  const homeName = marketInfo(market).name;
  const others = rows.filter((r) => r.market !== market);
  const standing = amount === null ? among(rows, null) : among(others, amount);
  const inHome = marketInfo(market).inName;
  const homeOwn = inHome[0].toUpperCase() + inHome.slice(1) + (inHome.endsWith("s") ? "’" : "’s");
  const named = (m: MarketId) => standing && (standing.best.market === m || standing.worst.market === m);
  const place = rows.findIndex((r) => r.market === market) + 1;
  const rateYear = others[0]?.world?.rateYear;
  const how = rateYear ? lensPhrase(lens, rateYear) : lens === "fx" ? "converted" : "at purchasing power";
  const you = hypothetical ? "your what-if" : "you’re paid";
  const them = hypothetical ? "your what-if" : "you";
  return (
    <section aria-labelledby={id} className={u.explore}>
      <header className={u.exploreHead}>
        <h2 id={id}>{titles.world}</h2>
        {standing && (
          <>
            <p className={u.factLead} aria-live="polite" data-tone={standing.more === null ? undefined : standing.more === 0 ? 1 : -1}>
              {standing.more === null ? (
                <>
                  This job’s published figure in the best-paid country is <strong>{times(standing.best.value / standing.worst.value)}</strong> the lowest, {how}.
                </>
              ) : standing.more === 0 ? (
                <>
                  <strong>None</strong> of the {standing.of} other countries publish more for this job than {you}, {how}.
                </>
              ) : (
                <>
                  <strong>
                    {standing.more} of {standing.of}
                  </strong>{" "}
                  other countries publish more for this job than {you}, {how}.
                </>
              )}
            </p>
            <p>
              Highest: {standing.best.name}, {cash(standing.best.value, currency)} a {per}
              {amount !== null && delta(standing.best.value, amount) > 0 && `, ${cash(standing.best.value - amount, currency)} more than ${them}`}. Lowest: {standing.worst.name},{" "}
              {cash(standing.worst.value, currency)}
              {amount !== null && standing.worst.value < amount && `, ${cash(amount - standing.worst.value, currency)} less`}.
              {place > 0 && !named(market) && ` ${homeOwn} own figure ranks ${ORDINAL[place] ?? place + "th"} of ${rows.length}.`}
            </p>
            <p className={u.remark}>{pick(WORLD[lens][amongMood(standing)], occupation + market + lens)}</p>
          </>
        )}
      </header>
      <div className={u.lens} role="group" aria-label="How to compare currencies">
        <button aria-pressed={lens === "fx"} onClick={() => setLens("fx")}>
          Converted pay
          <small>Published pay at the survey year’s average exchange rate.</small>
        </button>
        <button aria-pressed={lens === "ppp"} onClick={() => setLens("ppp")}>
          Purchasing power
          <small>Adjusted for each country’s price level. Not take-home pay, not your rent.</small>
        </button>
      </div>
      {story && (
        <p className={u.story} aria-live="polite">
          Converted, the highest figure is <strong>{times(story.fx)}</strong> the lowest. At purchasing power, <strong>{times(story.ppp)}</strong>.{" "}
          {story.home && story.home.fx !== story.home.ppp
            ? `${homeName} moves from ${ORDINAL[story.home.fx]} to ${ORDINAL[story.home.ppp]}. `
            : story.largest && Math.abs(story.largest.factor - 1) >= 0.05
              ? `${marketInfo(story.largest.market).name} moves most: ${pct(Math.abs(1 - story.largest.factor))} ${story.largest.factor < 1 ? "lower" : "higher"} at purchasing power, in ${currency}. `
              : ""}
        </p>
      )}
      <div ref={ref} className={u.spectrum} style={{ "--lanes": Math.max(1, ...tags.map((t) => t.row + 1)) } as CSSProperties} aria-hidden="true">
        {tags.map((t) => {
          const r = rows.find((x) => x.market === t.id)!;
          return (
            <span key={t.id} className={u.country} data-home={t.id === market || undefined} style={{ left: at(r.value) + "%", "--row": t.row } as CSSProperties}>
              {t.id}
            </span>
          );
        })}
        {amount !== null && (
          <span className={u.spectrumYou} style={{ left: at(amount) + "%", transform: `translateX(-${at(amount)}%)` }}>
            {hypothetical ? "what if" : "you"}
          </span>
        )}
        <span className={u.spectrumAxis}>
          {rows.map((r) => (
            <i key={r.market} data-home={r.market === market || undefined} style={{ left: at(r.value) + "%" }} />
          ))}
          {amount !== null && <b style={{ left: at(amount) + "%" }} />}
        </span>
        <span className={u.spectrumEnds}>
          <span>{short(0, currency)}</span>
          <span>
            {short(max, currency)} a {per}
          </span>
        </span>
      </div>
      <ol className={u.atlas}>
        {rows.map((r, i) => {
          const w = r.world!;
          const other = (lens === "fx" ? ppp : fx).find((x) => x.market === r.market);
          const diff = amount === null ? null : delta(amount, r.value);
          const expanded = open === r.market;
          const selected = target?.located.record === r.located.record;
          const { record, located } = r;
          const local = convertPer(w.local, "year", per);
          const raw = central(located.record.values)!;
          const notes = [
            record.industry && r.market !== market && "one industry",
            record.match !== "exact" && `${record.match} group`,
            record.flags.length > 0 && "caution",
          ].filter(Boolean);
          return (
            <li key={r.market} data-home={r.market === market || undefined} data-open={expanded || undefined}>
              <button
                className={u.place}
                aria-expanded={expanded}
                aria-pressed={selected}
                onClick={() => {
                  setOpen(expanded ? null : r.market);
                  choose(r);
                }}
              >
                <span className={u.rank}>{i + 1}</span>
                <span className={u.code}>{r.market}</span>
                <span className={u.placeName}>
                  {r.name}
                  {notes.length > 0 && <small>{notes.join(" · ")}</small>}
                </span>
                <span className={u.rowValue}>
                  {cash(r.value, currency)}
                  {diff !== null && <small data-tone={Math.sign(diff)}>{diff === 0 ? "matches you" : `${cash(Math.abs(diff), currency)} ${diff < 0 ? "above" : "below"} you`}</small>}
                </span>
                <span className={u.caret} aria-hidden="true">
                  {expanded ? "−" : "+"}
                </span>
              </button>
              {expanded && (
                <dl className={u.dossier}>
                  <div>
                    <dt>Published</dt>
                    <dd>
                      {money(raw.value, w.currency)} {located.record.per === "hour" ? "an hour" : `a ${located.record.per}`}
                      {located.record.per !== per && <> (≈ {cash(local, w.currency)} a {per})</>} · {scopeOf(record, r.measure)} · {periodOf(r)}
                    </dd>
                  </div>
                  {r.market !== market && (
                    <div>
                      <dt>In {currency}</dt>
                      <dd>
                        {cash(lens === "fx" ? r.value : (other?.value ?? 0), currency)} converted · {cash(lens === "ppp" ? r.value : (other?.value ?? 0), currency)} at
                        purchasing power · {w.rateYear} World Bank rates
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Occupation</dt>
                    <dd>
                      {record.code.code} {record.code.title} · {record.match} match{record.matchNote && <> · {record.matchNote}</>}
                    </dd>
                  </div>
                  <div>
                    <dt>Counts</dt>
                    <dd>
                      {located.definition.says} {record.industry && `Only ${record.industry.name}.`}
                    </dd>
                  </div>
                  {(record.flags.length > 0 || w.extra) && (
                    <div>
                      <dt>Careful</dt>
                      <dd>
                        {record.flags.join(" ")} {w.extra && `A separate yearly bonus of ${money(w.extra.local, w.currency)} isn’t included.`}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Source</dt>
                    <dd>
                      <a href={located.source.url} target="_blank" rel="noopener noreferrer">
                        {located.source.publisher} · {located.source.title}
                      </a>
                    </dd>
                  </div>
                  {diff !== null && diff !== 0 && (
                    <div>
                      <dt>{hypothetical ? "What if" : "You"}</dt>
                      <dd data-tone={Math.sign(diff)}>
                        {pct(Math.abs(diff) / r.value)} {diff > 0 ? "above" : "below"} this {MEASURE_WORD[r.measure]}, {lens === "fx" ? "converted" : "at purchasing power"}.
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </li>
          );
        })}
      </ol>
      <p className={u.small}>Different surveys, years and pay definitions: a comparison of published figures, not of jobs you could get.</p>
    </section>
  );
}

import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { Amount } from "../capitalism/Amount";
import { Word, type WordOption } from "../greet/Word";
import { useMounted } from "../hooks";
import { read, write } from "../lib/storage";
import { SOS_KEY } from "../sos/usePlace";
import { compare, convertPer, elsewhere, evidence, extrasFor, rank, recordsFor, yearOf, yearly, type Lens } from "./compare";
import { MARKETS, marketInfo, type MarketId } from "./data";
import { DATA, RATES, dataFor } from "./data-files";
import { Evidence } from "./Evidence";
import { FinePrint } from "./FinePrint";
import { money, pct, periodName } from "./format";
import { Gap } from "./Gap";
import { occupation as occupationOf } from "./occupations";
import { Picker } from "./Picker";
import { Ranks, type Rank } from "./Ranks";
import { bestOf, realities } from "./realities";
import type { Found } from "./search";
import { OFFERED, DEFAULT, readArgs } from "./args";
import { borrow, CAPITALISM_KEY, cleanStored, EMPTY, guessMarket, readAmount, STORE_KEY, toStore, type Borrowed, type Stored } from "./state";
import { NAME, NOT_ADVICE, NOTHING, NOTHING_ANYWHERE, pick, PRIVACY, PRIVACY_LINE, SECTIONS, TAGLINE, VERDICT, WAITING } from "./words";
import u from "./underpaid.module.css";

/**
 * The Loyalty Tax. An occupation, a market, and (only if the visitor wants
 * the uncomfortable part) a salary, typed into one sentence. Under it the
 * comparison as a drawing, then whatever the data can honestly add: the
 * same job across the country, across industries, across countries. Every
 * figure is a published statistic bundled with the page; the salary never
 * leaves the tab, and is kept on this device only if asked.
 */

const MARKET_OPTIONS: WordOption<MarketId>[] = MARKETS.map((m) => ({ id: m.id, label: m.name, motif: m.sign }));
const PER_WORDS: WordOption<"month" | "year">[] = [
  { id: "month", label: "a month" },
  { id: "year", label: "a year" },
];

type Origin = "typed" | "remembered" | "capitalism";

export default function UnderpaidView({ args }: SkillViewProps) {
  const { block, depth } = useBlock();
  const mounted = useMounted();
  const id = useId();
  const asked = useMemo(() => readArgs(args), [args]);

  const [occupationId, setOccupationId] = useState(asked.occupation?.id ?? DEFAULT);
  const [via, setVia] = useState<Found | null>(asked.via);
  const [market, setMarket] = useState<MarketId>(asked.market ?? "PH");
  const [pers, setPers] = useState<Partial<Record<MarketId, "month" | "year">>>({});
  const [amounts, setAmounts] = useState<Partial<Record<MarketId, string>>>({});
  const [origin, setOrigin] = useState<Origin>("typed");
  const [borrowed, setBorrowed] = useState<Borrowed | null>(null);
  const [remember, setRemember] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [lens, setLens] = useState<Lens>("fx");
  const [logScale, setLogScale] = useState<boolean | null>(null);
  const [status, setStatus] = useState("");

  // what this device already knows: our own preferences, /capitalism's salary, the place /sos was told
  useEffect(() => {
    const stored = read<Stored>(STORE_KEY, EMPTY, cleanStored);
    const today = new Date().toISOString().slice(0, 10);
    const capitalismRaw = read<unknown>(CAPITALISM_KEY, null, (raw) => raw);
    const lent = borrow(capitalismRaw, today);
    let timeZone: string | undefined;
    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      timeZone = undefined;
    }
    const m = asked.market ?? stored.market ?? guessMarket({ capitalism: capitalismRaw !== null, sos: read(SOS_KEY, false, (raw) => raw !== null), timeZone });
    setMarket(m);
    if (!asked.occupation && stored.occupation && occupationOf(stored.occupation)) setOccupationId(stored.occupation);
    if (stored.per && stored.market) setPers({ [stored.market]: stored.per });
    setBorrowed(lent);
    if (stored.remember && stored.amount && stored.market) {
      setAmounts({ [stored.market]: stored.amount });
      setRemember(true);
      setOrigin("remembered");
    } else if (lent?.kind === "gross") {
      setAmounts({ PH: money(lent.amount, "PHP", { round: 1 }).slice(1) });
      setPers((p) => ({ ...p, PH: "month" }));
      setOrigin("capitalism");
    }
    setLoaded(true);
  }, [asked]);

  const info = marketInfo(market);
  const per = pers[market] ?? info.says;
  const amountText = amounts[market] ?? "";
  const parsed = readAmount(amountText);
  const salary = parsed.kind === "ok" && parsed.value > 0 ? parsed.value : null;
  const occupation = occupationOf(occupationId) ?? occupationOf(DEFAULT)!;

  // preferences are kept as they change; the salary only when asked
  useEffect(() => {
    if (!loaded) return;
    const ok = write(STORE_KEY, toStore({ occupation: occupationId, market, per: pers[market] ?? null, amount: remember && origin !== "capitalism" ? amountText : "", remember }));
    if (!ok) setStatus("Storage unavailable: nothing is being kept.");
  }, [loaded, occupationId, market, pers, amountText, remember, origin]);

  const setAmount = useCallback(
    (v: string) => {
      setAmounts((a) => ({ ...a, [market]: v }));
      setOrigin("typed");
      setStatus("");
    },
    [market],
  );

  const data = dataFor(market);
  const found = useMemo(() => recordsFor(data, occupationId), [data, occupationId]);
  const national = found.national;
  const today = mounted ? new Date().toISOString().slice(0, 10) : (national?.source.retrieved ?? "2026-12-15");
  const comparison = useMemo(() => (national && salary !== null ? compare(salary, per, national.record) : null), [national, salary, per]);
  const quality = useMemo(() => (national ? evidence(national, today) : null), [national, today]);

  const regions = useMemo(() => rank(found.regions, per, (x) => x.record.area.name), [found.regions, per]);
  const industries = useMemo(() => rank(found.industries, per, (x) => x.record.industry!.name), [found.industries, per]);
  const world = useMemo(() => elsewhere(DATA, occupationId, info.currency, RATES, lens), [occupationId, info.currency, lens]);
  const worldPpp = useMemo(() => (lens === "ppp" ? world : elsewhere(DATA, occupationId, info.currency, RATES, "ppp")), [lens, world, occupationId, info.currency]);
  const salaryYear = salary !== null ? yearly(salary, per) : null;

  const observations = useMemo(
    () =>
      bestOf(
        realities({
          occupation: occupation.name,
          market,
          currency: info.currency,
          national: national?.record ?? null,
          comparison,
          regions,
          industries,
          world: worldPpp,
          salaryYear,
        }),
        depth >= 2 ? 2 : 1,
      ),
    [occupation.name, market, info.currency, national, comparison, regions, industries, worldPpp, salaryYear, depth],
  );

  const elsewhereMarkets = world.filter((w) => w.market !== market).map((w) => marketInfo(w.market).inName);
  const has = useCallback((o: string) => {
    const r = recordsFor(data, o);
    return Boolean(r.national || r.industries.length);
  }, [data]);
  /** Published only within industries, none of which is the job's own: no single benchmark, only the industries. */
  const byIndustryOnly = !national && industries.length > 0;

  const benchmark = national ? (national.record.values.median !== undefined ? "median" : "mean") : null;
  const perWord = per === "month" ? "a month" : "a year";
  const values = useMemo(() => {
    if (!national) return {};
    return Object.fromEntries(Object.entries(national.record.values).map(([k, v]) => [k, convertPer(v, national.record.per, per)]));
  }, [national, per]);
  const benchmarkValue = benchmark ? values[benchmark]! : null;
  const weak = quality?.weak ?? true;

  // the world in the home currency, a year each, and whether it needs a log scale
  const ratio = world.length > 1 ? Math.max(...world.map((w) => w.home)) / Math.min(...world.map((w) => w.home)) : 1;
  const log = logScale ?? ratio > 8;

  const verdict = comparison ? VERDICT[comparison.standing][weak ? "weak" : "strong"] : null;
  const label = comparison
    ? `Your ${perWord.slice(2)}ly salary of ${money(comparison.salary, info.currency)} against the ${measureWord(comparison.measure)} of ${money(comparison.benchmark, info.currency)} ${perWord} for ${occupation.name.toLowerCase()} in ${info.inName}.`
    : benchmarkValue !== null
      ? `Published ${benchmark} pay for ${occupation.name.toLowerCase()} in ${info.inName}: ${money(benchmarkValue, info.currency)} ${perWord}.`
      : "";

  const marketRows: Rank[] = regions.map((r) => ({
    key: r.located.record.area.code,
    name: r.name,
    value: r.value,
    mark: r.located.record.flags[0],
  }));
  if (national && regions.length && benchmarkValue !== null) marketRows.push({ key: "national", name: `All of ${info.inName}`, value: benchmarkValue, reference: true });
  marketRows.sort((a, b) => b.value - a.value);

  const industryRows: Rank[] = industries.map((r) => ({
    key: r.located.record.industry!.code,
    name: r.name,
    value: r.value,
    mark: r.located.record.flags[0],
    // where one industry stands in for the nation, it is the reference row
    reference: r.located.record.benchmark,
    sub: r.located.record.code.title && r.located.record.code.title !== national?.record.code.title ? r.located.record.code.title : undefined,
  }));
  if (national && !national.record.industry && industries.length && benchmarkValue !== null) industryRows.push({ key: "all", name: "All industries", value: benchmarkValue, reference: true });
  industryRows.sort((a, b) => b.value - a.value);

  const worldRows: Rank[] = world.map((w) => {
    const m = marketInfo(w.market);
    const own = w.currency !== info.currency;
    return {
      key: w.market,
      name: m.name,
      value: w.home,
      reference: w.market === market,
      extra: w.extra?.home,
      sub: (
        <>
          {own && <>{money(w.local, w.currency)} · </>}
          {w.measure === "median" ? "median" : "average"} · {periodName(w.located.source.period)}
          {w.located.record.match !== "exact" && <> · broader category</>}
          {w.located.record.industry && <> · one industry</>}
        </>
      ),
    };
  });

  const usedSources = useMemo(() => {
    const ids = new Set<string>();
    const list = [];
    for (const x of [national, ...found.regions, ...found.industries, ...world.map((w) => w.located), ...extrasFor(data, occupationId)]) {
      if (!x || ids.has(x.source.id)) continue;
      ids.add(x.source.id);
      list.push({ source: x.source, market: DATA.find((d) => d.sources.includes(x.source))!.market });
    }
    return list;
  }, [national, found.regions, found.industries, world, data, occupationId]);

  const forget = () => {
    write(STORE_KEY, undefined);
    setRemember(false);
    setAmounts({});
    setOrigin("typed");
    setStatus("Forgotten. Nothing about your pay is kept here.");
  };

  const yearNote = comparison && per === "month" && market === "PH" ? " With the 13th month on both sides, a year is thirteen of those." : "";
  const rateYearOf = (w: (typeof world)[number]) => w.rateYear !== yearOf(w.located.source.period);

  let headline: ReactNode = null;
  if (comparison && benchmarkValue !== null) {
    const d = comparison.difference;
    headline =
      d > 0 ? (
        <>
          <strong>{money(d, info.currency)}</strong> {perWord} below the {measureWord(comparison.measure)}: {pct(comparison.below)} below it. Reaching it takes a <strong>{pct(comparison.raise)}</strong> raise
          {per === "month" ? <>, or {money(comparison.yearly, info.currency)} a year</> : null}, before tax.{yearNote}
        </>
      ) : d < 0 ? (
        <>
          <strong>{money(-d, info.currency)}</strong> {perWord} above the {measureWord(comparison.measure)}: {pct(comparison.above)} above it{per === "month" ? <>, or {money(-comparison.yearly, info.currency)} a year</> : null}.
        </>
      ) : (
        <>Exactly the {measureWord(comparison.measure)}. Statistically unremarkable, which is rarer than it sounds.</>
      );
  }

  const position =
    comparison && (comparison.position.over || comparison.position.under) && (national?.record.values.p25 !== undefined || national?.record.values.p10 !== undefined)
      ? comparison.position.over && comparison.position.under
        ? `Between the published ${name(comparison.position.over)} and ${name(comparison.position.under)}.`
        : comparison.position.under
          ? `Below the lowest published percentile, the ${name(comparison.position.under)}.`
          : `Above the highest published percentile, the ${name(comparison.position.over!)}.`
      : null;

  return (
    <div className={u.underpaid} data-ready={comparison ? true : undefined}>
      <header className={u.masthead}>
        <span className={u.banner}>{NAME}</span>
        <span className={u.tagline}>{TAGLINE}</span>
      </header>

      <section className={u.hero} aria-label="What you do, where, and what you're paid">
        <p className={u.sentence}>
          <span className={u.kicker}>the job</span>
          <Picker list={OFFERED} value={occupation} has={has} onChoose={(o, f) => (setOccupationId(o.id), setVia(f))} autoFocus={block.fresh && !asked.occupation} />
          <span className={u.inWord}>
            in{" "}
            <Word value={market} shown={info.inName} options={MARKET_OPTIONS} label="Market" columns={1} onChoose={(m) => setMarket(m)} />
          </span>
        </p>
        {via && via.occupation.id === occupationId && (
          <p className={u.via}>
            {via.approximate
              ? `No source here publishes “${via.via}” separately, so this is every ${occupation.name.toLowerCase()}, junior to senior.`
              : `Found by “${via.via}”.`}
          </p>
        )}

        <div className={u.pay}>
          <div className={u.earn}>
            <span className={u.kicker} id={`${id}-paid`}>
              paid, gross{salary === null && <span className={u.optional}> · optional</span>}
            </span>
            <Amount
              size="hero"
              value={amountText}
              onChange={setAmount}
              label={`Your ${per === "month" ? "monthly" : "yearly"} gross salary, in ${info.currency}. Optional.`}
              placeholder="—"
              prefix={info.sign}
              step={per === "month" ? (info.currency === "JPY" ? 10_000 : 1_000) : info.currency === "JPY" ? 100_000 : 5_000}
              describedBy={`${id}-amount`}
            />
            <p className={u.terms} id={`${id}-amount`}>
              <span className={u.modeSwitch} role="radiogroup" aria-label="How often">
                {PER_WORDS.map((o) => (
                  <button key={o.id} type="button" role="radio" aria-checked={per === o.id} className={u.switchWord} onClick={() => setPers((p) => ({ ...p, [market]: o.id }))}>
                    {o.label}
                  </button>
                ))}
              </span>
              <span className={u.dim}> · before tax and deductions{market === "PH" ? ", basic" : ""}</span>
              {parsed.kind === "invalid" && <span className={u.error}> {parsed.reason}</span>}
            </p>
            {origin === "capitalism" && market === "PH" && (
              <p className={u.borrowed}>
                From <Cmd to="/capitalism">/capitalism</Cmd>, where you asked for it to be remembered: your gross monthly basic. Edit it here; /capitalism keeps its own copy.
              </p>
            )}
            {borrowed?.kind === "net" && market === "PH" && !salary && (
              <p className={u.borrowed}>
                <Cmd to="/capitalism">/capitalism</Cmd> remembers a take-home of {money(borrowed.amount, "PHP")}, and benchmarks are gross.{" "}
                {borrowed.gross !== null && (
                  <button
                    type="button"
                    className={u.inlineLink}
                    onClick={() => {
                      setAmounts((a) => ({ ...a, PH: money(borrowed.gross!, "PHP", { round: 1 }).slice(1) }));
                      setPers((p) => ({ ...p, PH: "month" }));
                      setOrigin("typed");
                    }}
                  >
                    Use about {money(borrowed.gross, "PHP")}, its estimate of the gross
                  </button>
                )}
              </p>
            )}
          </div>

          <div className={u.market} aria-live="polite">
            {benchmarkValue !== null && national ? (
              <>
                <span className={u.kicker}>the market says</span>
                <span className={u.figure}>{money(benchmarkValue, info.currency)}</span>
                <span className={u.figureSays}>
                  {benchmark === "median" ? "median" : "average"} {perWord} · {periodName(national.source.period)}
                </span>
              </>
            ) : (
              <span className={u.waiting}>{byIndustryOnly ? "No single figure. Only industries, below." : elsewhereMarkets.length ? NOTHING : NOTHING_ANYWHERE}</span>
            )}
          </div>
        </div>
      </section>

      {national && benchmark && benchmarkValue !== null ? (
        <>
          <Gap values={values} benchmark={benchmark} salary={salary} currency={info.currency} per={perWord} label={label} />
          <div className={u.reading} aria-live="polite">
            {comparison ? (
              <>
                <p className={u.verdict}>{verdict}</p>
                <p className={u.say}>
                  {headline} {position}
                </p>
              </>
            ) : (
              <p className={u.say}>{pick(WAITING, block.seed)}</p>
            )}
            <Evidence located={national} today={today} quality={quality!} salary={salary !== null} market={market} />
          </div>
        </>
      ) : (
        <div className={u.reading}>
          <p className={u.say}>
            {byIndustryOnly
              ? `${data!.sources[0].publisher} publishes ${occupation.name.toLowerCase()} pay only within ${industries.length === 1 ? "one industry" : `${industries.length} industries`}, and none of them is the job's own, so there is no single figure to hold your salary against. Here is each one instead.`
              : elsewhereMarkets.length
              ? `No source used here publishes ${occupation.name.toLowerCase()} pay for ${info.inName}. It does for ${list(elsewhereMarkets)}, below.`
              : `No source used here publishes pay for ${occupation.name.toLowerCase()} anywhere.`}
          </p>
          {elsewhereMarkets.length > 0 && !byIndustryOnly && (
            <p className={u.small}>
              Try{" "}
              {world
                .filter((w) => w.market !== market)
                .slice(0, 3)
                .map((w, i) => (
                  <span key={w.market}>
                    {i > 0 && ", "}
                    <button type="button" className={u.inlineLink} onClick={() => setMarket(w.market)}>
                      {marketInfo(w.market).name}
                    </button>
                  </span>
                ))}
              .
            </p>
          )}
        </div>
      )}

      {observations.length > 0 && (
        <ul className={u.realities} aria-label="Unsolicited observations">
          {observations.map((r) => (
            <li key={r.id}>{r.text}</li>
          ))}
        </ul>
      )}

      {marketRows.length > 1 && (
        <section className={u.section} aria-labelledby={`${id}-regions`}>
          <h2 className={u.sectionTitle} id={`${id}-regions`}>
            {SECTIONS.regions.title}
          </h2>
          <p className={u.aside}>{SECTIONS.regions.aside}</p>
          <Ranks rows={marketRows} currency={info.currency} salary={salary} label={`${occupation.name} pay by region in ${info.name}, ${perWord}`} />
          <p className={u.small}>
            {benchmark === "median" ? "Medians" : "Averages"} {perWord}, as published by {national!.source.publisher} for the regions it covers; places it doesn't publish aren't missing pay, only figures.
          </p>
        </section>
      )}

      {(industryRows.length > 2 || (byIndustryOnly && industryRows.length > 0)) && (
        <section className={u.section} aria-labelledby={`${id}-industries`}>
          <h2 className={u.sectionTitle} id={`${id}-industries`}>
            {SECTIONS.industries.title}
          </h2>
          <p className={u.aside}>{SECTIONS.industries.aside}</p>
          <Ranks rows={industryRows} currency={info.currency} salary={salary} label={`${occupation.name} pay by industry in ${info.name}, ${perWord}`} />
          <p className={u.small}>
            {industries[0]?.measure === "median" ? "Medians" : "Averages"} {perWord}, by the industry of the employer, as published. Industries where the job isn&rsquo;t published are left out.
            {national?.record.industry && <> The highlighted industry is the one this page compares with: the published figure whose activity is this job&rsquo;s own.</>}
          </p>
        </section>
      )}

      {world.length > 1 && (
        <section className={u.section} aria-labelledby={`${id}-world`}>
          <h2 className={u.sectionTitle} id={`${id}-world`}>
            {SECTIONS.world.title}
          </h2>
          <p className={u.aside}>{SECTIONS.world.aside}</p>
          <div className={u.worldControls}>
            <span className={u.modeSwitch} role="radiogroup" aria-label="How to compare currencies">
              {(
                [
                  ["fx", "at exchange rates"],
                  ["ppp", "at purchasing power"],
                ] as const
              ).map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={lens === v} className={u.switchWord} onClick={() => setLens(v)}>
                  {l}
                </button>
              ))}
            </span>
            {ratio > 3 && (
              <button type="button" className={u.inlineLink} onClick={() => setLogScale(!log)} aria-pressed={log}>
                {log ? "logarithmic scale · switch to linear" : "linear scale · switch to logarithmic"}
              </button>
            )}
          </div>
          <Ranks rows={worldRows} currency={info.currency} salary={salaryYear} log={log} label={`${occupation.name} pay by country, a year, in ${info.currency}, ${lens === "fx" ? "at exchange rates" : "at purchasing power parity"}`} />
          <p className={u.small}>
            A year of each market&rsquo;s published {lens === "fx" ? "pay, converted at that year’s average exchange rate" : "pay, converted at that year’s purchasing power parity for household consumption"}, in{" "}
            {info.currency}
            {log && "; on a logarithmic scale, each equal distance is an equal ratio"}.{" "}
            {lens === "ppp"
              ? "PPP compares what money buys across a whole country's consumption; it isn't anyone's cost of living, rent or take-home."
              : "Exchange rates move; these are the source year's averages, not today's."}{" "}
            {world.some((w) => w.extra) && "The hollow part is a published annual bonus, on top of the monthly figure. "}
            {world.some((w) => w.market === "PH") && "Philippine figures are twelve months; the 13th-month pay comes on top. "}
            {world.some(rateYearOf) && "Where a source is newer than the rates, the latest year of rates is used. "}
            Pay definitions differ between countries (what's counted, who's surveyed); see the fine print. None of this is an offer.
          </p>
        </section>
      )}

      <FinePrint sources={usedSources} rates={RATES} lens={lens} title={SECTIONS.method.title} occupation={occupation.name} records={[national, ...world.map((w) => w.located)].filter((x) => x !== null)} />

      <footer className={u.foot}>
        <p className={u.privacy}>
          <strong>{PRIVACY}</strong> <span className={u.dim}>{PRIVACY_LINE}</span>
        </p>
        <p className={u.keep}>
          <button
            type="button"
            className={u.check}
            role="checkbox"
            aria-checked={remember}
            disabled={!salary && !remember}
            onClick={() => {
              setRemember(!remember);
              if (origin === "capitalism") setOrigin("typed");
              setStatus(remember ? "Not kept. It stays only while this page is open." : "Kept in this browser until you forget it.");
            }}
          >
            <span aria-hidden="true">[{remember ? "x" : " "}]</span> Remember my salary on this device
          </button>
          {(remember || salary !== null) && (
            <button type="button" className={u.inlineLink} onClick={forget}>
              forget it
            </button>
          )}
          <Cmd to="/privacy">what this site keeps</Cmd>
          <span className={u.dim} role="status">
            {status}
          </span>
        </p>
        <p className={u.fine}>
          {NOT_ADVICE} What survives tax: <Cmd to="/capitalism">/capitalism</Cmd>.
        </p>
      </footer>
    </div>
  );
}

/** How a measure is said in a sentence: "the median", "the average" (never "the mean"). */
function measureWord(m: "median" | "mean"): string {
  return m === "mean" ? "average" : "median";
}

function name(m: string): string {
  return { p10: "10th percentile", p25: "25th percentile", median: "median", p75: "75th percentile", p90: "90th percentile", mean: "average" }[m] ?? m;
}

function list(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}


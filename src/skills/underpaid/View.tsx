import { useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { Cmd } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { Amount } from "../capitalism/Amount";
import { payrollDate } from "../capitalism/state";
import { useMounted } from "../hooks";
import { DEFAULT, OFFERED, readArgs } from "./args";
import { ageOf, compare, elsewhere, OLD_YEARS, recordsFor, yearly, type Lens } from "./compare";
import { marketInfo, type SalaryRecord } from "./data";
import { DATA, RATES, dataFor } from "./data-files";
import { ago, cash, numerals, pct, periodName, trio } from "./format";
import { industryName, international, local, simulate, type Reference, type Scenario } from "./instrument";
import { Market } from "./Market";
import { occupation } from "./occupations";
import { Country, Job } from "./Picker";
import { Ranks } from "./Ranks";
import { realities } from "./realities";
import { Receipts } from "./Receipts";
import { Ruler } from "./Ruler";
import { readAmount } from "./state";
import { usePay } from "./usePay";
import { direction, moment, remark } from "./verdict";
import { WhatIf } from "./WhatIf";
import { World } from "./World";
import { agency, basis, benchmarkName, lensPhrase, MEASURE_WORD, NOTHING, related, scopeOf, sections, type Section } from "./words";
import u from "./underpaid.module.css";

/** One line on what the benchmark is, and the one or two things that limit it. */
function Quality({ target, home, lens, today, approximate, onIndustry }: { target: Reference; home: boolean; lens: Lens; today: string; approximate: boolean; onIndustry?: () => void }) {
  const { market, record: r, located, world, measure } = target;
  const period = located.source.period;
  const years = ageOf(period, today);
  const warn: string[] = [];
  if (r.match !== "exact") warn.push(`${r.match === "broader" ? "Broader" : "Related"} occupation group`);
  if (approximate) warn.push("The closest match, not your exact job");
  if (years > OLD_YEARS) warn.push(`${ago(years)} old`);
  if (r.flags.length) warn.push("The source says: use with caution");
  return (
    <div className={u.quality}>
      <p>
        <strong>{r.code.title}</strong>
        <span>{marketInfo(market).name}</span>
        {r.industry && (
          <span>
            {onIndustry ? (
              <button className={u.action} onClick={onIndustry} title={`${r.industry.name}. Choose your employer’s industry.`}>
                {industryName(r.industry.name)}
              </button>
            ) : (
              industryName(r.industry.name)
            )}
          </span>
        )}
        {r.area.level === "region" && <span>{r.area.name}</span>}
        <span>
          {agency[market]} · {market === "CA" && period === "2025" ? "2024–25" : periodName(period)}
          {years >= 1.5 && years <= OLD_YEARS && ` · ${ago(years)} ago`}
        </span>
      </p>
      <p>
        <span>All experience levels</span>
        <span>{scopeOf(r, measure)[0].toUpperCase() + scopeOf(r, measure).slice(1)}</span>
        <span>{basis[market]}</span>
        {world && !home && <span>{lensPhrase(lens, world.rateYear)}</span>}
      </p>
      {warn.length > 0 && (
        <p className={u.warning}>
          {warn.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </p>
      )}
    </div>
  );
}

/** "Software developer" → "software developers", "IT manager" → "IT managers", "Shop salesperson" → "shop salespeople". */
function plural(name: string): string {
  const lower = /^[A-Z][A-Z]/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
  return lower.endsWith("person") ? `${lower.slice(0, -6)}people` : `${lower}s`;
}

export default function UnderpaidView({ args }: SkillViewProps) {
  const asked = useMemo(() => readArgs(args), [args]);
  const pay = usePay(asked);
  const mounted = useMounted();
  const {
    info,
    per,
    market,
    occupation: job,
    salary: { value: salary, text, error },
  } = pay;
  const { currency } = info;
  const id = useId();
  const views = useRef<HTMLDivElement>(null);
  const [via, setVia] = useState(asked.via);
  const [unmatched, setUnmatched] = useState(asked.unmatched);
  const [section, setSection] = useState<Section>("market");
  const [choice, setChoice] = useState<SalaryRecord | null>(null);
  const [lens, setLens] = useState<Lens>("fx");
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [index, setIndex] = useState(0);
  const data = dataFor(market);
  const found = useMemo(() => recordsFor(data, job), [data, job]);
  const coverage = (id: string) => {
    const r = recordsFor(data, id);
    if (r.national) return { rank: 2, hint: r.national.record.match === "exact" ? "" : `${r.national.record.match} group here` };
    if (r.industries.length) return { rank: 1, hint: "by industry only here" };
    return { rank: 0, hint: "other countries only" };
  };
  const industries = useMemo(() => local(found.industries, market, per), [found, market, per]);
  const regions = useMemo(() => local(found.regions, market, per), [found, market, per]);
  const fxRaw = useMemo(() => elsewhere(DATA, job, currency, RATES, "fx"), [job, currency]);
  const pppRaw = useMemo(() => elsewhere(DATA, job, currency, RATES, "ppp"), [job, currency]);
  const fxRows = useMemo(() => international(fxRaw, per), [fxRaw, per]);
  const pppRows = useMemo(() => international(pppRaw, per), [pppRaw, per]);
  const world = lens === "ppp" ? pppRows : fxRows;
  const home = world.find((r) => r.market === market) ?? null;
  const foreign = world.filter((r) => r.market !== market);
  const available = { market: !!home, industries: industries.length > 0, regions: regions.length > 0, world: foreign.length > 0 };
  const view = available[section] ? section : home ? "market" : industries.length ? "industries" : "world";
  const rows = { market: [], industries, regions, world }[view];
  const selected = [...industries, ...regions, ...world].find((r) => r.located.record === choice);
  const target = selected ?? home;
  const noLocal = !home && !industries.length;
  const suggestions = (related[job] ?? []).filter((s) => coverage(s).rank > 0);
  const today = mounted ? payrollDate(Date.now()) : (target?.located.source.retrieved ?? "2026-01-01");
  const stale = target ? ageOf(target.located.source.period, today) >= 1.5 : false;
  const bid = salary && scenario && target ? simulate(salary, per, market, scenario) : null;
  const offer = bid?.value ?? null;
  const actual = target && salary ? compare(salary, per, target.record) : null;
  const offered = target && offer ? compare(offer, per, target.record) : null;
  const facts = realities({
    comparison: actual,
    located: target?.market === market ? target.located : null,
    industries,
    regions,
    world: pppRaw,
    fx: fxRaw,
    market,
    salaryYear: salary ? yearly(salary, per) : null,
  });
  const name = target ? benchmarkName(target, market) : "";
  const measure = target ? MEASURE_WORD[target.measure] : "average";
  const seed = job + market + (target?.located.record.industry?.code ?? target?.market ?? "");
  const d = direction(actual);
  const m = moment(actual, offered, stale);
  const said = target ? remark(m, seed, target.located.source.period.slice(0, 4)) : null;
  const figures = actual ? trio(actual.salary, actual.benchmark, currency) : null;
  // once the visitor has switched perspectives, each new one comes up in place (never on the first paint)
  const [switched, setSwitched] = useState(false);
  const changeView = (s: Section) => {
    setSection(s);
    setChoice(null);
    setIndex(0);
  };
  const switchJob = (next: string) => {
    pay.setOccupation(next);
    setVia(null);
    setUnmatched(undefined);
    changeView("market");
    setScenario(null);
  };
  const saved = pay.saved;
  const net = market === "PH" && pay.lent?.kind === "net" ? pay.lent : null;
  const tone = actual ? Math.sign(-actual.difference) : 0;
  const foreignTarget = target && target.market !== market;
  const job$ = occupation(job) ?? occupation(DEFAULT)!;
  // a name the survey itself uses ("service crew" in the Philippines) is the occupation, not the closest thing to it
  const closest = !!via?.approximate && !target?.record.code.title.toLowerCase().includes(via.via ?? "—");
  return (
    <div className={u.underpaid} data-underpaid data-ready={!unmatched && !!actual} data-switched={switched || undefined}>
      <header className={u.masthead}>
        <strong>
          The Loyalty Tax<span>.</span>
        </strong>
        <span>Your employer has a number in mind. Do you?</span>
      </header>
      <div className={u.sentence}>
        <Job
          name={unmatched ? "Which job?" : job$.name}
          coverage={coverage}
          choose={(f) => {
            switchJob(f.occupation.id);
            setVia(f);
          }}
        />
        <span>
          in{" "}
          <Country
            market={market}
            choose={(next) => {
              if (next !== market) {
                pay.setMarket(next);
                changeView("market");
                setScenario(null);
              }
            }}
          />
        </span>
      </div>
      {unmatched && (
        <div className={u.notice} role="status">
          <p>
            {unmatched.could.length === 0 ? (
              <>
                No published pay here for <strong>“{unmatched.text}”</strong>. Pick the closest job above: there are {OFFERED.length}, each from a national survey.
              </>
            ) : unmatched.could[0].guess ? (
              <>
                No published pay here for <strong>“{unmatched.text}”</strong>. Did you mean {unmatched.could.length === 1 ? "this?" : "one of these?"}
              </>
            ) : (
              <>
                <strong>“{unmatched.text.replace(/^./, (c) => c.toUpperCase())}”</strong> could be a few jobs here. Which one?
              </>
            )}
          </p>
          {unmatched.could.length > 0 && (
            <p className={u.could}>
              {unmatched.could.map((f) => (
                <button
                  key={f.occupation.id}
                  className={u.action}
                  onClick={() => {
                    switchJob(f.occupation.id);
                    setVia(f.guess ? null : f);
                  }}
                >
                  {f.occupation.name}
                </button>
              ))}
            </p>
          )}
        </div>
      )}
      {via && closest && (
        <p className={u.notice}>
          <strong>“{via.via?.replace(/^./, (c) => c.toUpperCase())}”</strong> has no figure of its own here. The closest benchmark is{" "}
          <strong>{target?.record.code.title ?? via.occupation.name}</strong>, all experience levels together. Expect your own pay to differ for reasons the survey can’t
          see.
        </p>
      )}
      {!unmatched && (
        <>
          <section className={u.instrument} aria-label="Your pay against the published figure">
            <div className={u.hero}>
              <div className={u.entry}>
                <div className={u.label}>
                  Your gross pay <span>{salary === null ? "optional · never leaves this device" : "never leaves this device"}</span>
                </div>
                <div className={u.amount} style={{ "--length": Math.max(8, text.length + info.sign.length + 1) } as CSSProperties}>
                  <Amount
                    value={text}
                    onChange={(v) => {
                      pay.edit(v);
                      setScenario(null);
                      setIndex(0);
                    }}
                    parse={(v) => readAmount(v, per, market)}
                    prefix={info.sign}
                    label={`Your gross salary in ${currency} per ${per}`}
                    placeholder="your pay"
                    step={market === "JP" ? 10000 : per === "month" ? 1000 : 5000}
                    describedBy={id}
                  />
                </div>
                <div className={u.switch} role="group" aria-label="Per">
                  {(["month", "year"] as const).map((p) => (
                    <button key={p} disabled={!!error && !!text} aria-pressed={per === p} onClick={() => pay.setPer(p)}>
                      a {p}
                    </button>
                  ))}
                </div>
                <div id={id} className={u.small}>
                  {error && (
                    <span role="alert" className={u.warning}>
                      {error}{" "}
                    </span>
                  )}
                  {pay.salary.converted && <span>Rounded for display. </span>}
                  {pay.entry.origin && <span>{pay.entry.origin} </span>}
                  {net && !text && (
                    <>
                      /capitalism has a take-home pay, not a gross one.{" "}
                      {net.gross !== null && (
                        <button className={u.action} onClick={() => pay.edit(numerals.format(net.gross!), "month", "Estimated basic pay from /capitalism.")}>
                          Use its estimated gross of {cash(net.gross, currency, { digits: 2 })}/mo
                        </button>
                      )}
                    </>
                  )}
                </div>
                <div className={u.keep}>
                  {saved.remember && pay.unchanged ? (
                    <>
                      <span>Remembered on this device.</span>
                      <button className={u.action} onClick={() => (setScenario(null), pay.forget())}>
                        Forget it
                      </button>
                    </>
                  ) : (
                    <>
                      {salary !== null && (
                        <button className={u.action} onClick={pay.save}>
                          {saved.remember ? "Remember this one instead" : "Remember on this device"}
                        </button>
                      )}
                      {saved.remember && (
                        <button className={u.action} onClick={() => (setScenario(null), pay.forget())}>
                          Forget the remembered {marketInfo(saved.market!).currency} salary
                        </button>
                      )}
                    </>
                  )}
                  <Cmd to="/privacy">Privacy</Cmd>
                  <span role="status">{pay.status}</span>
                </div>
              </div>
              {target ? (
                <div className={u.result} aria-live="polite" data-tone={tone} data-verdict={d}>
                  {!actual || !figures ? (
                    <>
                      <p className={u.figure}>{cash(target.value, currency)}</p>
                      <p className={u.meaning}>
                        a {per}: {name} for “{job$.name}”{foreignTarget && target.world ? `, ${lensPhrase(lens, target.world.rateYear)}` : ""}.
                      </p>
                      <p className={u.small}>Type your pay to see where you stand. Nothing is sent anywhere.</p>
                    </>
                  ) : d === "exact" || d === "near" ? (
                    <>
                      <p className={u.figure}>{d === "exact" ? "Exactly" : "Right around"}</p>
                      <p className={u.meaning}>
                        {name}
                        {foreignTarget && target.world ? `, ${lensPhrase(lens, target.world.rateYear)}` : ""}.
                      </p>
                      <p className={u.figures}>
                        <span>
                          You <b>{figures.salary}</b>
                        </span>
                        <span>
                          {measure[0].toUpperCase() + measure.slice(1)} <b>{figures.benchmark}</b>
                        </span>
                        {d === "near" && (
                          <span>
                            {figures.difference} {actual.difference > 0 ? "below" : "above"} ({pct(actual.below || actual.above)})
                          </span>
                        )}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className={u.figure} style={{ "--length": figures.difference.length } as CSSProperties}>
                        {figures.difference}
                      </p>
                      <p className={u.meaning}>
                        a {per} {d === "below" ? "below" : "above"} {name}
                        {foreignTarget && target.world ? `, ${lensPhrase(lens, target.world.rateYear)}` : ""}.
                      </p>
                      <p className={u.figures}>
                        <span>
                          You <b>{figures.salary}</b>
                        </span>
                        <span>
                          {measure[0].toUpperCase() + measure.slice(1)} <b>{figures.benchmark}</b>
                        </span>
                        <span data-tone={tone}>
                          <b>{pct(actual.below || actual.above)}</b> {d}
                        </span>
                        {d === "below" && (
                          <span>
                            A <b>{pct(actual.raise)}</b> raise would match it
                          </span>
                        )}
                      </p>
                    </>
                  )}
                  {said && !offered && actual && <p className={u.remark}>{said}</p>}
                  {said && !actual && <p className={u.remark}>{said}</p>}
                </div>
              ) : (
                <div className={u.missing}>
                  <h2>{noLocal ? `No local benchmark for ${plural(job$.name)}.` : "Which industry is your employer in?"}</h2>
                  <p>
                    {noLocal
                      ? NOTHING
                      : `${agency[market]} publishes this job only industry by industry. Choose yours below and everything here follows.`}
                  </p>
                  {noLocal && foreign.length > 0 && <p>Pick a country below to compare in {currency}.</p>}
                  {noLocal && suggestions.length > 0 && (
                    <p className={u.keep}>
                      <span>Different jobs with local data:</span>
                      {suggestions.map((s) => (
                        <button key={s} className={u.action} onClick={() => switchJob(s)}>
                          {occupation(s)?.name}
                        </button>
                      ))}
                    </p>
                  )}
                </div>
              )}
            </div>
            {target && (
              <>
                <Quality
                  target={target}
                  home={target.market === market}
                  lens={lens}
                  today={today}
                  approximate={closest}
                  onIndustry={
                    industries.length > 1 && target.record.industry && target.market === market
                      ? () => {
                          changeView("industries");
                          views.current?.scrollIntoView({ block: "start", behavior: "smooth" });
                        }
                      : undefined
                  }
                />
                <Ruler
                  key={job + market + per}
                  target={target}
                  name={scopeOf(target.record, target.measure)}
                  salary={salary}
                  offer={offer}
                  currency={currency}
                  per={per}
                  onOffer={(amount) => setScenario(amount === target.value ? { matched: amount, unit: per } : { text: numerals.format(amount), unit: per })}
                  onReset={() => setScenario(null)}
                />
                {salary !== null && (
                  <WhatIf
                    market={market}
                    per={per}
                    salary={salary}
                    bid={bid}
                    scenario={scenario}
                    setScenario={setScenario}
                    offered={offered}
                    actual={actual}
                    benchmark={target.value}
                    name={measure}
                    remark={offered ? said : null}
                  />
                )}
              </>
            )}
          </section>
          <div className={u.views} ref={views}>
            {!noLocal && (
              <div role="group" aria-label="Compare with" className={u.tabs}>
                {(Object.keys(sections) as Section[]).map(
                  (s) =>
                    available[s] && (
                      <button
                        key={s}
                        aria-pressed={s === view}
                        onClick={() => {
                          changeView(s);
                          setSwitched(true);
                        }}
                      >
                        {sections[s]}
                        {s !== "market" && <sup>{{ industries, regions, world }[s].length}</sup>}
                      </button>
                    ),
                )}
              </div>
            )}
            <Receipts target={target} currency={currency} lens={lens} comparison={actual} />
          </div>
          {view === "market" && target ? (
            <Market
              target={target}
              comparison={actual}
              facts={facts}
              index={index}
              next={() => setIndex((i) => i + 1)}
              currency={currency}
              per={per}
              today={today}
              hypothetical={offer !== null}
              seed={seed}
            />
          ) : view === "world" ? (
            <World
              fx={fxRows}
              ppp={pppRows}
              fxRaw={fxRaw}
              pppRaw={pppRaw}
              lens={lens}
              setLens={setLens}
              market={market}
              occupation={job}
              per={per}
              amount={offer ?? salary}
              hypothetical={offer !== null}
              target={target}
              choose={(row) => setChoice(row.located.record)}
            />
          ) : (
            view !== "market" && (
              <Ranks
                key={view}
                rows={rows}
                section={view}
                target={target}
                market={market}
                occupation={job$.name}
                per={per}
                amount={offer ?? salary}
                hypothetical={offer !== null}
                choose={(row) => setChoice(row.located.record)}
              />
            )
          )}
          <footer className={u.footer}>
            <span>Survey figures describe groups of workers. They can’t tell you what your work is worth.</span>
          </footer>
        </>
      )}
    </div>
  );
}

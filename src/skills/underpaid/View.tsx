import { useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { Cmd } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { Amount } from "../capitalism/Amount";
import { payrollDate } from "../capitalism/state";
import { useMounted } from "../hooks";
import { DEFAULT, readArgs } from "./args";
import { compare, elsewhere, evidence, recordsFor, yearly, type Lens } from "./compare";
import { marketInfo, type SalaryRecord } from "./data";
import { DATA, RATES, dataFor } from "./data-files";
import { FinePrint } from "./FinePrint";
import { MEASURE_NAME, money, numerals, pct, periodName } from "./format";
import { Gap } from "./Gap";
import { industryName, international, local, simulate, type Reference, type Scenario } from "./instrument";
import { occupation } from "./occupations";
import { Offer } from "./Offer";
import { Country, Job } from "./Picker";
import { Ranks } from "./Ranks";
import { realities } from "./realities";
import { readAmount } from "./state";
import { usePay } from "./usePay";
import { agency, basis, NOTHING, related, sections, type Section } from "./words";
import u from "./underpaid.module.css";

function Context({ target, home }: { target: Reference; home: boolean }) {
  const { market, record: r, located, world } = target;
  const mounted = useMounted();
  const period = located.source.period;
  const old = evidence(located, mounted ? payrollDate(Date.now()) : located.source.retrieved).facts.some((x) => x.id === "age" && x.old);
  return (
    <div className={u.context}>
      <p>
        <strong>{marketInfo(market).name}</strong>
        {r.industry && <> · {industryName(r.industry.name)}</>}
        {r.area.level === "region" && <> · {r.area.name}</>} · {agency[market]} · {market === "CA" && period === "2025" ? "2024–25" : periodName(period)}
        {world && !home && (
          <>
            {" "}
            · {money(world.local / (r.per === "month" ? 12 : 1), world.currency)}/{r.per} · {world.rateYear} rates
          </>
        )}
      </p>
      <p>
        {basis[market]}
        {r.benchmark && <> Default industry matches the role.</>}
      </p>
      {r.match !== "exact" && (
        <p className={u.warning}>
          {r.match === "broader" ? "Broader occupation" : "Related occupation"} · {r.code.title}
        </p>
      )}
      {old && <p className={u.warning}>This survey is over three years old.</p>}
      {r.flags.map((f) => (
        <p key={f} className={u.warning}>
          {f}
        </p>
      ))}
      {world?.extra && <p>Separate prior-year bonus · {money(world.extra.local, world.currency)} excluded.</p>}
    </div>
  );
}

export default function UnderpaidView({ args }: SkillViewProps) {
  const asked = useMemo(() => readArgs(args), [args]);
  const pay = usePay(asked);
  const {
    info,
    per,
    market,
    occupation: job,
    salary: { value: salary, text, error },
  } = pay;
  const { currency } = info;
  const id = useId();
  const result = useRef<HTMLDivElement>(null);
  const [via, setVia] = useState(asked.via);
  const [unmatched, setUnmatched] = useState(asked.unmatched);
  const [section, setSection] = useState<Section>("market");
  const [choice, setChoice] = useState<SalaryRecord | null>(null);
  const [lens, setLens] = useState<Lens>("fx");
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [index, setIndex] = useState(0);
  const data = dataFor(market);
  const found = useMemo(() => recordsFor(data, job), [data, job]);
  const has = (id: string) => {
    const r = recordsFor(data, id);
    return !!r.national || !!r.industries.length;
  };
  const industries = useMemo(() => local(found.industries, market, per), [found, market, per]);
  const regions = useMemo(() => local(found.regions, market, per), [found, market, per]);
  const ppp = useMemo(() => elsewhere(DATA, job, currency, RATES, "ppp"), [job, currency]);
  const world = useMemo(() => international(lens === "ppp" ? ppp : elsewhere(DATA, job, currency, RATES, "fx"), per), [ppp, lens, job, currency, per]);
  const home = world.find((r) => r.market === market) ?? null;
  const foreign = world.filter((r) => r.market !== market);
  const available = { market: !!home, industries: industries.length > 0, regions: regions.length > 0, world: foreign.length > 0 };
  const view = available[section] ? section : home ? "market" : industries.length ? "industries" : "world";
  const rows = { market: [], industries, regions, world }[view];
  const selected = rows.find((r) => r.located.record === choice);
  const target = selected ?? home;
  const noLocal = !home && !industries.length;
  const suggestions = (related[job] ?? []).filter(has);
  const offer = salary && scenario && target ? simulate(salary, per, market, scenario).value : null;
  const current = offer ?? salary;
  const actual = target && salary ? compare(salary, per, target.record) : null;
  const gap = target && offer ? compare(offer, per, target.record) : actual;
  const amount = target ? money(gap ? Math.abs(gap.difference) : target.value, currency) : "";
  const facts = realities({ market, comparison: actual, regions, industries, world: ppp, salaryYear: salary ? yearly(salary, per) : null });
  const changeView = (s: Section) => {
    setSection(s);
    setChoice(null);
    setIndex(0);
  };
  function inspect(row: Reference) {
    setChoice(row.located.record);
    setIndex(0);
    result.current?.focus({ preventScroll: true });
    if ((result.current?.getBoundingClientRect().top ?? 0) < 0) result.current?.scrollIntoView({ block: "start" });
  }
  const switchJob = (job: string) => {
    pay.setOccupation(job);
    setVia(null);
    setUnmatched(false);
    changeView("market");
    setScenario(null);
  };
  const saved = pay.saved;
  const unchanged = pay.unchanged;
  const net = market === "PH" && pay.lent?.kind === "net" ? pay.lent : null;
  const mode = gap ? Math.sign(-gap.difference) : 0;
  return (
    <div className={u.underpaid} data-ready={!unmatched && !!actual}>
      <header className={u.masthead}>
        <strong>
          The Loyalty Tax<span>.</span>
        </strong>
        <span>Your employer has a number in mind. Do you?</span>
      </header>
      <div className={u.sentence}>
        <Job
          name={occupation(job)?.name ?? occupation(DEFAULT)!.name}
          has={has}
          choose={(f) => {
            switchJob(f.occupation.id);
            setVia(f);
          }}
        />
        <span>
          in{" "}
          <Country
            market={market}
            choose={(m) => {
              if (m !== market) {
                pay.setMarket(m);
                changeView("market");
                setScenario(null);
              }
            }}
          />
        </span>
      </div>
      {unmatched && <p className={u.warning}>No matching occupation found. Select a job above to start comparing.</p>}
      {via?.approximate && (
        <p className={u.warning}>
          No separate figure for “{via.via}”. Comparing the published {via.occupation.name.toLowerCase()} category.
        </p>
      )}
      {!unmatched && (
        <>
          <div className={u.instrument} ref={result} tabIndex={-1}>
            <div className={u.hero}>
              <div className={u.entry}>
                <div className={u.kicker}>Your gross pay {salary === null && "· optional"}</div>
                <div className={u.amount} style={{ "--length": Math.max(9, text.length + info.sign.length + 1) } as CSSProperties}>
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
                    placeholder="enter pay"
                    step={market === "JP" ? 10000 : per === "month" ? 1000 : 5000}
                    describedBy={id}
                  />
                </div>
                <div className={u.switch}>
                  {(["month", "year"] as const).map((p) => (
                    <button key={p} disabled={!!error && !!text} aria-pressed={per === p} onClick={() => pay.setPer(p)}>
                      a {p}
                    </button>
                  ))}
                </div>
                <div id={id} className={u.small}>
                  {error && (
                    <span role="alert" className={u.warning}>
                      {error}
                    </span>
                  )}
                  {pay.salary.converted && <span>Rounded for display. </span>}
                  {pay.entry.origin}
                  {net && !text && (
                    <>
                      {" "}
                      /capitalism has take-home pay.{" "}
                      {net.gross !== null && (
                        <button className={u.action} onClick={() => pay.edit(numerals.format(net.gross!), "month", "Estimated basic pay from /capitalism.")}>
                          Use estimated gross of {money(net.gross, currency)}/mo
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
              {target ? (
                <div className={u.result} aria-live="polite" data-tone={mode}>
                  <div className={u.kicker}>
                    {gap ? (offer !== null ? "Offer" : "Your pay") + " vs. " : "Published "}
                    {target.record.industry ? "industry " : ""}
                    {MEASURE_NAME[target.measure]}
                    {target.market !== market && ` · ${target.name} · ${lens === "fx" ? "converted" : "purchasing power"}`}
                  </div>
                  <div className={u.number} style={{ "--length": Math.max(9, amount.length) } as CSSProperties}>
                    {gap?.difference === 0 ? "Match" : amount}
                  </div>
                  {gap ? (
                    <p>
                      {!mode ? (
                        "Exactly at the published figure"
                      ) : (
                        <>
                          <strong>
                            {pct(gap.below || gap.above)} {mode < 0 ? "below" : "above"}
                          </strong>{" "}
                          ·{" "}
                          {mode < 0 ? (
                            <>
                              {offer !== null ? "further raise" : "raise"} to match{" "}
                              <b>
                                {gap.raise >= 0.001 ? "+" : ""}
                                {pct(gap.raise)}
                              </b>
                            </>
                          ) : (
                            <>per {per} before tax</>
                          )}
                        </>
                      )}
                    </p>
                  ) : (
                    <p>per {per} before tax</p>
                  )}
                </div>
              ) : (
                <div className={u.missing}>
                  <h2>{noLocal ? `No local benchmark for ${occupation(job)?.name.toLowerCase()}.` : "Which industry?"}</h2>
                  <p>{noLocal ? NOTHING : `Only industry figures are available here. Choose one below to compare your pay.`}</p>
                </div>
              )}
            </div>
            {target && (
              <>
                <Gap
                  key={job + market + per + view}
                  target={target}
                  salary={salary}
                  offer={offer}
                  currency={currency}
                  onOffer={(amount) => setScenario({ text: numerals.format(amount), unit: per })}
                />
                {salary !== null && <Offer market={market} salary={salary} scenario={scenario} setScenario={setScenario} per={per} />}
                <Context target={target} home={target.market === market} />
              </>
            )}
            {!target && noLocal && (
              <div className={u.context}>
                <p>
                  No comparable survey here for {info.inName}. {foreign.length > 0 && `Choose a market below to compare in ${currency}.`}
                </p>
                {suggestions.length > 0 && (
                  <div className={u.actions}>
                    Different jobs with local data
                    {suggestions.map((s) => (
                      <button key={s} className={u.action} onClick={() => switchJob(s)}>
                        {occupation(s)?.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className={u.actions}>
            <span>Local only.</span>
            {salary !== null && (
              <button className={u.action} disabled={unchanged} onClick={pay.save}>
                {unchanged ? "Salary saved" : saved.remember ? `Replace saved ${marketInfo(saved.market!).currency} salary` : "Remember my salary"}
              </button>
            )}
            {(saved.remember || text) && (
              <button
                className={u.action}
                onClick={() => {
                  setScenario(null);
                  pay.forget();
                }}
              >
                Forget pay
              </button>
            )}
            <Cmd to="/privacy">Privacy</Cmd>
            <span role="status">{pay.status}</span>
          </div>
          <div className={u.controls}>
            {!noLocal && (
              <div role="group" aria-label="Compare with" className={u.views}>
                {(Object.keys(sections) as Section[]).map(
                  (s) =>
                    available[s] && (
                      <button key={s} aria-pressed={s === view} onClick={() => changeView(s)}>
                        {sections[s]}
                        {s !== "market" && <sup>{{ industries, regions, world }[s].length}</sup>}
                      </button>
                    ),
                )}
              </div>
            )}
            <FinePrint target={target} currency={currency} lens={lens} />
          </div>
          {view !== "market" ? (
            <Ranks
              rows={rows}
              section={view}
              target={target}
              market={market}
              per={per}
              amount={current}
              hypothetical={offer !== null}
              lens={lens}
              setLens={setLens}
              choose={inspect}
            />
          ) : (
            facts.length > 0 && (
              <aside className={u.fact}>
                <div className={u.kicker}>Things HR didn’t mention{offer !== null && " · current pay"}</div>
                <p aria-live="polite">{facts[index % facts.length]}</p>
                {facts.length > 1 && (
                  <button className={u.action} onClick={() => setIndex((i) => i + 1)}>
                    Another uncomfortable fact ↻
                  </button>
                )}
              </aside>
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

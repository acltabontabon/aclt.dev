import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd } from "@/terminal/present";
import { modeOf, type SkillViewProps } from "../catalog";
import { Word, type WordOption } from "../greet/Word";
import { reducedMotion, useMounted } from "../hooks";
import { read, write } from "../lib/storage";
import { Amount, AmountError } from "./Amount";
import { Anatomy, type AnatomyPart } from "./Anatomy";
import { Decay } from "./Decay";
import { defaultPeriod, growth, shortPeriod, since } from "./inflation";
import { realities, relatable, type Context } from "./insights";
import { Meetings } from "./Meetings";
import { Method } from "./Method";
import { count, parseAmount, peso, percent } from "./money";
import { Offer } from "./Offer";
import { grossFor, payslip, ratesOf, workdaysPerYear } from "./pay";
import { DEDUCTIONS, LABELS, partsOf } from "./parts";
import { compare } from "./raise";
import { Realities } from "./Realities";
import { Receipt } from "./Receipt";
import { REVIEWED, rulesOn } from "./rules";
import { amountOf, cleanInputs, daysOf, EMPTY_INPUTS, STORE_KEY, type Inputs } from "./state";
import { Time } from "./Time";
import { REGIONS, region as regionOf } from "./wages";
import { computeYear, reconcile, type TaxInputs, type YearInputs } from "./year";
import { Annual } from "./Annual";
import { EMPTY, LENSES, pickLine, PRIVACY, PRIVACY_LINE, RECEIPT, TAGLINE, ZERO } from "./words";
import c from "./capitalism.module.css";

/**
 * The Cost of Existing. One salary, typed straight into the page, and the
 * month drawn as a cross-section of it: what was taken, what survived. The
 * same number then seen through a few lenses (the receipt, your time, the
 * year, inflation, a price, a raise), each needing at most one more number,
 * and a reality nobody asked for between them.
 *
 * Everything is computed here, in this tab, from bundled and sourced rules
 * (rules.ts) and data (data/). Nothing is sent, logged or put in a URL; the
 * inputs live in this block, and on this device only if asked to.
 */

type Lens = keyof typeof LENSES;
const ORDER: Lens[] = ["receipt", "time", "year", "inflation", "price", "raise", "sources"];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function isoToday(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** A value that follows another after it has stopped changing for a moment: what the realities are worked out from. */
function useSettled<T>(value: T, ms = 450): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

const WEEK: WordOption<string>[] = [5, 6].flatMap((d) => [6, 7, 8, 9, 10, 12].map((h) => ({ id: `${d}x${h}`, label: `${d} days × ${h} h` })));
const REGION_OPTIONS: WordOption<string>[] = REGIONS.map((r) => ({ id: r.id, label: r.name, motif: r.long === r.name ? undefined : r.long }));

/** "₱38,331" and ".60", so the centavos can be set smaller. */
function split(value: number): [string, string] {
  const s = peso(value);
  const dot = s.lastIndexOf(".");
  return [s.slice(0, dot), s.slice(dot)];
}

export default function CapitalismView({ args }: SkillViewProps) {
  const { block, depth } = useBlock();
  const mounted = useMounted();
  const asked = modeOf(args, ORDER).mode;
  const [inputs, setInputs] = useState<Inputs>(EMPTY_INPUTS);
  const [remember, setRemember] = useState(false);
  const [forgotten, setForgotten] = useState(false);
  const [lens, setLens] = useState<Lens>(asked ?? "receipt");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();

  // a remembered salary comes back only if it was asked to be remembered
  useEffect(() => {
    const stored = read<Inputs | null>(STORE_KEY, null, (raw) => cleanInputs(raw) ?? null);
    if (stored) {
      setInputs(stored);
      setRemember(true);
    }
  }, []);
  useEffect(() => {
    if (remember) write(STORE_KEY, inputs);
  }, [remember, inputs]);

  const set = useCallback((patch: Partial<Inputs>) => {
    setForgotten(false);
    setInputs((current) => ({ ...current, ...patch }));
  }, []);

  const forget = () => {
    write(STORE_KEY, undefined);
    setRemember(false);
    setInputs(EMPTY_INPUTS);
    setForgotten(true);
  };

  const today = mounted ? isoToday(Date.now()) : REVIEWED;
  const calendarYear = Number(today.slice(0, 4));
  const rules = useMemo(() => rulesOn(today), [today]);
  const stale = today.slice(0, 4) > REVIEWED.slice(0, 4);
  const parsed = parseAmount(inputs.amount);
  const amount = parsed.kind === "ok" && parsed.value > 0 ? parsed.value : null;
  const gross = inputs.mode === "gross" ? amount : null;
  const week = inputs.week;

  const slip = useMemo(() => (gross !== null ? payslip(gross, rules) : null), [gross, rules]);
  const takeHome = slip ? slip.takeHome : amount;
  const grossGuess = useMemo(() => (inputs.mode === "net" && amount !== null ? grossFor(amount, rules) : null), [inputs.mode, amount, rules]);

  const taxInputs: TaxInputs = useMemo(
    () => ({
      withheld: amountOf(inputs.withheld),
      additional: amountOf(inputs.additional) ?? 0,
      previousTaxable: amountOf(inputs.previousTaxable) ?? 0,
      previousWithheld: amountOf(inputs.previousWithheld) ?? 0,
    }),
    [inputs.withheld, inputs.additional, inputs.previousTaxable, inputs.previousWithheld],
  );
  const yearInputs: YearInputs | null = useMemo(
    () =>
      gross === null
        ? null
        : {
            year: calendarYear,
            basic: gross,
            start: inputs.start || null,
            earlier: inputs.earlier.flatMap((e) => {
              const v = amountOf(e.amount);
              return v === null ? [] : [{ until: e.until, basic: v }];
            }),
            unpaidDays: daysOf(inputs.unpaidDays),
            otherBenefits: amountOf(inputs.otherBenefits) ?? 0,
            months: inputs.months,
            week,
          },
    [gross, calendarYear, inputs.start, inputs.earlier, inputs.unpaidDays, inputs.otherBenefits, inputs.months, week],
  );
  // the 13th month and the receipt's year are this job's own; the reconciliation adds the rest
  const year = useMemo(() => (yearInputs ? computeYear(yearInputs, rules) : null), [yearInputs, rules]);
  const taxYear = useMemo(() => (yearInputs ? computeYear(yearInputs, rules, taxInputs) : null), [yearInputs, rules, taxInputs]);
  const outcome = useMemo(() => (taxYear ? reconcile(taxYear, taxInputs) : null), [taxYear, taxInputs]);
  const proposed = amountOf(inputs.proposed);
  const raise = useMemo(() => (gross !== null && proposed !== null && proposed > 0 ? compare(gross, proposed, rules) : null), [gross, proposed, rules]);
  // the new salary's year: the same year, as if it were the basic all along
  const nextYear = useMemo(() => (yearInputs && proposed !== null && proposed > 0 ? computeYear({ ...yearInputs, basic: proposed, earlier: [] }, rules) : null), [yearInputs, proposed, rules]);
  const price = amountOf(inputs.price);
  const oldAmount = amountOf(inputs.oldAmount);
  const period = inputs.oldPeriod || defaultPeriod();
  const grew = useMemo(() => {
    if (amount === null || oldAmount === null || !(oldAmount > 0)) return null;
    const g = growth(oldAmount, period, amount);
    return g ? { ...g, old: oldAmount, now: amount } : null;
  }, [amount, oldAmount, period]);

  // the realities follow the numbers once they've stopped moving
  const context: Context | null = useMemo(
    () =>
      takeHome === null || takeHome <= 0
        ? null
        : {
            slip,
            takeHome,
            week,
            rules,
            today,
            region: regionOf(inputs.region) ?? null,
            year,
            outcome,
            raise,
            price: price !== null && price > 0 ? { amount: price, recurring: inputs.recurring } : null,
            growth: grew,
            seed: block.seed,
          },
    [slip, takeHome, week, rules, today, inputs.region, year, outcome, raise, price, inputs.recurring, grew, block.seed],
  );
  const settled = useSettled(context);
  const list = useMemo(() => (settled ? realities(settled) : []), [settled]);

  const stamp = `${MONTHS[Number(today.slice(5, 7)) - 1]} ${calendarYear}`;
  const regionName = REGIONS.find((r) => r.id === inputs.region)?.name ?? "NCR";
  const ready = takeHome !== null && takeHome > 0;

  // what each lens would say if opened: the index is also a summary
  const look = amount !== null ? since(amount, period) : null;
  const summary: Record<Lens, ReactNode> = {
    receipt: ready ? `${peso(takeHome, { cents: false })} kept` : "",
    time: ready ? `${peso(ratesOf(takeHome, week).hour, { cents: false })}/h kept` : "",
    year: year ? (year.benefits > 0 ? `${year.pay > 13 || year.otherBenefits > 0 ? "extras" : "13th"}: ${peso(year.netBenefits, { cents: false })}` : `tax: ${peso(year.taxDue, { cents: false })}`) : "needs the gross",
    inflation: look ? `−${percent(1 - look.power, 0)} since ${shortPeriod(period).slice(-4)}` : "",
    price: price !== null && ready ? relatable(((inputs.recurring ? price * 12 : price) / ratesOf(takeHome, week).hour), week.hours).replace(/^about /, "") : "type a price",
    raise: raise ? `${peso(raise.takeHome, { cents: false, sign: true })} a month` : gross === null ? "needs the gross" : "type an offer",
    sources: `read ${REVIEWED.slice(0, 4)}`,
  };

  const onTabKey = (e: KeyboardEvent, index: number) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const last = ORDER.length - 1;
    const to = e.key === "ArrowRight" ? (index + 1) % ORDER.length : e.key === "ArrowLeft" ? (index + last) % ORDER.length : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (to < 0) return;
    e.preventDefault();
    setLens(ORDER[to]);
    tabs.current[to]?.focus();
  };

  const parts: AnatomyPart[] = slip
    ? partsOf(slip).map((p) => ({ ...p, name: LABELS[p.id], look: p.id === "kept" ? "kept" : "taken" }))
    : ready && grossGuess !== null
      ? [
          { id: "unknown", name: "deductions, if only the usual four", look: "ghost", value: Math.max(0, grossGuess - takeHome!) },
          { id: "kept", name: LABELS.kept, look: "kept", value: takeHome! },
        ]
      : [{ id: "ghost", name: "", look: "ghost", value: 45_000 }];
  const [whole, cents] = slip ? split(slip.takeHome) : ["", ""];

  const needsGross = (what: string) => (
    <div className={c.lens}>
      <p className={c.say}>
        {what}{" "}
        {grossGuess !== null && (
          <button type="button" className={c.inlineLink} onClick={() => set({ mode: "gross", amount: count(Math.round(grossGuess / 10) * 10) })}>
            try it with about {peso(Math.round(grossGuess / 10) * 10, { cents: false })} as the gross, an estimate
          </button>
        )}
      </p>
    </div>
  );

  let body: ReactNode = null;
  if (ready) {
    if (lens === "receipt") body = <Receipt slip={slip} takeHome={takeHome!} year={year} week={week} rules={rules} stamp={stamp} region={regionName} grossGuess={grossGuess} open={setLens} />;
    else if (lens === "time") body = <Time slip={slip} takeHome={takeHome!} year={year} week={week} dayStart={inputs.dayStart} setDayStart={(m) => set({ dayStart: m })} seed={block.seed} />;
    else if (lens === "year")
      body =
        year && taxYear && outcome ? (
          <Annual year={year} taxYear={taxYear} outcome={outcome} takeHome={takeHome!} week={week} inputs={inputs} set={set} calendarYear={calendarYear} seed={block.seed} />
        ) : (
          needsGross("The 13th month (and any 14th or 15th) is a twelfth of the basic salary earned, and the year's tax is worked out from gross pay; take-home has already lost the evidence.")
        );
    else if (lens === "inflation") body = <Decay amount={amount!} mode={inputs.mode} inputs={inputs} set={set} seed={block.seed} />;
    else if (lens === "price") body = <Meetings takeHome={takeHome!} week={week} inputs={inputs} set={set} />;
    else if (lens === "raise")
      body =
        gross !== null ? (
          <Offer raise={raise} current={gross} inputs={inputs} set={set} week={week} year={year} nextYear={nextYear} />
        ) : (
          needsGross("A raise is compared gross to gross, through the same payslip.")
        );
    else body = <Method rules={rules} stale={stale} />;
  }

  return (
    <div className={c.capitalism} data-ready={ready || undefined}>
      <header className={c.masthead}>
        <span className={c.banner}>The Cost of Existing</span>
        <span className={c.tagline}>{TAGLINE}</span>
      </header>

      <section className={c.hero} aria-label="Your salary">
        <div className={c.earn}>
          <span className={c.kicker} id={`${id}-earn`}>
            {inputs.mode === "gross" ? "you earn" : "you take home"}
          </span>
          <Amount
            size="hero"
            value={inputs.amount}
            onChange={(v) => set({ amount: v })}
            label={inputs.mode === "gross" ? "Monthly basic salary, gross" : "Monthly take-home pay"}
            placeholder="45,000"
            autoFocus={block.fresh}
            describedBy={`${id}-error`}
          />
          <AmountError value={inputs.amount} id={`${id}-error`} />
          <p className={c.terms}>
            a month,{" "}
            <span className={c.modeSwitch} role="radiogroup" aria-label="What the amount is">
              {(
                [
                  ["gross", "gross"],
                  ["net", "take-home"],
                ] as const
              ).map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={inputs.mode === value} className={c.switchWord} onClick={() => set({ mode: value })}>
                  {label}
                </button>
              ))}
            </span>
            <span className={c.termsRest}>
              <span className={c.sep}> · </span>
              <Word
                value={`${week.days}x${week.hours}`}
                shown={`${week.days} days × ${week.hours} h`}
                options={WEEK}
                label="Working week"
                columns={2}
                onChoose={(v) => {
                  const [d, h] = v.split("x").map(Number);
                  set({ week: { days: d === 6 ? 6 : 5, hours: h } });
                }}
              />
              {" · "}
              <Word value={inputs.region} shown={regionName} options={REGION_OPTIONS} label="Region, for its minimum wage" onChoose={(r) => set({ region: r })} columns={2} />
            </span>
          </p>
        </div>

        <div className={c.survived} aria-live="polite">
          {ready && slip ? (
            <>
              <span className={c.kicker}>what survived</span>
              <span className={c.takeHome}>
                {whole}
                {cents !== ".00" && <span className={c.cents}>{cents}</span>}
              </span>
              <span className={c.survivedSays}>
                {percent(Math.max(0, slip.takeHome) / slip.gross)} of it · {peso(ratesOf(takeHome!, week).day, { cents: false })} a working day
              </span>
            </>
          ) : ready ? (
            // with only the take-home typed, the number on the left already is what survived: here, what an hour of it is worth
            <>
              <span className={c.kicker}>an hour of it</span>
              <span className={c.takeHome}>
                {split(ratesOf(takeHome!, week).hour)[0]}
                <span className={c.cents}>{split(ratesOf(takeHome!, week).hour)[1]}</span>
              </span>
              <span className={c.survivedSays}>{peso(ratesOf(takeHome!, week).day, { cents: false })} a working day</span>
            </>
          ) : (
            <span className={c.waiting}>{parsed.kind === "ok" ? ZERO : pickLine(EMPTY, block.seed)}</span>
          )}
        </div>
      </section>

      <Anatomy
        parts={parts}
        total={slip ? <>{peso(slip.gross)} gross</> : ready ? <>{grossGuess !== null ? <>about {peso(Math.round(grossGuess / 10) * 10, { cents: false })} gross, if that</> : "take-home"}</> : "a salary"}
        focus={ready ? { id: "kept", label: <>take-home {slip ? percent(Math.max(0, slip.takeHome) / slip.gross) : ""}</> } : undefined}
        callout={slip ? DEDUCTIONS.filter((d) => parts.find((p) => p.id === d)!.value > 0) : ready && grossGuess !== null ? ["unknown"] : []}
        label={
          slip
            ? `Of ${peso(slip.gross)} gross: ${DEDUCTIONS.map((d) => `${LABELS[d]} ${peso(parts.find((p) => p.id === d)!.value)}`).join(", ")}; take-home ${peso(slip.takeHome)}.`
            : ready
              ? `Take-home ${peso(takeHome!)}; the deductions aren't known.`
              : "Waiting for a salary."
        }
      />

      {slip && slip.takeHome < 0 && (
        <p className={c.say}>Contributions are worked out on floors (SSS counts at least ₱5,000, PhilHealth ₱10,000), so on this little they take more than the pay itself.</p>
      )}
      {ready && <p className={c.remark}>{pickLine(RECEIPT, block.seed)}</p>}
      {!ready && (
        <p className={c.intro}>
          Type a monthly salary. Tax, SSS, PhilHealth, Pag-IBIG, the 13th month, your hourly worth and what inflation did to it all follow from that one number, with {calendarYear}'s rules.
        </p>
      )}

      {ready && (
        <Realities
          list={list}
          n={depth >= 2 ? 2 : 1}
          see={(lens) => {
            setLens(lens);
            window.requestAnimationFrame(() => document.getElementById(`${id}-panel`)?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" }));
          }}
        />
      )}

      {ready && (
        <section className={c.lenses} aria-label="Ways of looking at it">
          <div className={c.index} role="tablist" aria-label="Ways of looking at it">
            {ORDER.map((key, i) => (
              <button
                key={key}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                id={`${id}-tab-${key}`}
                type="button"
                role="tab"
                aria-selected={lens === key}
                aria-controls={`${id}-panel`}
                tabIndex={lens === key ? 0 : -1}
                className={c.indexItem}
                data-quiet={key === "sources" || undefined}
                onClick={() => setLens(key)}
                onKeyDown={(e) => onTabKey(e, i)}
              >
                <span className={c.indexNumber} aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className={c.indexName}>{LENSES[key].tab}</span>
                <span className={c.indexValue}>{summary[key]}</span>
              </button>
            ))}
          </div>
          <div className={c.panel} role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${lens}`}>
            <h2 className={c.lensTitle}>{LENSES[lens].title}</h2>
            {body}
          </div>
        </section>
      )}

      <footer className={c.foot}>
        <p className={c.privacy}>
          <strong>{PRIVACY}</strong> <span className={c.dim}>{PRIVACY_LINE}</span>
        </p>
        <p className={c.keep}>
          <button
            type="button"
            className={c.check}
            role="checkbox"
            aria-checked={remember}
            onClick={() => {
              if (remember) write(STORE_KEY, undefined);
              setRemember(!remember);
              setForgotten(false);
            }}
          >
            <span aria-hidden="true">[{remember ? "x" : " "}]</span> Remember on this device
          </button>
          {(remember || inputs !== EMPTY_INPUTS) && (
            <button type="button" className={c.inlineLink} onClick={forget}>
              forget all of it
            </button>
          )}
          {ready && (
            <button type="button" className={c.inlineLink} onClick={() => setLens("sources")}>
              how this is worked out
            </button>
          )}
          <Cmd to="/privacy">what this site keeps</Cmd>
          <span className={c.dim} role="status">
            {forgotten ? "Forgotten. Nothing about your pay is kept here." : remember ? "Kept in this browser until you forget it." : ""}
          </span>
        </p>
        <p className={c.fine}>
          Estimates for understanding, not payroll, tax or financial advice. Working time is {workdaysPerYear(week)} days a year of {week.hours} hours. When it lands:{" "}
          <Cmd to="/payday">/payday</Cmd>. When to disappear: <Cmd to="/escape">/escape</Cmd>.
        </p>
      </footer>
    </div>
  );
}

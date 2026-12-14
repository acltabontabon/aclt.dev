import { useCallback, useEffect, useMemo, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd } from "@/terminal/present";
import { useMounted } from "../hooks";
import { read, write } from "../lib/storage";
import { Bonus } from "./Bonus";
import { Decay } from "./Decay";
import { Fold, MoneyField } from "./fields";
import { lookback } from "./inflation";
import { realities, type Context } from "./insights";
import { Meetings } from "./Meetings";
import { Method } from "./Method";
import { parseAmount, peso } from "./money";
import { Offer } from "./Offer";
import { grossFor, payslip } from "./pay";
import { compare } from "./raise";
import { Realities } from "./Realities";
import { Receipt } from "./Receipt";
import { Refund } from "./Refund";
import { REVIEWED, rulesOn } from "./rules";
import { amountOf, cleanInputs, daysOf, EMPTY_INPUTS, STORE_KEY, type Inputs } from "./state";
import { region as regionOf } from "./wages";
import { computeYear, reconcile, type TaxInputs } from "./year";
import { EMPTY, pickLine, PRIVACY, PRIVACY_LINE } from "./words";
import c from "./capitalism.module.css";

/**
 * The Cost of Existing. One salary in, and everything else follows from it:
 * the month as a receipt, the realities nobody asked for, and five deeper
 * looks folded under it (the 13th month, the year's tax, inflation, a price,
 * a new salary), each needing at most one or two more numbers.
 *
 * Everything is computed here, in this tab, from bundled and sourced rules
 * (rules.ts) and data (data/). Nothing is sent, logged or put in a URL; the
 * inputs live in this block, and on this device only if asked to.
 */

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

export default function CapitalismView() {
  const { block, depth } = useBlock();
  const mounted = useMounted();
  const [inputs, setInputs] = useState<Inputs>(EMPTY_INPUTS);
  const [remember, setRemember] = useState(false);
  const [forgotten, setForgotten] = useState(false);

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
  const yearInputs = useMemo(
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
            week: inputs.week,
          },
    [gross, calendarYear, inputs.start, inputs.earlier, inputs.unpaidDays, inputs.otherBenefits, inputs.week],
  );
  // the 13th month and the receipt's year are this job's own; the reconciliation adds the rest
  const year = useMemo(() => (yearInputs ? computeYear(yearInputs, rules) : null), [yearInputs, rules]);
  const taxYear = useMemo(() => (yearInputs ? computeYear(yearInputs, rules, taxInputs) : null), [yearInputs, rules, taxInputs]);
  const outcome = useMemo(() => (taxYear ? reconcile(taxYear, taxInputs) : null), [taxYear, taxInputs]);
  const proposed = amountOf(inputs.proposed);
  const raise = useMemo(() => (gross !== null && proposed !== null && proposed > 0 ? compare(gross, proposed, rules) : null), [gross, proposed, rules]);

  // the realities follow the numbers once they've stopped moving
  const context: Context | null = useMemo(
    () =>
      takeHome === null || takeHome <= 0
        ? null
        : { slip, takeHome, week: inputs.week, rules, today, region: regionOf(inputs.region) ?? null, year, outcome, raise },
    [slip, takeHome, inputs.week, rules, today, inputs.region, year, outcome, raise],
  );
  const settled = useSettled(context);
  const list = useMemo(() => (settled ? realities(settled) : []), [settled]);

  const stamp = `${MONTHS[Number(today.slice(5, 7)) - 1]} ${calendarYear}`;
  const label = inputs.mode === "gross" ? "basic salary" : "take-home";
  const ten = amount !== null ? lookback(amount, 10) : null;

  return (
    <div className={c.capitalism}>
      <header className={c.head}>
        <p className={c.banner}>THE COST OF EXISTING</p>
        <p className={c.subtitle}>Being alive is a recurring expense.</p>
      </header>

      <div className={c.entry}>
        <MoneyField
          size="large"
          label={inputs.mode === "gross" ? "Monthly basic salary, gross" : "Monthly take-home pay"}
          value={inputs.amount}
          onChange={(v) => set({ amount: v })}
          placeholder="45,000"
          autoFocus={block.fresh}
        />
        <p className={c.switch}>
          {inputs.mode === "gross" ? "Before tax and contributions. " : "What reaches the bank. "}
          <button type="button" className={c.textButton} onClick={() => set({ mode: inputs.mode === "gross" ? "net" : "gross" })}>
            {inputs.mode === "gross" ? "I only know my take-home" : "I know my gross basic"}
          </button>
        </p>
      </div>

      {takeHome !== null ? (
        <div className={c.result} key={inputs.mode}>
          <Receipt
            slip={slip}
            takeHome={takeHome}
            year={year}
            week={inputs.week}
            setWeek={(week) => set({ week })}
            region={inputs.region}
            setRegion={(region) => set({ region })}
            seed={block.seed}
            stamp={stamp}
            grossGuess={grossGuess}
          />

          {takeHome > 0 && <Realities list={list} n={depth === 0 ? 1 : 2} />}

          {takeHome > 0 && (
            <div className={c.folds}>
              <Fold
                title="The Annual Corporate Apology"
                plain="13th-month pay"
                summary={year ? `about ${peso(year.net13, { cents: false })}${year.taxOn13 === 0 ? ", tax-free" : " after tax"}` : "needs the gross basic"}
              >
                {year ? (
                  <Bonus year={year} takeHome={takeHome} week={inputs.week} inputs={inputs} set={set} calendarYear={calendarYear} seed={block.seed} />
                ) : (
                  <NeedsGross what="The 13th month is a twelfth of the basic salary earned, which take-home doesn't reveal." set={set} />
                )}
              </Fold>
              <Fold title="Government-Sponsored Subtraction" plain="the year's income tax, refund or not" summary={taxYear ? `${peso(taxYear.taxDue, { cents: false })} due this year` : "needs the gross basic"}>
                {taxYear && outcome ? (
                  <Refund year={taxYear} outcome={outcome} inputs={inputs} set={set} calendarYear={calendarYear} />
                ) : (
                  <NeedsGross what="The year's tax is worked out from gross pay; take-home has already lost the evidence." set={set} />
                )}
              </Fold>
              <Fold title="The Slow Death of Money" plain="inflation" summary={ten ? `${peso(ten.equivalent, { cents: false })} in ${ten.then.slice(0, 4)} money` : undefined}>
                <Decay amount={amount!} label={label} inputs={inputs} set={set} seed={block.seed} />
              </Fold>
              <Fold title="Was It Worth the Meetings?" plain="a price, in working time">
                <Meetings takeHome={takeHome} week={inputs.week} inputs={inputs} set={set} />
              </Fold>
              <Fold title="Suffering, But Better Compensated" plain="a new salary, after tax" summary={gross === null ? "needs the gross basic" : undefined}>
                {gross !== null ? <Offer raise={raise} inputs={inputs} set={set} /> : <NeedsGross what="A raise is compared gross to gross, through the same payslip." set={set} />}
              </Fold>
            </div>
          )}
        </div>
      ) : (
        <p className={c.waiting}>
          {parsed.kind === "ok" ? "Zero. The cheapest way to exist, and not yet available." : pickLine(EMPTY, block.seed)}{" "}
          <span className={c.dim}>Tax, SSS, PhilHealth, Pag-IBIG, the 13th month and inflation follow from that one number, using {calendarYear}'s rules.</span>
        </p>
      )}

      <footer className={c.foot}>
        <p className={c.privacy}>
          <strong>{PRIVACY}</strong> {PRIVACY_LINE} Everything is worked out in this tab; nothing is sent anywhere, and nothing is kept once you leave unless you ask.
        </p>
        <p className={c.keep}>
          <button
            type="button"
            className={c.toggle}
            aria-pressed={remember}
            onClick={() => {
              if (remember) write(STORE_KEY, undefined);
              setRemember(!remember);
            }}
          >
            <span aria-hidden="true">[{remember ? "x" : " "}]</span> Remember on this device
          </button>
          {(remember || inputs !== EMPTY_INPUTS) && (
            <button type="button" className={c.textButton} onClick={forget}>
              forget all of it
            </button>
          )}
          <span className={c.dim} role="status">
            {forgotten ? "Forgotten. Nothing about your pay is kept here." : remember ? "Kept in this browser until you forget it." : ""}
          </span>
        </p>
        <Method rules={rules} stale={stale} />
        <p className={c.fine}>
          Estimates for understanding, not payroll, tax or financial advice; your payslip and your employer's HR have the final word. <Cmd to="/privacy">What this site keeps</Cmd>
        </p>
      </footer>
    </div>
  );
}

function NeedsGross({ what, set }: { what: string; set: (patch: Partial<Inputs>) => void }) {
  return (
    <p className={c.say}>
      {what}{" "}
      <button type="button" className={c.textButton} onClick={() => set({ mode: "gross", amount: "" })}>
        enter the gross basic instead
      </button>
    </p>
  );
}

import { equivalents } from "./afford";
import { shortPeriod } from "./inflation";
import { count, peso, percent } from "./money";
import { LUNCH, DAY } from "./prices";
import type { Raise } from "./raise";
import { Line, MoneyField } from "./fields";
import type { Inputs } from "./state";
import { RAISE, RAISE_CUT } from "./words";
import c from "./capitalism.module.css";

/** Suffering, But Better Compensated: a proposed salary through the same payslip as the current one. */

export function Offer({ raise, inputs, set }: { raise: Raise | null; inputs: Inputs; set: (patch: Partial<Inputs>) => void }) {
  const things = raise && raise.takeHome > 0 ? equivalents(raise.takeHome, [LUNCH, DAY]) : [];
  return (
    <div className={c.panel}>
      <div className={c.fields}>
        <MoneyField label="The new gross basic, a month" value={inputs.proposed} onChange={(v) => set({ proposed: v })} hint="An offer, a promotion, a counter-offer." />
      </div>

      {raise && raise.gross !== 0 && (
        <div role="status">
          <p className={c.say}>
            <span className={c.dim}>{raise.gross > 0 ? RAISE : RAISE_CUT}</span>
          </p>
          <dl className={c.lines}>
            <Line label="Gross" value={`${peso(raise.gross, { sign: true })} (${signed(raise.grossRate)})`} />
            <Line label="Withholding tax" value={peso(-raise.tax, { sign: true })} tone="minus" />
            <Line label="Contributions" value={peso(-raise.contributions, { sign: true })} tone="minus" />
            <Line label="Take-home, a month" value={`${peso(raise.takeHome, { sign: true })} (${signed(raise.takeHomeRate)})`} strong />
            <Line label="Take-home, a year" value={peso(raise.annual, { cents: false, sign: true })} />
          </dl>
          {raise.gross > 0 && (
            <p className={c.say}>
              Of every extra ₱100 of gross, <strong>₱{count(raise.kept * 100, 0)}</strong> reaches you
              {raise.next.marginal > raise.now.marginal ? `; part of it is taxed at ${percent(raise.next.marginal, 0)}, the next bracket up, and only that part` : ""}.
              {things.length > 0 && (
                <>
                  {" "}
                  {peso(raise.takeHome, { cents: false })} more a month is {things.map((t) => `${count(t.count)} ${t.price.things}`).join(", or ")}.
                </>
              )}
            </p>
          )}
          {raise.prices && (
            <p className={c.say}>
              Prices rose {percent(raise.prices.rise)} from {shortPeriod(raise.prices.from)} to {shortPeriod(raise.prices.to)}. Against that, the new take-home is{" "}
              <strong>{signed(raise.prices.real)}</strong> in what it buys{raise.prices.real <= 0 && raise.gross > 0 ? ": a raise on paper, a cut at the market." : "."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function signed(v: number): string {
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${percent(Math.abs(v))}`;
}

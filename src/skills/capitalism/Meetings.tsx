import { useId } from "react";
import { Amount, AmountError } from "./Amount";
import { cost, tierOf } from "./afford";
import { relatable } from "./insights";
import { count, peso, percent } from "./money";
import { workdaysPerYear, type Workweek } from "./pay";
import { amountOf, type Inputs } from "./state";
import { wall, type Wall } from "./workday";
import { AFFORD, SUBSCRIPTION } from "./words";
import { TwoClocks } from "./Margins";
import c from "./capitalism.module.css";

/**
 * Was It Worth the Meetings? A price, in the currency it's really paid in:
 * the working year drawn as a wall of days, a column per week, and the days
 * the price fills. Once or every month. With essential expenses, a second
 * and longer stretch: saving it out of what's left, which is not the same as
 * earning it.
 */

function Days({ w }: { w: Wall }) {
  const S = 10;
  const G = 3;
  const cols = Math.ceil(w.days / w.rows);
  const cells = [];
  for (let i = 0; i < w.days; i++) {
    const col = Math.floor(i / w.rows);
    const row = i % w.rows;
    const x = col * (S + G);
    const y = row * (S + G);
    const fill = Math.max(0, Math.min(1, w.filled - i));
    const further = w.further !== null && i >= Math.floor(w.filled) && i < w.further;
    cells.push(
      <g key={i}>
        {fill <= 0 && !further && <circle className={c.wallEmpty} cx={x + S / 2} cy={y + S / 2} r={1} />}
        {further && fill < 1 && <rect className={c.wallFurther} x={x + 0.75} y={y + 0.75} width={S - 1.5} height={S - 1.5} rx={1} />}
        {fill > 0 && <rect className={c.wallFilled} x={x} y={y + S * (1 - fill)} width={S} height={S * fill} rx={1} />}
      </g>,
    );
  }
  return (
    <svg className={c.wall} viewBox={`-1 -1 ${cols * (S + G) + 1} ${w.rows * (S + G) + 1}`} aria-hidden="true">
      {cells}
    </svg>
  );
}

export function Meetings({ takeHome, week, inputs, set }: { takeHome: number; week: Workweek; inputs: Inputs; set: (patch: Partial<Inputs>) => void }) {
  const id = useId();
  const price = amountOf(inputs.price);
  const essentials = amountOf(inputs.essentials);
  const yearly = price !== null && inputs.recurring ? price * 12 : price;
  const result = yearly !== null ? cost(yearly, takeHome, week, essentials) : null;
  const perYear = workdaysPerYear(week);
  const savingDays = result?.monthsOfLeft != null ? (result.monthsOfLeft * perYear) / 12 : null;
  const w = result ? wall(result.days, week, savingDays) : null;

  return (
    <div className={c.lens}>
      <p className={c.ask}>
        <Amount value={inputs.price} onChange={(v) => set({ price: v })} label="A price" placeholder="a price" size="large" step={100} describedBy={`${id}-price`} />{" "}
        <span className={c.askSwitch} role="radiogroup" aria-label="How often">
          {(
            [
              [false, "once"],
              [true, "every month"],
            ] as const
          ).map(([value, label]) => (
            <button key={label} type="button" role="radio" aria-checked={inputs.recurring === value} className={c.switchWord} onClick={() => set({ recurring: value })}>
              {label}
            </button>
          ))}
        </span>
        <AmountError value={inputs.price} id={`${id}-price`} />
      </p>

      {result && w && price !== null ? (
        <div className={c.stack} role="status">
          <p className={c.lead}>
            {inputs.recurring ? `${peso(price, { cents: false })} a month is ${peso(yearly!, { cents: false })} a year, ` : "That's "}
            <strong className={c.leadFigure}>{relatable(result.hours, week.hours, week.days).replace(/^about /, "")}</strong> of your take-home{inputs.recurring ? " every year" : ""}.
          </p>
          <div className={c.wallBlock}>
            <Days w={w} />
            <p className={c.wallKey}>
              {w.years > 0 && (
                <span>
                  <strong>
                    {w.years} full working year{w.years === 1 ? "" : "s"}
                  </strong>
                  , then this much of another.{" "}
                </span>
              )}
              <span data-part="kept">■ earning it</span>
              {w.further !== null && <span data-part="saving"> □ saving it{w.beyond ? ", and on past this year" : ""}</span>}
              <span className={c.dim}> · one square is a working day; a column, a week</span>
            </p>
          </div>
          <dl className={c.figures}>
            <div>
              <dt>working hours{inputs.recurring ? " a year" : ""}</dt>
              <dd>{count(result.hours, result.hours < 10 ? 1 : 0)}</dd>
            </div>
            <div>
              <dt>working days{inputs.recurring ? " a year" : ""}</dt>
              <dd>{count(result.days, 1)}</dd>
            </div>
            {inputs.recurring ? (
              // the same share of every month and of the year: said once
              <div>
                <dt>of every month's take-home</dt>
                <dd>{percent(result.ofYear)}</dd>
              </div>
            ) : (
              <>
                <div>
                  <dt>of a month's take-home</dt>
                  <dd>{percent(result.ofMonth)}</dd>
                </div>
                <div>
                  <dt>of a year's take-home</dt>
                  <dd>{percent(result.ofYear)}</dd>
                </div>
              </>
            )}
          </dl>
        </div>
      ) : (
        <p className={c.say}>A phone, a trip, a sofa, a streaming plan: type what it costs, and it comes back in working time, at your take-home.</p>
      )}

      <p className={c.sentence}>
        If <Amount value={inputs.essentials} onChange={(v) => set({ essentials: v })} label="Essential expenses a month" placeholder="?" describedBy={`${id}-ess`} /> a month already goes to rent,
        food, bills and debts
        {result && essentials !== null ? (
          result.left !== undefined && result.left > 0 ? (
            <>
              , {peso(result.left, { cents: false })} is left, and saving {inputs.recurring ? "a year of it" : "for it"} out of that takes{" "}
              <strong>
                {count(result.monthsOfLeft ?? 0, 1)} month{(result.monthsOfLeft ?? 0) === 1 ? "" : "s"}
              </strong>
              , if nothing else claims it first.
              {!inputs.recurring && <TwoClocks earn={result.days / (perYear / 12)} save={result.monthsOfLeft ?? 0} workdays={perYear / 12} />}
            </>
          ) : (
            <>, nothing is left over in a normal month to set against it. That's a fact about prices, not about you.</>
          )
        ) : (
          <span className={c.dim}> (optional: it's the difference between earning a thing and being able to keep the money for it)</span>
        )}
        <AmountError value={inputs.essentials} id={`${id}-ess`} />
      </p>

      {result && <p className={c.remark}>{inputs.recurring ? SUBSCRIPTION : AFFORD[tierOf(result)]}</p>}
    </div>
  );
}

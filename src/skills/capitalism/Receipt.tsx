import type { CSSProperties } from "react";
import { Word, type WordOption } from "../greet/Word";
import { useTween } from "../hooks";
import { count, peso, percent } from "./money";
import { ratesOf, workdaysPerYear, type Payslip, type Workweek } from "./pay";
import { REGIONS } from "./wages";
import { pickLine, RECEIPT, TAKE_HOME_ONLY } from "./words";
import type { Year } from "./year";
import { Line } from "./fields";
import c from "./capitalism.module.css";

/**
 * What Survived: the month as a receipt. Take-home is the one number set
 * large; the deductions are lines above it, each with the colour it has in
 * the strip under it, so the strip needs no legend of its own.
 */

const DAY_OPTIONS: WordOption<"5" | "6">[] = [
  { id: "5", label: "five days" },
  { id: "6", label: "six days" },
];
const HOUR_OPTIONS: WordOption<string>[] = ["4", "6", "7", "8", "9", "10", "12"].map((h) => ({ id: h, label: `${h} hours` }));
const REGION_OPTIONS: WordOption<string>[] = REGIONS.map((r) => ({ id: r.id, label: r.name, motif: r.long === r.name ? undefined : r.long }));

export function Receipt({
  slip,
  takeHome,
  year,
  week,
  setWeek,
  region,
  setRegion,
  seed,
  stamp,
  grossGuess,
}: {
  slip: Payslip | null;
  takeHome: number;
  year: Year | null;
  week: Workweek;
  setWeek: (week: Workweek) => void;
  region: string;
  setRegion: (id: string) => void;
  seed: number;
  /** "December 2026": the month the rules are for. */
  stamp: string;
  grossGuess: number | null;
}) {
  const shown = useTween(Math.round(takeHome * 100)) / 100;
  const gross = slip?.gross ?? 0;
  const parts = slip
    ? [
        { part: "kept", value: Math.max(0, slip.takeHome) },
        { part: "tax", value: slip.tax },
        { part: "sss", value: slip.sss.employee },
        { part: "philhealth", value: slip.philhealth },
        { part: "pagibig", value: slip.pagibig },
      ]
    : [];
  const total = parts.reduce((s, p) => s + p.value, 0);
  const net = ratesOf(takeHome, week);
  const grossRates = slip ? ratesOf(gross, week) : null;
  const regionName = REGIONS.find((r) => r.id === region)?.name ?? "NCR";

  return (
    <section className={c.receipt} aria-label="What survived: this month's pay">
      <header className={c.receiptHead}>
        <span className={c.receiptTitle}>What survived</span>
        <span className={c.receiptStamp}>{stamp}</span>
      </header>

      {slip && (
        <dl className={c.lines}>
            <Line label="Basic pay, gross" value={peso(slip.gross)} />
            <Line label="Withholding tax" value={peso(-slip.tax)} tone="minus" swatch="tax" note={slip.tax === 0 ? "(under the threshold)" : undefined} />
            <Line label="SSS" value={peso(-slip.sss.employee)} tone="minus" swatch="sss" note={slip.sss.mpf > 0 ? `(₱${count(slip.sss.mpf)} to MPF)` : undefined} />
            <Line label="PhilHealth" value={peso(-slip.philhealth)} tone="minus" swatch="philhealth" />
          <Line label="Pag-IBIG" value={peso(-slip.pagibig)} tone="minus" swatch="pagibig" />
        </dl>
      )}

      <div className={c.total}>
        <span className={c.totalLabel}>
          <span className={c.swatch} data-part="kept" aria-hidden="true" />
          Take-home
        </span>
        <span className={c.totalValue} aria-live="polite">
          {peso(shown)}
        </span>
      </div>

      {slip && total > 0 && (
        <>
          <div className={c.strip} role="img" aria-label={`${percent(Math.max(0, slip.takeHome) / gross)} of gross survives as take-home`}>
            {parts.map((p) =>
              p.value > 0 ? <span key={p.part} data-part={p.part} style={{ "--w": p.value / total } as CSSProperties} /> : null,
            )}
          </div>
          <p className={c.survival}>
            {slip.takeHome >= 0 ? (
              <>
                <strong>{percent(slip.takeHome / gross)}</strong> survived. <span className={c.dim}>{pickLine(RECEIPT, seed)}</span>
              </>
            ) : (
              <>The contributions are worked out on floors (SSS counts at least ₱5,000, PhilHealth ₱10,000), so on this little they take more than the pay itself.</>
            )}
          </p>
        </>
      )}
      {!slip && (
        <p className={c.survival}>
          <span className={c.dim}>{TAKE_HOME_ONLY}</span> Gross, tax and contributions can't be read back from take-home: loans, HMO, allowances and the rest hide in between.
          {grossGuess !== null && (
            <>
              {" "}
              If tax and the three contributions were the only deductions, gross would be about <span className={c.figure}>{peso(Math.round(grossGuess / 10) * 10, { cents: false })}</span>.
            </>
          )}
        </p>
      )}

      <div className={c.tear} aria-hidden="true" />

      <table className={c.rates}>
        <caption className="visually-hidden">What the pay comes to per period</caption>
        <thead>
          <tr>
            <th scope="col" />
            {slip && <th scope="col">gross</th>}
            <th scope="col">kept</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">a year</th>
            {slip && <td>{peso(year?.gross ?? gross * 12, { cents: false })}</td>}
            <td>{peso(year?.kept ?? takeHome * 12, { cents: false })}</td>
          </tr>
          <tr>
            <th scope="row">a working day</th>
            {grossRates && <td>{peso(grossRates.day)}</td>}
            <td>{peso(net.day)}</td>
          </tr>
          <tr>
            <th scope="row">an hour</th>
            {grossRates && <td>{peso(grossRates.hour)}</td>}
            <td>{peso(net.hour)}</td>
          </tr>
          <tr>
            <th scope="row">a minute</th>
            {grossRates && <td>{peso(grossRates.minute)}</td>}
            <td>{peso(net.minute)}</td>
          </tr>
        </tbody>
      </table>

      <p className={c.assume}>
        {slip && year ? (year.thirteenth > 0 ? "A year includes the 13th month and the year's own tax. " : "") : "A year is twelve take-homes. "}
        Working{" "}
        <Word value={String(week.days) as "5" | "6"} shown={week.days === 6 ? "six days" : "five days"} options={DAY_OPTIONS} label="Working days a week" onChoose={(d) => setWeek({ ...week, days: d === "6" ? 6 : 5 })} /> a week
        ({workdaysPerYear(week)} a year) of{" "}
        <Word value={String(week.hours)} shown={`${week.hours} hours`} options={HOUR_OPTIONS} label="Working hours a day" onChoose={(h) => setWeek({ ...week, hours: Number(h) })} />, in{" "}
        <Word value={region} shown={regionName} options={REGION_OPTIONS} label="Region, for its minimum wage" onChoose={setRegion} columns={2} />.
      </p>
    </section>
  );
}

import { useId, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Amount, AmountError } from "./Amount";
import { useWidth } from "./measure";
import { CPI, defaultPeriod, growth, periodLabel, series, shortPeriod, since } from "./inflation";
import { peso, percent } from "./money";
import { amountOf, type Inputs } from "./state";
import { EXACTLY, FELL_BEHIND, INFLATION, KEPT_UP, pickLine } from "./words";
import c from "./capitalism.module.css";

/**
 * The Slow Death of Money. The price index as a landscape of months, one
 * hairline each, as tall as prices were; drag back along it and a banknote
 * from that month loses the substance prices have taken since. An old
 * salary typed for that month says whether pay kept up, keeping apart the
 * three things people mix up: how much prices rose, how much a peso lost,
 * and how much a salary really grew.
 */

const MONTHS = series();

function signed(v: number): string {
  return `${v > 0.00005 ? "+" : v < -0.00005 ? "−" : ""}${percent(Math.abs(v))}`;
}

function Landscape({ at, onPick }: { at: number; onPick: (index: number) => void }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const H = 120;
  const lo = Math.min(...MONTHS.map((m) => m.cpi));
  const hi = Math.max(...MONTHS.map((m) => m.cpi));
  const step = width / MONTHS.length;
  const x = (i: number) => (i + 0.5) * step;
  const y = (cpi: number) => H - 8 - ((cpi - lo) / (hi - lo)) * (H - 34) - 12;
  const dragging = useRef(false);

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onPick(Math.max(0, Math.min(MONTHS.length - 1, Math.floor((e.clientX - r.left) / step))));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const to = e.key === "ArrowLeft" ? at - 1 : e.key === "ArrowRight" ? at + 1 : e.key === "PageUp" ? at - 12 : e.key === "PageDown" ? at + 12 : e.key === "Home" ? 0 : e.key === "End" ? MONTHS.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    onPick(Math.max(0, Math.min(MONTHS.length - 1, to)));
  };

  const before: string[] = [];
  const after: string[] = [];
  MONTHS.forEach((m, i) => (i < at ? before : after).push(`M${x(i).toFixed(2)} ${H - 8} V${y(m.cpi).toFixed(2)}`));
  const years = MONTHS.map((m, i) => ({ m, i })).filter(({ m }) => m.period.endsWith("-01") && Number(m.period.slice(0, 4)) % (width < 420 ? 4 : 2) === 0);

  return (
    <div
      ref={ref}
      className={c.landscape}
      role="slider"
      tabIndex={0}
      aria-label="Month to compare with current prices"
      aria-valuemin={0}
      aria-valuemax={MONTHS.length - 1}
      aria-valuenow={at}
      aria-valuetext={periodLabel(MONTHS[at].period)}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => dragging.current && pick(e)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <svg width={width} height={H + 14} viewBox={`0 0 ${width} ${H + 14}`} aria-hidden="true">
        <path className={c.hair} data-part="past" d={before.join("")} />
        <path className={c.hair} data-part="eroded" d={after.join("")} />
        <path className={c.landscapeNow} d={`M${x(at).toFixed(2)} 4 V${H - 8}`} />
        <circle className={c.landscapeDot} cx={x(at)} cy={y(MONTHS[at].cpi)} r={3} />
        {years.map(({ m, i }) => (
          <text key={m.period} className={c.monthName} x={Math.max(15, Math.min(width - 15, x(i)))} y={H + 8} textAnchor="middle">
            {m.period.slice(0, 4)}
          </text>
        ))}
      </svg>
      <span className={c.landscapeLabel} style={{ left: Math.min(width - 60, Math.max(60, x(at))) } as CSSProperties}>
        {shortPeriod(MONTHS[at].period)}
      </span>
    </div>
  );
}

/** A banknote from then: its engraving thins by what prices have taken since. */
function Note({ power, period }: { power: number; period: string }) {
  const N = 64;
  const kept = Math.round(power * N);
  const W = 320;
  const H = 150;
  let solid = "";
  let gone = "";
  for (let i = 0; i < N; i++) {
    const xx = 22 + ((W - 44) / (N - 1)) * i;
    const wave = Math.sin(i / 4.2) * 9;
    const seg = `M${xx.toFixed(1)} ${(34 + wave).toFixed(1)} V${(H - 34 + wave * 0.6).toFixed(1)}`;
    if (i < kept) solid += seg;
    else gone += seg;
  }
  return (
    <svg className={c.note} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <rect className={c.noteEdge} x={1} y={1} width={W - 2} height={H - 2} rx={6} />
      <rect className={c.noteEdge} data-inner x={8} y={8} width={W - 16} height={H - 16} rx={3} />
      <path className={c.hair} data-part="kept" data-look="kept" d={solid} />
      <path className={c.hair} data-part="eroded" data-look="taken" d={gone} />
      <text className={c.noteText} x={18} y={24}>
        ₱1,000
      </text>
      <text className={c.noteText} x={W - 18} y={24} textAnchor="end">
        {shortPeriod(period).toUpperCase()}
      </text>
      <text className={c.noteText} x={W - 18} y={H - 13} textAnchor="end">
        WORTH ₱{Math.round(power * 1000).toLocaleString("en-PH")} NOW
      </text>
    </svg>
  );
}

export function Decay({ amount, mode, inputs, set, seed }: { amount: number; mode: "gross" | "net"; inputs: Inputs; set: (patch: Partial<Inputs>) => void; seed: number }) {
  const id = useId();
  const period = inputs.oldPeriod && MONTHS.some((m) => m.period === inputs.oldPeriod) ? inputs.oldPeriod : defaultPeriod();
  const at = Math.max(0, MONTHS.findIndex((m) => m.period === period));
  const look = since(amount, period);
  const old = amountOf(inputs.oldAmount);
  const g = old !== null && old > 0 ? growth(old, period, amount) : null;
  const what = mode === "gross" ? "basic salary" : "take-home";
  if (!look) return <div className={c.lens}>The price index doesn't reach that far.</div>;
  const lost = 1 - look.power;
  const top = g ? Math.max(Math.abs(g.nominal), Math.abs(g.needed), 0.01) : 1;

  return (
    <div className={c.lens}>
      <p className={c.lead}>
        {peso(amount, { cents: false })} at {periodLabel(CPI.latest)} prices buys what <strong className={c.leadFigure}>{peso(look.equivalent, { cents: false })}</strong> did in {periodLabel(period)}.
      </p>
      <p className={c.remark}>{pickLine(INFLATION, seed)}</p>

      <div className={c.decayGrid}>
        <Note power={look.power} period={period} />
        <dl className={c.measures}>
          <div data-part="eroded">
            <dt>prices since {shortPeriod(period)}</dt>
            <dd>{signed(look.rise)}</dd>
            <dd className={c.measureNote}>change in the consumer price index</dd>
          </div>
          <div data-part="eroded">
            <dt>purchasing power</dt>
            <dd>{signed(-lost)}</dd>
            <dd className={c.measureNote}>₱1 at {periodLabel(CPI.latest)} prices buys what ₱{look.power.toFixed(2)} bought then.</dd>
          </div>
        </dl>
      </div>

      {/* a drag reports every pointer move: only a new month is worth recomputing the page for */}
      <Landscape at={at} onPick={(i) => i !== at && set({ oldPeriod: MONTHS[i].period })} />
      <p className={c.small}>
        Drag along the months, or use the arrow keys. {CPI.publisher} consumer price index, all items, 2018 = 100, through {periodLabel(CPI.latest)}; a month is compared with the latest month, nothing is
        projected.
      </p>

      <p className={c.sentence}>
        In {periodLabel(period)} my {what} was{" "}
        <Amount value={inputs.oldAmount} onChange={(v) => set({ oldAmount: v })} label={`My ${what} in ${periodLabel(period)}`} placeholder="?" describedBy={`${id}-old`} />.
        <AmountError value={inputs.oldAmount} id={`${id}-old`} />
      </p>

      {g && old !== null && (
        <div className={c.race} role="status">
          {(
            [
              ["your pay", g.nominal, "pay"],
              ["prices", g.needed, "eroded"],
            ] as const
          ).map(([what, v, part]) => (
            <div key={what} className={c.raceRow} data-part={part}>
              <span className={c.raceName}>{what}</span>
              <span className={c.raceValue}>{signed(v)}</span>
              <span className={c.raceTrack}>
                <span className={c.raceBar} data-neg={v < 0 || undefined} style={{ "--w": Math.abs(v) / top } as CSSProperties} />
              </span>
            </div>
          ))}
          <div className={c.raceRow} data-part={g.real >= 0 ? "kept" : "eroded"} data-strong>
            <span className={c.raceName}>in what it buys</span>
            <span className={c.raceValue}>{signed(g.real)}</span>
            <span className={c.raceSay}>
              {peso(old, { cents: false })} then is {peso(g.oldInToday, { cents: false })} in today's money.{" "}
              {g.nominal > 0 && g.needed > 0 && <>You got a {percent(g.nominal)} raise; prices rose {percent(g.needed)}. </>}
              <span className={c.dim}>{Math.abs(g.real) <= 0.0005 ? EXACTLY : g.real > 0 ? KEPT_UP : FELL_BEHIND}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

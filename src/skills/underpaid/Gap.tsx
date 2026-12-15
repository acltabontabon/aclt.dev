import { useRef, useState, type CSSProperties } from "react";
import { useLayoutEffectInBrowser } from "../hooks";
import { ORDER } from "./compare";
import { niceStep, placeTags } from "./scale";
import type { Measure } from "./data";
import { MEASURE_SHORT, money, short } from "./format";
import u from "./underpaid.module.css";

/**
 * The comparison as a drawing, on one scale from zero. Above: the market,
 * as the source published it: the middle half solid, the outer tenths as a
 * dotted whisker, the median a tick, the mean a small diamond. A source with
 * only an average gets only the diamond, never an invented range. Below:
 * the salary as a solid rule from zero, and what separates it from the
 * benchmark as a hollow: the gap drawn as an absence. Labels that would
 * collide give way, the median and "you" last.
 */

interface Props {
  values: Partial<Record<Measure, number>>;
  /** The benchmark measure the comparison uses. */
  benchmark: "median" | "mean";
  salary: number | null;
  currency: string;
  /** "a month", "a year": what every figure here is per. */
  per: string;
  label: string;
}

interface Tag {
  id: string;
  at: number;
  text: string;
  sub: string;
  rank: number;
}

export function Gap({ values, benchmark, salary, currency, per, label }: Props) {
  const field = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useLayoutEffectInBrowser(() => {
    const el = field.current;
    if (!el) return;
    setWidth(el.clientWidth || 640);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 640));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const center = values[benchmark]!;
  const top = Math.max(center, salary ?? 0, ...ORDER.map((m) => values[m] ?? 0), values.mean ?? 0);
  const step = niceStep(top * 1.08);
  const max = Math.ceil((top * 1.06) / step) * step;
  const x = (v: number) => (v / max) * 100;
  const all = Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);
  // every other tick when they'd crowd (about 8 characters each)
  const ticks = all.length > 2 && width / (all.length - 1) < 64 ? all.filter((_, i) => i % 2 === 0 || i === all.length - 1) : all;

  const p = (m: Measure) => values[m];
  const box = p("p25") !== undefined && p("p75") !== undefined ? [p("p25")!, p("p75")!] : null;
  const whisker = p("p10") !== undefined && p("p90") !== undefined ? [p("p10")!, p("p90")!] : null;

  // a label is about 10 characters wide
  const room = Math.min(0.5, (10.5 * 7.4) / Math.max(200, width)) * 100;
  const marketTags = placeTags<Tag>(
    [
      { id: benchmark, at: x(center), text: short(center, currency), sub: benchmark === "median" ? "median" : "average", rank: 0 },
      ...(["p10", "p25", "p75", "p90"] as Measure[]).flatMap((m, i) => (p(m) === undefined ? [] : [{ id: m, at: x(p(m)!), text: short(p(m)!, currency), sub: MEASURE_SHORT[m], rank: [3, 1, 1, 3][i] }])),
      ...(benchmark === "median" && p("mean") !== undefined ? [{ id: "mean", at: x(p("mean")!), text: short(p("mean")!, currency), sub: "avg", rank: 4 }] : []),
    ],
    room,
  );

  const gap = salary !== null ? center - salary : 0;
  const style = (left: number, w?: number) => ({ "--l": `${left}%`, ...(w !== undefined ? { "--w": `${Math.max(0, w)}%` } : {}) }) as CSSProperties;

  return (
    <figure className={u.gap} aria-label={label}>
      <div className={u.gapField} ref={field} aria-hidden="true">
        <span className={u.laneName} data-lane="market">
          market
        </span>
        <div className={u.lane} data-lane="market">
          <span className={u.baseline} />
          {whisker && <span className={u.whisker} style={style(x(whisker[0]), x(whisker[1]) - x(whisker[0]))} />}
          {box && <span className={u.box} style={style(x(box[0]), x(box[1]) - x(box[0]))} />}
          {benchmark === "median" && <span className={u.tick} data-measure="median" style={style(x(center))} />}
          {p("mean") !== undefined && <span className={u.diamond} style={style(x(p("mean")!))} />}
        </div>
        <div className={u.tags} data-lane="market">
          {marketTags.map((t) => (
            <span key={t.id} className={u.tag} data-id={t.id} style={style(t.at)}>
              <span className={u.tagValue}>{t.text}</span>
              <span className={u.tagSub}>{t.sub}</span>
            </span>
          ))}
        </div>

        <span className={u.laneName} data-lane="you">
          you
        </span>
        <div className={u.lane} data-lane="you">
          <span className={u.baseline} />
          {salary !== null ? (
            <>
              <span className={u.yours} style={style(0, x(Math.min(salary, center)))} />
              {gap > 0 && <span className={u.absence} style={style(x(salary), x(center) - x(salary))} />}
              {gap < 0 && <span className={u.surplus} style={style(x(center), x(salary) - x(center))} />}
              <span className={u.you} style={style(x(salary))} />
              <span className={u.guide} style={style(x(center))} />
            </>
          ) : (
            <span className={u.unknown} />
          )}
        </div>
        <div className={u.tags} data-lane="you">
          {salary !== null && (
            <>
              <span className={u.tag} data-id="you" data-edge={x(salary) > 82 ? "end" : x(salary) < 8 ? "start" : undefined} style={style(x(salary))}>
                <span className={u.tagValue}>{short(salary, currency)}</span>
                <span className={u.tagSub}>you</span>
              </span>
              {Math.abs(gap) > 0 && Math.abs(x(center) - x(salary)) > room * 2.2 && (
                <span className={u.gapTag} data-sign={gap > 0 ? "short" : "over"} style={style((x(salary) + x(center)) / 2)}>
                  {gap > 0 ? "" : "+"}
                  {money(Math.abs(gap), currency)}
                </span>
              )}
            </>
          )}
        </div>

        <div className={u.axis}>
          {ticks.map((t) => (
            <span key={t} className={u.axisTick} data-last={t === ticks[ticks.length - 1] || undefined} style={style(x(t))}>
              {t === 0 ? "0" : short(t, currency)}
            </span>
          ))}
          <span className={u.axisPer}>{per}</span>
        </div>
      </div>
    </figure>
  );
}

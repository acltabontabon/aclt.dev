import type { CSSProperties, ReactNode } from "react";
import { money } from "./format";
import u from "./underpaid.module.css";

/**
 * The same figure across places, industries or countries: one row each,
 * highest first, a stippled rule as long as the pay and the amount at its
 * end. The reference row (the nation, the home market) is solid; a salary,
 * when there is one, runs down all the rows as a single hairline. On a
 * logarithmic scale (only when the spread would flatten everything else
 * into a stub, and always said) equal ratios are equal distances.
 */

export interface Rank {
  key: string;
  name: ReactNode;
  /** In the comparison currency, per the shared unit. */
  value: number;
  /** A second line under the name: the original amount, a classification. */
  sub?: ReactNode;
  reference?: boolean;
  /** Something published on top (an annual bonus), drawn as a hollow extension. */
  extra?: number;
  /** The source's own warning, or the figure being an average or a broader category. */
  mark?: string;
}

export function Ranks({
  rows,
  currency,
  salary,
  log = false,
  label,
}: {
  rows: Rank[];
  currency: string;
  salary: number | null;
  log?: boolean;
  label: string;
}) {
  const values = rows.flatMap((r) => [r.value + (r.extra ?? 0)]).concat(salary !== null ? [salary] : []);
  const hi = Math.max(...values) * 1.04;
  const lo = Math.min(...rows.map((r) => r.value), salary ?? Infinity) * 0.7;
  const at = (v: number) => (log ? (Math.log(v / lo) / Math.log(hi / lo)) * 100 : (v / hi) * 100);

  return (
    <div className={u.ranks} role="table" aria-label={label} data-log={log || undefined}>
      {rows.map((r, i) => (
        <div key={r.key} className={u.rank} role="row" data-reference={r.reference || undefined} style={{ gridRow: i + 1 }}>
          <span className={u.rankName} role="rowheader">
            {r.name}
            {r.sub && <span className={u.rankSub}>{r.sub}</span>}
          </span>
          <span className={u.rankBar} role="cell" aria-hidden="true">
            <span className={u.rankRule} style={{ "--w": `${Math.max(0.5, at(r.value))}%` } as CSSProperties} />
            {r.extra ? <span className={u.rankExtra} style={{ "--l": `${at(r.value)}%`, "--w": `${at(r.value + r.extra) - at(r.value)}%` } as CSSProperties} /> : null}
          </span>
          <span className={u.rankValue} role="cell">
            {money(r.value, currency)}
            {r.mark && (
              <span className={u.rankMark} title={r.mark}>
                {" "}*<span className={u.visuallyHidden}>{r.mark}</span>
              </span>
            )}
          </span>
        </div>
      ))}
      {salary !== null && (
        <span className={u.rankYou} aria-hidden="true" style={{ "--l": `${at(salary)}%`, gridRow: `1 / span ${rows.length}` } as CSSProperties}>
          <span className={u.rankYouLabel}>you</span>
        </span>
      )}
    </div>
  );
}

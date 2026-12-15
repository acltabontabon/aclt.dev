import type { Fingerprint } from "./notes";
import { tray } from "./specimen-core";
import j from "./json.module.css";

const NAME = { string: "strings", number: "numbers", boolean: "booleans", null: "nulls" } as const;

/**
 * The values as specimens pinned in a tray, one compartment per kind and a dot
 * per value: the strata show bytes, this shows how many.
 */
export function Specimen({ f }: { f: Fingerprint }) {
  const { compartments, per } = tray({ string: f.strings, number: f.numbers, boolean: f.booleans, null: f.nulls });
  const cols = 12;
  const cell = 4;
  return (
    <span className={j.tray}>
      {compartments.map((c) => {
        const rows = Math.max(1, Math.ceil(c.dots / cols));
        return (
          <span key={c.type} className={j.compartment} data-type={c.type} data-zero={!c.count || undefined}>
            <svg viewBox={`0 0 ${cols * cell} ${Math.max(rows, 3) * cell}`} aria-hidden="true">
              {Array.from({ length: c.dots }, (_, i) => (
                <circle key={i} cx={(i % cols) * cell + cell / 2} cy={Math.floor(i / cols) * cell + cell / 2} r="1.25" />
              ))}
            </svg>
            <span className={j.compartmentName}>
              {c.count.toLocaleString("en-US")} {c.count === 1 ? NAME[c.type].slice(0, -1) : NAME[c.type]}
            </span>
          </span>
        );
      })}
      {per > 1 && <span className={j.dim}>one dot ≈ {per} values</span>}
    </span>
  );
}

/** The document vacuum-sealed: formatted size as the loose pack, minified as the core, air between. */
export function Pack({ bytes, minified }: { bytes: number; minified: number }) {
  const W = 90;
  const core = bytes > 0 ? Math.max(3, (minified / bytes) * (W - 4)) : W - 4;
  return (
    <svg className={j.pack} viewBox={`0 0 ${W} 14`} aria-hidden="true">
      <rect className={j.packBag} x="0.5" y="0.5" width={W - 1} height="13" rx="3" />
      <rect className={j.packAir} x={2 + core} y="2" width={Math.max(0, W - 4 - core)} height="10" />
      <rect className={j.packCore} x="2" y="2" width={core} height="10" rx="1.5" />
    </svg>
  );
}

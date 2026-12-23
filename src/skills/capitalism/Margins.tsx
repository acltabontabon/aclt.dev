import { bite, seats } from "./margin-core";
import { peso } from "./money";
import c from "./capitalism.module.css";

/** The gross you see as a price tag, with a perforated stub for what the employer pays on top. */
export function PriceTag({ gross, employer }: { gross: number; employer: number }) {
  const total = gross + employer;
  const body = 150 * (gross / total);
  const stub = 150 - body;
  return (
    <svg className={c.tag} viewBox="0 0 186 52" aria-hidden="true">
      <path className={c.tagString} d="M2 4 C10 10 6 22 14 26" />
      <path className={c.tagBody} d={`M14 26 L24 12 H${24 + body} V40 H24 Z`} />
      <circle className={c.tagHole} cx="22" cy="26" r="2.2" />
      <rect className={c.tagStub} x={26 + body} y="12" width={Math.max(4, stub)} height="28" />
      <line className={c.tagPerf} x1={25 + body} x2={25 + body} y1="12" y2="40" />
      <text x="30" y="24">
        on your payslip
      </text>
      <text x="30" y="34" className={c.tagBig}>
        {peso(gross, { cents: false })}
      </text>
      <text x={30 + body + Math.max(4, stub)} y="49" textAnchor="end" className={c.tagTotal}>
        you cost {peso(total, { cents: false })}
      </text>
    </svg>
  );
}

/** Two pesos with a bite taken: the next one at the marginal rate, the average one at the effective rate. */
export function Coins({ marginal, effective }: { marginal: number; effective: number }) {
  const coin = (cx: number, share: number, label: string) => (
    <g>
      <circle className={c.coinFace} cx={cx} cy="24" r="18" />
      <circle className={c.coinRim} cx={cx} cy="24" r="14.5" />
      {share > 0 && <path className={c.coinBite} d={bite(share, cx, 24, 18.6)} />}
      <text x={cx} y="27" textAnchor="middle" className={c.coinSign}>
        ₱1
      </text>
      <text x={cx} y="52" textAnchor="middle">
        {label}
      </text>
      <text x={cx} y="62" textAnchor="middle" className={c.coinShare}>
        {Math.round(share * 1000) / 10}%
      </text>
    </g>
  );
  return (
    <svg className={c.coins} viewBox="0 0 150 65" aria-hidden="true">
      {coin(36, marginal, "next peso")}
      {coin(112, effective, "average peso")}
    </svg>
  );
}

/** The gross with the contributions snipped off: what's left is what the withholding table sees. */
export function Snip({ gross, contributions }: { gross: number; contributions: number }) {
  const cut = 170 * (contributions / gross);
  return (
    <svg className={c.snip} viewBox="0 0 176 30" aria-hidden="true">
      <rect className={c.snipSeen} x="2" y="6" width={170 - cut} height="12" />
      <rect className={c.snipOff} x={2 + 170 - cut + 3} y="9" width={Math.max(2, cut - 3)} height="12" transform={`rotate(6 ${172 - cut / 2} 15)`} />
      <line className={c.snipLine} x1={172 - cut + 1.5} x2={172 - cut + 1.5} y1="2" y2="24" />
      <text x={172 - cut - 2} y="4" textAnchor="end" className={c.snipScissors}>
        ✂
      </text>
      <text x="2" y="28">
        what the table sees
      </text>
    </svg>
  );
}

/** A meeting as a table: a chair for everyone in it and the price on the table. */
export function MeetingTable({ people, price, hours }: { people: number; price: string; hours: string | null }) {
  const chairs = seats(Math.min(people, 20), 90, 34, 70, 26);
  return (
    <svg className={c.table} viewBox="0 0 180 70" aria-hidden="true">
      <ellipse className={c.tableTop} cx="90" cy="34" rx="56" ry="17" />
      {chairs.map((s, i) => (
        <circle key={i} className={i === 0 ? c.chairYou : c.chair} cx={s.x} cy={s.y} r={people > 12 ? 3.4 : 4.6} />
      ))}
      <text x="90" y="34" textAnchor="middle" className={c.tablePrice}>
        {price}
      </text>
      {hours && (
        <text x="90" y="43" textAnchor="middle">
          {hours}
        </text>
      )}
    </svg>
  );
}

/** Earning a thing and saving for it, as two clocks on one scale of months; under a month, in working days like everything else here. */
export function TwoClocks({ earn, save, workdays }: { earn: number; save: number; workdays: number }) {
  const max = Math.max(earn, save, 1);
  const w = (v: number) => Math.max(1.5, (v / max) * 200);
  const months = Math.min(48, Math.ceil(max));
  const say = (m: number) => {
    const n = Math.round((m < 1 ? m * workdays : m) * 10) / 10;
    return m < 1 ? `${n} working ${n === 1 ? "day" : "days"}` : `${n} ${n === 1 ? "month" : "months"}`;
  };
  return (
    <svg className={c.clocks} viewBox="0 0 200 47" aria-hidden="true">
      {Array.from({ length: Math.floor(max) + 1 }, (_, i) => i)
        .filter((i) => i <= months)
        .map((i) => (
          <path key={i} className={c.clockTick} d={`M${(i / max) * 200} 10 V21 M${(i / max) * 200} 34 V45`} />
        ))}
      {/* the words above their bars: beside the longer one there is never room for them */}
      <text x="0" y="7">
        earning it · {say(earn)}
      </text>
      <rect className={c.clockEarn} x="0" y="11" width={w(earn)} height="9" />
      <text x="0" y="31">
        saving it · {say(save)}
      </text>
      <rect className={c.clockSave} x="0" y="35" width={w(save)} height="9" />
    </svg>
  );
}

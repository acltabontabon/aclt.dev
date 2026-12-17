import { memo, useId, useMemo, useRef, useState } from "react";
import { useLayoutEffectInBrowser } from "../hooks";
import { finish, hours, signature, xAt, type Box, type Mark } from "./signature-core";
import { Skyline } from "./Skyline";
import s from "./journal.module.css";

/**
 * The day signed in one line (see signature-core.ts). The full size sits
 * under the page's title with the hours beneath it and, today, the pen
 * resting at the current time; it previews the note being written and inks
 * it in when it's kept. The small one heads each day in the archive.
 */
export const Signature = memo(function Signature({ marks, now, ghost, fresh, hot, onHot, small = false, label }: {
  marks: Mark[];
  /** Today: the minute it is now, where the pen waits. */
  now?: number;
  /** The kind of the note being written, drawn faintly at now. */
  ghost?: Mark["state"];
  fresh?: string;
  hot?: string | null;
  onHot?: (id: string | null) => void;
  small?: boolean;
  label: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(small ? 240 : 720);
  const id = useId();
  useLayoutEffectInBrowser(() => {
    if (small || !host.current) return;
    const el = host.current;
    const measure = () => setWidth(Math.max(200, Math.round(el.clientWidth)));
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [small]);

  const height = small ? 38 : width < 520 ? 110 : 142;
  const all = useMemo(() => ghost !== undefined && now !== undefined ? [...marks, { id: "draft", minute: now, state: ghost }] : marks, [marks, ghost, now]);
  const [from, to] = hours(all.map(m => m.minute), now);
  const box: Box = { width, height, from, to, pad: small ? 10 : Math.min(50, width * 0.11) };
  const { flourishes, end } = useMemo(() => signature(all, box), [all, width, height, from, to]); // eslint-disable-line react-hooks/exhaustive-deps -- box is made of these
  const base = height * 0.74;
  const ticks: number[] = [];
  for (let m = from; m <= to; m += 60) ticks.push(m);
  const nowX = now === undefined ? undefined : Math.max(end?.[0] ?? 0, xAt(now, box));

  // a kept note's flourish is wiped in from the left, like the pen passing
  const [drawing, setDrawing] = useState<string>();
  useLayoutEffectInBrowser(() => {
    if (!fresh) return;
    setDrawing(fresh);
    const timer = window.setTimeout(() => setDrawing(undefined), 900);
    return () => window.clearTimeout(timer);
  }, [fresh]);

  return (
    <div ref={host} className={small ? s.sigSmall : s.sig} role="img" aria-label={label}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onPointerLeave={() => onHot?.(null)}>
        {!small && <Skyline width={width} base={base} sun={now === undefined ? width / 2 : xAt(now, box)}
          night={now !== undefined && (now < 360 || now >= 1080)} />}
        {!small && <g className={s.axis}>
          <text x={box.pad * 0.18} y={base + 1} className={s.sign}>×</text>
          <path d={`M${box.pad * 0.55} ${base}H${width - box.pad * 0.3}`} className={s.baseline} />
          {ticks.map(m => {
            const x = xAt(m, box);
            const label = m % (width < 420 && to - from > 900 ? 360 : 180) === 0 && m > from && m < to;
            return <g key={m}>
              <path d={`M${x} ${base + 6}v${label ? 3 : 1.5}`} className={s.tick} />
              {label && <text x={x} y={base + 22} className={s.hour}>{String(m / 60).padStart(2, "0")}</text>}
            </g>;
          })}
        </g>}
        {flourishes.map(f => {
          const ghosted = f.id === "draft";
          const masked = f.id === drawing;
          return <g key={f.id} data-state={f.state} className={s.flourish}
            data-ghost={ghosted || undefined} data-hot={hot === f.id || undefined}
            mask={masked ? `url(#${id}-wipe)` : undefined}
            onPointerEnter={ghosted ? undefined : () => onHot?.(f.id)}>
            {masked && <mask id={`${id}-wipe`} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
              <rect className={s.wipe} x="0" y="0" width={Math.min(width, f.x + box.height * 0.45)} height={height} fill="#fff" />
            </mask>}
            {!ghosted && <path d={f.d + (f.accent ?? "")} className={s.hit} />}
            {!small && <path d={f.d + (f.accent ?? "")} stroke="var(--bg)" strokeWidth="5" fill="none" />}
            <path d={f.d} className={s.ink} />
            {f.accent && <path d={f.accent} className={s.accent} />}
          </g>;
        })}
        {end && now === undefined && <path d={finish(end, box)} className={`${s.ink} ${s.tail}`} />}
        {nowX !== undefined && <g className={s.pen} data-writing={ghost !== undefined || undefined}
          style={{ transform: `translate(${nowX}px, ${base}px)` }}>
          <g transform={`rotate(${nowX > width - 26 ? -38 : 38}) scale(0.42)`}>
            <path d="M0 0L-10 -21L-7 -31H7L10 -21Z" className={s.nib} />
            <path d="M0 0V-15" />
            <circle cy="-17" r="2" className={s.breather} />
            <path d="M-8 -31L-10 -72Q0 -79 10 -72L8 -31Z" className={s.nib} />
          </g>
        </g>}
      </svg>
    </div>
  );
});

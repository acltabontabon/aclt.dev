import { memo, useId } from "react";
import { hash } from "./signature-core";
import s from "./journal.module.css";

/** A pen-and-ink city behind the journal. Batch the windows into three paths.
 * The skyline is stable while the sun travels along the same scale as the pen. */
export const Skyline = memo(function Skyline({ width, base, sun, night }: {
  width: number; base: number; sun: number; night: boolean;
}) {
  const id = useId();
  const windows = ["", "", ""];
  let roof = "M0 0";
  let far = "M0 0";
  let aerials = "";
  let stars = "";
  const towers = Math.max(10, Math.round(width / 23));
  const step = width / towers;
  const height = base - 8;
  for (let i = 0; i < towers; i++) {
    const x = Math.round(i * step);
    const end = Math.round((i + 1) * step);
    const seed = hash("district" + i);
    // The central stretch stays low, with a cluster at either end.
    const t = (i + 0.5) / towers;
    const peaks = Math.max(0, 1 - Math.min(Math.abs(t - 0.22), Math.abs(t - 0.8)) * 5);
    const h = Math.round(height * (0.09 + (seed % 23) / 100 + peaks * (0.18 + ((seed >>> 8) % 34) / 100)));
    const inset = 2 + seed % 4;
    far += `V-${Math.round(h * 0.68 + 8)}H${end - 7}v-6H${end}`;
    roof += `V-${h}h${inset}v-3H${end - inset}v3H${end - 2}V0H${end}`;
    if (h > height * 0.48) aerials += `M${x + inset + 2} -${h + 3}v-${6 + seed % 9}`;
    for (let y = 4; y < h - 2; y += 5) {
      for (let u = x + 3; u < end - 4; u += 4) {
        const light = hash(u + "/" + y) % 13;
        if (light < 7) windows[light < 4 ? 0 : light < 6 ? 1 : 2] += `M${u} -${y}h1`;
      }
    }
    const sy = 6 + (seed >>> 12) % Math.round(height * 0.48);
    stars += `M${end - 3} ${sy}h0.2`;
    if (i % 9 === 2) stars += `M${x} ${sy}h4m-2 -2v4`;
  }
  const radius = Math.round(height * 0.25);
  const cx = Math.max(radius + 2, Math.min(width - radius - 2, sun));
  const cy = height * (0.6 - 0.26 * Math.sin(Math.PI * cx / width));
  return <g className={s.sky} pointerEvents="none">
    <defs>
      <pattern id={id} width="4" height="4" patternUnits="userSpaceOnUse">
        <path d="M0 1H4" stroke="var(--accent)" strokeWidth="1.6" />
      </pattern>
    </defs>
    <path d={stars} stroke="var(--fg-3)" strokeLinecap="round" opacity=".6" />
    <g className={s.sun} style={{ transform: `translate(${cx}px,${cy}px)` }}>
      <circle r={radius + 5} stroke="var(--accent)" strokeDasharray="1 4" opacity=".55" />
      <circle r={radius} fill={night ? "var(--fg-2)" : `url(#${id})`} />
      {night && <circle r={radius * 0.9} cx={radius * 0.42} cy={-radius * 0.28} fill="var(--bg)" />}
    </g>
    <g transform={`translate(0 ${height})`}>
      <path d={far + "V0Z"} fill="var(--line)" />
      <path d={roof + "Z" + aerials} fill="var(--bg)" stroke="var(--hair)" />
      {windows.map((d, i) => <path key={i} d={d} stroke={i ? "var(--accent)" : "var(--fg-3)"}
        strokeWidth="1.5" strokeLinecap="round" opacity={[0.28, 0.48, 0.94][i]} />)}
    </g>
  </g>;
});

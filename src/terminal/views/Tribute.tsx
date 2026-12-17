import t from "./tribute.module.css";

/**
 * A quiet note at the foot of the welcome: a pair of scales that sways once
 * and comes to rest, a line, a date. It explains nothing, links nowhere and
 * asks for nothing; it simply stays.
 *
 * The scales are drawn here as line art. The beam turns about its pivot and
 * each pan turns back by the same amount about the point it hangs from, so the
 * pans always hang straight while the beam finds its level (tribute.module.css).
 */
export function Tribute() {
  return (
    <div className={t.tribute}>
      <svg className={t.scales} viewBox="0 0 120 92" aria-hidden="true" focusable="false">
        <g className={t.stand}>
          <circle cx="60" cy="11" r="2.4" className={t.finial} />
          <path d="M60 14 V79" />
          <path d="M51 84.5 C55 80.5 65 80.5 69 84.5" />
          <path d="M43 85.5 H77" />
        </g>
        <g className={t.beam}>
          <path d="M16 23.5 Q60 17.5 104 23.5" />
          <circle cx="60" cy="20" r="1.6" className={t.pivot} />
          <g className={t.panLeft}>
            <circle cx="16" cy="23.5" r="1.1" className={t.ring} />
            <path d="M16 24.5 L5.5 53 M16 24.5 L26.5 53" className={t.cord} />
            <path d="M3 53 Q16 62.5 29 53 Z" className={t.pan} />
          </g>
          <g className={t.panRight}>
            <circle cx="104" cy="23.5" r="1.1" className={t.ring} />
            <path d="M104 24.5 L93.5 53 M104 24.5 L114.5 53" className={t.cord} />
            <path d="M91 53 Q104 62.5 117 53 Z" className={t.pan} />
          </g>
        </g>
      </svg>
      <p className={t.line}>the scale belongs to no one.</p>
      <p className={t.date}>
        17.12.2026 <span aria-hidden="true">·</span> <Flag />
      </p>
    </div>
  );
}

/** The flag of the Philippines, small: blue over red, the white triangle at the hoist, its sun and three stars. */
function Flag() {
  return (
    <svg className={t.flag} viewBox="0 0 30 15" role="img" aria-label="Philippines">
      <path d="M0 0 H30 V7.5 H0 Z" fill="#0038a8" />
      <path d="M0 7.5 H30 V15 H0 Z" fill="#ce1126" />
      <path d="M0 0 L13 7.5 L0 15 Z" fill="#fff" />
      <g fill="#fcd116">
        <circle cx="4.6" cy="7.5" r="1.7" />
        <path d="M4.6 4.2 V10.8 M1.3 7.5 H7.9 M2.25 5.15 L6.95 9.85 M2.25 9.85 L6.95 5.15" stroke="#fcd116" strokeWidth="0.55" />
        <circle cx="1.3" cy="1.6" r="0.7" />
        <circle cx="1.3" cy="13.4" r="0.7" />
        <circle cx="11" cy="7.5" r="0.7" />
      </g>
    </svg>
  );
}

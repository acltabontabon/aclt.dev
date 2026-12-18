import type { Sky } from "./skies";
import s from "./escape.module.css";

/**
 * The forecast drawn in a date's corner instead of a symbol: a cloud with
 * rain falling out of it, a storm cloud with its bolt, the heat as a sun in
 * a haze, wind as gusts, and a small sun on the dates worth taking. Only on
 * days the forecast covers; the averages never draw weather on a date.
 */
const CLOUD = "M4 12.5Q1.2 12.5 1.2 9.9Q1.2 7.4 3.9 7.3Q4.4 3.6 8.2 3.6Q11 3.6 12 6.1Q15.4 5.8 15.6 9.1Q15.6 12.5 12.4 12.5Z";

export function SkyMark({ sky }: { sky: Sky }) {
  return (
    <svg className={s.sky} data-sky={sky} viewBox="0 0 17 20" aria-hidden="true">
      {sky === "sun" ? (
        <g className={s.skySun}>
          <circle cx="8.5" cy="9" r="3.2" />
          <path d="M8.5 2.6V4M8.5 14V15.4M2.1 9H3.5M13.5 9H14.9M4 4.5L5 5.5M12 12.5L13 13.5M4 13.5L5 12.5M12 5.5L13 4.5" />
        </g>
      ) : sky === "heat" ? (
        <g className={s.skyHeat}>
          <circle cx="8.5" cy="6.5" r="3" />
          <path d="M3 13Q4.4 11.8 5.8 13T8.6 13T11.4 13T14.2 13M3 16.4Q4.4 15.2 5.8 16.4T8.6 16.4T11.4 16.4T14.2 16.4" />
        </g>
      ) : sky === "wind" ? (
        <g className={s.skyWind}>
          <path d="M1.5 7H11Q13.6 7 13.6 4.8T11.4 2.8M1.5 11H14Q16 11 16 13T13.8 15M1.5 15H8" />
        </g>
      ) : (
        <>
          <path className={s.skyCloud} d={CLOUD} />
          {sky === "storm" ? (
            <path className={s.skyBolt} d="M9.6 12.3L7.2 16H9.4L7.8 19.6L11.6 14.8H9.3L10.6 12.3" />
          ) : (
            <g className={s.skyRain} data-heavy={sky === "pour" || undefined}>
              <path d="M5 14.5L4.2 16.6" />
              <path d="M8.6 14.5L7.8 16.6" />
              <path d="M12.2 14.5L11.4 16.6" />
              {sky === "pour" && <path d="M6.8 17.4L6 19.5M10.4 17.4L9.6 19.5" />}
            </g>
          )}
        </>
      )}
    </svg>
  );
}

import { useState } from "react";
import { reducedMotion, useTicker } from "../hooks";
import type { ArtId } from "./payload";
import { SCENES, TOUCH_HINT } from "./scenes";
import g from "./greet.module.css";

/** An animated greeting scene. Tapping it does the one thing it does. */
export default function Scene({
  art,
  seed,
  running = true,
  label,
  onTouch,
}: {
  art: ArtId;
  seed: number;
  running?: boolean;
  label: string;
  /** Told each time the scene is touched (true) or reset (false). */
  onTouch?: (touched: boolean) => void;
}) {
  const tick = useTicker(170, running);
  const [touchedAt, setTouchedAt] = useState<number | null>(null);
  const touched = touchedAt !== null;
  // with reduced motion there are no ticks, so show the end of the interaction straight away
  const since = touched ? (reducedMotion() ? 20 : tick - touchedAt) : 0;
  const frame = SCENES[art]({ tick, seed, touched, since });
  return (
    <button
      type="button"
      className={g.scene}
      onClick={() => {
        setTouchedAt(touched ? null : tick);
        onTouch?.(!touched);
      }}
      aria-label={`${label}. ${touched ? "Tap to reset." : `Tap to ${TOUCH_HINT[art]}.`}`}
    >
      <pre className={g.layerBase} aria-hidden="true">
        {frame.base.join("\n")}
      </pre>
      <pre className={g.layerAccent} aria-hidden="true">
        {frame.accent.join("\n")}
      </pre>
      <pre className={g.layerTint} aria-hidden="true">
        {frame.tint.join("\n")}
      </pre>
      <span className={g.touchHint} aria-hidden="true">
        {touched ? (art === "cake" ? "make a wish" : " ") : `tap to ${TOUCH_HINT[art]}`}
      </span>
    </button>
  );
}

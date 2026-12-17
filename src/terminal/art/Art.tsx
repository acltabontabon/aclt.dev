import type { Ref } from "react";
import { useFrames } from "./motion";
import s from "../terminal.module.css";

/**
 * Small pieces of character art. Every glyph sits in its own 1ch cell, so a
 * character the font doesn't carry (≋, ♨) can fall back to another typeface
 * without knocking the drawing out of alignment.
 */
export function Art({ lines, className, label, ref }: { lines: readonly string[]; className?: string; label?: string; ref?: Ref<HTMLSpanElement> }) {
  return (
    <span
      ref={ref}
      className={[s.art, className].filter(Boolean).join(" ")}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {lines.map((line, y) => (
        <span key={y} className={s.artRow} aria-hidden="true">
          {[...line].map((char, x) => (
            <span key={x} className={s.cell}>
              {char === " " ? " " : char}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

/** The noodle bowl for an effort level: a row of steam over the bowl. */
export function Bowl({
  steam,
  bowl,
  active,
  className,
}: {
  steam: readonly string[];
  bowl: string;
  active: boolean;
  className?: string;
}) {
  const frame = useFrames(steam.length, 420, active);
  return <Art className={className} lines={[steam[frame] ?? steam[0], bowl]} />;
}

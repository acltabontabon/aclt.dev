import type { ReactNode } from "react";
import { reveal } from "./highlight";
import j from "./json.module.css";

/**
 * Text from the payload, rendered as text, with the characters that could
 * disguise it (bidirectional overrides, zero-width joiners) made visible.
 */
export function shown(text: string): ReactNode {
  const parts = reveal(text);
  if (parts.length === 1 && typeof parts[0] === "string") return parts[0];
  return parts.map((p, k) =>
    typeof p === "string" ? (
      p
    ) : (
      <span key={k} className={j.invisible} title="An invisible character that changes how text around it is displayed">
        {p.mark}
      </span>
    ),
  );
}

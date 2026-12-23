import { useEffect, useRef, useState, type ReactNode } from "react";
import { copyText } from "../hooks";
import s from "./escape.module.css";

/** A button that copies its text and says so for a moment. */
export function CopyAction({ text, children, className }: { text: string; children: ReactNode; className?: string }) {
  const [done, setDone] = useState<null | boolean>(null);
  // one timer: a second copy keeps its word for the whole time, and nothing fires after the button is gone
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={className ?? s.action}
      onClick={async () => {
        setDone(await copyText(text));
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setDone(null), 1600);
      }}
    >
      <span aria-live="polite">{done === null ? children : <span className={s.done}>{done ? "copied" : "couldn't copy"}</span>}</span>
    </button>
  );
}

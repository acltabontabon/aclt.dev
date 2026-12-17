import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { copyText } from "./hooks";
import { pick } from "@/terminal/lib/seed";
import { useBlock } from "@/terminal/context";
import k from "./skills.module.css";

/**
 * The few controls every skill is built from. They look like the rest of the
 * terminal: monospaced, bordered by hairlines, no widgets that look borrowed.
 */

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

/** A row of mutually exclusive options: a radio group drawn as chips. Arrow keys move. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  compact = false,
}: {
  label: string;
  value: T;
  options: readonly ChoiceOption<T>[];
  onChange: (value: T) => void;
  compact?: boolean;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    // Alt+Arrow and Cmd+Arrow are the browser's history keys, Ctrl+Arrow the desktop switcher's
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  const selected = options.find((o) => o.value === value);
  return (
    <div className={k.field}>
      <span className={k.label} id={id}>
        {label}
      </span>
      <div className={compact ? `${k.choice} ${k.compact}` : k.choice} role="radiogroup" aria-labelledby={id}>
        {options.map((option, index) => (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            tabIndex={option.value === value ? 0 : -1}
            className={k.option}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            title={option.hint}
          >
            {option.label}
          </button>
        ))}
      </div>
      {selected?.hint && !compact && <span className={k.hint}>{selected.hint}</span>}
    </div>
  );
}

/** A skill's name and, if it needs one, a single line under it. */
export function Top({ name, children }: { name: string; children?: ReactNode }) {
  return (
    <div className={k.top}>
      <p className={k.banner}>{name.toUpperCase()}</p>
      {children && <p className={k.muted}>{children}</p>}
    </div>
  );
}

/**
 * The views of one skill, as tabs, with the current one's content beneath.
 * Arrow keys move between them; Home and End jump to the ends.
 */
export function Modes<T extends string>({
  label,
  value,
  options,
  onChange,
  children,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  children: ReactNode;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const last = options.length - 1;
    const to =
      event.key === "ArrowRight" ? (index + 1) % options.length : event.key === "ArrowLeft" ? (index + last) % options.length : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (to < 0) return;
    event.preventDefault();
    onChange(options[to].value);
    refs.current[to]?.focus();
  };
  return (
    <>
      <div className={k.tabs} role="tablist" aria-label={label}>
        {options.map((option, index) => (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            id={`${id}-${option.value}`}
            type="button"
            role="tab"
            aria-selected={option.value === value}
            aria-controls={`${id}-panel`}
            tabIndex={option.value === value ? 0 : -1}
            className={k.tab}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className={k.tabpanel} role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${value}`}>
        {children}
      </div>
    </>
  );
}

export function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" className={k.toggle} aria-pressed={checked} onClick={() => onChange(!checked)}>
      <span className={k.box} aria-hidden="true">
        [{checked ? "x" : " "}]
      </span>
      {children}
    </button>
  );
}

export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  unit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  unit?: string;
}) {
  return (
    <div className={k.field}>
      <span className={k.label}>{label}</span>
      <div className={k.stepper} role="group" aria-label={label}>
        <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Fewer ${label.toLowerCase()}`}>
          −
        </button>
        <output aria-live="polite">
          {value}
          {unit && <span className={k.unit}> {unit}</span>}
        </output>
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`More ${label.toLowerCase()}`}>
          +
        </button>
      </div>
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 4,
  maxLength,
  hint,
  mono = true,
  autoFocus = false,
  inputMode,
  wrap = true,
  name,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  hint?: ReactNode;
  mono?: boolean;
  autoFocus?: boolean;
  inputMode?: "text" | "numeric" | "decimal";
  wrap?: boolean;
  name?: string;
}) {
  const id = useId();
  const common = {
    id,
    name,
    value,
    placeholder,
    maxLength,
    autoFocus,
    className: `${k.input} ${mono ? "" : k.prose}`,
    spellCheck: !mono,
    autoComplete: "off",
    autoCorrect: mono ? "off" : undefined,
    autoCapitalize: mono ? "off" : undefined,
  };
  return (
    <div className={k.field}>
      <label className={k.label} htmlFor={id}>
        {label}
        {maxLength !== undefined && value.length > maxLength * 0.8 && (
          <span className={k.count}>
            {" "}
            {value.length}/{maxLength}
          </span>
        )}
      </label>
      {multiline ? (
        <textarea {...common} rows={rows} wrap={wrap ? "soft" : "off"} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input {...common} type="text" inputMode={inputMode} onChange={(event) => onChange(event.target.value)} />
      )}
      {hint && <span className={k.hint}>{hint}</span>}
    </div>
  );
}

export function Button({
  children,
  onClick,
  primary = false,
  disabled = false,
  label,
  pressed,
}: {
  children: ReactNode;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
  label?: string;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className={primary ? `${k.button} ${k.primary}` : k.button}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
    >
      {children}
    </button>
  );
}

export function CopyButton({ text, label = "copy", disabled = false }: { text: string; label?: string; disabled?: boolean }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 1600);
    return () => window.clearTimeout(timer);
  }, [state]);
  // once it has been pressed, each new answer comes up in place of the last (the live region itself stays put)
  const [used, setUsed] = useState(false);
  return (
    <Button
      disabled={disabled || !text}
      onClick={async () => {
        setUsed(true);
        setState((await copyText(text)) ? "done" : "failed");
      }}
    >
      <span aria-live="polite">
        <span key={state} className={used ? k.swap : undefined}>
          {state === "done" ? "copied" : state === "failed" ? "copy blocked" : label}
        </span>
      </span>
    </Button>
  );
}

export function Toolbar({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className={k.toolbar} role="toolbar" aria-label={label}>
      {children}
    </div>
  );
}

export function Note({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "ok" | "warn" | "error" }) {
  return (
    <p className={k.note} data-tone={tone} role={tone === "error" ? "alert" : undefined}>
      {children}
    </p>
  );
}

/** A horizontal bar drawn in blocks. */
export function Bar({ value, max, width = 20, className }: { value: number; max: number; width?: number; className?: string }) {
  const filled = max > 0 ? Math.max(0, Math.min(width, Math.round((value / max) * width))) : 0;
  return (
    <span className={[k.bar, className].filter(Boolean).join(" ")} aria-hidden="true">
      <span className={k.barFill}>{"█".repeat(filled)}</span>
      {"░".repeat(width - filled)}
    </span>
  );
}

/** One deadpan status line, chosen per block so it changes between runs. */
export function Flavor({ lines, salt = 0 }: { lines: readonly string[]; salt?: number }) {
  const { block } = useBlock();
  if (lines.length === 0) return null;
  return <p className={k.flavor}>{pick(lines, block.seed + salt * 131)}</p>;
}

/** A stack of right-aligned stat lines: "Consecutive days off     9". */
export function Stats({ rows }: { rows: (readonly [string, ReactNode] | false | null | undefined)[] }) {
  return (
    <dl className={k.stats}>
      {rows.filter(Boolean).map((row) => {
        const [key, value] = row as readonly [string, ReactNode];
        return (
          <div key={key} className={k.statRow}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** A small fixed-width drawing. Plain <pre>, so it is cheap to animate. */
export function Pre({ lines, className, label }: { lines: readonly string[]; className?: string; label?: string }) {
  return (
    <pre className={[k.pre, className].filter(Boolean).join(" ")} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {lines.join("\n")}
    </pre>
  );
}


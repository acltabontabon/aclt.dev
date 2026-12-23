import s from "./escape.module.css";

/** A small, quiet row of choices inside a panel: one pressed at a time. */
export function Choices<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (id: T) => void }) {
  return (
    <p className={s.choices} role="group" aria-label={label}>
      <span className={s.settingLabel}>{label}</span>
      {options.map((o) => (
        <button key={o.id} type="button" className={s.rangeChoice} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </p>
  );
}

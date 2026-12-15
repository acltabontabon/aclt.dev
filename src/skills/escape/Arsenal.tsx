import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { MONTH_NAMES, daysInMonth } from "../lib/days";
import {
  BIRTHDAY_FALLBACKS,
  BIRTHDAY_POLICIES,
  CATEGORIES,
  CATEGORY,
  MAX_CREDITS,
  isConditional,
  wholeCredits,
  type Arsenal as ArsenalValue,
  type BirthdayConfig,
  type Category,
  type CategoryConfig,
  type Mode,
  type PoolNote,
} from "./leave";
import s from "./escape.module.css";

/**
 * The leave arsenal: what someone actually has, as a ledger. Folded to one
 * line until it's wanted; every kind but vacation leave is off until added,
 * because none of them is a given. Every number recalculates the plan at once.
 */

function Count({ value, onChange, max = MAX_CREDITS, label, onNote }: { value: number; onChange: (n: number) => void; max?: number; label: string; onNote?: (note: string | undefined) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const set = (n: number) => {
    const next = Math.min(Math.max(n, 0), max);
    setText(String(next));
    onNote?.(undefined);
    if (next !== value) onChange(next);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step: Record<string, number> = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
    if (event.key in step) {
      event.preventDefault();
      set(value + step[event.key]);
    }
  };
  return (
    <span className={s.count}>
      <button type="button" className={s.step} aria-label={`One less: ${label}`} disabled={value <= 0} onClick={() => set(value - 1)}>
        −
      </button>
      <input
        className={s.countInput}
        inputMode="numeric"
        aria-label={label}
        value={text}
        size={2}
        onKeyDown={onKeyDown}
        onChange={(event) => {
          setText(event.target.value);
          const read = wholeCredits(event.target.value, max);
          if (!read.note && event.target.value.trim() !== "") {
            onNote?.(undefined);
            if (read.value !== value) onChange(read.value);
          }
        }}
        onBlur={() => {
          const read = wholeCredits(text, max);
          onNote?.(read.note);
          setText(String(read.value));
          if (read.value !== value) onChange(read.value);
        }}
      />
      <button type="button" className={s.step} aria-label={`One more: ${label}`} disabled={value >= max} onClick={() => set(value + 1)}>
        +
      </button>
    </span>
  );
}

/** One segment per credit: used, left, kept back; dotted when it is only a what-if. */
function Segments({ total, used, reserved, conditional, category }: { total: number; used: number; reserved: number; conditional: boolean; category: Category }) {
  const shown = Math.min(total, 30);
  const scale = total > 30 ? 30 / total : 1;
  const u = Math.round(used * scale);
  const r = Math.round(reserved * scale);
  return (
    <span className={s.segments} data-kind={category} data-conditional={conditional || undefined} aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => (
        <i key={i} data-state={i < u ? "used" : i >= shown - r ? "reserved" : "left"} />
      ))}
      {total > 30 && <span className={s.segMore}>…</span>}
    </span>
  );
}

function statusOf(category: Category, config: CategoryConfig, used: number, mode: Mode, notes: PoolNote[]): string {
  const conditional = isConditional(category, config);
  const note = notes.find((n) => n.category === category);
  if (category === "birthday" && note) return note.text;
  if (conditional) return config.shared ? "never scheduled · comes out of your vacation days" : "never scheduled · shown as “if you need it” days";
  if (mode === "model" && category !== "vacation") return "not used";
  const available = Math.max(0, config.credits - config.reserved) + (config.renews > 0 ? config.renews : 0);
  const left = Math.max(0, config.credits - config.reserved - used);
  if (available === 0) return config.reserved > 0 ? "all kept back" : "none to plan";
  return `${used} planned${left > 0 ? ` · ${left} left` : ""}${config.reserved > 0 ? ` · ${config.reserved} kept back` : ""}${note ? ` · ${note.text}` : ""}`;
}

function Birthday({ value, onChange }: { value: BirthdayConfig | null; onChange: (b: BirthdayConfig | null) => void }) {
  const id = useId();
  const b: BirthdayConfig = value ?? { month: 0, day: 0, policy: "day", fallback: "none", leap: "feb28" };
  const set = (patch: Partial<BirthdayConfig>) => {
    const next = { ...b, ...patch };
    if (next.month && next.day > daysInMonth(2028, next.month)) next.day = daysInMonth(2028, next.month);
    onChange(next);
  };
  return (
    <div className={s.more}>
      <span className={s.moreRow}>
        <label htmlFor={`${id}-m`}>Your birthday</label>
        <select id={`${id}-m`} className={s.select} value={b.month || ""} onChange={(e) => set({ month: Number(e.target.value) })}>
          <option value="">month</option>
          {MONTH_NAMES.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
        <select aria-label="Day of the month" className={s.select} value={b.day || ""} onChange={(e) => set({ day: Number(e.target.value) })}>
          <option value="">day</option>
          {Array.from({ length: b.month ? daysInMonth(2028, b.month) : 31 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
        <span className={s.dim}>No year. It's none of the algorithm's business.</span>
      </span>
      <span className={s.moreRow}>
        <label htmlFor={`${id}-p`}>Your employer lets you take it</label>
        <select id={`${id}-p`} className={s.select} value={b.policy} onChange={(e) => set({ policy: e.target.value as BirthdayConfig["policy"] })}>
          {BIRTHDAY_POLICIES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </span>
      {b.policy === "day" && (
        <span className={s.moreRow}>
          <label htmlFor={`${id}-f`}>When it falls on a day off</label>
          <select id={`${id}-f`} className={s.select} value={b.fallback} onChange={(e) => set({ fallback: e.target.value as BirthdayConfig["fallback"] })}>
            {BIRTHDAY_FALLBACKS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <span className={s.dim}>Only if your policy says so.</span>
        </span>
      )}
      {b.month === 2 && b.day === 29 && (
        <span className={s.moreRow}>
          <label htmlFor={`${id}-l`}>In years without a 29 February</label>
          <select id={`${id}-l`} className={s.select} value={b.leap} onChange={(e) => set({ leap: e.target.value === "mar1" ? "mar1" : "feb28" })}>
            <option value="feb28">28 February</option>
            <option value="mar1">1 March</option>
          </select>
        </span>
      )}
    </div>
  );
}

function Advanced({ category, config, onChange }: { category: Category; config: CategoryConfig; onChange: (patch: Partial<CategoryConfig>) => void }) {
  const id = useId();
  const info = CATEGORY[category];
  const conditional = isConditional(category, config);
  return (
    <div className={s.more}>
      {!conditional && category !== "birthday" && (
        <>
          <span className={s.moreRow}>
            <span>Keep back</span>
            <Count value={config.reserved} max={config.credits} label={`${info.name} kept back`} onChange={(n) => onChange({ reserved: n })} />
            <span className={s.dim}>never planned: for whatever comes up.</span>
          </span>
          <span className={s.moreRow}>
            <label htmlFor={`${id}-x`}>Expires on</label>
            <input id={`${id}-x`} type="date" className={s.date} value={config.expires} onChange={(e) => onChange({ expires: e.target.value })} />
            {config.expires && (
              <button type="button" className={s.action} onClick={() => onChange({ expires: "" })}>
                never
              </button>
            )}
          </span>
          <span className={s.moreRow}>
            <span>Every 1 January, another</span>
            <Count value={config.renews} label={`${info.name} granted each 1 January`} onChange={(n) => onChange({ renews: n })} />
            <span className={s.dim}>usable from that day.</span>
          </span>
        </>
      )}
      {info.switchable && (
        <label className={s.moreRow}>
          <input type="checkbox" checked={config.conditional} onChange={(e) => onChange({ conditional: e.target.checked })} />
          <span>Only when something happens: never plan it</span>
        </label>
      )}
      {(category === "sick" || category === "emergency") && (
        <label className={s.moreRow}>
          <input type="checkbox" checked={config.shared} onChange={(e) => onChange({ shared: e.target.checked })} />
          <span>Comes out of vacation leave's balance (one shared count)</span>
        </label>
      )}
      {conditional && <span className={s.dim}>Never scheduled. Shown only as what it could add next to your breaks, if you ever need it.</span>}
    </div>
  );
}

export function Arsenal({
  value,
  onChange,
  used,
  mode,
  notes,
  bare = false,
}: {
  value: ArsenalValue;
  onChange: (next: ArsenalValue) => void;
  /** Credits the current plan spends, by kind. */
  used: Partial<Record<Category, number>>;
  mode: Mode;
  notes: PoolNote[];
  /** Inside the settings line's panel: always open, no heading of its own. */
  bare?: boolean;
}) {
  const [open, setOpen] = useState(bare);
  const [more, setMore] = useState<Category | null>(null);
  const [note, setNote] = useState<{ category: Category; text: string } | null>(null);
  const on = CATEGORIES.filter((c) => value.leave[c].on);
  const off = CATEGORIES.filter((c) => !value.leave[c].on);
  const setCategory = (category: Category, patch: Partial<CategoryConfig>) => onChange({ ...value, leave: { ...value.leave, [category]: { ...value.leave[category], ...patch } } });
  const add = (category: Category) => {
    setCategory(category, { on: true, credits: Math.max(value.leave[category].credits, 1) });
    if (category === "birthday") setMore("birthday");
  };

  const summary = on.map((c) => {
    const config = value.leave[c];
    const n = c === "birthday" ? (value.birthday ? 1 : 0) : config.credits;
    return `${n} ${CATEGORY[c].short}${isConditional(c, config) ? " (what-if)" : ""}`;
  });

  return (
    <section className={s.arsenal} aria-label="Your leave arsenal">
      {!bare && (
      <div className={s.arsenalHead}>
        <h3 className={s.arsenalTitle}>Your leave arsenal</h3>
        {!open && (
          <span className={s.arsenalSum}>
            {summary.join(" · ")}
            {off.length > 0 && on.length === 1 && <span className={s.dim}> · birthday, wellness, sick… are yours to add</span>}
          </span>
        )}
        <button type="button" className={s.action} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "fold" : "configure"}
        </button>
      </div>
      )}
      {open && (
        <>
          <ul className={s.ledger}>
            {on.map((category) => {
              const config = value.leave[category];
              const info = CATEGORY[category];
              const conditional = isConditional(category, config);
              const count = category === "birthday" ? (value.birthday ? config.credits : 0) : config.credits;
              return (
                <li key={category} className={s.line} data-kind={category} data-conditional={conditional || undefined}>
                  <span className={s.lineGlyph} aria-hidden="true">
                    {info.glyph}
                  </span>
                  <span className={s.lineName}>
                    {info.name}
                    <span className={s.lineLine}>{info.line}</span>
                  </span>
                  {category === "birthday" ? (
                    <label className={s.lineToggle}>
                      <input type="checkbox" checked={config.credits > 0} onChange={(e) => setCategory("birthday", { credits: e.target.checked ? 1 : 0 })} />
                      <span>this year's still unused</span>
                    </label>
                  ) : config.shared ? (
                    <span className={s.dim}>shared</span>
                  ) : category === "vacation" && bare ? (
                    <span className={s.dim}>{config.credits} · set above</span>
                  ) : (
                    <Count
                      value={config.credits}
                      label={`${info.name}, days available`}
                      onChange={(n) => setCategory(category, { credits: n, reserved: Math.min(config.reserved, n) })}
                      onNote={(text) => setNote(text ? { category, text } : null)}
                    />
                  )}
                  <Segments total={category === "birthday" ? count : config.shared ? 0 : config.credits} used={used[category] ?? 0} reserved={config.reserved} conditional={conditional} category={category} />
                  <span className={s.lineStatus}>{statusOf(category, config, used[category] ?? 0, mode, notes)}</span>
                  <span className={s.lineTools}>
                    <button type="button" className={s.action} aria-expanded={more === category} onClick={() => setMore(more === category ? null : category)}>
                      {more === category ? "less" : "rules"}
                    </button>
                    {category !== "vacation" && (
                      <button type="button" className={s.action} onClick={() => setCategory(category, { on: false })} aria-label={`Remove ${info.name}`}>
                        remove
                      </button>
                    )}
                  </span>
                  {note?.category === category && <span className={s.lineNote}>{note.text}</span>}
                  {more === category &&
                    (category === "birthday" ? (
                      <Birthday value={value.birthday} onChange={(b) => onChange({ ...value, birthday: b })} />
                    ) : (
                      <Advanced category={category} config={config} onChange={(patch) => setCategory(category, patch)} />
                    ))}
                </li>
              );
            })}
          </ul>
          {off.length > 0 && (
            <p className={s.addLine}>
              <span className={s.dim}>Add what your employer gives you:</span>
              {off.map((category) => (
                <button key={category} type="button" className={s.add} onClick={() => add(category)}>
                  + {CATEGORY[category].short}
                </button>
              ))}
            </p>
          )}
          <p className={s.footnote}>
            Birthday, wellness, compensatory and other leave are planned like vacation days. Sick and emergency leave are never scheduled (nobody plans being sick); the page shows what they could add next to your breaks, and never counts it. Whole days only. Nothing here leaves this device.
          </p>
        </>
      )}
    </section>
  );
}

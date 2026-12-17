import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { MONTH_NAMES, daysInMonth } from "../lib/days";
import type { Balance } from "./around";
import { BIRTHDAY_FALLBACKS, BIRTHDAY_POLICIES, CATEGORIES, CATEGORY, MAX_CREDITS, planCap, wholeCredits, withPreset, type Arsenal, type BirthdayConfig, type Category, type CategoryConfig, type PoolNote, type Preset } from "./leave";
import p from "./play.module.css";

/**
 * The leave you have, and how much of it the plan may use, as one compact
 * ledger: a row per kind with what's available, how much the optimizer may
 * place ("plan up to"), what is scheduled (by hand and by the optimizer)
 * and what stays protected. The bar under the numbers is a picture of the
 * same four numbers, not a control. Rare settings (expiry, renewals, a
 * shared balance, the birthday's rules) open inside their own row.
 */

function Count({ value, onChange, max = MAX_CREDITS, label }: { value: number; onChange: (n: number) => void; max?: number; label: string }) {
  const [text, setText] = useState(String(value));
  const [note, setNote] = useState<string | undefined>();
  useEffect(() => setText(String(value)), [value]);
  const set = (n: number) => {
    const next = Math.min(Math.max(n, 0), max);
    setText(String(next));
    setNote(undefined);
    if (next !== value) onChange(next);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step: Record<string, number> = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
    if (event.key in step) {
      event.preventDefault();
      set(value + step[event.key]);
    } else if (event.key === "Enter") event.currentTarget.blur();
  };
  return (
    <span className={p.count}>
      <button type="button" className={p.countStep} aria-label={`One less: ${label}`} disabled={value <= 0} onClick={() => set(value - 1)}>
        −
      </button>
      <input
        className={p.countInput}
        inputMode="numeric"
        aria-label={label}
        value={text}
        size={2}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={onKeyDown}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const read = wholeCredits(text, max);
          setNote(read.note);
          // an empty field or a stray letter keeps the credits as they were, as the balance does
          if (!text.trim() || !Number.isFinite(Number(text.trim().replace(",", ".")))) {
            setText(String(value));
            return;
          }
          setText(String(read.value));
          if (read.value !== value) onChange(read.value);
        }}
      />
      <button type="button" className={p.countStep} aria-label={`One more: ${label}`} disabled={value >= max} onClick={() => set(value + 1)}>
        +
      </button>
      {note && (
        <span className={p.countNote} role="status">
          {note}
        </span>
      )}
    </span>
  );
}

/** The four numbers as one bar: fixed, placed, room left, protected. A picture, not a control. */
function Bar({ b, category }: { b: Balance; category: Category }) {
  const total = Math.max(b.total, 1);
  const parts: [string, number][] = [
    ["fixed", b.fixed],
    ["auto", b.auto],
    ["room", b.unallocated],
    ["kept", b.kept],
  ];
  return (
    <span className={p.bar} data-kind={category} role="img" aria-label={`${b.fixed + b.auto} scheduled (${b.fixed} by hand), ${b.unallocated} unused, ${b.kept} protected, of ${b.total}`}>
      {parts.map(([part, n]) => (n > 0 ? <i key={part} data-part={part} style={{ flexGrow: n / total }} /> : null))}
    </span>
  );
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
    <div className={p.rules}>
      <span className={p.rule}>
        <label htmlFor={`${id}-m`}>Your birthday</label>
        <select id={`${id}-m`} className={p.select} value={b.month || ""} onChange={(e) => set({ month: Number(e.target.value) })}>
          <option value="">month</option>
          {MONTH_NAMES.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
        <select aria-label="Day of the month" className={p.select} value={b.day || ""} onChange={(e) => set({ day: Number(e.target.value) })}>
          <option value="">day</option>
          {Array.from({ length: b.month ? daysInMonth(2028, b.month) : 31 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
        <span className={p.hint}>No year. It's none of the algorithm's business.</span>
      </span>
      <span className={p.rule}>
        <label htmlFor={`${id}-p`}>Your employer lets you take it</label>
        <select id={`${id}-p`} className={p.select} value={b.policy} onChange={(e) => set({ policy: e.target.value as BirthdayConfig["policy"] })}>
          {BIRTHDAY_POLICIES.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </span>
      {b.policy === "day" && (
        <span className={p.rule}>
          <label htmlFor={`${id}-f`}>When it falls on a day off</label>
          <select id={`${id}-f`} className={p.select} value={b.fallback} onChange={(e) => set({ fallback: e.target.value as BirthdayConfig["fallback"] })}>
            {BIRTHDAY_FALLBACKS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
          <span className={p.hint}>Only if your policy says so.</span>
        </span>
      )}
      {b.month === 2 && b.day === 29 && (
        <span className={p.rule}>
          <label htmlFor={`${id}-l`}>In years without a 29 February</label>
          <select id={`${id}-l`} className={p.select} value={b.leap} onChange={(e) => set({ leap: e.target.value === "mar1" ? "mar1" : "feb28" })}>
            <option value="feb28">28 February</option>
            <option value="mar1">1 March</option>
          </select>
        </span>
      )}
    </div>
  );
}

function Rules({ category, config, onChange }: { category: Category; config: CategoryConfig; onChange: (patch: Partial<CategoryConfig>) => void }) {
  const id = useId();
  const info = CATEGORY[category];
  return (
    <div className={p.rules}>
      <span className={p.rule}>
        <label htmlFor={`${id}-x`}>Expires on</label>
        <input id={`${id}-x`} type="date" className={p.date} value={config.expires} onChange={(e) => onChange({ expires: e.target.value })} />
        {config.expires ? (
          <button type="button" className={p.link} onClick={() => onChange({ expires: "" })}>
            never
          </button>
        ) : (
          <span className={p.hint}>never, as far as you know</span>
        )}
      </span>
      <span className={p.rule}>
        <span>Every 1 January, another</span>
        <Count value={config.renews} label={`${info.name} granted each 1 January`} onChange={(n) => onChange({ renews: n })} />
        <span className={p.hint}>usable from that day, when the plan reaches it.</span>
      </span>
      {(category === "sick" || category === "emergency") && (
        <label className={p.rule}>
          <input type="checkbox" checked={config.shared} onChange={(e) => onChange({ shared: e.target.checked })} />
          <span>Comes out of vacation leave's balance (one shared count)</span>
        </label>
      )}
      {category === "sick" && !config.shared && (
        <label className={p.rule}>
          <input type="checkbox" checked={config.recovery === true} onChange={(e) => onChange({ recovery: e.target.checked })} />
          <span>Can also be used for recovery days</span>
          <span className={p.hint}>only if your employer's policy says so; suggestions stay within the plan's share.</span>
        </label>
      )}
    </div>
  );
}

export function Allocation({
  value,
  onChange,
  preset,
  onCustom,
  balances,
  notes,
}: {
  value: Arsenal;
  onChange: (next: Arsenal) => void;
  preset: Preset;
  /** Adjusting "plan up to" by hand: becomes Custom, starting from the preset's numbers. */
  onCustom: (next: Arsenal) => void;
  balances: Partial<Record<Category, Balance>>;
  notes: PoolNote[];
}) {
  const [open, setOpen] = useState<Category | null>(null);
  const on = CATEGORIES.filter((c) => value.leave[c].on);
  const off = CATEGORIES.filter((c) => !value.leave[c].on);
  const patch = (arsenal: Arsenal, category: Category, change: Partial<CategoryConfig>): Arsenal => ({ ...arsenal, leave: { ...arsenal.leave, [category]: { ...arsenal.leave[category], ...change } } });
  const set = (category: Category, change: Partial<CategoryConfig>) => onChange(patch(value, category, change));
  const add = (category: Category) => {
    set(category, { on: true, credits: Math.max(value.leave[category].credits, 1) });
    if (category === "birthday") setOpen("birthday");
  };
  return (
    <div className={p.alloc}>
      <div className={p.allocTable} role="table" aria-label="Your leave">
        <div className={p.allocHead} role="row">
          <span role="columnheader">leave</span>
          <span role="columnheader">available</span>
          <span role="columnheader">plan up to</span>
          <span role="columnheader">scheduled</span>
          <span role="columnheader">protected</span>
          <span role="columnheader">
            <span className="visually-hidden">Settings</span>
          </span>
        </div>
        {on.map((category) => {
          const config = value.leave[category];
          const info = CATEGORY[category];
          const b = balances[category];
          const cap = planCap(category, config, preset);
          const note = notes.find((n) => n.category === category);
          const birthday = category === "birthday";
          return (
            <div key={category} className={p.allocRow} role="row" data-kind={category} data-open={open === category || undefined}>
              <span className={p.allocName} role="rowheader">
                <span className={p.kindGlyph} aria-hidden="true">
                  {info.glyph}
                </span>
                <span>
                  {info.name}
                  <span className={p.allocLine}>{note ? note.text : info.line}</span>
                </span>
              </span>
              <span role="cell" className={p.allocCell} data-label="available">
                {birthday ? (
                  <label className={p.toggle}>
                    <input type="checkbox" checked={config.credits > 0} onChange={(e) => set("birthday", { credits: e.target.checked ? 1 : 0 })} />
                    <span>{config.credits > 0 ? "1, unused" : "used already"}</span>
                  </label>
                ) : config.shared ? (
                  <span className={p.hint}>shared with vacation</span>
                ) : (
                  <Count value={config.credits} label={`${info.name}, days available`} onChange={(n) => set(category, { credits: n, reserved: Math.min(config.reserved, n) })} />
                )}
              </span>
              <span role="cell" className={p.allocCell} data-label="plan up to">
                {birthday || config.shared ? (
                  <span className={p.num}>{birthday ? config.credits : "–"}</span>
                ) : (
                  <Count
                    value={cap}
                    max={config.credits}
                    label={`${info.name}: how many the plan may use`}
                    onChange={(n) => {
                      // from the preset's numbers, so nothing else moves
                      const base = withPreset(value, preset);
                      onCustom(patch(base, category, { reserved: config.credits - n }));
                    }}
                  />
                )}
              </span>
              <span role="cell" className={p.allocCell} data-label="scheduled">
                <span className={p.num}>{b ? b.fixed + b.auto : 0}</span>
                {b && b.fixed > 0 && <span className={p.hint}> ({b.fixed} by hand)</span>}
              </span>
              <span role="cell" className={p.allocCell} data-label="protected">
                <span className={p.num}>{b ? b.kept : 0}</span>
                {b && b.unallocated > 0 && <span className={p.hint}> +{b.unallocated} unused</span>}
              </span>
              <span role="cell" className={p.allocTools}>
                <button type="button" className={p.disclose} aria-expanded={open === category} aria-label={`${info.name} settings`} onClick={() => setOpen(open === category ? null : category)}>
                  <span aria-hidden="true">⌄</span>
                </button>
              </span>
              {b && b.total > 0 && <Bar b={b} category={category} />}
              {open === category && (
                <div className={p.allocMore}>
                  {birthday ? <Birthday value={value.birthday} onChange={(x) => onChange({ ...value, birthday: x })} /> : <Rules category={category} config={config} onChange={(change) => set(category, change)} />}
                  {category !== "vacation" && (
                    <button type="button" className={p.link} onClick={() => set(category, { on: false })}>
                      remove {info.name.toLowerCase()}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {off.length > 0 && (
        <p className={p.addLine}>
          <span className={p.hint}>Add what your employer gives you</span>
          {off.map((category) => (
            <button key={category} type="button" className={p.add} onClick={() => add(category)}>
              + {CATEGORY[category].short}
            </button>
          ))}
        </p>
      )}
      <p className={p.hint}>Whole days only. Dates you pick by hand may use protected credits too; the optimizer never does. Nothing here leaves this device.</p>
    </div>
  );
}

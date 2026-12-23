import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { MONTH_NAMES, MONTHS, daysInMonth, shortDate } from "../lib/days";
import { BIRTHDAY_POLICIES, CATEGORY, MAX_CREDITS, planCap, suggestible, wholeCredits, withPreset, type Arsenal, type BirthdayConfig, type Category, type CategoryConfig, type PoolNote, type Preset } from "./leave";
import type { Left, Standing } from "./standing";
import n from "./now.module.css";

/**
 * Your leave, as a short list: a row per kind you have, with the days in hand
 * today as a number you can type or step (leave taken since it was typed is
 * already out of it: standing.ts), and what is left once the saved plan is
 * taken out. Vacation leave also says what each January adds, because the
 * calendar reaches into next year. A kind's other rules (how much of it may
 * be suggested, an expiry, a shared balance) show only while that kind is
 * being edited.
 * Sick leave is never suggested unless the visitor says their employer
 * allows planned recovery days; emergency leave never is. Either can still
 * be filed by hand on a date.
 */

/** The order people think in: what everyone has, then what many have. */
const ORDER: readonly Category[] = ["vacation", "sick", "birthday", "emergency", "wellness", "compensatory", "other"];
/** A new kind starts with a plausible number, selected for typing over. */
const STARTS: Record<Category, number> = { vacation: 5, sick: 5, birthday: 1, emergency: 3, wellness: 2, compensatory: 1, other: 1 };

export function Count({ value, onChange, max = MAX_CREDITS, label, focus }: { value: number; onChange: (n: number) => void; max?: number; label: string; focus?: boolean }) {
  const [text, setText] = useState(String(value));
  const [note, setNote] = useState<string | undefined>();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => setText(String(value)), [value]);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  const set = (next: number) => {
    const to = Math.min(Math.max(next, 0), max);
    setText(String(to));
    setNote(undefined);
    if (to !== value) onChange(to);
  };
  const commit = () => {
    const read = wholeCredits(text, max);
    setNote(read.note);
    // an empty field or a stray letter keeps the days as they were
    if (!text.trim() || !Number.isFinite(Number(text.trim().replace(",", ".")))) {
      setText(String(value));
      return;
    }
    setText(String(read.value));
    if (read.value !== value) onChange(read.value);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step: Record<string, number> = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
    if (event.key in step) {
      event.preventDefault();
      set(value + step[event.key]);
    } else if (event.key === "Enter") commit();
    else if (event.key === "Escape") setText(String(value));
  };
  return (
    <span className={n.count}>
      <button type="button" className={n.step} aria-label={`One less: ${label}`} disabled={value <= 0} onClick={() => set(value - 1)}>
        −
      </button>
      <input ref={ref} className={n.number} inputMode="numeric" aria-label={label} value={text} size={2} onFocus={(event) => event.currentTarget.select()} onKeyDown={onKeyDown} onChange={(event) => setText(event.target.value)} onBlur={commit} />
      <button type="button" className={n.step} aria-label={`One more: ${label}`} disabled={value >= max} onClick={() => set(value + 1)}>
        +
      </button>
      {note && (
        <span className={n.countNote} role="status">
          {note}
        </span>
      )}
    </span>
  );
}

export function Leave({
  value,
  onChange,
  preset,
  onCustom,
  left,
  taken,
  notes,
}: {
  /** The balances as they stand today. */
  value: Arsenal;
  onChange: (next: Arsenal) => void;
  preset: Preset;
  /** A kind's "may be suggested" number set by hand: every kind keeps its numbers from here on. */
  onCustom: (next: Arsenal) => void;
  /** What the saved plan leaves of each kind. */
  left: Partial<Record<Category, Left>>;
  /** Days taken since each number was typed. */
  taken: Standing["taken"];
  notes: PoolNote[];
}) {
  const id = useId();
  const [open, setOpen] = useState<Category | null>(null);
  const [fresh, setFresh] = useState<Category | null>(null);
  const on = ORDER.filter((c) => value.leave[c].on);
  const off = ORDER.filter((c) => !value.leave[c].on);
  const patch = (arsenal: Arsenal, category: Category, change: Partial<CategoryConfig>): Arsenal => ({ ...arsenal, leave: { ...arsenal.leave, [category]: { ...arsenal.leave[category], ...change } } });
  const set = (category: Category, change: Partial<CategoryConfig>) => onChange(patch(value, category, change));
  const birthday = value.birthday ?? { month: 0, day: 0, policy: "day" as const };
  const setBirthday = (change: Partial<BirthdayConfig>) => {
    const next = { ...birthday, ...change };
    if (next.month && next.day > daysInMonth(2028, next.month)) next.day = daysInMonth(2028, next.month);
    onChange({ ...value, birthday: next });
  };
  const opened = open && value.leave[open].on ? open : null;
  const yearly = (category: Category) => (
    <span className={n.rule}>
      <span>Every 1 January, another</span>
      <Count value={value.leave[category].renews} label={`${CATEGORY[category].name} granted each 1 January`} onChange={(v) => set(category, { renews: v })} />
    </span>
  );
  return (
    <div className={n.leave}>
      <ul className={n.kinds}>
        {on.map((category) => {
          const config = value.leave[category];
          const info = CATEGORY[category];
          const hand = left[category]?.hand;
          const note = notes.find((x) => x.category === category);
          const cap = planCap(category, config, preset);
          const used = hand ? hand.total - hand.left : 0;
          const gone = taken[category];
          const isBirthday = category === "birthday";
          const unset = isBirthday && !(birthday.month && birthday.day);
          const editing = opened === category;
          const status = unset
            ? "When is it? No year needed."
            : note
              ? note.text
              : config.shared
                ? "comes out of your vacation days"
                : isBirthday
                  ? config.credits === 0
                    ? "this year's is used"
                    : used > 0
                      ? "in your plan"
                      : "1 day, yours by right"
                  : [
                      config.credits === 0 ? (gone ? "none left" : "how many days?") : `${Math.max(0, config.credits - used)} left`,
                      used > 0 ? `${used} in your plan` : "",
                      gone ? `${gone.days} taken since ${shortDate(gone.since)}` : "",
                      config.credits === 0 ? "" : !suggestible(category, config) ? "never suggested" : config.credits - cap > 0 ? `${config.credits - cap} kept back` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ");
          return (
            <li key={category} className={n.kind} data-kind={category} data-open={editing || undefined}>
              <span className={n.kindName}>{info.name}</span>
              {isBirthday ? (
                <span className={n.kindDate}>
                  <select aria-label="Birthday month" className={n.select} value={birthday.month || ""} onChange={(e) => setBirthday({ month: Number(e.target.value) })}>
                    <option value="">month</option>
                    {MONTH_NAMES.map((m, i) => (
                      <option key={m} value={i + 1}>
                        {MONTHS[i]}
                      </option>
                    ))}
                  </select>
                  <select aria-label="Birthday day" className={n.select} value={birthday.day || ""} onChange={(e) => setBirthday({ day: Number(e.target.value) })}>
                    <option value="">day</option>
                    {Array.from({ length: birthday.month ? daysInMonth(2028, birthday.month) : 31 }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                </span>
              ) : config.shared ? (
                <span />
              ) : (
                <Count value={config.credits} focus={fresh === category} label={category === "vacation" ? "Vacation days you have left" : `${info.name}: days you have`} onChange={(v) => set(category, { credits: v, reserved: Math.min(config.reserved, v) })} />
              )}
              <span className={n.kindStatus} data-alarm={unset || undefined}>
                {status}
              </span>
              <button type="button" className={n.link} aria-expanded={editing} aria-controls={editing ? `${id}-${category}` : undefined} aria-label={`${info.name}: rules`} onClick={() => setOpen(editing ? null : category)}>
                {editing ? "done" : "rules"}
              </button>
              {category === "vacation" && <span className={n.yearly}>{yearly(category)}</span>}
              {editing && (
                <div id={`${id}-${category}`} className={n.rules} role="group" aria-label={`${info.name}: rules`}>
                  {isBirthday ? (
                    <>
                      <label className={n.rule}>
                        <span>My employer lets me use it</span>
                        <select className={n.select} value={birthday.policy} onChange={(e) => setBirthday({ policy: e.target.value as BirthdayConfig["policy"] })}>
                          {BIRTHDAY_POLICIES.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={n.rule}>
                        <input type="checkbox" checked={config.credits === 0} onChange={(e) => set("birthday", { credits: e.target.checked ? 0 : 1 })} />
                        <span>I've used this year's already</span>
                      </label>
                    </>
                  ) : (
                    <>
                      {category === "sick" && !config.shared && (
                        <label className={n.rule}>
                          <input type="checkbox" checked={config.recovery === true} onChange={(e) => set("sick", { recovery: e.target.checked })} />
                          <span>My employer allows planned recovery days on sick leave</span>
                        </label>
                      )}
                      {category === "sick" && !config.shared && !config.recovery && <p className={n.ruleNote}>Until then it is never suggested: it stays for when you are unwell. You can still file one by hand on a date.</p>}
                      {category === "emergency" && <p className={n.ruleNote}>Never suggested: it is for emergencies. You can still file one by hand on a date.</p>}
                      {!config.shared && suggestible(category, config) && config.credits > 0 && (
                        <span className={n.rule}>
                          <span>Suggestions may use up to</span>
                          <Count
                            value={cap}
                            max={config.credits}
                            label={`${info.name}: how many suggestions may use`}
                            onChange={(v) => {
                              // from the numbers as they are now, so no other kind moves
                              onCustom(patch(withPreset(value, preset), category, { reserved: config.credits - v }));
                            }}
                          />
                          <span className={n.dim}>of {config.credits}</span>
                        </span>
                      )}
                      {!config.shared && (
                        <>
                          <label className={n.rule}>
                            <span>Expires on</span>
                            <input type="date" className={n.select} value={config.expires} onChange={(e) => set(category, { expires: e.target.value })} />
                            {config.expires && (
                              <button type="button" className={n.link} onClick={() => set(category, { expires: "" })}>
                                never
                              </button>
                            )}
                          </label>
                          {category !== "vacation" && yearly(category)}
                        </>
                      )}
                      {(category === "sick" || category === "emergency") && (
                        <label className={n.rule}>
                          <input type="checkbox" checked={config.shared} onChange={(e) => set(category, { shared: e.target.checked })} />
                          <span>Comes out of my vacation days</span>
                        </label>
                      )}
                    </>
                  )}
                  {category !== "vacation" && (
                    <button
                      type="button"
                      className={n.link}
                      onClick={() => {
                        set(category, { on: false });
                        setOpen(null);
                      }}
                    >
                      remove {info.name.toLowerCase()}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {off.length > 0 && (
        <label className={n.addKind}>
          <span>Add a leave type</span>
          <select
            className={n.select}
            value=""
            aria-label="Add a leave type your employer gives you"
            onChange={(e) => {
              const category = e.target.value as Category;
              if (!category) return;
              set(category, { on: true, credits: value.leave[category].credits || STARTS[category] });
              setFresh(category);
              setOpen(category === "birthday" || category === "sick" ? category : null);
            }}
          >
            <option value="">choose…</option>
            {off.map((category) => (
              <option key={category} value={category}>
                {CATEGORY[category].name}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className={n.ruleNote}>Whole days only. Plan according to your workplace's leave policy.</p>
    </div>
  );
}

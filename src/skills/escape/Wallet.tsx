import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { MONTH_NAMES, MONTHS, daysInMonth } from "../lib/days";
import type { Balance } from "./around";
import { BIRTHDAY_POLICIES, CATEGORY, MAX_CREDITS, PRESETS, planCap, wholeCredits, withPreset, type Arsenal, type BirthdayConfig, type Category, type CategoryConfig, type PoolNote, type Preset } from "./leave";
import w from "./wallet.module.css";

/**
 * Your leave, as cards: the one place leave is set up, always on the page.
 * A card per kind you have (how many days, and a row of dots, one per day:
 * filled ones the plan may use, hollow ones it leaves alone; tap a dot to
 * move the line). Kinds you don't have yet are one tap away beside them.
 * The birthday card asks only for the date. Rare rules (an expiry, a yearly
 * grant, a shared balance) open under the cards from a card's "more".
 */

/** The order people think in: what everyone has, then what many have. */
const ORDER: readonly Category[] = ["vacation", "sick", "birthday", "emergency", "wellness", "compensatory", "other"];
/** A new card starts with a plausible number, selected for typing over. */
const STARTS: Record<Category, number> = { vacation: 5, sick: 5, birthday: 1, emergency: 3, wellness: 2, compensatory: 1, other: 1 };
/** Past this many days a row of dots stops being a picture. */
const DOTS_MAX = 24;

function Count({ value, onChange, max = MAX_CREDITS, label, focus }: { value: number; onChange: (n: number) => void; max?: number; label: string; focus?: boolean }) {
  const [text, setText] = useState(String(value));
  const [note, setNote] = useState<string | undefined>();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => setText(String(value)), [value]);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  const set = (n: number) => {
    const next = Math.min(Math.max(n, 0), max);
    setText(String(next));
    setNote(undefined);
    if (next !== value) onChange(next);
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
    <span className={w.count}>
      <button type="button" className={w.step} aria-label={`One less: ${label}`} disabled={value <= 0} onClick={() => set(value - 1)}>
        −
      </button>
      <input
        ref={ref}
        className={w.number}
        inputMode="numeric"
        aria-label={label}
        value={text}
        size={2}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={onKeyDown}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
      />
      <button type="button" className={w.step} aria-label={`One more: ${label}`} disabled={value >= max} onClick={() => set(value + 1)}>
        +
      </button>
      {note && (
        <span className={w.note} role="status">
          {note}
        </span>
      )}
    </span>
  );
}

/**
 * A dot per day: solid ones are in the plan, ringed ones the plan may still
 * use, hollow ones are kept back. Tapping a dot moves the line between "may
 * use" and "kept"; it is a slider, so the arrow keys move it too.
 */
function Dots({ total, cap, used, label, onCap }: { total: number; cap: number; used: number; label: string; onCap: (n: number) => void }) {
  const set = (n: number) => {
    const next = Math.min(Math.max(n, 0), total);
    if (next !== cap) onCap(next);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
    if (event.key in step) set(cap + step[event.key]);
    else if (event.key === "Home") set(0);
    else if (event.key === "End") set(total);
    else return;
    event.preventDefault();
  };
  if (total > DOTS_MAX)
    return (
      <span className={w.capLine}>
        plan may use <Count value={cap} max={total} label={label} onChange={onCap} />
      </span>
    );
  return (
    <span className={w.dots} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={cap} aria-valuetext={`${cap} of ${total}`} onKeyDown={onKeyDown}>
      {Array.from({ length: total }, (_, i) => (
        <i
          key={i}
          data-state={i < used ? "used" : i < cap ? "spare" : "kept"}
          // tapping the last one the plan may use gives it back
          onClick={() => set(i + 1 === cap ? i : i + 1)}
        />
      ))}
    </span>
  );
}

function Rules({ category, config, onChange }: { category: Category; config: CategoryConfig; onChange: (patch: Partial<CategoryConfig>) => void }) {
  const id = useId();
  const info = CATEGORY[category];
  return (
    <>
      <span className={w.rule}>
        <label htmlFor={`${id}-x`}>Expires on</label>
        <input id={`${id}-x`} type="date" className={w.field} value={config.expires} onChange={(e) => onChange({ expires: e.target.value })} />
        {config.expires && (
          <button type="button" className={w.link} onClick={() => onChange({ expires: "" })}>
            never
          </button>
        )}
      </span>
      <span className={w.rule}>
        <span>Every 1 January, another</span>
        <Count value={config.renews} label={`${info.name} granted each 1 January`} onChange={(n) => onChange({ renews: n })} />
      </span>
      {(category === "sick" || category === "emergency") && (
        <label className={w.rule}>
          <input type="checkbox" checked={config.shared} onChange={(e) => onChange({ shared: e.target.checked })} />
          <span>Comes out of my vacation days</span>
        </label>
      )}
      {category === "sick" && !config.shared && (
        <label className={w.rule}>
          <input type="checkbox" checked={config.recovery === true} onChange={(e) => onChange({ recovery: e.target.checked })} />
          <span>My employer allows it for recovery days</span>
        </label>
      )}
    </>
  );
}

export function Wallet({
  value,
  onChange,
  preset,
  onCustom,
  balances,
  notes,
  birthdayOn,
  birthdayOffer,
}: {
  value: Arsenal;
  onChange: (next: Arsenal) => void;
  preset: Preset;
  /** Moving a card's line by hand: every card keeps its numbers from here on. */
  onCustom: (next: Arsenal) => void;
  balances: Partial<Record<Category, Balance>>;
  notes: PoolNote[];
  /** The date the plan files birthday leave on, in words ("Fri 12 Mar"). */
  birthdayOn?: string;
  /** The plan left the birthday's day unused (a lone day adds nothing to it): the day, and a way to take it anyway. */
  birthdayOffer?: { label: string; take: () => void };
}) {
  const [open, setOpen] = useState<Category | null>(null);
  const [fresh, setFresh] = useState<Category | null>(null);
  const on = ORDER.filter((c) => value.leave[c].on);
  const off = ORDER.filter((c) => !value.leave[c].on);
  const patch = (arsenal: Arsenal, category: Category, change: Partial<CategoryConfig>): Arsenal => ({ ...arsenal, leave: { ...arsenal.leave, [category]: { ...arsenal.leave[category], ...change } } });
  const set = (category: Category, change: Partial<CategoryConfig>) => onChange(patch(value, category, change));
  const add = (category: Category) => {
    set(category, { on: true, credits: value.leave[category].credits || STARTS[category] });
    setFresh(category);
    setOpen(null);
  };
  const birthday = value.birthday ?? { month: 0, day: 0, policy: "day" as const };
  const setBirthday = (change: Partial<BirthdayConfig>) => {
    const next = { ...birthday, ...change };
    if (next.month && next.day > daysInMonth(2028, next.month)) next.day = daysInMonth(2028, next.month);
    onChange({ ...value, birthday: next });
  };
  // how bold the plan is with sick leave, in the words the presets had
  const sick = value.leave.sick;
  const sickShare = sick.on && !sick.shared && sick.credits > 0 ? planCap("sick", sick, preset) / sick.credits : null;
  const stance = sickShare === null ? null : PRESETS.find((x) => x.id === (sickShare >= 0.7 ? "boss" : sickShare > 0 ? "strategic" : "model"))!;
  const protective = (["sick", "emergency"] as const).some((c) => value.leave[c].on && !value.leave[c].shared && planCap(c, value.leave[c], preset) > 0);
  const opened = open && value.leave[open].on ? open : null;
  return (
    <section className={w.wallet} aria-label="Your leave">
      <p className={w.label}>
        <span>Your leave</span>
        {stance && (
          <span className={w.stance} title={stance.line}>
            {stance.name}
          </span>
        )}
      </p>
      <div className={w.cards}>
        {on.map((category) => {
          const config = value.leave[category];
          const info = CATEGORY[category];
          const b = balances[category];
          const note = notes.find((n) => n.category === category);
          const cap = planCap(category, config, preset);
          const used = b ? b.fixed + b.auto : 0;
          const isBirthday = category === "birthday";
          const unset = isBirthday && !(birthday.month && birthday.day);
          return (
            <div key={category} className={w.card} data-kind={category} data-open={opened === category || undefined} data-unset={unset || undefined}>
              <p className={w.name}>
                <span className={w.glyph} aria-hidden="true">
                  {info.glyph}
                </span>
                {info.name}
                <button type="button" className={w.more} aria-expanded={opened === category} aria-label={`${info.name}: more`} onClick={() => setOpen(opened === category ? null : category)}>
                  ⋯
                </button>
              </p>
              {isBirthday ? (
                <>
                  <span className={w.date}>
                    <select aria-label="Birthday month" className={w.select} value={birthday.month || ""} onChange={(e) => setBirthday({ month: Number(e.target.value) })}>
                      <option value="">month</option>
                      {MONTH_NAMES.map((m, i) => (
                        <option key={m} value={i + 1}>
                          {MONTHS[i]}
                        </option>
                      ))}
                    </select>
                    <select aria-label="Birthday day" className={w.select} value={birthday.day || ""} onChange={(e) => setBirthday({ day: Number(e.target.value) })}>
                      <option value="">day</option>
                      {Array.from({ length: birthday.month ? daysInMonth(2028, birthday.month) : 31 }, (_, i) => (
                        <option key={i} value={i + 1}>
                          {i + 1}
                        </option>
                      ))}
                    </select>
                  </span>
                  <p className={w.caption} data-alarm={unset || undefined}>
                    {unset ? (
                      "When is it? No year needed."
                    ) : config.credits === 0 ? (
                      "this year's is used"
                    ) : used > 0 ? (
                      birthdayOn ? `the plan takes ${birthdayOn}` : "in the plan"
                    ) : birthdayOffer ? (
                      <>
                        {birthdayOffer.label} isn't in the plan: a lone day off.{" "}
                        <button type="button" className={w.take} onClick={birthdayOffer.take}>
                          take it anyway
                        </button>
                      </>
                    ) : (
                      (note?.text ?? "1 day, yours by right")
                    )}
                  </p>
                </>
              ) : config.shared ? (
                <p className={w.caption}>comes out of your vacation days</p>
              ) : (
                <>
                  <Count value={config.credits} focus={fresh === category} label={category === "vacation" ? "Vacation days you have left" : `${info.name}: days you have`} onChange={(n) => set(category, { credits: n, reserved: Math.min(config.reserved, n) })} />
                  {config.credits > 0 && (
                    <Dots
                      total={config.credits}
                      cap={cap}
                      used={used}
                      label={`${info.name}: how many the plan may use`}
                      onCap={(n) => {
                        // from the numbers on the cards now, so nothing else moves
                        onCustom(patch(withPreset(value, preset), category, { reserved: config.credits - n }));
                      }}
                    />
                  )}
                  <p className={w.caption}>
                    {note
                      ? note.text
                      : config.credits === 0
                        ? "how many days?"
                        : cap === 0
                          ? "all kept back. Tap a dot to plan some."
                          : [`${used} planned`, cap - used > 0 ? `${cap - used} spare` : "", config.credits - cap > 0 ? `${config.credits - cap} kept` : ""].filter(Boolean).join(" · ")}
                  </p>
                </>
              )}
            </div>
          );
        })}
        {off.length > 0 && (
          <div className={w.adds} role="group" aria-label="Add leave your employer gives you">
            {off.map((category) => (
              <button key={category} type="button" className={w.add} data-kind={category} onClick={() => add(category)}>
                <span aria-hidden="true">+</span> {CATEGORY[category].name}
              </button>
            ))}
          </div>
        )}
      </div>
      {opened && (
        <div className={w.panel} role="region" aria-label={`${CATEGORY[opened].name}: more`}>
          <b className={w.panelName} data-kind={opened}>
            {CATEGORY[opened].name}
          </b>
          {opened === "birthday" ? (
            <>
              <span className={w.rule}>
                <label>
                  My employer lets me use it{" "}
                  <select className={w.field} value={birthday.policy} onChange={(e) => setBirthday({ policy: e.target.value as BirthdayConfig["policy"] })}>
                    {BIRTHDAY_POLICIES.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </label>
              </span>
              <label className={w.rule}>
                <input type="checkbox" checked={value.leave.birthday.credits === 0} onChange={(e) => set("birthday", { credits: e.target.checked ? 0 : 1 })} />
                <span>I've used this year's already</span>
              </label>
            </>
          ) : (
            <Rules category={opened} config={value.leave[opened]} onChange={(change) => set(opened, change)} />
          )}
          {opened !== "vacation" && (
            <button
              type="button"
              className={w.link}
              onClick={() => {
                set(opened, { on: false });
                setOpen(null);
              }}
            >
              remove {CATEGORY[opened].name.toLowerCase()}
            </button>
          )}
          <button type="button" className={w.link} onClick={() => setOpen(null)}>
            done
          </button>
        </div>
      )}
      <p className={w.key}>
        <span>
          <i data-state="used" /> in the plan
        </span>
        <span>
          <i data-state="spare" /> may be used
        </span>
        <span>
          <i data-state="kept" /> kept back
        </span>
        <span className={w.keyHint}>tap the dots to move the line{protective ? ". Plan according to your workplace's leave policy." : ""}</span>
      </p>
    </section>
  );
}

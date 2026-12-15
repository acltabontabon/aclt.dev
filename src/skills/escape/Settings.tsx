import { WEEKDAYS } from "../lib/days";
import { TextField, Toggle } from "../ui";
import { ORDER } from "./words";
import s from "./escape.module.css";

/**
 * The calendar most people never need to touch: their workweek and their
 * employer's own exceptions. Folded away until asked for.
 */

export interface CalendarSettings {
  workdays: number[];
  blocked: string;
  companyOff: string;
  companyWork: string;
  tentative: boolean;
}

export function Settings({
  value,
  onChange,
  invalid,
  hasTentative,
}: {
  value: CalendarSettings;
  onChange: (patch: Partial<CalendarSettings>) => void;
  invalid: string[];
  hasTentative: boolean;
}) {
  return (
    <div className={s.settings}>
      <div className={s.week} role="group" aria-label="Your working days">
        <span className={s.settingLabel}>You work on</span>
        <span className={s.weekDays}>
          {ORDER.map((wd) => {
            const on = value.workdays.includes(wd);
            return (
              <button
                key={wd}
                type="button"
                className={s.weekDay}
                aria-pressed={on}
                aria-label={WEEKDAYS[wd]}
                title={`${WEEKDAYS[wd]}: ${on ? "a working day" : "a rest day"}`}
                onClick={() => {
                  const next = on ? value.workdays.filter((d) => d !== wd) : [...value.workdays, wd].sort();
                  if (next.length > 0) onChange({ workdays: next });
                }}
              >
                {WEEKDAYS[wd].slice(0, 2)}
              </button>
            );
          })}
        </span>
      </div>
      <div className={s.fields}>
        <TextField
          label="Can't file leave on"
          maxLength={2000}
          value={value.blocked}
          onChange={(v) => onChange({ blocked: v })}
          placeholder="2027-04-01..2027-04-05, 2027-06-30"
          hint="Release weeks, audits, a wedding you're in."
        />
        <TextField maxLength={2000} label="Your company gives off" value={value.companyOff} onChange={(v) => onChange({ companyOff: v })} placeholder="2027-12-29" hint="Counted as days off." />
        <TextField maxLength={2000} label="You work these holidays" value={value.companyWork} onChange={(v) => onChange({ companyWork: v })} placeholder="2027-08-21" hint="Counted as working days." />
      </div>
      {hasTentative && (
        <Toggle checked={value.tentative} onChange={(v) => onChange({ tentative: v })}>
          count holidays that aren't proclaimed yet (always marked †)
        </Toggle>
      )}
      {invalid.length > 0 && (
        <p className={s.warn}>
          I couldn't read {invalid.map((x) => `"${x}"`).join(", ")}. Dates look like 2027-04-09, ranges like 2027-04-01..2027-04-05.
        </p>
      )}
    </div>
  );
}
